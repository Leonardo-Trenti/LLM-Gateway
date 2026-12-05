import type { LlmProvider, LlmProviderFactory, ProviderConnection } from '../application/index.js';
import { ProviderError } from '../domain/index.js';
import { MockLlmProvider } from './adapters/mock.provider.js';
import { OpenAiCompatibleProvider } from './adapters/openai-compatible.provider.js';

class UnsupportedProvider implements LlmProvider {
  constructor(private readonly type: string) {}
  complete(): Promise<never> {
    return Promise.reject(this.error());
  }
  stream(): AsyncIterable<never> {
    const error = this.error();
    return { [Symbol.asyncIterator]: () => ({ next: () => Promise.reject(error) }) };
  }
  private error() {
    return new ProviderError('bad_request', `Provider di tipo ${this.type} non ancora supportato`);
  }
}

/** Sceglie l'adapter in base al tipo del provider. */
export class DefaultLlmProviderFactory implements LlmProviderFactory {
  create(connection: ProviderConnection): LlmProvider {
    switch (connection.type) {
      case 'mock':
        return new MockLlmProvider();
      case 'openai_compatible':
        return new OpenAiCompatibleProvider(connection.baseUrl ?? '', connection.apiKey);
      case 'ollama':
        // Ollama espone un'API compatibile con OpenAI sotto /v1.
        return new OpenAiCompatibleProvider(
          `${(connection.baseUrl ?? '').replace(/\/$/, '')}/v1`,
          connection.apiKey,
        );
      case 'anthropic':
        // Adapter previsto in M2 (provider cloud reale).
        return new UnsupportedProvider(connection.type);
    }
  }
}
