import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import { runMigrations } from '../../../db/migrate.js';
import type { Database } from '../../../src/shared/database/index.js';
import * as schema from '../../../src/shared/database/schema/index.js';

export interface TestDatabase {
  container: StartedPostgreSqlContainer;
  pool: pg.Pool;
  db: Database;
  url: string;
  /** Svuota tutte le tabelle tra un test e l'altro. */
  truncate(): Promise<void>;
  stop(): Promise<void>;
}

/** Avvia un Postgres vero (con pgvector) in un container e applica le migrazioni. */
export async function startTestDatabase(): Promise<TestDatabase> {
  const container = await new PostgreSqlContainer('pgvector/pgvector:pg17').start();
  const url = container.getConnectionUri();
  await runMigrations(url);
  const pool = new pg.Pool({ connectionString: url, max: 5 });
  return {
    container,
    pool,
    url,
    db: drizzle(pool, { schema }),
    truncate: async () => {
      const { rows } = await pool.query<{ tablename: string }>(
        `SELECT tablename FROM pg_tables WHERE schemaname = 'public'`,
      );
      if (rows.length === 0) return;
      await pool.query(
        `TRUNCATE ${rows.map((r) => `"${r.tablename}"`).join(', ')} RESTART IDENTITY CASCADE`,
      );
    },
    stop: async () => {
      await pool.end();
      await container.stop();
    },
  };
}
