import { createHmac, randomBytes } from 'node:crypto';
import type { ApiKeySecrets, GeneratedKey } from '../application/index.js';

export const API_KEY_PREFIX = 'gw_live_';
const RANDOM_BYTES = 32;
// 32 byte in base64url senza padding = 43 caratteri.
const WELL_FORMED = /^gw_live_[A-Za-z0-9_-]{43}$/;
/** Caratteri mostrati nell'admin per riconoscere una chiave: "gw_live_a1b2". */
const DISPLAY_PREFIX_LENGTH = API_KEY_PREFIX.length + 4;

/**
 * Chiavi virtuali: 256 bit casuali, salvate come HMAC-SHA-256 con un pepper (ADR 0007).
 * Un hash veloce è sufficiente perché la chiave non è indovinabile, e la verifica
 * avviene a ogni richiesta senza costo di latenza.
 */
export class HmacApiKeySecrets implements ApiKeySecrets {
  constructor(private readonly pepper: string) {
    if (pepper.length < 32) throw new Error('Il pepper deve avere almeno 32 caratteri');
  }

  generate(): GeneratedKey {
    const plaintext = API_KEY_PREFIX + randomBytes(RANDOM_BYTES).toString('base64url');
    return {
      plaintext,
      prefix: plaintext.slice(0, DISPLAY_PREFIX_LENGTH),
      hash: this.hash(plaintext),
    };
  }

  isWellFormed(plaintext: string): boolean {
    return WELL_FORMED.test(plaintext);
  }

  hash(plaintext: string): Buffer {
    return createHmac('sha256', this.pepper).update(plaintext, 'utf8').digest();
  }
}
