import type { Redis } from 'ioredis';
import type { ApiKeyCache } from '../application/index.js';
import { ApiKey, type ApiKeyProps } from '../domain/index.js';

export const API_KEY_CACHE_TTL_SECONDS = 60;

type Serialized = Omit<
  ApiKeyProps,
  'keyHash' | 'monthlyBudgetMicros' | 'expiresAt' | 'revokedAt' | 'lastUsedAt' | 'createdAt'
> & {
  keyHash: string;
  monthlyBudgetMicros: string | null;
  expiresAt: string | null;
  revokedAt: string | null;
  lastUsedAt: string | null;
  createdAt: string;
};

const date = (value: string | null) => (value ? new Date(value) : null);

/**
 * Cache delle chiavi in Redis, condivisa da tutte le istanze api.
 * TTL breve come rete di sicurezza; la revoca invalida esplicitamente la voce.
 */
export class RedisApiKeyCache implements ApiKeyCache {
  constructor(
    private readonly redis: Redis,
    private readonly ttlSeconds = API_KEY_CACHE_TTL_SECONDS,
  ) {}

  private static keyOf(hash: Buffer): string {
    return `gw:apikey:${hash.toString('hex')}`;
  }

  /** Se Redis non risponde si degrada a Postgres invece di rifiutare la richiesta. */
  async get(hash: Buffer): Promise<ApiKey | null> {
    const raw = await this.redis.get(RedisApiKeyCache.keyOf(hash)).catch(() => null);
    if (!raw) return null;
    const s = JSON.parse(raw) as Serialized;
    return ApiKey.restore({
      ...s,
      keyHash: Buffer.from(s.keyHash, 'base64'),
      monthlyBudgetMicros: s.monthlyBudgetMicros === null ? null : BigInt(s.monthlyBudgetMicros),
      expiresAt: date(s.expiresAt),
      revokedAt: date(s.revokedAt),
      lastUsedAt: date(s.lastUsedAt),
      createdAt: new Date(s.createdAt),
    });
  }

  async set(hash: Buffer, key: ApiKey): Promise<void> {
    const s = key.toSnapshot();
    const serialized: Serialized = {
      ...s,
      keyHash: s.keyHash.toString('base64'),
      monthlyBudgetMicros: s.monthlyBudgetMicros?.toString() ?? null,
      expiresAt: s.expiresAt?.toISOString() ?? null,
      revokedAt: s.revokedAt?.toISOString() ?? null,
      lastUsedAt: s.lastUsedAt?.toISOString() ?? null,
      createdAt: s.createdAt.toISOString(),
    };
    await this.redis.set(
      RedisApiKeyCache.keyOf(hash),
      JSON.stringify(serialized),
      'EX',
      this.ttlSeconds,
    );
  }

  /** L'invalidazione invece deve riuscire: una chiave revocata non può restare in cache. */
  async invalidate(hash: Buffer): Promise<void> {
    await this.redis.del(RedisApiKeyCache.keyOf(hash));
  }
}
