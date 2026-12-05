import {
  type AuditLogger,
  type Clock,
  type IdGenerator,
  NotFoundError,
} from '../../../../shared/kernel/index.js';
import { type Principal, Team, type TeamProps } from '../../domain/index.js';
import type { TeamRepository } from '../ports/index.js';

export interface CreateTeamInput {
  name: string;
  monthlyBudgetMicros: bigint | null;
}

export interface UpdateTeamInput {
  name?: string;
  monthlyBudgetMicros?: bigint | null;
}

/** Gestione dei team. Ogni operazione è confinata all'organizzazione del chiamante. */
export class TeamService {
  constructor(
    private readonly teams: TeamRepository,
    private readonly audit: AuditLogger,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  async create(actor: Principal, input: CreateTeamInput): Promise<TeamProps> {
    const team = Team.create({
      id: this.ids.next(),
      orgId: actor.orgId,
      name: input.name,
      monthlyBudgetMicros: input.monthlyBudgetMicros,
      createdAt: this.clock.now(),
    });
    await this.teams.save(team);
    await this.audit.record({
      actorKeyId: actor.keyId,
      action: 'team.create',
      targetType: 'team',
      targetId: team.id,
      metadata: { name: input.name },
    });
    return team.toSnapshot();
  }

  async list(actor: Principal): Promise<TeamProps[]> {
    const teams = await this.teams.listByOrg(actor.orgId);
    return teams.map((team) => team.toSnapshot());
  }

  async update(actor: Principal, id: string, input: UpdateTeamInput): Promise<TeamProps> {
    const team = await this.getOwned(actor, id);
    if (input.name !== undefined) team.rename(input.name);
    if (input.monthlyBudgetMicros !== undefined) team.setMonthlyBudget(input.monthlyBudgetMicros);
    await this.teams.save(team);
    await this.audit.record({
      actorKeyId: actor.keyId,
      action: 'team.update',
      targetType: 'team',
      targetId: team.id,
      metadata: { fields: Object.keys(input) },
    });
    return team.toSnapshot();
  }

  /** Un team di un'altra organizzazione è indistinguibile da uno inesistente. */
  async getOwned(actor: Principal, id: string): Promise<Team> {
    const team = await this.teams.findById(id);
    if (!team || team.orgId !== actor.orgId) throw new NotFoundError('Team', id);
    return team;
  }
}
