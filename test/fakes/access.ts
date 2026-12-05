import { createHash } from 'node:crypto';
import type {
  ApiKeyCache,
  ApiKeyRepository,
  ApiKeySecrets,
  GeneratedKey,
  TeamRepository,
} from '../../src/modules/access/application/index.js';
import { ApiKey, Team } from '../../src/modules/access/domain/index.js';

export class InMemoryTeamRepository implements TeamRepository {
  readonly items = new Map<string, Team>();
  findById(id: string): Promise<Team | null> {
    const team = this.items.get(id);
    return Promise.resolve(team ? Team.restore(team.toSnapshot()) : null);
  }
  listByOrg(orgId: string): Promise<Team[]> {
    return Promise.resolve([...this.items.values()].filter((t) => t.orgId === orgId));
  }
  save(team: Team): Promise<void> {
    this.items.set(team.id, Team.restore(team.toSnapshot()));
    return Promise.resolve();
  }
}

export class InMemoryApiKeyRepository implements ApiKeyRepository {
  readonly items = new Map<string, ApiKey>();
  findByHash(hash: Buffer): Promise<ApiKey | null> {
    const key = [...this.items.values()].find((k) => k.toSnapshot().keyHash.equals(hash));
    return Promise.resolve(key ? ApiKey.restore(key.toSnapshot()) : null);
  }
  findById(id: string): Promise<ApiKey | null> {
    const key = this.items.get(id);
    return Promise.resolve(key ? ApiKey.restore(key.toSnapshot()) : null);
  }
  listByTeam(teamId: string): Promise<ApiKey[]> {
    return Promise.resolve([...this.items.values()].filter((k) => k.teamId === teamId));
  }
  save(key: ApiKey): Promise<void> {
    this.items.set(key.id, ApiKey.restore(key.toSnapshot()));
    return Promise.resolve();
  }
}

export class InMemoryApiKeyCache implements ApiKeyCache {
  readonly items = new Map<string, ApiKey>();
  readonly invalidated: string[] = [];
  get(hash: Buffer): Promise<ApiKey | null> {
    return Promise.resolve(this.items.get(hash.toString('hex')) ?? null);
  }
  set(hash: Buffer, key: ApiKey): Promise<void> {
    this.items.set(hash.toString('hex'), key);
    return Promise.resolve();
  }
  invalidate(hash: Buffer): Promise<void> {
    this.items.delete(hash.toString('hex'));
    this.invalidated.push(hash.toString('hex'));
    return Promise.resolve();
  }
}

/** Chiavi deterministiche: gw_live_test_1, gw_live_test_2, ... */
export class FakeApiKeySecrets implements ApiKeySecrets {
  private n = 0;
  generate(): GeneratedKey {
    this.n += 1;
    const plaintext = `gw_live_test_${this.n}`;
    return { plaintext, prefix: plaintext.slice(0, 12), hash: this.hash(plaintext) };
  }
  isWellFormed(plaintext: string): boolean {
    return plaintext.startsWith('gw_live_');
  }
  hash(plaintext: string): Buffer {
    return createHash('sha256').update(plaintext).digest();
  }
}
