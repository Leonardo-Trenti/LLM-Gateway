import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  Logger,
} from '@nestjs/common';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { DomainError, ValidationError } from '../kernel/index.js';
import {
  ERROR_CATALOG,
  ERROR_TYPE_BASE_URL,
  type ErrorDescriptor,
  INTERNAL_ERROR,
} from './error-catalog.js';

interface NormalizedError {
  code: string;
  descriptor: ErrorDescriptor;
  message: string;
  details?: Record<string, unknown>;
  headers?: Record<string, string>;
}

/** Errori che portano header HTTP (es. retry-after sui 429). */
export interface WithHeaders {
  httpHeaders(): Record<string, string>;
}

const hasHeaders = (error: unknown): error is WithHeaders =>
  typeof (error as Partial<WithHeaders>).httpHeaders === 'function';

const ADMIN_PREFIX = '/admin';

/**
 * Traduce ogni errore in una risposta HTTP in un unico punto, con due formati:
 * RFC 9457 (Problem Details) sull'admin plane, formato OpenAI sul data plane.
 */
@Catch()
export class DomainExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(DomainExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const request = http.getRequest<FastifyRequest>();
    const reply = http.getResponse<FastifyReply>();
    const error = this.normalize(exception);

    if (error.descriptor.status >= 500) {
      this.logger.error({ err: exception, code: error.code }, 'Errore non gestito');
    }

    for (const [name, value] of Object.entries(error.headers ?? {})) {
      void reply.header(name, value);
    }

    const url = request.url ?? '';
    if (url.startsWith(ADMIN_PREFIX)) {
      void reply
        .status(error.descriptor.status)
        .header('content-type', 'application/problem+json')
        .send({
          type: ERROR_TYPE_BASE_URL + error.code.replaceAll('_', '-'),
          title: error.descriptor.title,
          status: error.descriptor.status,
          detail: error.message,
          instance: url.split('?')[0],
          ...(error.details ?? {}),
        });
      return;
    }

    const param =
      exception instanceof ValidationError && exception.issues[0] ? exception.issues[0].path : null;
    void reply.status(error.descriptor.status).send({
      error: {
        message: error.message,
        type: error.descriptor.openAiType,
        code: error.code,
        param,
      },
    });
  }

  private normalize(exception: unknown): NormalizedError {
    if (exception instanceof DomainError) {
      const descriptor = ERROR_CATALOG[exception.code] ?? INTERNAL_ERROR;
      return {
        code: exception.code,
        descriptor,
        message: exception.message,
        ...(exception.details ? { details: exception.details } : {}),
        ...(hasHeaders(exception) ? { headers: exception.httpHeaders() } : {}),
      };
    }

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const code = status === 404 ? 'not_found' : `http_${status}`;
      return {
        code,
        descriptor: {
          status,
          title: exception.name,
          openAiType: status >= 500 ? 'api_error' : 'invalid_request_error',
        },
        message: exception.message,
      };
    }

    // Errori di Fastify (es. body troppo grande, JSON malformato) hanno statusCode.
    const statusCode = (exception as { statusCode?: unknown }).statusCode;
    if (typeof statusCode === 'number' && statusCode >= 400 && statusCode < 500) {
      return {
        code: `http_${statusCode}`,
        descriptor: {
          status: statusCode,
          title: 'Bad request',
          openAiType: 'invalid_request_error',
        },
        message: (exception as Error).message,
      };
    }

    // Mai esporre i dettagli di un errore inatteso al client.
    return {
      code: 'internal_error',
      descriptor: INTERNAL_ERROR,
      message: 'Errore interno del server',
    };
  }
}
