import { type AppConfig, configSchema } from './config.schema.js';

export class ConfigValidationError extends Error {
  constructor(public readonly issues: string[]) {
    super(`Configurazione non valida:\n${issues.map((issue) => `  - ${issue}`).join('\n')}`);
    this.name = 'ConfigValidationError';
  }
}

/**
 * Valida l'ambiente e restituisce una configurazione tipizzata e immutabile.
 * Se qualcosa manca o non è valido lancia un errore che elenca tutti i problemi:
 * il processo non deve partire con una configurazione a metà.
 */
export function loadConfig(env: Record<string, string | undefined> = process.env): AppConfig {
  // Le stringhe vuote sono trattate come assenti, così `FOO=` nel .env equivale a non definirla.
  const cleaned = Object.fromEntries(Object.entries(env).filter(([, value]) => value !== ''));
  const result = configSchema.safeParse(cleaned);
  if (!result.success) {
    throw new ConfigValidationError(
      result.error.issues.map((issue) => {
        const path = issue.path.join('.') || '(root)';
        return `${path}: ${issue.message}`;
      }),
    );
  }
  return Object.freeze(result.data);
}
