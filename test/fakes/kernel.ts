import type { AuditEntry, AuditLogger, Clock, IdGenerator } from '../../src/shared/kernel/index.js';

export class FixedClock implements Clock {
  constructor(public current = new Date('2026-01-15T10:00:00Z')) {}
  now(): Date {
    return new Date(this.current);
  }
  advance(ms: number): void {
    this.current = new Date(this.current.getTime() + ms);
  }
}

export class SequentialIds implements IdGenerator {
  private n = 0;
  next(): string {
    this.n += 1;
    return `00000000-0000-7000-8000-${this.n.toString().padStart(12, '0')}`;
  }
}

export class InMemoryAuditLogger implements AuditLogger {
  readonly entries: AuditEntry[] = [];
  record(entry: AuditEntry): Promise<void> {
    this.entries.push(entry);
    return Promise.resolve();
  }
}
