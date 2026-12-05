import { Inject, Injectable } from '@nestjs/common';
import { asc, eq } from 'drizzle-orm';
import { DRIZZLE, type Database } from '../../../shared/database/database.module.js';
import { apiKeys, teams } from '../../../shared/database/schema/index.js';
import type { ApiKeyRepository, TeamRepository } from '../application/index.js';
import { ApiKey, type Scope, Team } from '../domain/index.js';

@Injectable()
export class DrizzleTeamRepository implements TeamRepository {
  constructor(@Inject(DRIZZLE) private readonly db: Database) {}

  async findById(id: string): Promise<Team | null> {
    const [row] = await this.db.select().from(teams).where(eq(teams.id, id)).limit(1);
    return row ? Team.restore(row) : null;
  }

  async listByOrg(orgId: string): Promise<Team[]> {
    const rows = await this.db
      .select()
      .from(teams)
      .where(eq(teams.orgId, orgId))
      .orderBy(asc(teams.createdAt));
    return rows.map((row) => Team.restore(row));
  }

  async save(team: Team): Promise<void> {
    const s = team.toSnapshot();
    await this.db
      .insert(teams)
      .values(s)
      .onConflictDoUpdate({
        target: teams.id,
        set: { name: s.name, monthlyBudgetMicros: s.monthlyBudgetMicros },
      });
  }
}

const keyColumns = {
  key: apiKeys,
  orgId: teams.orgId,
};

type KeyRow = { key: typeof apiKeys.$inferSelect; orgId: string };

function toApiKey({ key, orgId }: KeyRow): ApiKey {
  return ApiKey.restore({ ...key, orgId, scopes: key.scopes as Scope[] });
}

@Injectable()
export class DrizzleApiKeyRepository implements ApiKeyRepository {
  constructor(@Inject(DRIZZLE) private readonly db: Database) {}

  private query() {
    return this.db.select(keyColumns).from(apiKeys).innerJoin(teams, eq(apiKeys.teamId, teams.id));
  }

  async findByHash(hash: Buffer): Promise<ApiKey | null> {
    const [row] = await this.query().where(eq(apiKeys.keyHash, hash)).limit(1);
    return row ? toApiKey(row) : null;
  }

  async findById(id: string): Promise<ApiKey | null> {
    const [row] = await this.query().where(eq(apiKeys.id, id)).limit(1);
    return row ? toApiKey(row) : null;
  }

  async listByTeam(teamId: string): Promise<ApiKey[]> {
    const rows = await this.query()
      .where(eq(apiKeys.teamId, teamId))
      .orderBy(asc(apiKeys.createdAt));
    return rows.map(toApiKey);
  }

  async save(key: ApiKey): Promise<void> {
    const { orgId: _orgId, ...row } = key.toSnapshot();
    await this.db
      .insert(apiKeys)
      .values(row)
      .onConflictDoUpdate({
        target: apiKeys.id,
        set: { expiresAt: row.expiresAt, revokedAt: row.revokedAt, lastUsedAt: row.lastUsedAt },
      });
  }
}
