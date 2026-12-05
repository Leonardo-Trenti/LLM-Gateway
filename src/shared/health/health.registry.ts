import { Injectable } from '@nestjs/common';
import type { HealthIndicator, IndicatorResult, ReadinessReport } from './health-indicator.js';

const DEFAULT_TIMEOUT_MS = 2000;

/**
 * Raccoglie i controlli di prontezza registrati dai moduli di infrastruttura
 * (database, Redis, coda) e li esegue in parallelo con un timeout.
 */
@Injectable()
export class HealthRegistry {
  private readonly indicators = new Map<string, HealthIndicator>();

  register(indicator: HealthIndicator): void {
    this.indicators.set(indicator.name, indicator);
  }

  async readiness(timeoutMs = DEFAULT_TIMEOUT_MS): Promise<ReadinessReport> {
    const entries = await Promise.all(
      [...this.indicators.values()].map(async (indicator): Promise<[string, IndicatorResult]> => [
        indicator.name,
        await runWithTimeout(indicator, timeoutMs),
      ]),
    );
    const checks = Object.fromEntries(entries);
    const status = entries.every(([, result]) => result.status === 'up') ? 'ok' : 'error';
    return { status, checks };
  }
}

async function runWithTimeout(
  indicator: HealthIndicator,
  timeoutMs: number,
): Promise<IndicatorResult> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`timeout dopo ${timeoutMs} ms`)), timeoutMs);
  });
  try {
    await Promise.race([indicator.check(), timeout]);
    return { status: 'up' };
  } catch (error) {
    return { status: 'down', error: error instanceof Error ? error.message : String(error) };
  } finally {
    clearTimeout(timer);
  }
}
