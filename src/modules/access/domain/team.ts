import { ValidationError } from '../../../shared/kernel/index.js';

export interface TeamProps {
  id: string;
  orgId: string;
  name: string;
  /** Budget mensile in micro-dollari (ADR 0004); null = nessun limite. */
  monthlyBudgetMicros: bigint | null;
  createdAt: Date;
}

export class Team {
  private constructor(private props: TeamProps) {}

  static create(props: TeamProps): Team {
    const team = new Team({ ...props });
    team.rename(props.name);
    team.setMonthlyBudget(props.monthlyBudgetMicros);
    return team;
  }

  static restore(props: TeamProps): Team {
    return new Team({ ...props });
  }

  get id(): string {
    return this.props.id;
  }
  get orgId(): string {
    return this.props.orgId;
  }

  rename(name: string): void {
    const trimmed = name.trim();
    if (trimmed.length === 0 || trimmed.length > 100) {
      throw new ValidationError('Nome del team non valido', [
        { path: 'name', message: 'tra 1 e 100 caratteri' },
      ]);
    }
    this.props.name = trimmed;
  }

  setMonthlyBudget(micros: bigint | null): void {
    if (micros !== null && micros < 0n) {
      throw new ValidationError('Il budget non può essere negativo', [
        { path: 'monthly_budget_micros', message: 'deve essere >= 0' },
      ]);
    }
    this.props.monthlyBudgetMicros = micros;
  }

  toSnapshot(): TeamProps {
    return { ...this.props };
  }
}
