import { describe, expect, it } from 'vitest';
import { ValidationError } from '../../../shared/kernel/index.js';
import { Team } from './team.js';

const props = {
  id: 't1',
  orgId: 'o1',
  name: ' Ricerca ',
  monthlyBudgetMicros: null,
  createdAt: new Date(),
};

describe('Team', () => {
  it('normalizza il nome', () => {
    expect(Team.create(props).toSnapshot().name).toBe('Ricerca');
  });

  it('rifiuta un nome vuoto', () => {
    expect(() => Team.create({ ...props, name: '   ' })).toThrow(ValidationError);
  });

  it('rifiuta un budget negativo', () => {
    expect(() => Team.create({ ...props, monthlyBudgetMicros: -1n })).toThrow(ValidationError);
  });

  it('aggiorna nome e budget', () => {
    const team = Team.create(props);
    team.rename('Prodotto');
    team.setMonthlyBudget(5_000_000n);
    expect(team.toSnapshot()).toMatchObject({ name: 'Prodotto', monthlyBudgetMicros: 5_000_000n });
  });
});
