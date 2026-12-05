import { DomainError } from '../../../shared/kernel/index.js';

/**
 * Chiave assente, malformata, sconosciuta, revocata o scaduta.
 * Il messaggio è identico in tutti i casi: non si rivela se la chiave esiste (sezione 7.4).
 */
export class InvalidApiKeyError extends DomainError {
  readonly code = 'invalid_api_key';

  constructor(public readonly reason: 'missing' | 'malformed' | 'unknown' | 'revoked' | 'expired') {
    super('Chiave API non valida');
  }
}

export class InsufficientScopeError extends DomainError {
  readonly code = 'insufficient_scope';

  constructor(required: string) {
    super(`La chiave non ha lo scope richiesto: ${required}`, { required });
  }
}

export class AliasNotAllowedError extends DomainError {
  readonly code = 'alias_not_allowed';

  constructor(alias: string) {
    super(`La chiave non può usare il modello "${alias}"`, { alias });
  }
}
