import { ValidationError } from '../../../shared/kernel/index.js';
import { AliasNotAllowedError, InsufficientScopeError, InvalidApiKeyError } from './errors.js';
import type { Scope } from './scope.js';

export interface ApiKeyProps {
  id: string;
  teamId: string;
  /** Organizzazione del team: serve a risolvere gli alias e a isolare la cache. */
  orgId: string;
  name: string;
  keyPrefix: string;
  keyHash: Buffer;
  scopes: Scope[];
  rpmLimit: number | null;
  tpmLimit: number | null;
  monthlyBudgetMicros: bigint | null;
  allowedAliases: string[] | null;
  expiresAt: Date | null;
  revokedAt: Date | null;
  lastUsedAt: Date | null;
  createdAt: Date;
}

/** Chiave virtuale emessa dal gateway per un team. Non contiene mai la chiave in chiaro. */
export class ApiKey {
  private constructor(private props: ApiKeyProps) {}

  static create(props: Omit<ApiKeyProps, 'revokedAt' | 'lastUsedAt'>): ApiKey {
    if (props.scopes.length === 0) {
      throw new ValidationError('Una chiave deve avere almeno uno scope', [
        { path: 'scopes', message: 'almeno uno scope' },
      ]);
    }
    if (props.expiresAt && props.expiresAt <= props.createdAt) {
      throw new ValidationError('La scadenza deve essere nel futuro', [
        { path: 'expires_at', message: 'deve essere nel futuro' },
      ]);
    }
    return new ApiKey({
      ...props,
      scopes: [...new Set(props.scopes)],
      revokedAt: null,
      lastUsedAt: null,
    });
  }

  static restore(props: ApiKeyProps): ApiKey {
    return new ApiKey({ ...props });
  }

  get id(): string {
    return this.props.id;
  }
  get teamId(): string {
    return this.props.teamId;
  }
  get orgId(): string {
    return this.props.orgId;
  }
  get scopes(): readonly Scope[] {
    return this.props.scopes;
  }
  get expiresAt(): Date | null {
    return this.props.expiresAt;
  }
  get revokedAt(): Date | null {
    return this.props.revokedAt;
  }

  /** Lancia InvalidApiKeyError se la chiave non è utilizzabile in questo istante. */
  assertUsable(now: Date): void {
    if (this.props.revokedAt && this.props.revokedAt <= now) {
      throw new InvalidApiKeyError('revoked');
    }
    if (this.props.expiresAt && this.props.expiresAt <= now) {
      throw new InvalidApiKeyError('expired');
    }
  }

  isUsable(now: Date): boolean {
    try {
      this.assertUsable(now);
      return true;
    } catch {
      return false;
    }
  }

  assertScope(scope: Scope): void {
    if (!this.props.scopes.includes(scope)) {
      throw new InsufficientScopeError(scope);
    }
  }

  assertCanUseAlias(alias: string): void {
    if (!this.canUseAlias(alias)) {
      throw new AliasNotAllowedError(alias);
    }
  }

  canUseAlias(alias: string): boolean {
    return this.props.allowedAliases === null || this.props.allowedAliases.includes(alias);
  }

  /** Revoca immediata. Idempotente: una seconda revoca non sposta la data. */
  revoke(now: Date): void {
    this.props.revokedAt ??= now;
  }

  /** Programma la scadenza (rotazione): non allunga mai una scadenza già più vicina. */
  expireAt(at: Date): void {
    if (!this.props.expiresAt || at < this.props.expiresAt) {
      this.props.expiresAt = at;
    }
  }

  toSnapshot(): ApiKeyProps {
    return { ...this.props, scopes: [...this.props.scopes] };
  }
}
