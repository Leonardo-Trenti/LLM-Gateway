import { ValidationError } from '../../../shared/kernel/index.js';

export const PROVIDER_TYPES = ['openai_compatible', 'anthropic', 'ollama', 'mock'] as const;
export type ProviderType = (typeof PROVIDER_TYPES)[number];

export interface ProviderProps {
  id: string;
  name: string;
  type: ProviderType;
  baseUrl: string | null;
  /** Chiave del provider cifrata (AES-256-GCM). Mai restituita, mai nei log. */
  encryptedApiKey: Buffer | null;
  enabled: boolean;
  createdAt: Date;
}

/** Un provider LLM configurato (es. "openai-prod", "ollama-locale"). */
export class Provider {
  private constructor(private props: ProviderProps) {}

  static create(props: ProviderProps): Provider {
    const provider = new Provider({ ...props });
    provider.validate();
    return provider;
  }

  static restore(props: ProviderProps): Provider {
    return new Provider({ ...props });
  }

  get id(): string {
    return this.props.id;
  }
  get type(): ProviderType {
    return this.props.type;
  }
  get enabled(): boolean {
    return this.props.enabled;
  }

  update(changes: {
    name?: string;
    baseUrl?: string | null;
    enabled?: boolean;
    encryptedApiKey?: Buffer | null;
  }): void {
    if (changes.name !== undefined) this.props.name = changes.name;
    if (changes.baseUrl !== undefined) this.props.baseUrl = changes.baseUrl;
    if (changes.enabled !== undefined) this.props.enabled = changes.enabled;
    if (changes.encryptedApiKey !== undefined) this.props.encryptedApiKey = changes.encryptedApiKey;
    this.validate();
  }

  private validate(): void {
    if (this.props.name.trim().length === 0) {
      throw new ValidationError('Nome del provider obbligatorio', [
        { path: 'name', message: 'obbligatorio' },
      ]);
    }
    if (this.props.type !== 'mock' && !this.props.baseUrl) {
      throw new ValidationError('base_url obbligatorio per questo tipo di provider', [
        { path: 'base_url', message: 'obbligatorio' },
      ]);
    }
  }

  toSnapshot(): ProviderProps {
    return { ...this.props };
  }
}
