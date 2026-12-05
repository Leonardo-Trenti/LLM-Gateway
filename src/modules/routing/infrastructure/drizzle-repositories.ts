import { Inject, Injectable } from '@nestjs/common';
import { and, asc, eq, inArray } from 'drizzle-orm';
import { DRIZZLE, type Database } from '../../../shared/database/database.module.js';
import {
  aliasRoutes,
  modelAliases,
  modelDeployments,
  providers,
} from '../../../shared/database/schema/index.js';
import type {
  DeploymentRepository,
  ModelAliasRepository,
  ProviderLookup,
} from '../application/index.js';
import { Deployment, ModelAlias } from '../domain/index.js';

@Injectable()
export class DrizzleDeploymentRepository implements DeploymentRepository {
  constructor(@Inject(DRIZZLE) private readonly db: Database) {}

  async findById(id: string): Promise<Deployment | null> {
    const [row] = await this.db
      .select()
      .from(modelDeployments)
      .where(eq(modelDeployments.id, id))
      .limit(1);
    return row ? Deployment.restore(row) : null;
  }

  async findByIds(ids: readonly string[]): Promise<Deployment[]> {
    if (ids.length === 0) return [];
    const rows = await this.db
      .select()
      .from(modelDeployments)
      .where(inArray(modelDeployments.id, [...ids]));
    return rows.map((row) => Deployment.restore(row));
  }

  async list(): Promise<Deployment[]> {
    const rows = await this.db.select().from(modelDeployments).orderBy(asc(modelDeployments.id));
    return rows.map((row) => Deployment.restore(row));
  }

  async save(deployment: Deployment): Promise<void> {
    const s = deployment.toSnapshot();
    const { id: _id, providerId: _p, ...changes } = s;
    await this.db
      .insert(modelDeployments)
      .values(s)
      .onConflictDoUpdate({ target: modelDeployments.id, set: changes });
  }
}

@Injectable()
export class DrizzleModelAliasRepository implements ModelAliasRepository {
  constructor(@Inject(DRIZZLE) private readonly db: Database) {}

  async findById(id: string): Promise<ModelAlias | null> {
    return this.findOne(eq(modelAliases.id, id));
  }

  async findByOrgAndAlias(orgId: string, alias: string): Promise<ModelAlias | null> {
    return this.findOne(and(eq(modelAliases.orgId, orgId), eq(modelAliases.alias, alias)));
  }

  async listByOrg(orgId: string): Promise<ModelAlias[]> {
    const rows = await this.db
      .select()
      .from(modelAliases)
      .where(eq(modelAliases.orgId, orgId))
      .orderBy(asc(modelAliases.alias));
    return this.hydrate(rows);
  }

  /** Alias e rotte in un'unica transazione: le rotte sono sostituite in blocco. */
  async save(alias: ModelAlias): Promise<void> {
    const s = alias.toSnapshot();
    await this.db.transaction(async (tx) => {
      await tx
        .insert(modelAliases)
        .values({ id: s.id, orgId: s.orgId, alias: s.alias })
        .onConflictDoUpdate({ target: modelAliases.id, set: { alias: s.alias } });
      await tx.delete(aliasRoutes).where(eq(aliasRoutes.aliasId, s.id));
      await tx.insert(aliasRoutes).values(s.routes.map((r) => ({ aliasId: s.id, ...r })));
    });
  }

  private async findOne(where: ReturnType<typeof eq> | undefined): Promise<ModelAlias | null> {
    const rows = await this.db.select().from(modelAliases).where(where).limit(1);
    const [alias] = await this.hydrate(rows);
    return alias ?? null;
  }

  private async hydrate(rows: (typeof modelAliases.$inferSelect)[]): Promise<ModelAlias[]> {
    if (rows.length === 0) return [];
    const routes = await this.db
      .select()
      .from(aliasRoutes)
      .where(
        inArray(
          aliasRoutes.aliasId,
          rows.map((r) => r.id),
        ),
      );
    return rows.map((row) =>
      ModelAlias.restore({
        ...row,
        routes: routes
          .filter((r) => r.aliasId === row.id)
          .map((r) => ({ deploymentId: r.deploymentId, priority: r.priority })),
      }),
    );
  }
}

@Injectable()
export class DrizzleProviderLookup implements ProviderLookup {
  constructor(@Inject(DRIZZLE) private readonly db: Database) {}

  async exists(providerId: string): Promise<boolean> {
    const rows = await this.db
      .select({ id: providers.id })
      .from(providers)
      .where(eq(providers.id, providerId))
      .limit(1);
    return rows.length > 0;
  }
}
