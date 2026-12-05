import {
  type AuditLogger,
  type Clock,
  type IdGenerator,
  NotFoundError,
} from '../../../shared/kernel/index.js';
import { Provider, type ProviderProps, type ProviderType } from '../domain/index.js';
import type { LlmProvider, LlmProviderFactory, ProviderRepository, SecretCipher } from './ports.js';

export interface ProviderInput {
  name: string;
  type: ProviderType;
  baseUrl: string | null;
  apiKey: string | null;
  enabled: boolean;
}

/** Vista pubblica: la chiave del provider non viene mai restituita, solo la sua presenza. */
export type ProviderView = Omit<ProviderProps, 'encryptedApiKey'> & { hasApiKey: boolean };

export function toProviderView(provider: Provider): ProviderView {
  const { encryptedApiKey, ...rest } = provider.toSnapshot();
  return { ...rest, hasApiKey: encryptedApiKey !== null };
}

/** Gestione dei provider e risoluzione dell'adapter giusto per una chiamata. */
export class ProviderService {
  /** Adapter già costruiti, per non decifrare la chiave a ogni richiesta. */
  private readonly adapters = new Map<string, LlmProvider>();

  constructor(
    private readonly providers: ProviderRepository,
    private readonly factory: LlmProviderFactory,
    private readonly cipher: SecretCipher,
    private readonly audit: AuditLogger,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  async create(actorKeyId: string, input: ProviderInput): Promise<ProviderView> {
    const provider = Provider.create({
      id: this.ids.next(),
      name: input.name,
      type: input.type,
      baseUrl: input.baseUrl,
      encryptedApiKey: input.apiKey ? this.cipher.encrypt(input.apiKey) : null,
      enabled: input.enabled,
      createdAt: this.clock.now(),
    });
    await this.providers.save(provider);
    await this.audit.record({
      actorKeyId,
      action: 'provider.create',
      targetType: 'provider',
      targetId: provider.id,
      metadata: { name: input.name, type: input.type },
    });
    return toProviderView(provider);
  }

  async list(): Promise<ProviderView[]> {
    return (await this.providers.list()).map(toProviderView);
  }

  async update(
    actorKeyId: string,
    id: string,
    changes: Partial<Omit<ProviderInput, 'type'>>,
  ): Promise<ProviderView> {
    const provider = await this.providers.findById(id);
    if (!provider) throw new NotFoundError('Provider', id);
    provider.update({
      ...(changes.name !== undefined ? { name: changes.name } : {}),
      ...(changes.baseUrl !== undefined ? { baseUrl: changes.baseUrl } : {}),
      ...(changes.enabled !== undefined ? { enabled: changes.enabled } : {}),
      ...(changes.apiKey !== undefined
        ? { encryptedApiKey: changes.apiKey ? this.cipher.encrypt(changes.apiKey) : null }
        : {}),
    });
    await this.providers.save(provider);
    this.adapters.delete(id);
    await this.audit.record({
      actorKeyId,
      action: 'provider.update',
      targetType: 'provider',
      targetId: id,
      // Mai il valore della chiave, solo i nomi dei campi modificati.
      metadata: { fields: Object.keys(changes) },
    });
    return toProviderView(provider);
  }

  /** L'adapter per un provider abilitato, oppure null se disabilitato o inesistente. */
  async resolve(providerId: string): Promise<LlmProvider | null> {
    const cached = this.adapters.get(providerId);
    if (cached) return cached;
    const provider = await this.providers.findById(providerId);
    if (!provider?.enabled) return null;
    const s = provider.toSnapshot();
    const adapter = this.factory.create({
      type: s.type,
      baseUrl: s.baseUrl,
      apiKey: s.encryptedApiKey ? this.cipher.decrypt(s.encryptedApiKey) : null,
    });
    this.adapters.set(providerId, adapter);
    return adapter;
  }
}
