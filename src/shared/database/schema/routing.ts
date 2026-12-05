import {
  bigint,
  boolean,
  index,
  integer,
  pgEnum,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';
import { bytea, organizations } from './access.js';

export const providerType = pgEnum('provider_type', [
  'openai_compatible',
  'anthropic',
  'ollama',
  'mock',
]);

export const providers = pgTable('providers', {
  id: uuid('id').primaryKey(),
  name: text('name').notNull().unique(),
  type: providerType('type').notNull(),
  baseUrl: text('base_url'),
  // AES-256-GCM (cifratura a busta): mai restituita dalle API, mai nei log.
  encryptedApiKey: bytea('encrypted_api_key'),
  enabled: boolean('enabled').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const modelDeployments = pgTable(
  'model_deployments',
  {
    id: uuid('id').primaryKey(),
    providerId: uuid('provider_id')
      .notNull()
      .references(() => providers.id),
    providerModel: text('provider_model').notNull(),
    inputPriceMicrosPerMtok: bigint('input_price_micros_per_mtok', { mode: 'bigint' }).notNull(),
    outputPriceMicrosPerMtok: bigint('output_price_micros_per_mtok', { mode: 'bigint' }).notNull(),
    contextWindow: integer('context_window').notNull(),
    enabled: boolean('enabled').notNull().default(true),
  },
  (t) => [index('model_deployments_provider_id_idx').on(t.providerId)],
);

export const modelAliases = pgTable(
  'model_aliases',
  {
    id: uuid('id').primaryKey(),
    orgId: uuid('org_id')
      .notNull()
      .references(() => organizations.id),
    alias: text('alias').notNull(),
  },
  (t) => [unique('model_aliases_org_alias_uq').on(t.orgId, t.alias)],
);

export const aliasRoutes = pgTable(
  'alias_routes',
  {
    aliasId: uuid('alias_id')
      .notNull()
      .references(() => modelAliases.id, { onDelete: 'cascade' }),
    deploymentId: uuid('deployment_id')
      .notNull()
      .references(() => modelDeployments.id),
    // Ordine di fallback: priorità più bassa = provato per primo.
    priority: smallint('priority').notNull(),
  },
  (t) => [primaryKey({ columns: [t.aliasId, t.deploymentId] })],
);
