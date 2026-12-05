import { applyDecorators } from '@nestjs/common';
import { ApiBody, ApiResponse } from '@nestjs/swagger';
import type { ApiBodyOptions } from '@nestjs/swagger';
import { z } from 'zod';

type SchemaObject = Extract<ApiBodyOptions, { schema: unknown }>['schema'];

/**
 * Gli schemi Zod sono la fonte unica: validano a runtime e generano la specifica OpenAPI,
 * così documentazione e comportamento non possono divergere.
 */
export function zodToOpenApi(schema: z.ZodType): SchemaObject {
  const json = z.toJSONSchema(schema, {
    io: 'input',
    unrepresentable: 'any',
    target: 'openapi-3.0',
  });
  const { $schema: _ignored, ...rest } = json as Record<string, unknown>;
  return rest;
}

export const ApiZodBody = (schema: z.ZodType) => ApiBody({ schema: zodToOpenApi(schema) });

const problemSchema: SchemaObject = {
  type: 'object',
  properties: {
    type: { type: 'string', format: 'uri' },
    title: { type: 'string' },
    status: { type: 'integer' },
    detail: { type: 'string' },
    instance: { type: 'string' },
  },
};

/** Le risposte di errore comuni dell'admin plane (RFC 9457). */
export const ApiAdminErrors = () =>
  applyDecorators(
    ApiResponse({ status: 400, description: 'Input non valido', schema: problemSchema }),
    ApiResponse({ status: 401, description: 'Chiave assente o non valida', schema: problemSchema }),
    ApiResponse({ status: 403, description: 'Scope admin mancante', schema: problemSchema }),
  );
