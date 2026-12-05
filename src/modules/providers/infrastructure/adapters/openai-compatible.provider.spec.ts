import { describe, expect, it, vi } from 'vitest';
import { OpenAiCompatibleProvider } from './openai-compatible.provider.js';

const signal = new AbortController().signal;
const req = {
  model: 'gpt-x',
  messages: [{ role: 'user' as const, content: 'ciao' }],
  maxTokens: 5,
};

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

describe('OpenAiCompatibleProvider', () => {
  it('invia la richiesta nel formato OpenAI e mappa la risposta', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse({
        id: 'chatcmpl-1',
        model: 'gpt-x',
        created: 1,
        choices: [{ message: { content: 'salve' }, finish_reason: 'stop' }],
        usage: { prompt_tokens: 3, completion_tokens: 1 },
      }),
    );
    const provider = new OpenAiCompatibleProvider('https://api.example.com/v1/', 'sk-1', fetchMock);

    const res = await provider.complete(req, signal);

    expect(res).toMatchObject({
      content: 'salve',
      finishReason: 'stop',
      usage: { inputTokens: 3, outputTokens: 1 },
    });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://api.example.com/v1/chat/completions');
    expect((init.headers as Record<string, string>).authorization).toBe('Bearer sk-1');
    expect(JSON.parse(init.body as string)).toMatchObject({
      model: 'gpt-x',
      max_tokens: 5,
      stream: false,
    });
  });

  it('classifica gli errori HTTP del provider', async () => {
    const provider = new OpenAiCompatibleProvider(
      'http://x',
      null,
      vi.fn().mockResolvedValue(jsonResponse({}, 429)),
    );
    await expect(provider.complete(req, signal)).rejects.toMatchObject({
      kind: 'rate_limited',
      retryable: true,
    });
  });

  it('trasforma gli errori di rete in ProviderError ritentabili', async () => {
    const provider = new OpenAiCompatibleProvider(
      'http://x',
      null,
      vi.fn().mockRejectedValue(new TypeError('fetch failed')),
    );
    await expect(provider.complete(req, signal)).rejects.toMatchObject({
      kind: 'network',
      retryable: true,
    });
  });

  it('riconosce il timeout', async () => {
    const timeout = Object.assign(new Error('t'), { name: 'TimeoutError' });
    const provider = new OpenAiCompatibleProvider(
      'http://x',
      null,
      vi.fn().mockRejectedValue(timeout),
    );
    await expect(provider.complete(req, signal)).rejects.toMatchObject({
      kind: 'timeout',
      code: 'provider_timeout',
    });
  });

  it('legge uno stream SSE fino a [DONE], con l’utilizzo finale', async () => {
    const events = [
      'data: {"choices":[{"delta":{"content":"sal"}}]}\n\n',
      'data: {"choices":[{"delta":{"content":"ve"},"finish_reason":"stop"}]}\n\ndata: {"choices":[],"usage":{"prompt_tokens":3,"completion_tokens":2}}\n\n',
      'data: [DONE]\n\n',
    ];
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        for (const e of events) controller.enqueue(new TextEncoder().encode(e));
        controller.close();
      },
    });
    const fetchMock = vi.fn().mockResolvedValue(new Response(body, { status: 200 }));
    const provider = new OpenAiCompatibleProvider('http://x', null, fetchMock);

    const chunks = [];
    for await (const chunk of provider.stream(req, signal)) chunks.push(chunk);

    expect(chunks.map((c) => c.delta).join('')).toBe('salve');
    expect(chunks.at(-1)?.usage).toEqual({ inputTokens: 3, outputTokens: 2 });
    expect(
      JSON.parse((fetchMock.mock.calls[0] as [string, RequestInit])[1].body as string),
    ).toMatchObject({
      stream: true,
      stream_options: { include_usage: true },
    });
  });
});
