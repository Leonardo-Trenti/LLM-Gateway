import type { Clock } from '../../../../shared/kernel/index.js';
import { InvalidApiKeyError, type Principal } from '../../domain/index.js';
import type { ApiKeyCache, ApiKeyRepository, ApiKeySecrets } from '../ports/index.js';

/**
 * Passo 1 della pipeline: HMAC della chiave → lookup (cache, poi Postgres) → controlli.
 * Il confronto avviene sempre sull'hash, mai sulla chiave in chiaro.
 */
export class AuthenticateApiKey {
  constructor(
    private readonly secrets: ApiKeySecrets,
    private readonly keys: ApiKeyRepository,
    private readonly cache: ApiKeyCache,
    private readonly clock: Clock,
  ) {}

  async execute(plaintext: string | undefined): Promise<Principal> {
    if (!plaintext) throw new InvalidApiKeyError('missing');
    if (!this.secrets.isWellFormed(plaintext)) throw new InvalidApiKeyError('malformed');

    const hash = this.secrets.hash(plaintext);
    let key = await this.cache.get(hash);
    if (!key) {
      key = await this.keys.findByHash(hash);
      if (!key) throw new InvalidApiKeyError('unknown');
      await this.cache.set(hash, key);
    }

    key.assertUsable(this.clock.now());
    return { keyId: key.id, teamId: key.teamId, orgId: key.orgId, scopes: key.scopes, key };
  }
}
