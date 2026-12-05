import { z } from 'zod';

const booleanFromString = z
  .enum(['true', 'false', '1', '0'])
  .transform((value) => value === 'true' || value === '1');

/**
 * Schema unico della configurazione: valida le variabili d'ambiente all'avvio
 * e fornisce il tipo TypeScript della configurazione (vedi M0, fail-fast).
 */
export const configSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  HOST: z.string().default('0.0.0.0'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  LOG_PRETTY: booleanFromString.default(false),
  /** Il logging di prompt e risposte è disattivato per default (sezione 8, privacy). */
  LOG_PROMPTS: booleanFromString.default(false),

  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  DATABASE_POOL_MAX: z.coerce.number().int().positive().default(10),
  REDIS_URL: z.url({ protocol: /^rediss?$/ }),

  AWS_REGION: z.string().min(1).default('eu-south-1'),
  /** Endpoint alternativo per SQS (ElasticMQ in locale). Vuoto in produzione. */
  SQS_ENDPOINT: z.url().optional(),
  SQS_USAGE_QUEUE_URL: z.url(),

  /** Pepper per l'HMAC delle chiavi virtuali (ADR 0007): segreto del server, mai nel database. */
  API_KEY_PEPPER: z.string().min(32, 'API_KEY_PEPPER deve avere almeno 32 caratteri'),

  /**
   * Chiave AES-256 (32 byte in base64) per cifrare le chiavi dei provider a riposo.
   * In cloud sarà sostituita dalla cifratura a busta con KMS.
   */
  PROVIDER_SECRETS_KEY: z.string().refine((value) => Buffer.from(value, 'base64').length === 32, {
    message: 'PROVIDER_SECRETS_KEY deve essere di 32 byte codificati in base64',
  }),

  /** Limite della dimensione del body HTTP (sezione 8, limiti di input). */
  BODY_LIMIT_BYTES: z.coerce
    .number()
    .int()
    .positive()
    .default(1024 * 1024),
});

export type AppConfig = z.infer<typeof configSchema>;
