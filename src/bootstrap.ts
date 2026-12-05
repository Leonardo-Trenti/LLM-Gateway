import { type AppConfig, ConfigValidationError, loadConfig } from './shared/config/index.js';

/**
 * Carica la configurazione o termina il processo con un messaggio chiaro (fail-fast).
 * Si usa console.error perché il logger dipende dalla configurazione stessa.
 */
export function loadConfigOrExit(): AppConfig {
  try {
    return loadConfig();
  } catch (error) {
    if (error instanceof ConfigValidationError) {
      console.error(error.message);
      process.exit(1);
    }
    throw error;
  }
}
