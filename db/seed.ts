import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { uuidv7 } from 'uuidv7';
import { HmacApiKeySecrets } from '../src/modules/access/infrastructure/hmac-api-key-secrets.js';
import * as schema from '../src/shared/database/schema/index.js';

export const DEMO_ORG_NAME = 'Demo';

export interface SeedResult {
  orgId: string;
  adminKey: string;
  inferenceKey: string;
}

/**
 * Dati minimi per provare il gateway in locale: un'organizzazione, un team con una chiave
 * admin, un team applicativo con una chiave inference, il provider Mock e due alias.
 */
export async function seed(connectionString: string, pepper: string): Promise<SeedResult | null> {
  const pool = new pg.Pool({ connectionString, max: 1 });
  const db = drizzle(pool, { schema });
  const secrets = new HmacApiKeySecrets(pepper);
  try {
    const existing = await db
      .select()
      .from(schema.organizations)
      .where(eq(schema.organizations.name, DEMO_ORG_NAME))
      .limit(1);
    if (existing.length > 0) return null;

    return await db.transaction(async (tx) => {
      const orgId = uuidv7();
      await tx.insert(schema.organizations).values({ id: orgId, name: DEMO_ORG_NAME });

      const platformTeamId = uuidv7();
      const appTeamId = uuidv7();
      await tx.insert(schema.teams).values([
        { id: platformTeamId, orgId, name: 'Platform', monthlyBudgetMicros: null },
        { id: appTeamId, orgId, name: 'App demo', monthlyBudgetMicros: 10_000_000n },
      ]);

      const admin = secrets.generate();
      const inference = secrets.generate();
      await tx.insert(schema.apiKeys).values([
        {
          id: uuidv7(),
          teamId: platformTeamId,
          name: 'admin seed',
          keyPrefix: admin.prefix,
          keyHash: admin.hash,
          scopes: ['admin'],
        },
        {
          id: uuidv7(),
          teamId: appTeamId,
          name: 'app demo',
          keyPrefix: inference.prefix,
          keyHash: inference.hash,
          scopes: ['inference'],
          rpmLimit: 60,
          tpmLimit: 50_000,
        },
      ]);

      const mockProviderId = uuidv7();
      await tx
        .insert(schema.providers)
        .values({ id: mockProviderId, name: 'mock', type: 'mock', enabled: true });

      const echo = uuidv7();
      const slowEcho = uuidv7();
      const broken = uuidv7();
      await tx.insert(schema.modelDeployments).values([
        {
          id: echo,
          providerId: mockProviderId,
          providerModel: 'echo',
          inputPriceMicrosPerMtok: 150_000n,
          outputPriceMicrosPerMtok: 600_000n,
          contextWindow: 128_000,
        },
        {
          id: slowEcho,
          providerId: mockProviderId,
          providerModel: 'echo?latency_ms=300',
          inputPriceMicrosPerMtok: 2_500_000n,
          outputPriceMicrosPerMtok: 10_000_000n,
          contextWindow: 128_000,
        },
        {
          id: broken,
          providerId: mockProviderId,
          providerModel: 'echo?fail_status=503',
          inputPriceMicrosPerMtok: 0n,
          outputPriceMicrosPerMtok: 0n,
          contextWindow: 8_000,
        },
      ]);

      const smart = uuidv7();
      const fast = uuidv7();
      await tx.insert(schema.modelAliases).values([
        { id: smart, orgId, alias: 'smart' },
        { id: fast, orgId, alias: 'fast' },
      ]);
      await tx.insert(schema.aliasRoutes).values([
        // "smart": primario guasto, poi il secondario lento (utile per provare il fallback in M2).
        { aliasId: smart, deploymentId: broken, priority: 1 },
        { aliasId: smart, deploymentId: slowEcho, priority: 2 },
        { aliasId: fast, deploymentId: echo, priority: 1 },
      ]);

      return { orgId, adminKey: admin.plaintext, inferenceKey: inference.plaintext };
    });
  } finally {
    await pool.end();
  }
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const url = process.env.DATABASE_URL;
  const pepper = process.env.API_KEY_PEPPER;
  if (!url || !pepper) {
    console.error('DATABASE_URL e API_KEY_PEPPER sono obbligatorie');
    process.exit(1);
  }
  const result = await seed(url, pepper);
  if (!result) {
    console.log(`Seed già applicato (organizzazione "${DEMO_ORG_NAME}" esistente).`);
  } else {
    console.log('Seed applicato. Le chiavi sono mostrate una sola volta:');
    console.log(`  chiave admin     : ${result.adminKey}`);
    console.log(`  chiave inference : ${result.inferenceKey}`);
  }
}
