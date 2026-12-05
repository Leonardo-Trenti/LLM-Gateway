import { type DynamicModule, Module } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { AccessModule } from './modules/access/access.module.js';
import { InferenceModule } from './modules/inference/inference.module.js';
import { ProvidersModule } from './modules/providers/providers.module.js';
import { RoutingModule } from './modules/routing/routing.module.js';
import type { AppConfig } from './shared/config/index.js';
import { HealthHttpModule } from './shared/health/index.js';
import { DomainExceptionFilter } from './shared/http/index.js';
import { InfrastructureModule } from './shared/infrastructure.module.js';

/** Radice del processo "api": data plane /v1 e admin plane /admin/v1. */
@Module({})
export class ApiModule {
  static forRoot(config: AppConfig): DynamicModule {
    return {
      module: ApiModule,
      imports: [
        InfrastructureModule.forRoot(config),
        HealthHttpModule,
        AccessModule,
        ProvidersModule,
        RoutingModule,
        InferenceModule,
      ],
      providers: [{ provide: APP_FILTER, useClass: DomainExceptionFilter }],
    };
  }
}
