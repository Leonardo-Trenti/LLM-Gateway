import { beforeEach, describe, expect, it } from 'vitest';
import {
  FakeApiKeySecrets,
  InMemoryApiKeyCache,
  InMemoryApiKeyRepository,
  InMemoryTeamRepository,
} from '../../../../../test/fakes/access.js';
import {
  FixedClock,
  InMemoryAuditLogger,
  SequentialIds,
} from '../../../../../test/fakes/kernel.js';
import { NotFoundError } from '../../../../shared/kernel/index.js';
import { ApiKey, InvalidApiKeyError, type Principal } from '../../domain/index.js';
import { ApiKeyService, type CreateApiKeyInput } from './api-keys.js';
import { AuthenticateApiKey } from './authenticate-api-key.js';
import { TeamService } from './teams.js';

const keyInput: CreateApiKeyInput = {
  name: 'backend',
  scopes: ['inference'],
  rpmLimit: 60,
  tpmLimit: 10_000,
  monthlyBudgetMicros: null,
  allowedAliases: ['smart'],
  expiresAt: null,
};

describe('servizi di accesso', () => {
  let clock: FixedClock;
  let audit: InMemoryAuditLogger;
  let teams: InMemoryTeamRepository;
  let keys: InMemoryApiKeyRepository;
  let cache: InMemoryApiKeyCache;
  let secrets: FakeApiKeySecrets;
  let teamService: TeamService;
  let keyService: ApiKeyService;
  let auth: AuthenticateApiKey;
  let admin: Principal;
  const otherOrgAdmin = (): Principal => ({ ...admin, orgId: 'other-org' });

  beforeEach(() => {
    clock = new FixedClock();
    audit = new InMemoryAuditLogger();
    teams = new InMemoryTeamRepository();
    keys = new InMemoryApiKeyRepository();
    cache = new InMemoryApiKeyCache();
    secrets = new FakeApiKeySecrets();
    const ids = new SequentialIds();
    teamService = new TeamService(teams, audit, ids, clock);
    keyService = new ApiKeyService(keys, teams, cache, secrets, audit, ids, clock);
    auth = new AuthenticateApiKey(secrets, keys, cache, clock);
    const adminKey = ApiKey.create({
      ...keyInput,
      id: 'admin-key',
      teamId: 'ops',
      orgId: 'org-1',
      keyPrefix: 'gw_live_admi',
      keyHash: Buffer.from('admin'),
      scopes: ['admin'],
      createdAt: clock.now(),
    });
    admin = { keyId: 'admin-key', teamId: 'ops', orgId: 'org-1', scopes: ['admin'], key: adminKey };
  });

  describe('TeamService', () => {
    it("crea un team nell'organizzazione del chiamante e lo registra nell'audit", async () => {
      const team = await teamService.create(admin, { name: 'Ricerca', monthlyBudgetMicros: 10n });
      expect(team.orgId).toBe('org-1');
      expect(audit.entries).toEqual([
        expect.objectContaining({
          action: 'team.create',
          actorKeyId: 'admin-key',
          targetId: team.id,
        }),
      ]);
    });

    it("elenca solo i team dell'organizzazione", async () => {
      await teamService.create(admin, { name: 'A', monthlyBudgetMicros: null });
      await teamService.create(otherOrgAdmin(), { name: 'B', monthlyBudgetMicros: null });
      expect((await teamService.list(admin)).map((t) => t.name)).toEqual(['A']);
    });

    it('aggiorna nome e budget', async () => {
      const team = await teamService.create(admin, { name: 'A', monthlyBudgetMicros: null });
      const updated = await teamService.update(admin, team.id, {
        name: 'B',
        monthlyBudgetMicros: 5n,
      });
      expect(updated).toMatchObject({ name: 'B', monthlyBudgetMicros: 5n });
    });

    it("non vede i team di un'altra organizzazione", async () => {
      const team = await teamService.create(admin, { name: 'A', monthlyBudgetMicros: null });
      await expect(teamService.update(otherOrgAdmin(), team.id, { name: 'X' })).rejects.toThrow(
        NotFoundError,
      );
    });
  });

  describe('ApiKeyService', () => {
    let teamId: string;

    beforeEach(async () => {
      teamId = (await teamService.create(admin, { name: 'App', monthlyBudgetMicros: null })).id;
    });

    it('restituisce la chiave in chiaro una sola volta e salva solo l’hash', async () => {
      const issued = await keyService.create(admin, teamId, keyInput);
      expect(issued.plaintext).toMatch(/^gw_live_/);
      expect(issued.key).not.toHaveProperty('keyHash');
      const listed = await keyService.list(admin, teamId);
      expect(
        JSON.stringify(listed, (_, v: unknown) => (typeof v === 'bigint' ? v.toString() : v)),
      ).not.toContain(issued.plaintext);
    });

    it('la chiave creata autentica il chiamante', async () => {
      const issued = await keyService.create(admin, teamId, keyInput);
      await expect(auth.execute(issued.plaintext)).resolves.toMatchObject({ teamId });
    });

    it("rifiuta la creazione in un team di un'altra organizzazione", async () => {
      await expect(keyService.create(otherOrgAdmin(), teamId, keyInput)).rejects.toThrow(
        NotFoundError,
      );
      await expect(keyService.list(otherOrgAdmin(), teamId)).rejects.toThrow(NotFoundError);
    });

    it('la revoca ha effetto immediato anche con la chiave in cache', async () => {
      const issued = await keyService.create(admin, teamId, keyInput);
      await auth.execute(issued.plaintext);
      await keyService.revoke(admin, issued.key.id);
      await expect(auth.execute(issued.plaintext)).rejects.toThrow(InvalidApiKeyError);
      expect(cache.invalidated).toHaveLength(1);
    });

    it('la rotazione emette una nuova chiave e fa scadere la vecchia dopo il periodo di grazia', async () => {
      const issued = await keyService.create(admin, teamId, keyInput);
      const rotated = await keyService.rotate(admin, issued.key.id, 60);

      expect(rotated.plaintext).not.toBe(issued.plaintext);
      expect(rotated.key).toMatchObject({
        teamId,
        scopes: ['inference'],
        allowedAliases: ['smart'],
      });
      await expect(auth.execute(issued.plaintext)).resolves.toBeDefined();

      clock.advance(60_000);
      await expect(auth.execute(issued.plaintext)).rejects.toThrow(InvalidApiKeyError);
      await expect(auth.execute(rotated.plaintext)).resolves.toBeDefined();
    });

    it('non ruota una chiave revocata', async () => {
      const issued = await keyService.create(admin, teamId, keyInput);
      await keyService.revoke(admin, issued.key.id);
      await expect(keyService.rotate(admin, issued.key.id)).rejects.toThrow(InvalidApiKeyError);
    });

    it('una chiave inesistente è NotFound', async () => {
      await expect(keyService.revoke(admin, 'missing')).rejects.toThrow(NotFoundError);
    });
  });
});
