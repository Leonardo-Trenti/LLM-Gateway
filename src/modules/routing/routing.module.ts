import { Module } from '@nestjs/common';
import { AUDIT_LOGGER, ID_GENERATOR } from '../../shared/core/core.module.js';
import type { AuditLogger, IdGenerator } from '../../shared/kernel/index.js';
import { AccessModule } from '../access/access.module.js';
import {
  DEPLOYMENT_REPOSITORY,
  type DeploymentRepository,
  MODEL_ALIAS_REPOSITORY,
  type ModelAliasRepository,
  PROVIDER_LOOKUP,
  type ProviderLookup,
  RoutingService,
} from './application/index.js';
import {
  DrizzleDeploymentRepository,
  DrizzleModelAliasRepository,
  DrizzleProviderLookup,
} from './infrastructure/drizzle-repositories.js';
import { AdminRoutingController } from './interface/http/admin-routing.controller.js';

/** Alias → deployment. Da M2 anche fallback e circuit breaker. */
@Module({
  imports: [AccessModule],
  controllers: [AdminRoutingController],
  providers: [
    { provide: DEPLOYMENT_REPOSITORY, useClass: DrizzleDeploymentRepository },
    { provide: MODEL_ALIAS_REPOSITORY, useClass: DrizzleModelAliasRepository },
    { provide: PROVIDER_LOOKUP, useClass: DrizzleProviderLookup },
    {
      provide: RoutingService,
      inject: [
        DEPLOYMENT_REPOSITORY,
        MODEL_ALIAS_REPOSITORY,
        PROVIDER_LOOKUP,
        AUDIT_LOGGER,
        ID_GENERATOR,
      ],
      useFactory: (
        d: DeploymentRepository,
        a: ModelAliasRepository,
        p: ProviderLookup,
        audit: AuditLogger,
        ids: IdGenerator,
      ) => new RoutingService(d, a, p, audit, ids),
    },
  ],
  exports: [RoutingService],
})
export class RoutingModule {}
