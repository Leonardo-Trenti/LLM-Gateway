import type { ApiKey, Team } from '../../domain/index.js';

export interface TeamRepository {
  findById(id: string): Promise<Team | null>;
  listByOrg(orgId: string): Promise<Team[]>;
  save(team: Team): Promise<void>;
}

export interface ApiKeyRepository {
  /** Cerca per hash, anche se revocata o scaduta: la decisione spetta al dominio. */
  findByHash(hash: Buffer): Promise<ApiKey | null>;
  findById(id: string): Promise<ApiKey | null>;
  listByTeam(teamId: string): Promise<ApiKey[]>;
  save(key: ApiKey): Promise<void>;
}

/** Cache delle chiavi per hash, per non interrogare Postgres a ogni richiesta. */
export interface ApiKeyCache {
  get(hash: Buffer): Promise<ApiKey | null>;
  set(hash: Buffer, key: ApiKey): Promise<void>;
  invalidate(hash: Buffer): Promise<void>;
}

export interface GeneratedKey {
  plaintext: string;
  prefix: string;
  hash: Buffer;
}

/** Materiale crittografico delle chiavi virtuali (ADR 0007). */
export interface ApiKeySecrets {
  generate(): GeneratedKey;
  /** false se la stringa non ha il formato di una chiave del gateway. */
  isWellFormed(plaintext: string): boolean;
  hash(plaintext: string): Buffer;
}

export const TEAM_REPOSITORY = Symbol('TeamRepository');
export const API_KEY_REPOSITORY = Symbol('ApiKeyRepository');
export const API_KEY_CACHE = Symbol('ApiKeyCache');
export const API_KEY_SECRETS = Symbol('ApiKeySecrets');
