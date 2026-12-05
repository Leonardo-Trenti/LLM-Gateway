import type { Deployment, ModelAlias } from '../domain/index.js';

export interface DeploymentRepository {
  findById(id: string): Promise<Deployment | null>;
  findByIds(ids: readonly string[]): Promise<Deployment[]>;
  list(): Promise<Deployment[]>;
  save(deployment: Deployment): Promise<void>;
}

export interface ModelAliasRepository {
  findById(id: string): Promise<ModelAlias | null>;
  findByOrgAndAlias(orgId: string, alias: string): Promise<ModelAlias | null>;
  listByOrg(orgId: string): Promise<ModelAlias[]>;
  save(alias: ModelAlias): Promise<void>;
}

/** Verifica l'esistenza di un provider senza dipendere dal modulo providers. */
export interface ProviderLookup {
  exists(providerId: string): Promise<boolean>;
}

export const DEPLOYMENT_REPOSITORY = Symbol('DeploymentRepository');
export const MODEL_ALIAS_REPOSITORY = Symbol('ModelAliasRepository');
export const PROVIDER_LOOKUP = Symbol('ProviderLookup');
