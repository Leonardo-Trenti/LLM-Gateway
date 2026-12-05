/** Un controllo di prontezza: risolve se la dipendenza è raggiungibile, altrimenti lancia. */
export interface HealthIndicator {
  readonly name: string;
  check(): Promise<void>;
}

export type IndicatorResult = { status: 'up' } | { status: 'down'; error: string };

export interface ReadinessReport {
  status: 'ok' | 'error';
  checks: Record<string, IndicatorResult>;
}
