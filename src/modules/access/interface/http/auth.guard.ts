import {
  type CanActivate,
  type ExecutionContext,
  Inject,
  Injectable,
  SetMetadata,
  createParamDecorator,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { FastifyRequest } from 'fastify';
import { AuthenticateApiKey } from '../../application/index.js';
import type { Principal, Scope } from '../../domain/index.js';

const SCOPE_METADATA = 'gateway:required-scope';

/** Lo scope richiesto da un controller o da un handler. */
export const RequireScope = (scope: Scope) => SetMetadata(SCOPE_METADATA, scope);

type AuthenticatedRequest = FastifyRequest & { principal?: Principal };

/** Il principal autenticato dalla guard. */
export const CurrentPrincipal = createParamDecorator(
  (_: unknown, ctx: ExecutionContext): Principal => {
    const principal = ctx.switchToHttp().getRequest<AuthenticatedRequest>().principal;
    if (!principal) throw new Error('CurrentPrincipal usato senza ApiKeyAuthGuard');
    return principal;
  },
);

export function extractBearerToken(header: string | undefined): string | undefined {
  if (!header) return undefined;
  const [scheme, token] = header.split(' ');
  return scheme?.toLowerCase() === 'bearer' && token ? token.trim() : undefined;
}

/** Autentica la chiave virtuale (Authorization: Bearer gw_live_...) e controlla lo scope. */
@Injectable()
export class ApiKeyAuthGuard implements CanActivate {
  constructor(
    @Inject(AuthenticateApiKey) private readonly authenticate: AuthenticateApiKey,
    @Inject(Reflector) private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const principal = await this.authenticate.execute(
      extractBearerToken(request.headers.authorization),
    );

    const required = this.reflector.getAllAndOverride<Scope | undefined>(SCOPE_METADATA, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (required) principal.key.assertScope(required);

    request.principal = principal;
    return true;
  }
}
