import { describe, expect, it, vi } from 'vitest';
import { AliasNotAllowedError, ApiKey } from '../../access/domain/index.js';
import type { LlmProvider } from '../../providers/application/index.js';
import { AllProvidersUnavailableError } from '../../routing/domain/index.js';
import { CompleteChat, ListModels } from './complete-chat.js';
import type { ProviderResolver, Router } from './ports.js';

const key = (allowedAliases: string[] | null = null) =>
  ApiKey.create({
    id: 'k',
    teamId: 't',
    orgId: 'org',
    name: 'app',
    keyPrefix: 'gw_live_xxxx',
    keyHash: Buffer.from('h'),
    scopes: ['inference'],
    rpmLimit: null,
    tpmLimit: null,
    monthlyBudgetMicros: null,
    allowedAliases,
    expiresAt: null,
    createdAt: new Date(),
  });

const response = {
  id: 'r',
  model: 'm',
  created: 1,
  content: 'ok',
  finishReason: 'stop' as const,
  usage: { inputTokens: 1, outputTokens: 1 },
};

const router: Router = {
  resolve: () =>
    Promise.resolve([
      { deploymentId: 'd1', providerId: 'disabled', providerModel: 'a' },
      { deploymentId: 'd2', providerId: 'p2', providerModel: 'b' },
    ]),
  listAliases: () => Promise.resolve(['fast', 'smart']),
};

describe('CompleteChat', () => {
  const provider = {
    complete: vi.fn().mockResolvedValue(response),
    stream: vi.fn(),
  } satisfies LlmProvider;
  const resolver: ProviderResolver = {
    resolve: (id) => Promise.resolve(id === 'p2' ? provider : null),
  };
  const signal = new AbortController().signal;

  it('chiama il primo deployment con un provider disponibile, con il nome del modello reale', async () => {
    const result = await new CompleteChat(router, resolver).execute(
      { key: key(), alias: 'smart', messages: [{ role: 'user', content: 'ciao' }], maxTokens: 10 },
      signal,
    );
    expect(result).toEqual({ response, deploymentId: 'd2' });
    expect(provider.complete).toHaveBeenCalledWith(
      { model: 'b', messages: [{ role: 'user', content: 'ciao' }], maxTokens: 10 },
      signal,
    );
  });

  it('inoltra tutti i parametri opzionali al provider', async () => {
    await new CompleteChat(router, resolver).execute(
      {
        key: key(),
        alias: 'smart',
        messages: [{ role: 'user', content: 'x' }],
        temperature: 0.2,
        topP: 0.9,
        stop: ['\n'],
        user: 'utente-1',
      },
      signal,
    );
    expect(provider.complete).toHaveBeenLastCalledWith(
      {
        model: 'b',
        messages: [{ role: 'user', content: 'x' }],
        temperature: 0.2,
        topP: 0.9,
        stop: ['\n'],
        user: 'utente-1',
      },
      signal,
    );
  });

  it('rifiuta un alias non consentito alla chiave', async () => {
    await expect(
      new CompleteChat(router, resolver).execute(
        { key: key(['fast']), alias: 'smart', messages: [] },
        signal,
      ),
    ).rejects.toThrow(AliasNotAllowedError);
  });

  it('senza provider disponibili restituisce AllProvidersUnavailable', async () => {
    const none: ProviderResolver = { resolve: () => Promise.resolve(null) };
    await expect(
      new CompleteChat(router, none).execute({ key: key(), alias: 'smart', messages: [] }, signal),
    ).rejects.toThrow(AllProvidersUnavailableError);
  });
});

describe('ListModels', () => {
  it('filtra gli alias consentiti alla chiave', async () => {
    expect(await new ListModels(router).execute(key(['smart']))).toEqual(['smart']);
    expect(await new ListModels(router).execute(key())).toEqual(['fast', 'smart']);
  });
});
