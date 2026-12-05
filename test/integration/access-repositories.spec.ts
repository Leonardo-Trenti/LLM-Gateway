import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { ApiKey, Team } from '../../src/modules/access/domain/index.js';
import {
  DrizzleApiKeyRepository,
  DrizzleTeamRepository,
} from '../../src/modules/access/infrastructure/drizzle-repositories.js';
import { RedisApiKeyCache } from '../../src/modules/access/infrastructure/redis-api-key-cache.js';
import { organizations } from '../../src/shared/database/schema/index.js';
import { startTestDatabase, type TestDatabase } from './support/postgres.js';
import { startTestRedis, type TestRedis } from './support/redis.js';

const ORG = '01900000-0000-7000-8000-000000000001';
const TEAM = '01900000-0000-7000-8000-000000000002';
const KEY = '01900000-0000-7000-8000-000000000003';

const makeKey = (hash = Buffer.from('a'.repeat(32))) =>
  ApiKey.create({
    id: KEY,
    teamId: TEAM,
    orgId: ORG,
    name: 'app',
    keyPrefix: 'gw_live_abcd',
    keyHash: hash,
    scopes: ['inference', 'admin'],
    rpmLimit: 10,
    tpmLimit: 1000,
    monthlyBudgetMicros: 9_007_199_254_740_993n,
    allowedAliases: ['smart'],
    expiresAt: new Date('2030-01-01T00:00:00Z'),
    createdAt: new Date('2026-01-01T00:00:00Z'),
  });

describe('repository di accesso (Postgres e Redis veri)', () => {
  let tdb: TestDatabase;
  let redis: TestRedis;
  let teams: DrizzleTeamRepository;
  let keys: DrizzleApiKeyRepository;

  beforeAll(async () => {
    [tdb, redis] = await Promise.all([startTestDatabase(), startTestRedis()]);
    teams = new DrizzleTeamRepository(tdb.db);
    keys = new DrizzleApiKeyRepository(tdb.db);
  });

  afterAll(async () => {
    await Promise.all([tdb?.stop(), redis?.stop()]);
  });

  beforeEach(async () => {
    await tdb.truncate();
    await tdb.db.insert(organizations).values({ id: ORG, name: 'Org' });
    await teams.save(
      Team.create({
        id: TEAM,
        orgId: ORG,
        name: 'Team',
        monthlyBudgetMicros: 5n,
        createdAt: new Date(),
      }),
    );
  });

  it('salva e aggiorna un team (upsert)', async () => {
    const team = (await teams.findById(TEAM))!;
    team.rename('Nuovo nome');
    team.setMonthlyBudget(null);
    await teams.save(team);
    expect((await teams.findById(TEAM))?.toSnapshot()).toMatchObject({
      name: 'Nuovo nome',
      monthlyBudgetMicros: null,
    });
    expect(await teams.listByOrg(ORG)).toHaveLength(1);
  });

  it('ritrova una chiave per hash con l’organizzazione del team, bigint inclusi', async () => {
    const key = makeKey();
    await keys.save(key);
    const found = await keys.findByHash(key.toSnapshot().keyHash);
    expect(found?.toSnapshot()).toEqual(key.toSnapshot());
    expect(await keys.findByHash(Buffer.from('other'))).toBeNull();
  });

  it('persiste revoca e scadenza', async () => {
    const key = makeKey();
    await keys.save(key);
    key.revoke(new Date('2026-02-01T00:00:00Z'));
    await keys.save(key);
    expect((await keys.findById(KEY))?.revokedAt).toEqual(new Date('2026-02-01T00:00:00Z'));
    expect(await keys.listByTeam(TEAM)).toHaveLength(1);
  });

  it('l’hash della chiave è unico', async () => {
    await keys.save(makeKey());
    const duplicate = ApiKey.restore({
      ...makeKey().toSnapshot(),
      id: '01900000-0000-7000-8000-000000000009',
    });
    await expect(keys.save(duplicate)).rejects.toThrow();
  });

  it('la cache Redis conserva tutti i campi e si invalida', async () => {
    const cache = new RedisApiKeyCache(redis.client, 60);
    const key = makeKey();
    const hash = key.toSnapshot().keyHash;
    await cache.set(hash, key);
    expect((await cache.get(hash))?.toSnapshot()).toEqual(key.toSnapshot());
    expect(await redis.client.ttl(`gw:apikey:${hash.toString('hex')}`)).toBeGreaterThan(0);
    await cache.invalidate(hash);
    expect(await cache.get(hash)).toBeNull();
  });
});
