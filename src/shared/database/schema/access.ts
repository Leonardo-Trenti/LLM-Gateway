import { sql } from 'drizzle-orm';
import {
  bigint,
  check,
  customType,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

/** bytea mappato su Buffer (hash delle chiavi, segreti cifrati). */
export const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType: () => 'bytea',
});

const createdAt = () => timestamp('created_at', { withTimezone: true }).notNull().defaultNow();

export const organizations = pgTable('organizations', {
  id: uuid('id').primaryKey(),
  name: text('name').notNull(),
  createdAt: createdAt(),
});

export const teams = pgTable(
  'teams',
  {
    id: uuid('id').primaryKey(),
    orgId: uuid('org_id')
      .notNull()
      .references(() => organizations.id),
    name: text('name').notNull(),
    // Importi in micro-dollari come bigint (ADR 0004): mai float per le valute.
    monthlyBudgetMicros: bigint('monthly_budget_micros', { mode: 'bigint' }),
    createdAt: createdAt(),
  },
  (t) => [index('teams_org_id_idx').on(t.orgId)],
);

export const apiKeys = pgTable(
  'api_keys',
  {
    id: uuid('id').primaryKey(),
    teamId: uuid('team_id')
      .notNull()
      .references(() => teams.id),
    name: text('name').notNull(),
    keyPrefix: varchar('key_prefix', { length: 16 }).notNull(),
    // HMAC-SHA-256 con pepper (ADR 0007): la chiave in chiaro non è mai salvata.
    keyHash: bytea('key_hash').notNull().unique(),
    scopes: text('scopes').array().notNull(),
    rpmLimit: integer('rpm_limit'),
    tpmLimit: integer('tpm_limit'),
    monthlyBudgetMicros: bigint('monthly_budget_micros', { mode: 'bigint' }),
    // NULL = tutti gli alias dell'organizzazione.
    allowedAliases: text('allowed_aliases').array(),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    lastUsedAt: timestamp('last_used_at', { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [
    index('api_keys_team_id_idx').on(t.teamId),
    check('api_keys_scopes_not_empty', sql`cardinality(${t.scopes}) > 0`),
  ],
);
