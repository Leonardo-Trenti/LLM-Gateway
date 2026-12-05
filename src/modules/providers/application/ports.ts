import type {
  ChatChunk,
  ChatRequest,
  ChatResponse,
  Provider,
  ProviderType,
} from '../domain/index.js';

/** Porta verso un modello linguistico: ogni provider ha il suo adapter (sezione 5.3). */
export interface LlmProvider {
  complete(req: ChatRequest, signal: AbortSignal): Promise<ChatResponse>;
  stream(req: ChatRequest, signal: AbortSignal): AsyncIterable<ChatChunk>;
}

export interface ProviderConnection {
  type: ProviderType;
  baseUrl: string | null;
  apiKey: string | null;
}

export interface LlmProviderFactory {
  create(connection: ProviderConnection): LlmProvider;
}

export interface ProviderRepository {
  findById(id: string): Promise<Provider | null>;
  list(): Promise<Provider[]>;
  save(provider: Provider): Promise<void>;
}

/** Cifratura dei segreti dei provider a riposo (AES-256-GCM). */
export interface SecretCipher {
  encrypt(plaintext: string): Buffer;
  decrypt(ciphertext: Buffer): string;
}

export const PROVIDER_REPOSITORY = Symbol('ProviderRepository');
export const LLM_PROVIDER_FACTORY = Symbol('LlmProviderFactory');
export const SECRET_CIPHER = Symbol('SecretCipher');
