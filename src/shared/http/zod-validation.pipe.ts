import { type PipeTransform } from '@nestjs/common';
import type { z } from 'zod';
import { ValidationError } from '../kernel/index.js';

/** Valida e trasforma l'input con uno schema Zod; gli errori diventano ValidationError (400). */
export class ZodValidationPipe<T extends z.ZodType> implements PipeTransform<unknown, z.output<T>> {
  constructor(private readonly schema: T) {}

  transform(value: unknown): z.output<T> {
    const result = this.schema.safeParse(value);
    if (!result.success) {
      const issues = result.error.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
      }));
      const first = issues[0];
      throw new ValidationError(
        first
          ? `Richiesta non valida: ${first.path || 'body'}: ${first.message}`
          : 'Richiesta non valida',
        issues,
      );
    }
    return result.data;
  }
}
