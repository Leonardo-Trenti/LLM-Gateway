import { beforeEach, describe, expect, it } from 'vitest';
import {
  FakeApiKeySecrets,
  InMemoryApiKeyCache,
  InMemoryApiKeyRepository,
} from '../../../../../test/fakes/access.js';
import { FixedClock } from '../../../../../test/fakes/kernel.js';
import { ApiKey, InvalidApiKeyError } from '../../domain/index.js';
import { AuthenticateApiKey } from './authenticate-api-key.js';

describe('AuthenticateApiKey', () => {
  let secrets: FakeApiKeySecrets;
  let repo: InMemoryApiKeyRepository;
  let cache: InMemoryApiKeyCache;
  let clock: FixedClock;
  let auth: AuthenticateApiKey;
  let plaintext: string;

  beforeEach(async () => {
    secrets = new FakeApiKeySecrets();
    repo = new InMemoryApiKeyRepository();
    cache = new InMemoryApiKeyCache();
    clock = new FixedClock();
    auth = new AuthenticateApiKey(secrets, repo, cache, clock);
    const generated = secrets.generate();
    plaintext = generated.plaintext;
    await repo.save(
      ApiKey.create({
        id: 'k1',
        teamId: 't1',
        orgId: 'o1',
        name: 'app',
        keyPrefix: generated.prefix,
        keyHash: generated.hash,
        scopes: ['inference'],
        rpmLimit: null,
        tpmLimit: null,
        monthlyBudgetMicros: null,
        allowedAliases: null,
        expiresAt: new Date(clock.now().getTime() + 60_000),
        createdAt: clock.now(),
      }),
    );
  });

  const reasonOf = async (token: string | undefined) => {
    try {
      await auth.execute(token);
      return 'ok';
    } catch (error) {
      expect(error).toBeInstanceOf(InvalidApiKeyError);
      return (error as InvalidApiKeyError).reason;
    }
  };

  it('restituisce il principal per una chiave valida', async () => {
    const principal = await auth.execute(plaintext);
    expect(principal).toMatchObject({
      keyId: 'k1',
      teamId: 't1',
      orgId: 'o1',
      scopes: ['inference'],
    });
  });

  it('mette la chiave in cache e la riusa', async () => {
    await auth.execute(plaintext);
    repo.items.clear();
    await expect(auth.execute(plaintext)).resolves.toMatchObject({ keyId: 'k1' });
  });

  it('rifiuta chiavi assenti, malformate o sconosciute', async () => {
    expect(await reasonOf(undefined)).toBe('missing');
    expect(await reasonOf('sk-123')).toBe('malformed');
    expect(await reasonOf('gw_live_nope')).toBe('unknown');
  });

  it('rifiuta una chiave scaduta anche se è in cache', async () => {
    await auth.execute(plaintext);
    clock.advance(60_000);
    expect(await reasonOf(plaintext)).toBe('expired');
  });
});
