import { describe, expect, it } from 'vitest';
import { HealthRegistry } from './health.registry.js';

describe('HealthRegistry', () => {
  it('è ok quando tutti i controlli passano', async () => {
    const registry = new HealthRegistry();
    registry.register({ name: 'db', check: () => Promise.resolve() });

    await expect(registry.readiness()).resolves.toEqual({
      status: 'ok',
      checks: { db: { status: 'up' } },
    });
  });

  it('segnala il controllo che fallisce', async () => {
    const registry = new HealthRegistry();
    registry.register({ name: 'db', check: () => Promise.resolve() });
    registry.register({ name: 'redis', check: () => Promise.reject(new Error('ECONNREFUSED')) });

    const report = await registry.readiness();

    expect(report.status).toBe('error');
    expect(report.checks.redis).toEqual({ status: 'down', error: 'ECONNREFUSED' });
  });

  it('applica un timeout ai controlli bloccati', async () => {
    const registry = new HealthRegistry();
    registry.register({ name: 'queue', check: () => new Promise(() => undefined) });

    const report = await registry.readiness(20);

    expect(report.checks.queue).toEqual({ status: 'down', error: 'timeout dopo 20 ms' });
  });
});
