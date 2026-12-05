import { Module } from '@nestjs/common';
import type { Redis } from 'ioredis';
import { APP_CONFIG, type AppConfig } from '../../shared/config/index.js';
import { AUDIT_LOGGER, CLOCK, ID_GENERATOR } from '../../shared/core/core.module.js';
import type { AuditLogger, Clock, IdGenerator } from '../../shared/kernel/index.js';
import { REDIS_CLIENT } from '../../shared/redis/redis.module.js';
import {
  API_KEY_CACHE,
  API_KEY_REPOSITORY,
  API_KEY_SECRETS,
  type ApiKeyCache,
  type ApiKeyRepository,
  ApiKeyService,
  type ApiKeySecrets,
  AuthenticateApiKey,
  TEAM_REPOSITORY,
  TeamService,
  type TeamRepository,
} from './application/index.js';
import {
  DrizzleApiKeyRepository,
  DrizzleTeamRepository,
} from './infrastructure/drizzle-repositories.js';
import { HmacApiKeySecrets } from './infrastructure/hmac-api-key-secrets.js';
import { RedisApiKeyCache } from './infrastructure/redis-api-key-cache.js';
import { AdminAccessController } from './interface/http/admin-access.controller.js';
import { ApiKeyAuthGuard } from './interface/http/auth.guard.js';

/** Organizzazioni, team, chiavi virtuali e autenticazione. */
@Module({
  controllers: [AdminAccessController],
  providers: [
    { provide: TEAM_REPOSITORY, useClass: DrizzleTeamRepository },
    { provide: API_KEY_REPOSITORY, useClass: DrizzleApiKeyRepository },
    {
      provide: API_KEY_CACHE,
      inject: [REDIS_CLIENT],
      useFactory: (redis: Redis) => new RedisApiKeyCache(redis),
    },
    {
      provide: API_KEY_SECRETS,
      inject: [APP_CONFIG],
      useFactory: (config: AppConfig) => new HmacApiKeySecrets(config.API_KEY_PEPPER),
    },
    {
      provide: AuthenticateApiKey,
      inject: [API_KEY_SECRETS, API_KEY_REPOSITORY, API_KEY_CACHE, CLOCK],
      useFactory: (s: ApiKeySecrets, r: ApiKeyRepository, c: ApiKeyCache, clock: Clock) =>
        new AuthenticateApiKey(s, r, c, clock),
    },
    {
      provide: TeamService,
      inject: [TEAM_REPOSITORY, AUDIT_LOGGER, ID_GENERATOR, CLOCK],
      useFactory: (t: TeamRepository, a: AuditLogger, i: IdGenerator, c: Clock) =>
        new TeamService(t, a, i, c),
    },
    {
      provide: ApiKeyService,
      inject: [
        API_KEY_REPOSITORY,
        TEAM_REPOSITORY,
        API_KEY_CACHE,
        API_KEY_SECRETS,
        AUDIT_LOGGER,
        ID_GENERATOR,
        CLOCK,
      ],
      useFactory: (
        k: ApiKeyRepository,
        t: TeamRepository,
        cache: ApiKeyCache,
        s: ApiKeySecrets,
        a: AuditLogger,
        i: IdGenerator,
        c: Clock,
      ) => new ApiKeyService(k, t, cache, s, a, i, c),
    },
    ApiKeyAuthGuard,
  ],
  exports: [
    AuthenticateApiKey,
    ApiKeyAuthGuard,
    API_KEY_SECRETS,
    TEAM_REPOSITORY,
    API_KEY_REPOSITORY,
  ],
})
export class AccessModule {}
