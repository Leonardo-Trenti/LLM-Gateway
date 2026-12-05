import type { ApiKey } from './api-key.js';
import type { Scope } from './scope.js';

/** Chi sta chiamando: ricavato dalla chiave autenticata, passato agli use case. */
export interface Principal {
  keyId: string;
  teamId: string;
  orgId: string;
  scopes: readonly Scope[];
  key: ApiKey;
}
