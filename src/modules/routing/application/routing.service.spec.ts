import { beforeEach, describe, expect, it } from 'vitest';
import { InMemoryAuditLogger, SequentialIds } from '../../../../test/fakes/kernel.js';
import { ConflictError, NotFoundError, ValidationError } from '../../../shared/kernel/index.js';
import {
  AllProvidersUnavailableError,
  Deployment,
  ModelAlias,
  ModelNotFoundError,
} from '../domain/index.js';
import type { DeploymentRepository, ModelAliasRepository } from './ports.js';
import { type DeploymentInput, RoutingService } from './routing.service.js';

class InMemoryDeployments implements DeploymentRepository {
  readonly items = new Map<string, Deployment>();
  findById(id: string) {
    const d = this.items.get(id);
    return Promise.resolve(d ? Deployment.restore(d.toSnapshot()) : null);
  }
  findByIds(ids: readonly string[]) {
    return Promise.resolve([...this.items.values()].filter((d) => ids.includes(d.id)));
  }
  list() {
    return Promise.resolve([...this.items.values()]);
  }
  save(d: Deployment) {
    this.items.set(d.id, Deployment.restore(d.toSnapshot()));
    return Promise.resolve();
  }
}

class InMemoryAliases implements ModelAliasRepository {
  readonly items = new Map<string, ModelAlias>();
  findById(id: string) {
    return Promise.resolve(this.items.get(id) ?? null);
  }
  findByOrgAndAlias(orgId: string, alias: string) {
    return Promise.resolve(
      [...this.items.values()].find((a) => a.orgId === orgId && a.alias === alias) ?? null,
    );
  }
  listByOrg(orgId: string) {
    return Promise.resolve([...this.items.values()].filter((a) => a.orgId === orgId));
  }
  save(a: ModelAlias) {
    this.items.set(a.id, ModelAlias.restore(a.toSnapshot()));
    return Promise.resolve();
  }
}

const input = (model: string): DeploymentInput => ({
  providerId: 'p1',
  providerModel: model,
  inputPriceMicrosPerMtok: 1n,
  outputPriceMicrosPerMtok: 2n,
  contextWindow: 8000,
  enabled: true,
});

describe('RoutingService', () => {
  const actor = { keyId: 'admin', orgId: 'org' };
  let deployments: InMemoryDeployments;
  let aliases: InMemoryAliases;
  let audit: InMemoryAuditLogger;
  let service: RoutingService;

  beforeEach(() => {
    deployments = new InMemoryDeployments();
    aliases = new InMemoryAliases();
    audit = new InMemoryAuditLogger();
    service = new RoutingService(
      deployments,
      aliases,
      { exists: (id) => Promise.resolve(id === 'p1') },
      audit,
      new SequentialIds(),
    );
  });

  it('crea un deployment solo per un provider esistente', async () => {
    await expect(service.createDeployment(actor, input('a'))).resolves.toMatchObject({
      providerModel: 'a',
    });
    await expect(
      service.createDeployment(actor, { ...input('b'), providerId: 'x' }),
    ).rejects.toThrow(ValidationError);
    expect(await service.listDeployments()).toHaveLength(1);
  });

  it('aggiorna un deployment', async () => {
    const d = await service.createDeployment(actor, input('a'));
    await expect(service.updateDeployment(actor, d.id, { enabled: false })).resolves.toMatchObject({
      enabled: false,
    });
    await expect(service.updateDeployment(actor, 'missing', {})).rejects.toThrow(NotFoundError);
  });

  it('risolve un alias nei deployment abilitati, in ordine di priorità', async () => {
    const a = await service.createDeployment(actor, input('a'));
    const b = await service.createDeployment(actor, input('b'));
    const c = await service.createDeployment(actor, { ...input('c'), enabled: false });
    await service.createAlias(actor, 'smart', [
      { deploymentId: b.id, priority: 2 },
      { deploymentId: c.id, priority: 0 },
      { deploymentId: a.id, priority: 1 },
    ]);

    const resolved = await service.resolve('org', 'smart');
    expect(resolved.map((d) => d.providerModel)).toEqual(['a', 'b']);
  });

  it('un alias sconosciuto o di un’altra organizzazione è model_not_found', async () => {
    const a = await service.createDeployment(actor, input('a'));
    await service.createAlias(actor, 'smart', [{ deploymentId: a.id, priority: 1 }]);
    await expect(service.resolve('altra-org', 'smart')).rejects.toThrow(ModelNotFoundError);
  });

  it('senza deployment abilitati restituisce AllProvidersUnavailable', async () => {
    const a = await service.createDeployment(actor, { ...input('a'), enabled: false });
    await service.createAlias(actor, 'smart', [{ deploymentId: a.id, priority: 1 }]);
    await expect(service.resolve('org', 'smart')).rejects.toThrow(AllProvidersUnavailableError);
  });

  it('rifiuta alias duplicati e rotte verso deployment inesistenti', async () => {
    const a = await service.createDeployment(actor, input('a'));
    await service.createAlias(actor, 'smart', [{ deploymentId: a.id, priority: 1 }]);
    await expect(
      service.createAlias(actor, 'smart', [{ deploymentId: a.id, priority: 1 }]),
    ).rejects.toThrow(ConflictError);
    await expect(
      service.createAlias(actor, 'fast', [{ deploymentId: 'x', priority: 1 }]),
    ).rejects.toThrow(ValidationError);
  });

  it("aggiorna le rotte solo per alias dell'organizzazione", async () => {
    const a = await service.createDeployment(actor, input('a'));
    const b = await service.createDeployment(actor, input('b'));
    const alias = await service.createAlias(actor, 'smart', [{ deploymentId: a.id, priority: 1 }]);
    const updated = await service.updateAliasRoutes(actor, alias.id, [
      { deploymentId: b.id, priority: 1 },
    ]);
    expect(updated.routes).toEqual([{ deploymentId: b.id, priority: 1 }]);
    await expect(
      service.updateAliasRoutes({ ...actor, orgId: 'altra' }, alias.id, [
        { deploymentId: b.id, priority: 1 },
      ]),
    ).rejects.toThrow(NotFoundError);
    expect(await service.listAliases('org')).toHaveLength(1);
    expect(audit.entries.map((e) => e.action)).toContain('alias.update');
  });
});
