/**
 * Base degli errori di dominio. Non conosce HTTP: la traduzione in risposte
 * avviene in un unico exception filter nel livello interface.
 */
export abstract class DomainError extends Error {
  abstract readonly code: string;

  protected constructor(
    message: string,
    public readonly details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = new.target.name;
  }
}

export interface FieldIssue {
  path: string;
  message: string;
}

/** Input non valido (schema o regola di dominio). */
export class ValidationError extends DomainError {
  readonly code = 'validation_error';

  constructor(
    message: string,
    public readonly issues: FieldIssue[] = [],
  ) {
    super(message, { issues });
  }
}

/** Risorsa inesistente o non visibile al chiamante. */
export class NotFoundError extends DomainError {
  readonly code = 'not_found';

  constructor(resource: string, id: string) {
    super(`${resource} non trovato`, { resource, id });
  }
}

/** Conflitto con lo stato attuale (es. nome già usato). */
export class ConflictError extends DomainError {
  readonly code = 'conflict';

  constructor(message: string, details?: Record<string, unknown>) {
    super(message, details);
  }
}
