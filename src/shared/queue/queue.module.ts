import { GetQueueAttributesCommand, SQSClient } from '@aws-sdk/client-sqs';
import {
  Global,
  Inject,
  Module,
  type OnApplicationShutdown,
  type OnModuleInit,
} from '@nestjs/common';
import { APP_CONFIG, type AppConfig } from '../config/index.js';
import { HealthRegistry } from '../health/index.js';

export const SQS_CLIENT = Symbol('SQS_CLIENT');

/**
 * Client SQS condiviso. In locale punta a ElasticMQ tramite SQS_ENDPOINT (ADR 0010):
 * lo stesso adapter funziona in locale e su AWS.
 */
@Global()
@Module({
  providers: [
    {
      provide: SQS_CLIENT,
      inject: [APP_CONFIG],
      useFactory: (config: AppConfig): SQSClient =>
        new SQSClient({
          region: config.AWS_REGION,
          ...(config.SQS_ENDPOINT ? { endpoint: config.SQS_ENDPOINT } : {}),
        }),
    },
  ],
  exports: [SQS_CLIENT],
})
export class QueueModule implements OnModuleInit, OnApplicationShutdown {
  constructor(
    @Inject(SQS_CLIENT) private readonly sqs: SQSClient,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly health: HealthRegistry,
  ) {}

  onModuleInit(): void {
    this.health.register({
      name: 'sqs',
      check: async () => {
        await this.sqs.send(
          new GetQueueAttributesCommand({
            QueueUrl: this.config.SQS_USAGE_QUEUE_URL,
            AttributeNames: ['QueueArn'],
          }),
        );
      },
    });
  }

  onApplicationShutdown(): void {
    this.sqs.destroy();
  }
}
