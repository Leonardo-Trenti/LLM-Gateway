import { Body, Controller, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { z } from 'zod';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ZodValidationPipe } from '../../../../shared/http/index.js';
import { ApiAdminErrors, ApiZodBody } from '../../../../shared/openapi/zod-openapi.js';
import type { Principal } from '../../../access/domain/index.js';
import {
  ApiKeyAuthGuard,
  CurrentPrincipal,
  RequireScope,
} from '../../../access/interface/http/auth.guard.js';
import { microsSchema } from '../../../access/interface/http/dto.js';
import { RoutingService } from '../../application/index.js';
import type { DeploymentProps, ModelAliasProps } from '../../domain/index.js';

const deploymentFields = {
  provider_model: z.string().min(1).max(200),
  input_price_micros_per_mtok: microsSchema,
  output_price_micros_per_mtok: microsSchema,
  context_window: z.number().int().positive(),
  enabled: z.boolean(),
};

export const createDeploymentSchema = z.object({
  provider_id: z.uuid(),
  ...deploymentFields,
  enabled: deploymentFields.enabled.default(true),
});

export const updateDeploymentSchema = z
  .object(deploymentFields)
  .partial()
  .refine((v) => Object.keys(v).length > 0, { message: 'almeno un campo da modificare' });

const routesSchema = z
  .array(z.object({ deployment_id: z.uuid(), priority: z.number().int().min(0).max(32767) }))
  .min(1)
  .max(10);

export const createAliasSchema = z.object({
  alias: z.string().min(1).max(64),
  routes: routesSchema,
});
export const updateAliasSchema = z.object({ routes: routesSchema });

const toRoutes = (routes: z.output<typeof routesSchema>) =>
  routes.map((r) => ({ deploymentId: r.deployment_id, priority: r.priority }));

const toDeploymentResponse = (d: DeploymentProps) => ({
  id: d.id,
  provider_id: d.providerId,
  provider_model: d.providerModel,
  input_price_micros_per_mtok: Number(d.inputPriceMicrosPerMtok),
  output_price_micros_per_mtok: Number(d.outputPriceMicrosPerMtok),
  context_window: d.contextWindow,
  enabled: d.enabled,
});

const toAliasResponse = (a: ModelAliasProps) => ({
  id: a.id,
  alias: a.alias,
  routes: a.routes.map((r) => ({ deployment_id: r.deploymentId, priority: r.priority })),
});

const uuidPipe = new ZodValidationPipe(z.uuid());

@Controller('admin/v1')
@UseGuards(ApiKeyAuthGuard)
@RequireScope('admin')
@ApiTags('Deployment e alias')
@ApiBearerAuth()
@ApiAdminErrors()
export class AdminRoutingController {
  constructor(private readonly routing: RoutingService) {}

  @ApiZodBody(createDeploymentSchema)
  @Post('deployments')
  async createDeployment(
    @CurrentPrincipal() actor: Principal,
    @Body(new ZodValidationPipe(createDeploymentSchema))
    body: z.output<typeof createDeploymentSchema>,
  ) {
    const d = await this.routing.createDeployment(actor, {
      providerId: body.provider_id,
      providerModel: body.provider_model,
      inputPriceMicrosPerMtok: body.input_price_micros_per_mtok,
      outputPriceMicrosPerMtok: body.output_price_micros_per_mtok,
      contextWindow: body.context_window,
      enabled: body.enabled,
    });
    return toDeploymentResponse(d);
  }

  @Get('deployments')
  async listDeployments() {
    return { data: (await this.routing.listDeployments()).map(toDeploymentResponse) };
  }

  @ApiZodBody(updateDeploymentSchema)
  @Patch('deployments/:id')
  async updateDeployment(
    @CurrentPrincipal() actor: Principal,
    @Param('id', uuidPipe) id: string,
    @Body(new ZodValidationPipe(updateDeploymentSchema))
    body: z.output<typeof updateDeploymentSchema>,
  ) {
    const d = await this.routing.updateDeployment(actor, id, {
      ...(body.provider_model !== undefined ? { providerModel: body.provider_model } : {}),
      ...(body.input_price_micros_per_mtok !== undefined
        ? { inputPriceMicrosPerMtok: body.input_price_micros_per_mtok }
        : {}),
      ...(body.output_price_micros_per_mtok !== undefined
        ? { outputPriceMicrosPerMtok: body.output_price_micros_per_mtok }
        : {}),
      ...(body.context_window !== undefined ? { contextWindow: body.context_window } : {}),
      ...(body.enabled !== undefined ? { enabled: body.enabled } : {}),
    });
    return toDeploymentResponse(d);
  }

  @ApiZodBody(createAliasSchema)
  @Post('aliases')
  async createAlias(
    @CurrentPrincipal() actor: Principal,
    @Body(new ZodValidationPipe(createAliasSchema)) body: z.output<typeof createAliasSchema>,
  ) {
    return toAliasResponse(
      await this.routing.createAlias(actor, body.alias, toRoutes(body.routes)),
    );
  }

  @Get('aliases')
  async listAliases(@CurrentPrincipal() actor: Principal) {
    return { data: (await this.routing.listAliases(actor.orgId)).map(toAliasResponse) };
  }

  @ApiZodBody(updateAliasSchema)
  @Patch('aliases/:id')
  async updateAlias(
    @CurrentPrincipal() actor: Principal,
    @Param('id', uuidPipe) id: string,
    @Body(new ZodValidationPipe(updateAliasSchema)) body: z.output<typeof updateAliasSchema>,
  ) {
    return toAliasResponse(await this.routing.updateAliasRoutes(actor, id, toRoutes(body.routes)));
  }
}
