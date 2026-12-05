import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FixedClock, InMemoryAuditLogger, SequentialIds } from '../../../../test/fakes/kernel.js';
import { NotFoundError, ValidationError } from '../../../shared/kernel/index.js';
import { Provider } from '../domain/index.js';
import type { LlmProvider, LlmProviderFactory, ProviderRepository, SecretCipher } from './ports.js';
import { ProviderService } from './provider.service.js';

class InMemoryProviders implements ProviderRepository {
  readonly items = new Map<string, Provider>();
  findById(id: string) {
    const p = this.items.get(id);
    return Promise.resolve(p ? Provider.restore(p.toSnapshot()) : null);
  }
  list() {
    return Promise.resolve([...this.items.values()]);
  }
  save(p: Provider) {
    this.items.set(p.id, Provider.restore(p.toSnapshot()));
    return Promise.resolve();
  }
}

const reversingCipher: SecretCipher = {
  encrypt: (s) => Buffer.from([...s].reverse().join('')),
  decrypt: (b) => [...b.toString()].reverse().join(''),
};

describe('ProviderService', () => {
  let repo: InMemoryProviders;
  let audit: InMemoryAuditLogger;
  let factory: LlmProviderFactory & { create: ReturnType<typeof vi.fn> };
  let service: ProviderService;

  beforeEach(() => {
    repo = new InMemoryProviders();
    audit = new InMemoryAuditLogger();
    factory = { create: vi.fn(() => ({}) as LlmProvider) };
    service = new ProviderService(
      repo,
      factory,
      reversingCipher,
      audit,
      new SequentialIds(),
      new FixedClock(),
    );
  });

  it('cifra la chiave e non la restituisce mai', async () => {
    const view = await service.create('admin', {
      name: 'openai',
      type: 'openai_compatible',
      baseUrl: 'https://api.openai.com/v1',
      apiKey: 'sk-segreto',
      enabled: true,
    });
    expect(view.hasApiKey).toBe(true);
    expect(JSON.stringify(view)).not.toContain('sk-segreto');
    expect(repo.items.get(view.id)?.toSnapshot().encryptedApiKey?.toString()).toBe('oterges-ks');
    expect(audit.entries[0]?.metadata).not.toHaveProperty('apiKey');
  });

  it('richiede base_url per i provider non mock', async () => {
    await expect(
      service.create('admin', {
        name: 'x',
        type: 'ollama',
        baseUrl: null,
        apiKey: null,
        enabled: true,
      }),
    ).rejects.toThrow(ValidationError);
  });

  it("risolve l'adapter decifrando la chiave e lo riusa", async () => {
    const view = await service.create('admin', {
      name: 'openai',
      type: 'openai_compatible',
      baseUrl: 'https://x/v1',
      apiKey: 'sk-1',
      enabled: true,
    });
    const first = await service.resolve(view.id);
    const second = await service.resolve(view.id);
    expect(first).toBe(second);
    expect(factory.create).toHaveBeenCalledTimes(1);
    expect(factory.create).toHaveBeenCalledWith({
      type: 'openai_compatible',
      baseUrl: 'https://x/v1',
      apiKey: 'sk-1',
    });
  });

  it('non risolve un provider disabilitato e invalida la cache dopo un aggiornamento', async () => {
    const view = await service.create('admin', {
      name: 'm',
      type: 'mock',
      baseUrl: null,
      apiKey: null,
      enabled: true,
    });
    expect(await service.resolve(view.id)).not.toBeNull();
    await service.update('admin', view.id, { enabled: false });
    expect(await service.resolve(view.id)).toBeNull();
    expect(await service.resolve('missing')).toBeNull();
  });

  it('aggiorna e rimuove la chiave', async () => {
    const view = await service.create('admin', {
      name: 'm',
      type: 'mock',
      baseUrl: null,
      apiKey: 'k',
      enabled: true,
    });
    const updated = await service.update('admin', view.id, { apiKey: null, name: 'm2' });
    expect(updated).toMatchObject({ hasApiKey: false, name: 'm2' });
    expect((await service.list()).length).toBe(1);
  });

  it('un provider inesistente è NotFound', async () => {
    await expect(service.update('admin', 'missing', { enabled: true })).rejects.toThrow(
      NotFoundError,
    );
  });
});
