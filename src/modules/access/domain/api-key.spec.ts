import { describe, expect, it } from 'vitest';
import { ValidationError } from '../../../shared/kernel/index.js';
import { ApiKey, type ApiKeyProps } from './api-key.js';
import { AliasNotAllowedError, InsufficientScopeError, InvalidApiKeyError } from './errors.js';

const now = new Date('2026-01-15T10:00:00Z');
const later = (ms: number) => new Date(now.getTime() + ms);

const baseProps = (overrides: Partial<ApiKeyProps> = {}) => ({
  id: 'k1',
  teamId: 't1',
  orgId: 'o1',
  name: 'app',
  keyPrefix: 'gw_live_abcd',
  keyHash: Buffer.from('hash'),
  scopes: ['inference' as const],
  rpmLimit: null,
  tpmLimit: null,
  monthlyBudgetMicros: null,
  allowedAliases: null,
  expiresAt: null,
  createdAt: now,
  ...overrides,
});

describe('ApiKey', () => {
  it('rifiuta una chiave senza scope', () => {
    expect(() => ApiKey.create(baseProps({ scopes: [] }))).toThrow(ValidationError);
  });

  it('rifiuta una scadenza nel passato', () => {
    expect(() => ApiKey.create(baseProps({ expiresAt: later(-1) }))).toThrow(ValidationError);
  });

  it('elimina gli scope duplicati', () => {
    const key = ApiKey.create(baseProps({ scopes: ['admin', 'admin'] }));
    expect(key.scopes).toEqual(['admin']);
  });

  it('è utilizzabile finché non scade', () => {
    const key = ApiKey.create(baseProps({ expiresAt: later(1000) }));
    expect(key.isUsable(now)).toBe(true);
    expect(key.isUsable(later(1000))).toBe(false);
    expect(() => key.assertUsable(later(1000))).toThrow(new InvalidApiKeyError('expired'));
  });

  it('non è utilizzabile dopo la revoca', () => {
    const key = ApiKey.create(baseProps());
    key.revoke(now);
    expect(() => key.assertUsable(now)).toThrow(InvalidApiKeyError);
    expect(
      (() => {
        try {
          key.assertUsable(now);
        } catch (e) {
          return (e as InvalidApiKeyError).reason;
        }
      })(),
    ).toBe('revoked');
  });

  it('la revoca è idempotente', () => {
    const key = ApiKey.create(baseProps());
    key.revoke(now);
    key.revoke(later(5000));
    expect(key.revokedAt).toEqual(now);
  });

  it('expireAt non allunga una scadenza già più vicina', () => {
    const key = ApiKey.create(baseProps({ expiresAt: later(1000) }));
    key.expireAt(later(5000));
    expect(key.expiresAt).toEqual(later(1000));
    key.expireAt(later(500));
    expect(key.expiresAt).toEqual(later(500));
  });

  it('controlla gli scope', () => {
    const key = ApiKey.create(baseProps());
    expect(() => key.assertScope('inference')).not.toThrow();
    expect(() => key.assertScope('admin')).toThrow(InsufficientScopeError);
  });

  it('allowedAliases null consente tutti gli alias', () => {
    const key = ApiKey.create(baseProps());
    expect(key.canUseAlias('smart')).toBe(true);
  });

  it('limita gli alias consentiti', () => {
    const key = ApiKey.create(baseProps({ allowedAliases: ['fast'] }));
    expect(() => key.assertCanUseAlias('fast')).not.toThrow();
    expect(() => key.assertCanUseAlias('smart')).toThrow(AliasNotAllowedError);
  });

  it('lo snapshot è una copia', () => {
    const key = ApiKey.create(baseProps());
    key.toSnapshot().scopes.push('admin');
    expect(key.scopes).toEqual(['inference']);
  });
});
