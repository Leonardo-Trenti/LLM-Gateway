import { DomainError } from '../../../shared/kernel/index.js';

/** L'alias richiesto non esiste nell'organizzazione della chiave. */
export class ModelNotFoundError extends DomainError {
  readonly code = 'model_not_found';

  constructor(alias: string) {
    super(`Il modello "${alias}" non esiste`, { alias });
  }
}

/** Nessun deployment utilizzabile per l'alias (tutti disabilitati o falliti). */
export class AllProvidersUnavailableError extends DomainError {
  readonly code = 'all_providers_unavailable';

  constructor(
    alias: string,
    public readonly attempts: number,
  ) {
    super(`Nessun provider disponibile per "${alias}"`, { alias, attempts });
  }
}
