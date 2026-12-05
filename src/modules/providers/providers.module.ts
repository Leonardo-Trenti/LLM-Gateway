import { Module } from '@nestjs/common';
import { APP_CONFIG, type AppConfig } from '../../shared/config/index.js';
import { AUDIT_LOGGER, CLOCK, ID_GENERATOR } from '../../shared/core/core.module.js';
import type { AuditLogger, Clock, IdGenerator } from '../../shared/kernel/index.js';
import { AccessModule } from '../access/access.module.js';
import {
  LLM_PROVIDER_FACTORY,
  type LlmProviderFactory,
  PROVIDER_REPOSITORY,
  type ProviderRepository,
  ProviderService,
  SECRET_CIPHER,
  type SecretCipher,
} from './application/index.js';
import { AesGcmSecretCipher } from './infrastructure/aes-gcm-secret-cipher.js';
import { DrizzleProviderRepository } from './infrastructure/drizzle-provider.repository.js';
import { DefaultLlmProviderFactory } from './infrastructure/llm-provider.factory.js';
import { AdminProvidersController } from './interface/http/admin-providers.controller.js';

/** Provider LLM: configurazione, segreti cifrati e adapter. */
@Module({
  imports: [AccessModule],
  controllers: [AdminProvidersController],
  providers: [
    { provide: PROVIDER_REPOSITORY, useClass: DrizzleProviderRepository },
    { provide: LLM_PROVIDER_FACTORY, useClass: DefaultLlmProviderFactory },
    {
      provide: SECRET_CIPHER,
      inject: [APP_CONFIG],
      useFactory: (config: AppConfig) =>
        new AesGcmSecretCipher(Buffer.from(config.PROVIDER_SECRETS_KEY, 'base64')),
    },
    {
      provide: ProviderService,
      inject: [
        PROVIDER_REPOSITORY,
        LLM_PROVIDER_FACTORY,
        SECRET_CIPHER,
        AUDIT_LOGGER,
        ID_GENERATOR,
        CLOCK,
      ],
      useFactory: (
        r: ProviderRepository,
        f: LlmProviderFactory,
        c: SecretCipher,
        a: AuditLogger,
        i: IdGenerator,
        clock: Clock,
      ) => new ProviderService(r, f, c, a, i, clock),
    },
  ],
  exports: [ProviderService],
})
export class ProvidersModule {}
