/** Un'azione amministrativa da registrare in audit_logs (sezione 8). */
export interface AuditEntry {
  actorKeyId: string | null;
  action: string;
  targetType: string;
  targetId: string | null;
  metadata?: Record<string, unknown>;
}

export interface AuditLogger {
  record(entry: AuditEntry): Promise<void>;
}
