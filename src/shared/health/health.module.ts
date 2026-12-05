import { Global, Module } from '@nestjs/common';
import { HealthController } from './health.controller.js';
import { HealthRegistry } from './health.registry.js';

@Global()
@Module({
  providers: [HealthRegistry],
  exports: [HealthRegistry],
})
export class HealthCoreModule {}

@Module({
  controllers: [HealthController],
})
export class HealthHttpModule {}
