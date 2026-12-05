import type { LlmProvider } from '../../providers/application/index.js';

/** Un deployment candidato per servire la richiesta, già in ordine di priorità. */
export interface RouteCandidate {
  deploymentId: string;
  providerId: string;
  providerModel: string;
}

export interface Router {
  resolve(orgId: string, alias: string): Promise<RouteCandidate[]>;
  listAliases(orgId: string): Promise<string[]>;
}

export interface ProviderResolver {
  resolve(providerId: string): Promise<LlmProvider | null>;
}

export const ROUTER = Symbol('Router');
export const PROVIDER_RESOLVER = Symbol('ProviderResolver');
