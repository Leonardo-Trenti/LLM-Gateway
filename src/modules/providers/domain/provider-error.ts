import { DomainError } from '../../../shared/kernel/index.js';

export type ProviderErrorKind =
  'timeout' | 'rate_limited' | 'server_error' | 'network' | 'bad_request' | 'auth' | 'unknown';

const RETRYABLE: ReadonlySet<ProviderErrorKind> = new Set([
  'timeout',
  'rate_limited',
  'server_error',
  'network',
]);

/**
 * Errore restituito da un provider. La classificazione decide se ritentare o passare
 * al deployment successivo (sezione 5.4): 429, 5xx, timeout e rete sono ritentabili;
 * 400, 401, 403, 422 no, perché ritentare una richiesta malformata è solo uno spreco.
 */
export class ProviderError extends DomainError {
  readonly code: string;

  constructor(
    public readonly kind: ProviderErrorKind,
    message: string,
    public readonly upstreamStatus?: number,
  ) {
    super(message, upstreamStatus ? { upstream_status: upstreamStatus } : undefined);
    this.code = kind === 'timeout' ? 'provider_timeout' : 'provider_error';
  }

  get retryable(): boolean {
    return RETRYABLE.has(this.kind);
  }

  static fromStatus(status: number, message: string): ProviderError {
    if (status === 429) return new ProviderError('rate_limited', message, status);
    if (status >= 500) return new ProviderError('server_error', message, status);
    if (status === 401 || status === 403) return new ProviderError('auth', message, status);
    if (status >= 400) return new ProviderError('bad_request', message, status);
    return new ProviderError('unknown', message, status);
  }
}
