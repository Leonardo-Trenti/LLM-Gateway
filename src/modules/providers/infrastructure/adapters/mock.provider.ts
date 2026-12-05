import type { LlmProvider } from '../../application/index.js';
import {
  type ChatChunk,
  type ChatRequest,
  type ChatResponse,
  ProviderError,
} from '../../domain/index.js';

/**
 * Comportamento del Mock, letto dal nome del modello come una query string:
 *   "echo"                              risponde ripetendo l'ultimo messaggio
 *   "echo?latency_ms=200"               aggiunge latenza
 *   "echo?fail_status=503"              fallisce sempre con quello status
 *   "echo?fail_after_chunks=2"          in streaming si interrompe dopo N chunk
 * Così ogni deployment Mock è un "provider" con un comportamento noto e ripetibile,
 * utile per i test di caos (M2).
 */
export interface MockBehaviour {
  latencyMs: number;
  failStatus: number | null;
  failAfterChunks: number | null;
}

export function parseMockBehaviour(model: string): MockBehaviour {
  const query = model.includes('?') ? model.slice(model.indexOf('?') + 1) : '';
  const params = new URLSearchParams(query);
  const int = (name: string): number | null => {
    const value = params.get(name);
    if (value === null) return null;
    const parsed = Number.parseInt(value, 10);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
  };
  return {
    latencyMs: int('latency_ms') ?? 0,
    failStatus: int('fail_status'),
    failAfterChunks: int('fail_after_chunks'),
  };
}

/** Stima grezza e deterministica: ~4 caratteri per token. */
export const estimateTokens = (text: string): number => Math.max(1, Math.ceil(text.length / 4));

function sleep(ms: number, signal: AbortSignal): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener(
      'abort',
      () => {
        clearTimeout(timer);
        reject(new ProviderError('network', 'Richiesta annullata'));
      },
      { once: true },
    );
  });
}

export class MockLlmProvider implements LlmProvider {
  private counter = 0;

  async complete(req: ChatRequest, signal: AbortSignal): Promise<ChatResponse> {
    const behaviour = parseMockBehaviour(req.model);
    await sleep(behaviour.latencyMs, signal);
    if (behaviour.failStatus !== null) {
      throw ProviderError.fromStatus(
        behaviour.failStatus,
        `Mock: errore simulato ${behaviour.failStatus}`,
      );
    }
    const content = this.reply(req);
    const limit = req.maxTokens;
    const truncated = limit !== undefined && estimateTokens(content) > limit;
    const finalContent = truncated ? content.slice(0, limit * 4) : content;
    this.counter += 1;
    return {
      id: `mock-${this.counter}`,
      model: req.model,
      created: Math.floor(Date.now() / 1000),
      content: finalContent,
      finishReason: truncated ? 'length' : 'stop',
      usage: {
        inputTokens: req.messages.reduce((sum, m) => sum + estimateTokens(m.content), 0),
        outputTokens: estimateTokens(finalContent),
      },
    };
  }

  async *stream(req: ChatRequest, signal: AbortSignal): AsyncIterable<ChatChunk> {
    const behaviour = parseMockBehaviour(req.model);
    await sleep(behaviour.latencyMs, signal);
    if (behaviour.failStatus !== null) {
      throw ProviderError.fromStatus(
        behaviour.failStatus,
        `Mock: errore simulato ${behaviour.failStatus}`,
      );
    }
    const words = this.reply(req).split(/(?<= )/);
    let sent = 0;
    for (const word of words) {
      if (behaviour.failAfterChunks !== null && sent >= behaviour.failAfterChunks) {
        throw new ProviderError('network', 'Mock: stream interrotto');
      }
      if (signal.aborted) return;
      yield { delta: word, finishReason: null };
      sent += 1;
    }
    yield {
      delta: '',
      finishReason: 'stop',
      usage: {
        inputTokens: req.messages.reduce((sum, m) => sum + estimateTokens(m.content), 0),
        outputTokens: estimateTokens(words.join('')),
      },
    };
  }

  private reply(req: ChatRequest): string {
    const lastUser = [...req.messages].reverse().find((m) => m.role === 'user');
    return `Risposta mock a: ${lastUser?.content ?? ''}`;
  }
}
