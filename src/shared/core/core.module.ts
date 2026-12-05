import { Global, Inject, Injectable, Module } from '@nestjs/common';
import { uuidv7 } from 'uuidv7';
import { DRIZZLE, type Database } from '../database/database.module.js';
import { auditLogs } from '../database/schema/index.js';
import {
  type AuditEntry,
  type AuditLogger,
  type Clock,
  type IdGenerator,
  systemClock,
} from '../kernel/index.js';

export const CLOCK = Symbol('Clock');
export const ID_GENERATOR = Symbol('IdGenerator');
export const AUDIT_LOGGER = Symbol('AuditLogger');

/** UUID v7: ordinati nel tempo, quindi efficienti negli indici B-tree (sezione 6). */
export const uuidV7Generator: IdGenerator = { next: () => uuidv7() };

@Injectable()
export class DrizzleAuditLogger implements AuditLogger {
  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    @Inject(ID_GENERATOR) private readonly ids: IdGenerator,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async record(entry: AuditEntry): Promise<void> {
    await this.db.insert(auditLogs).values({
      id: this.ids.next(),
      actorKeyId: entry.actorKeyId,
      action: entry.action,
      targetType: entry.targetType,
      targetId: entry.targetId,
      metadata: entry.metadata ?? {},
      createdAt: this.clock.now(),
    });
  }
}

/** Implementazioni delle porte del kernel condivise da tutti i moduli. */
@Global()
@Module({
  providers: [
    { provide: CLOCK, useValue: systemClock },
    { provide: ID_GENERATOR, useValue: uuidV7Generator },
    { provide: AUDIT_LOGGER, useClass: DrizzleAuditLogger },
  ],
  exports: [CLOCK, ID_GENERATOR, AUDIT_LOGGER],
})
export class CoreModule {}
