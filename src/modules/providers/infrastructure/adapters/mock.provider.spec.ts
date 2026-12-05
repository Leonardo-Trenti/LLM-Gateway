import { describe, expect, it } from 'vitest';
import { ProviderError } from '../../domain/index.js';
import { MockLlmProvider, parseMockBehaviour } from './mock.provider.js';

const signal = () => new AbortController().signal;
const request = (model: string, maxTokens?: number) => ({
  model,
  messages: [{ role: 'user' as const, content: 'ciao gateway' }],
  ...(maxTokens !== undefined ? { maxTokens } : {}),
});

describe('MockLlmProvider', () => {
  const mock = new MockLlmProvider();

  it('legge il comportamento dal nome del modello', () => {
    expect(parseMockBehaviour('echo?latency_ms=10&fail_status=503&fail_after_chunks=2')).toEqual({
      latencyMs: 10,
      failStatus: 503,
      failAfterChunks: 2,
    });
    expect(parseMockBehaviour('echo')).toEqual({
      latencyMs: 0,
      failStatus: null,
      failAfterChunks: null,
    });
  });

  it('risponde in modo deterministico con il conteggio dei token', async () => {
    const res = await mock.complete(request('echo'), signal());
    expect(res.content).toBe('Risposta mock a: ciao gateway');
    expect(res.finishReason).toBe('stop');
    expect(res.usage).toEqual({ inputTokens: 3, outputTokens: 8 });
  });

  it('tronca rispettando max_tokens', async () => {
    const res = await mock.complete(request('echo', 2), signal());
    expect(res.finishReason).toBe('length');
    expect(res.content).toHaveLength(8);
  });

  it('simula errori del provider', async () => {
    await expect(mock.complete(request('echo?fail_status=503'), signal())).rejects.toMatchObject({
      kind: 'server_error',
      retryable: true,
    });
  });

  it('in streaming invia i chunk e infine l’utilizzo', async () => {
    const chunks = [];
    for await (const chunk of mock.stream(request('echo'), signal())) chunks.push(chunk);
    expect(chunks.map((c) => c.delta).join('')).toBe('Risposta mock a: ciao gateway');
    expect(chunks.at(-1)).toMatchObject({ finishReason: 'stop', usage: { inputTokens: 3 } });
  });

  it('interrompe lo stream dopo N chunk', async () => {
    const received: string[] = [];
    const run = async () => {
      for await (const chunk of mock.stream(request('echo?fail_after_chunks=2'), signal())) {
        received.push(chunk.delta);
      }
    };
    await expect(run()).rejects.toBeInstanceOf(ProviderError);
    expect(received).toHaveLength(2);
  });

  it("rispetta l'annullamento durante la latenza", async () => {
    const controller = new AbortController();
    const pending = mock.complete(request('echo?latency_ms=1000'), controller.signal);
    controller.abort();
    await expect(pending).rejects.toBeInstanceOf(ProviderError);
  });
});
