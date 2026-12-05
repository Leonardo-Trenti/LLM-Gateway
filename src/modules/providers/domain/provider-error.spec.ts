import { describe, expect, it } from 'vitest';
import { ProviderError } from './provider-error.js';

describe('ProviderError', () => {
  it.each([
    [429, 'rate_limited', true],
    [500, 'server_error', true],
    [503, 'server_error', true],
    [400, 'bad_request', false],
    [401, 'auth', false],
    [403, 'auth', false],
    [422, 'bad_request', false],
  ])('status %i → %s (ritentabile: %s)', (status, kind, retryable) => {
    const error = ProviderError.fromStatus(status, 'x');
    expect(error.kind).toBe(kind);
    expect(error.retryable).toBe(retryable);
    expect(error.upstreamStatus).toBe(status);
  });

  it('timeout e rete sono ritentabili', () => {
    expect(new ProviderError('timeout', 'x').retryable).toBe(true);
    expect(new ProviderError('network', 'x').retryable).toBe(true);
  });

  it('il timeout ha un codice dedicato (504)', () => {
    expect(new ProviderError('timeout', 'x').code).toBe('provider_timeout');
    expect(new ProviderError('server_error', 'x').code).toBe('provider_error');
  });
});
