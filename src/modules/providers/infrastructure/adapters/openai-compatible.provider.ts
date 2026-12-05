import type { LlmProvider } from '../../application/index.js';
import {
  type ChatChunk,
  type ChatRequest,
  type ChatResponse,
  type FinishReason,
  ProviderError,
} from '../../domain/index.js';

interface OpenAiChoice {
  message?: { content?: string | null };
  delta?: { content?: string | null };
  finish_reason?: string | null;
}

interface OpenAiResponse {
  id?: string;
  model?: string;
  created?: number;
  choices?: OpenAiChoice[];
  usage?: { prompt_tokens?: number; completion_tokens?: number } | null;
}

const FINISH_REASONS = new Set(['stop', 'length', 'content_filter', 'tool_calls']);
const toFinishReason = (value: string | null | undefined): FinishReason =>
  value && FINISH_REASONS.has(value) ? (value as FinishReason) : null;

/**
 * Adapter per qualsiasi API compatibile con OpenAI (OpenAI, Azure, vLLM, Groq,
 * e Ollama tramite il suo endpoint /v1).
 */
export class OpenAiCompatibleProvider implements LlmProvider {
  constructor(
    private readonly baseUrl: string,
    private readonly apiKey: string | null,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  async complete(req: ChatRequest, signal: AbortSignal): Promise<ChatResponse> {
    const response = await this.post(this.body(req, false), signal);
    const json = (await response.json()) as OpenAiResponse;
    const choice = json.choices?.[0];
    return {
      id: json.id ?? 'unknown',
      model: json.model ?? req.model,
      created: json.created ?? Math.floor(Date.now() / 1000),
      content: choice?.message?.content ?? '',
      finishReason: toFinishReason(choice?.finish_reason),
      usage: {
        inputTokens: json.usage?.prompt_tokens ?? 0,
        outputTokens: json.usage?.completion_tokens ?? 0,
      },
    };
  }

  async *stream(req: ChatRequest, signal: AbortSignal): AsyncIterable<ChatChunk> {
    const response = await this.post(this.body(req, true), signal);
    if (!response.body) throw new ProviderError('server_error', 'Stream vuoto dal provider');

    const decoder = new TextDecoder();
    let buffer = '';
    try {
      for await (const part of response.body as unknown as AsyncIterable<Uint8Array>) {
        buffer += decoder.decode(part, { stream: true });
        let boundary: number;
        while ((boundary = buffer.indexOf('\n\n')) !== -1) {
          const event = buffer.slice(0, boundary);
          buffer = buffer.slice(boundary + 2);
          const chunk = this.parseEvent(event);
          if (chunk === 'done') return;
          if (chunk) yield chunk;
        }
      }
    } catch (error) {
      throw error instanceof ProviderError ? error : this.networkError(error);
    }
  }

  private parseEvent(event: string): ChatChunk | 'done' | null {
    const data = event
      .split('\n')
      .filter((line) => line.startsWith('data:'))
      .map((line) => line.slice(5).trim())
      .join('');
    if (!data) return null;
    if (data === '[DONE]') return 'done';
    const json = JSON.parse(data) as OpenAiResponse;
    const choice = json.choices?.[0];
    const usage = json.usage
      ? {
          inputTokens: json.usage.prompt_tokens ?? 0,
          outputTokens: json.usage.completion_tokens ?? 0,
        }
      : undefined;
    if (!choice && !usage) return null;
    return {
      delta: choice?.delta?.content ?? '',
      finishReason: toFinishReason(choice?.finish_reason),
      ...(usage ? { usage } : {}),
    };
  }

  private body(req: ChatRequest, stream: boolean): Record<string, unknown> {
    return {
      model: req.model,
      messages: req.messages,
      ...(req.maxTokens !== undefined ? { max_tokens: req.maxTokens } : {}),
      ...(req.temperature !== undefined ? { temperature: req.temperature } : {}),
      ...(req.topP !== undefined ? { top_p: req.topP } : {}),
      ...(req.stop ? { stop: req.stop } : {}),
      ...(req.user ? { user: req.user } : {}),
      stream,
      // Chiede l'utilizzo finale anche in streaming (sezione 5.5).
      ...(stream ? { stream_options: { include_usage: true } } : {}),
    };
  }

  private async post(body: Record<string, unknown>, signal: AbortSignal): Promise<Response> {
    let response: Response;
    try {
      response = await this.fetchImpl(`${this.baseUrl.replace(/\/$/, '')}/chat/completions`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          ...(this.apiKey ? { authorization: `Bearer ${this.apiKey}` } : {}),
        },
        body: JSON.stringify(body),
        signal,
      });
    } catch (error) {
      throw this.networkError(error);
    }
    if (!response.ok) {
      // Il corpo dell'errore del provider non viene inoltrato al client: potrebbe contenere dettagli interni.
      await response.body?.cancel().catch(() => undefined);
      throw ProviderError.fromStatus(response.status, `Il provider ha risposto ${response.status}`);
    }
    return response;
  }

  private networkError(error: unknown): ProviderError {
    const name = (error as { name?: string }).name;
    if (name === 'TimeoutError') return new ProviderError('timeout', 'Timeout del provider');
    return new ProviderError('network', 'Errore di rete verso il provider');
  }
}
