import { describe, expect, it } from 'vitest';
import { ValidationError } from '../../../shared/kernel/index.js';
import { Deployment } from './deployment.js';
import { ModelAlias } from './model-alias.js';

const deployment = (input: bigint, output: bigint) =>
  Deployment.create({
    id: 'd1',
    providerId: 'p1',
    providerModel: 'gpt',
    inputPriceMicrosPerMtok: input,
    outputPriceMicrosPerMtok: output,
    contextWindow: 128_000,
    enabled: true,
  });

describe('Deployment', () => {
  it('calcola il costo in micro-dollari con interi', () => {
    // 0,15 $/Mtok in ingresso, 0,60 $/Mtok in uscita
    const d = deployment(150_000n, 600_000n);
    expect(d.costMicros(1_000_000, 1_000_000)).toBe(750_000n);
    expect(d.costMicros(1000, 500)).toBe(450n);
  });

  it('arrotonda per eccesso le frazioni di micro-dollaro', () => {
    expect(deployment(1n, 0n).costMicros(1, 0)).toBe(1n);
    expect(deployment(0n, 0n).costMicros(1000, 1000)).toBe(0n);
  });

  it('rifiuta valori non validi', () => {
    expect(() => deployment(-1n, 0n)).toThrow(ValidationError);
    const d = deployment(1n, 1n);
    expect(() => d.update({ contextWindow: 0 })).toThrow(ValidationError);
    expect(() => d.update({ providerModel: ' ' })).toThrow(ValidationError);
  });
});

describe('ModelAlias', () => {
  const create = (
    routes = [
      { deploymentId: 'b', priority: 2 },
      { deploymentId: 'a', priority: 1 },
    ],
  ) => ModelAlias.create({ id: 'x', orgId: 'o', alias: 'smart', routes });

  it('ordina le rotte per priorità', () => {
    expect(create().routes.map((r) => r.deploymentId)).toEqual(['a', 'b']);
  });

  it('valida il nome', () => {
    expect(() =>
      ModelAlias.create({ id: 'x', orgId: 'o', alias: 'Smart Model', routes: [] }),
    ).toThrow(ValidationError);
  });

  it('richiede almeno una rotta e rifiuta i duplicati', () => {
    expect(() => create([])).toThrow(ValidationError);
    expect(() =>
      create([
        { deploymentId: 'a', priority: 1 },
        { deploymentId: 'a', priority: 2 },
      ]),
    ).toThrow(ValidationError);
    expect(() =>
      create([
        { deploymentId: 'a', priority: 1 },
        { deploymentId: 'b', priority: 1 },
      ]),
    ).toThrow(ValidationError);
  });
});
