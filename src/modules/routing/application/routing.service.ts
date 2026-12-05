import {
  type AuditLogger,
  ConflictError,
  type IdGenerator,
  NotFoundError,
  ValidationError,
} from '../../../shared/kernel/index.js';
import {
  type AliasRoute,
  AllProvidersUnavailableError,
  Deployment,
  type DeploymentProps,
  ModelAlias,
  type ModelAliasProps,
  ModelNotFoundError,
} from '../domain/index.js';
import type { DeploymentRepository, ModelAliasRepository, ProviderLookup } from './ports.js';

export type DeploymentInput = Omit<DeploymentProps, 'id'>;

export interface Actor {
  keyId: string;
  orgId: string;
}

/** Configurazione di deployment e alias (admin plane) e risoluzione delle rotte (data plane). */
export class RoutingService {
  constructor(
    private readonly deployments: DeploymentRepository,
    private readonly aliases: ModelAliasRepository,
    private readonly providers: ProviderLookup,
    private readonly audit: AuditLogger,
    private readonly ids: IdGenerator,
  ) {}

  async createDeployment(actor: Actor, input: DeploymentInput): Promise<DeploymentProps> {
    if (!(await this.providers.exists(input.providerId))) {
      throw new ValidationError('Provider inesistente', [
        { path: 'provider_id', message: 'non trovato' },
      ]);
    }
    const deployment = Deployment.create({ id: this.ids.next(), ...input });
    await this.deployments.save(deployment);
    await this.record(actor, 'deployment.create', 'deployment', deployment.id, {
      providerId: input.providerId,
      providerModel: input.providerModel,
    });
    return deployment.toSnapshot();
  }

  async listDeployments(): Promise<DeploymentProps[]> {
    return (await this.deployments.list()).map((d) => d.toSnapshot());
  }

  async updateDeployment(
    actor: Actor,
    id: string,
    changes: Partial<Omit<DeploymentInput, 'providerId'>>,
  ): Promise<DeploymentProps> {
    const deployment = await this.deployments.findById(id);
    if (!deployment) throw new NotFoundError('Deployment', id);
    deployment.update(changes);
    await this.deployments.save(deployment);
    await this.record(actor, 'deployment.update', 'deployment', id, {
      fields: Object.keys(changes),
    });
    return deployment.toSnapshot();
  }

  async createAlias(actor: Actor, alias: string, routes: AliasRoute[]): Promise<ModelAliasProps> {
    if (await this.aliases.findByOrgAndAlias(actor.orgId, alias)) {
      throw new ConflictError(`L'alias "${alias}" esiste già`, { alias });
    }
    await this.assertDeploymentsExist(routes);
    const entity = ModelAlias.create({ id: this.ids.next(), orgId: actor.orgId, alias, routes });
    await this.aliases.save(entity);
    await this.record(actor, 'alias.create', 'model_alias', entity.id, { alias, routes });
    return entity.toSnapshot();
  }

  async listAliases(orgId: string): Promise<ModelAliasProps[]> {
    return (await this.aliases.listByOrg(orgId)).map((a) => a.toSnapshot());
  }

  async updateAliasRoutes(
    actor: Actor,
    id: string,
    routes: AliasRoute[],
  ): Promise<ModelAliasProps> {
    const entity = await this.aliases.findById(id);
    if (!entity || entity.orgId !== actor.orgId) throw new NotFoundError('Alias', id);
    await this.assertDeploymentsExist(routes);
    entity.setRoutes(routes);
    await this.aliases.save(entity);
    await this.record(actor, 'alias.update', 'model_alias', id, { routes });
    return entity.toSnapshot();
  }

  /**
   * Passo 6 della pipeline: alias → deployment abilitati in ordine di priorità.
   * Il chiamante prova il primo e, da M2, passa ai successivi in caso di errore ritentabile.
   */
  async resolve(orgId: string, alias: string): Promise<Deployment[]> {
    const entity = await this.aliases.findByOrgAndAlias(orgId, alias);
    if (!entity) throw new ModelNotFoundError(alias);
    const ordered = entity.routes.map((r) => r.deploymentId);
    const found = new Map((await this.deployments.findByIds(ordered)).map((d) => [d.id, d]));
    const candidates = ordered
      .map((id) => found.get(id))
      .filter((d): d is Deployment => d !== undefined && d.enabled);
    if (candidates.length === 0) throw new AllProvidersUnavailableError(alias, 0);
    return candidates;
  }

  private async assertDeploymentsExist(routes: AliasRoute[]): Promise<void> {
    const ids = routes.map((r) => r.deploymentId);
    const found = new Set((await this.deployments.findByIds(ids)).map((d) => d.id));
    const missing = ids.filter((id) => !found.has(id));
    if (missing.length > 0) {
      throw new ValidationError('Deployment inesistenti nelle rotte', [
        { path: 'routes', message: `non trovati: ${missing.join(', ')}` },
      ]);
    }
  }

  private record(
    actor: Actor,
    action: string,
    targetType: string,
    targetId: string,
    metadata: Record<string, unknown>,
  ) {
    return this.audit.record({ actorKeyId: actor.keyId, action, targetType, targetId, metadata });
  }
}
