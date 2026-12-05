import { z } from 'zod';
import { SCOPES, type TeamProps } from '../../domain/index.js';
import type { ApiKeyView } from '../../application/index.js';

/** Importi in micro-dollari: interi non negativi entro il range sicuro di JSON. */
export const microsSchema = z
  .number()
  .int()
  .nonnegative()
  .max(Number.MAX_SAFE_INTEGER)
  .transform((value) => BigInt(value));

export const createTeamSchema = z.object({
  name: z.string().min(1).max(100),
  monthly_budget_micros: microsSchema.nullable().default(null),
});

export const updateTeamSchema = z
  .object({
    name: z.string().min(1).max(100).optional(),
    monthly_budget_micros: microsSchema.nullable().optional(),
  })
  .refine((v) => Object.keys(v).length > 0, { message: 'almeno un campo da modificare' });

export const createApiKeySchema = z.object({
  name: z.string().min(1).max(100),
  scopes: z.array(z.enum(SCOPES)).min(1).default(['inference']),
  rpm_limit: z.number().int().positive().nullable().default(null),
  tpm_limit: z.number().int().positive().nullable().default(null),
  monthly_budget_micros: microsSchema.nullable().default(null),
  allowed_aliases: z.array(z.string().min(1).max(64)).min(1).nullable().default(null),
  expires_at: z.coerce.date().nullable().default(null),
});

export const rotateApiKeySchema = z
  .object({
    grace_seconds: z
      .number()
      .int()
      .min(0)
      .max(30 * 24 * 3600)
      .optional(),
  })
  .default({});

export const uuidParamSchema = z.uuid();

const micros = (value: bigint | null) => (value === null ? null : Number(value));
const iso = (value: Date | null) => value?.toISOString() ?? null;

export const toTeamResponse = (team: TeamProps) => ({
  id: team.id,
  org_id: team.orgId,
  name: team.name,
  monthly_budget_micros: micros(team.monthlyBudgetMicros),
  created_at: team.createdAt.toISOString(),
});

export const toApiKeyResponse = (key: ApiKeyView) => ({
  id: key.id,
  team_id: key.teamId,
  name: key.name,
  key_prefix: key.keyPrefix,
  scopes: key.scopes,
  rpm_limit: key.rpmLimit,
  tpm_limit: key.tpmLimit,
  monthly_budget_micros: micros(key.monthlyBudgetMicros),
  allowed_aliases: key.allowedAliases,
  expires_at: iso(key.expiresAt),
  revoked_at: iso(key.revokedAt),
  last_used_at: iso(key.lastUsedAt),
  created_at: key.createdAt.toISOString(),
});
