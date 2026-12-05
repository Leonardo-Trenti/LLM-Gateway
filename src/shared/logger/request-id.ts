import { randomUUID } from 'node:crypto';
import type { IncomingMessage } from 'node:http';

export const REQUEST_ID_HEADER = 'x-request-id';

// Accettiamo solo id "ragionevoli" dal client, per non far finire nei log valori arbitrari.
const VALID_REQUEST_ID = /^[A-Za-z0-9._-]{8,128}$/;

/**
 * Riusa l'x-request-id del chiamante se valido, altrimenti ne genera uno nuovo.
 * L'id viene salvato su req.id così pino-http e Fastify vedono lo stesso valore.
 */
export function resolveRequestId(req: IncomingMessage & { id?: unknown }): string {
  if (typeof req.id === 'string') return req.id;
  const incoming = req.headers[REQUEST_ID_HEADER];
  const candidate = Array.isArray(incoming) ? incoming[0] : incoming;
  const id = candidate && VALID_REQUEST_ID.test(candidate) ? candidate : randomUUID();
  req.id = id;
  return id;
}
