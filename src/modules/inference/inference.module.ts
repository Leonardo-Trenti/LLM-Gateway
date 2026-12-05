import { Module } from '@nestjs/common';
import { AccessModule } from '../access/access.module.js';
import { ProviderService } from '../providers/application/index.js';
import { ProvidersModule } from '../providers/providers.module.js';
import { RoutingService } from '../routing/application/index.js';
import { RoutingModule } from '../routing/routing.module.js';
import {
  CompleteChat,
  ListModels,
  PROVIDER_RESOLVER,
  type ProviderResolver,
  ROUTER,
  type Router,
} from './application/index.js';
import { InferenceController } from './interface/http/inference.controller.js';

/** Use case "completa la chat": orchestra auth, routing e provider. */
@Module({
  imports: [AccessModule, RoutingModule, ProvidersModule],
  controllers: [InferenceController],
  providers: [
    {
      provide: ROUTER,
      inject: [RoutingService],
      useFactory: (routing: RoutingService): Router => ({
        resolve: async (orgId, alias) =>
          (await routing.resolve(orgId, alias)).map((d) => ({
            deploymentId: d.id,
            providerId: d.providerId,
            providerModel: d.providerModel,
          })),
        listAliases: async (orgId) => (await routing.listAliases(orgId)).map((a) => a.alias),
      }),
    },
    {
      provide: PROVIDER_RESOLVER,
      inject: [ProviderService],
      useFactory: (providers: ProviderService): ProviderResolver => providers,
    },
    {
      provide: CompleteChat,
      inject: [ROUTER, PROVIDER_RESOLVER],
      useFactory: (r: Router, p: ProviderResolver) => new CompleteChat(r, p),
    },
    { provide: ListModels, inject: [ROUTER], useFactory: (r: Router) => new ListModels(r) },
  ],
})
export class InferenceModule {}
