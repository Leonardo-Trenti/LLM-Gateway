import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startTestDatabase, type TestDatabase } from './support/postgres.js';

describe('migrazioni', () => {
  let tdb: TestDatabase;

  beforeAll(async () => {
    tdb = await startTestDatabase();
  });

  afterAll(async () => {
    await tdb?.stop();
  });

  it('creano tutte le tabelle del MVP', async () => {
    const { rows } = await tdb.pool.query<{ tablename: string }>(
      `SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename`,
    );
    expect(rows.map((r) => r.tablename)).toEqual(
      expect.arrayContaining([
        'alias_routes',
        'api_keys',
        'audit_logs',
        'model_aliases',
        'model_deployments',
        'organizations',
        'providers',
        'teams',
      ]),
    );
  });

  it('sono idempotenti', async () => {
    const { runMigrations } = await import('../../db/migrate.js');
    await expect(runMigrations(tdb.url)).resolves.toBeUndefined();
  });
});
