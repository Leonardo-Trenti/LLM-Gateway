import { type DynamicModule, Module } from '@nestjs/common';
import type { AppConfig } from './config/index.js';
import { ConfigModule } from './config/index.js';
import { CoreModule } from './core/core.module.js';
import { DatabaseModule } from './database/database.module.js';
import { HealthCoreModule } from './health/index.js';
import { LoggerModule } from './logger/index.js';
import { QueueModule } from './queue/queue.module.js';
import { RedisModule } from './redis/redis.module.js';

/** Moduli trasversali comuni ai due processi (api e worker). */
@Module({})
export class InfrastructureModule {
  static forRoot(config: AppConfig): DynamicModule {
    return {
      module: InfrastructureModule,
      imports: [
        ConfigModule.forRoot(config),
        LoggerModule.forRoot(config),
        HealthCoreModule,
        DatabaseModule,
        CoreModule,
        RedisModule,
        QueueModule,
      ],
    };
  }
}
