import { type DynamicModule, Module } from '@nestjs/common';
import type { AppConfig } from './shared/config/index.js';
import { HealthHttpModule } from './shared/health/index.js';
import { InfrastructureModule } from './shared/infrastructure.module.js';

/** Radice del processo "api": data plane /v1 e admin plane /admin/v1. */
@Module({})
export class ApiModule {
  static forRoot(config: AppConfig): DynamicModule {
    return {
      module: ApiModule,
      imports: [InfrastructureModule.forRoot(config), HealthHttpModule],
    };
  }
}
