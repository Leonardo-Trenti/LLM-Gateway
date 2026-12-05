import { describe, expect, it } from 'vitest';
import { HmacApiKeySecrets } from './hmac-api-key-secrets.js';

const pepper = 'p'.repeat(32);

describe('HmacApiKeySecrets', () => {
  const secrets = new HmacApiKeySecrets(pepper);

  it('genera chiavi ben formate con prefisso visibile', () => {
    const key = secrets.generate();
    expect(key.plaintext).toMatch(/^gw_live_[A-Za-z0-9_-]{43}$/);
    expect(key.prefix).toBe(key.plaintext.slice(0, 12));
    expect(secrets.isWellFormed(key.plaintext)).toBe(true);
  });

  it('genera chiavi sempre diverse', () => {
    expect(secrets.generate().plaintext).not.toBe(secrets.generate().plaintext);
  });

  it("l'hash è deterministico e dipende dal pepper", () => {
    const { plaintext, hash } = secrets.generate();
    expect(secrets.hash(plaintext).equals(hash)).toBe(true);
    expect(new HmacApiKeySecrets('q'.repeat(32)).hash(plaintext).equals(hash)).toBe(false);
  });

  it('riconosce i formati non validi', () => {
    expect(secrets.isWellFormed('sk-abc')).toBe(false);
    expect(secrets.isWellFormed('gw_live_short')).toBe(false);
  });

  it('rifiuta un pepper troppo corto', () => {
    expect(() => new HmacApiKeySecrets('short')).toThrow();
  });
});
