import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { AesGcmSecretCipher } from './aes-gcm-secret-cipher.js';

describe('AesGcmSecretCipher', () => {
  const cipher = new AesGcmSecretCipher(randomBytes(32));

  it('cifra e decifra', () => {
    expect(cipher.decrypt(cipher.encrypt('sk-segreto'))).toBe('sk-segreto');
  });

  it('usa un IV diverso a ogni cifratura', () => {
    expect(cipher.encrypt('x').equals(cipher.encrypt('x'))).toBe(false);
  });

  it('rileva un testo cifrato manomesso', () => {
    const payload = cipher.encrypt('sk-segreto');
    const last = payload.length - 1;
    payload.writeUInt8(payload.readUInt8(last) ^ 0xff, last);
    expect(() => cipher.decrypt(payload)).toThrow();
  });

  it('non decifra con una chiave diversa', () => {
    const other = new AesGcmSecretCipher(randomBytes(32));
    expect(() => other.decrypt(cipher.encrypt('x'))).toThrow();
  });

  it('rifiuta chiavi della lunghezza sbagliata', () => {
    expect(() => new AesGcmSecretCipher(randomBytes(16))).toThrow();
  });
});
