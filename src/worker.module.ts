import { type DynamicModule, Module } from '@nestjs/common';
import type { AppConfig } from './shared/config/index.js';
import { InfrastructureModule } from './shared/infrastructure.module.js';

/** Radice del processo "worker": consumer del metering e job periodici (M3). */
@Module({})
export class WorkerModule {
  static forRoot(config: AppConfig): DynamicModule {
    return {
      module: WorkerModule,
      imports: [InfrastructureModule.forRoot(config)],
    };
  }
}
