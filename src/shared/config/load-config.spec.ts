import { describe, expect, it } from 'vitest';
import { ConfigValidationError, loadConfig } from './load-config.js';

const validEnv = {
  DATABASE_URL: 'postgres://u:p@localhost:5432/db',
  REDIS_URL: 'redis://localhost:6379',
  SQS_USAGE_QUEUE_URL: 'http://localhost:9324/000000000000/usage-events',
  API_KEY_PEPPER: 'x'.repeat(32),
  PROVIDER_SECRETS_KEY: Buffer.alloc(32, 1).toString('base64'),
};

describe('loadConfig', () => {
  it('applica i default e converte i tipi', () => {
    const config = loadConfig({ ...validEnv, PORT: '8080', LOG_PROMPTS: 'true' });

    expect(config.PORT).toBe(8080);
    expect(config.LOG_PROMPTS).toBe(true);
    expect(config.NODE_ENV).toBe('development');
    expect(config.LOG_LEVEL).toBe('info');
  });

  it('restituisce una configurazione immutabile', () => {
    const config = loadConfig(validEnv);
    expect(Object.isFrozen(config)).toBe(true);
  });

  it('elenca tutte le variabili mancanti in un unico errore', () => {
    const run = () => loadConfig({});

    expect(run).toThrow(ConfigValidationError);
    try {
      run();
    } catch (error) {
      const issues = (error as ConfigValidationError).issues.join('\n');
      expect(issues).toContain('DATABASE_URL');
      expect(issues).toContain('REDIS_URL');
      expect(issues).toContain('API_KEY_PEPPER');
    }
  });

  it('tratta le stringhe vuote come variabili assenti', () => {
    expect(() => loadConfig({ ...validEnv, DATABASE_URL: '' })).toThrow(/DATABASE_URL/);
  });

  it('rifiuta un pepper troppo corto', () => {
    expect(() => loadConfig({ ...validEnv, API_KEY_PEPPER: 'short' })).toThrow(/32 caratteri/);
  });

  it('rifiuta una chiave dei segreti della lunghezza sbagliata', () => {
    expect(() => loadConfig({ ...validEnv, PROVIDER_SECRETS_KEY: 'abc' })).toThrow(/32 byte/);
  });

  it('rifiuta un DATABASE_URL con protocollo errato', () => {
    expect(() => loadConfig({ ...validEnv, DATABASE_URL: 'mysql://localhost/db' })).toThrow(
      /DATABASE_URL/,
    );
  });
});
