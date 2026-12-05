import { HttpStatus } from '@nestjs/common';

export interface ErrorDescriptor {
  status: number;
  title: string;
  /** Il campo error.type del formato OpenAI. */
  openAiType: string;
}

/**
 * Unico punto in cui un codice di errore di dominio diventa uno status HTTP (sezione 7.4).
 * I moduli lanciano errori di dominio; solo l'exception filter conosce questa tabella.
 */
export const ERROR_CATALOG: Record<string, ErrorDescriptor> = {
  invalid_api_key: {
    status: HttpStatus.UNAUTHORIZED,
    title: 'Invalid API key',
    openAiType: 'authentication_error',
  },
  insufficient_scope: {
    status: HttpStatus.FORBIDDEN,
    title: 'Insufficient scope',
    openAiType: 'permission_error',
  },
  alias_not_allowed: {
    status: HttpStatus.FORBIDDEN,
    title: 'Model not allowed',
    openAiType: 'permission_error',
  },
  validation_error: {
    status: HttpStatus.BAD_REQUEST,
    title: 'Validation error',
    openAiType: 'invalid_request_error',
  },
  not_found: {
    status: HttpStatus.NOT_FOUND,
    title: 'Not found',
    openAiType: 'invalid_request_error',
  },
  model_not_found: {
    status: HttpStatus.NOT_FOUND,
    title: 'Model not found',
    openAiType: 'invalid_request_error',
  },
  conflict: { status: HttpStatus.CONFLICT, title: 'Conflict', openAiType: 'invalid_request_error' },
  // 402 è una scelta esplicita e documentata; alternativa possibile: 429.
  budget_exceeded: {
    status: HttpStatus.PAYMENT_REQUIRED,
    title: 'Budget exceeded',
    openAiType: 'insufficient_quota',
  },
  rate_limited: {
    status: HttpStatus.TOO_MANY_REQUESTS,
    title: 'Rate limit exceeded',
    openAiType: 'rate_limit_error',
  },
  all_providers_unavailable: {
    status: HttpStatus.SERVICE_UNAVAILABLE,
    title: 'All providers unavailable',
    openAiType: 'api_error',
  },
  provider_timeout: {
    status: HttpStatus.GATEWAY_TIMEOUT,
    title: 'Provider timeout',
    openAiType: 'api_error',
  },
  provider_error: {
    status: HttpStatus.BAD_GATEWAY,
    title: 'Provider error',
    openAiType: 'api_error',
  },
};

export const INTERNAL_ERROR: ErrorDescriptor = {
  status: HttpStatus.INTERNAL_SERVER_ERROR,
  title: 'Internal server error',
  openAiType: 'api_error',
};

export const ERROR_TYPE_BASE_URL = 'https://errors.llm-gateway.dev/';
