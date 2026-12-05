import {
  type AuditLogger,
  type Clock,
  type IdGenerator,
  NotFoundError,
} from '../../../../shared/kernel/index.js';
import { ApiKey, type ApiKeyProps, type Principal, type Scope } from '../../domain/index.js';
import type {
  ApiKeyCache,
  ApiKeyRepository,
  ApiKeySecrets,
  TeamRepository,
} from '../ports/index.js';

export interface CreateApiKeyInput {
  name: string;
  scopes: Scope[];
  rpmLimit: number | null;
  tpmLimit: number | null;
  monthlyBudgetMicros: bigint | null;
  allowedAliases: string[] | null;
  expiresAt: Date | null;
}

/** Vista pubblica di una chiave: mai l'hash, mai la chiave in chiaro. */
export type ApiKeyView = Omit<ApiKeyProps, 'keyHash'>;

export interface IssuedApiKey {
  key: ApiKeyView;
  /** Mostrata una sola volta, alla creazione (RF-03). */
  plaintext: string;
}

export const DEFAULT_ROTATION_GRACE_SECONDS = 24 * 60 * 60;

export function toApiKeyView(key: ApiKey): ApiKeyView {
  const { keyHash: _ignored, ...view } = key.toSnapshot();
  return view;
}

export class ApiKeyService {
  constructor(
    private readonly keys: ApiKeyRepository,
    private readonly teams: TeamRepository,
    private readonly cache: ApiKeyCache,
    private readonly secrets: ApiKeySecrets,
    private readonly audit: AuditLogger,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  async create(actor: Principal, teamId: string, input: CreateApiKeyInput): Promise<IssuedApiKey> {
    const team = await this.teams.findById(teamId);
    if (!team || team.orgId !== actor.orgId) throw new NotFoundError('Team', teamId);

    const issued = this.issue(team.id, team.orgId, input);
    await this.keys.save(issued.entity);
    await this.audit.record({
      actorKeyId: actor.keyId,
      action: 'api_key.create',
      targetType: 'api_key',
      targetId: issued.entity.id,
      metadata: { teamId, name: input.name, scopes: input.scopes },
    });
    return { key: toApiKeyView(issued.entity), plaintext: issued.plaintext };
  }

  async list(actor: Principal, teamId: string): Promise<ApiKeyView[]> {
    const team = await this.teams.findById(teamId);
    if (!team || team.orgId !== actor.orgId) throw new NotFoundError('Team', teamId);
    const keys = await this.keys.listByTeam(teamId);
    return keys.map(toApiKeyView);
  }

  /** Revoca immediata: invalida anche la cache, così l'effetto è istantaneo su tutte le istanze. */
  async revoke(actor: Principal, keyId: string): Promise<ApiKeyView> {
    const key = await this.getOwned(actor, keyId);
    key.revoke(this.clock.now());
    await this.keys.save(key);
    await this.cache.invalidate(key.toSnapshot().keyHash);
    await this.audit.record({
      actorKeyId: actor.keyId,
      action: 'api_key.revoke',
      targetType: 'api_key',
      targetId: key.id,
    });
    return toApiKeyView(key);
  }

  /**
   * Rotazione: emette una nuova chiave con le stesse impostazioni e programma la scadenza
   * della vecchia dopo un periodo di grazia, per dare tempo ai client di aggiornarsi.
   */
  async rotate(
    actor: Principal,
    keyId: string,
    graceSeconds = DEFAULT_ROTATION_GRACE_SECONDS,
  ): Promise<IssuedApiKey & { previous: ApiKeyView }> {
    const old = await this.getOwned(actor, keyId);
    const now = this.clock.now();
    old.assertUsable(now);

    const snapshot = old.toSnapshot();
    const issued = this.issue(snapshot.teamId, snapshot.orgId, {
      name: snapshot.name,
      scopes: snapshot.scopes,
      rpmLimit: snapshot.rpmLimit,
      tpmLimit: snapshot.tpmLimit,
      monthlyBudgetMicros: snapshot.monthlyBudgetMicros,
      allowedAliases: snapshot.allowedAliases,
      expiresAt: snapshot.expiresAt,
    });
    old.expireAt(new Date(now.getTime() + graceSeconds * 1000));

    await this.keys.save(issued.entity);
    await this.keys.save(old);
    await this.cache.invalidate(snapshot.keyHash);
    await this.audit.record({
      actorKeyId: actor.keyId,
      action: 'api_key.rotate',
      targetType: 'api_key',
      targetId: old.id,
      metadata: { newKeyId: issued.entity.id, graceSeconds },
    });
    return {
      key: toApiKeyView(issued.entity),
      plaintext: issued.plaintext,
      previous: toApiKeyView(old),
    };
  }

  private issue(
    teamId: string,
    orgId: string,
    input: CreateApiKeyInput,
  ): { entity: ApiKey; plaintext: string } {
    const generated = this.secrets.generate();
    const entity = ApiKey.create({
      id: this.ids.next(),
      teamId,
      orgId,
      name: input.name,
      keyPrefix: generated.prefix,
      keyHash: generated.hash,
      scopes: input.scopes,
      rpmLimit: input.rpmLimit,
      tpmLimit: input.tpmLimit,
      monthlyBudgetMicros: input.monthlyBudgetMicros,
      allowedAliases: input.allowedAliases,
      expiresAt: input.expiresAt,
      createdAt: this.clock.now(),
    });
    return { entity, plaintext: generated.plaintext };
  }

  private async getOwned(actor: Principal, keyId: string): Promise<ApiKey> {
    const key = await this.keys.findById(keyId);
    if (!key || key.orgId !== actor.orgId) throw new NotFoundError('Chiave API', keyId);
    return key;
  }
}
