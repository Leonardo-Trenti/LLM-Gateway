import { Body, Controller, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { z } from 'zod';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ZodValidationPipe } from '../../../../shared/http/index.js';
import { ApiAdminErrors, ApiZodBody } from '../../../../shared/openapi/zod-openapi.js';
import {
  ApiKeyAuthGuard,
  CurrentPrincipal,
  RequireScope,
} from '../../../access/interface/http/auth.guard.js';
import type { Principal } from '../../../access/domain/index.js';
import { ProviderService, type ProviderView } from '../../application/index.js';
import { PROVIDER_TYPES } from '../../domain/index.js';

const baseUrl = z.url({ protocol: /^https?$/ }).max(2048);

export const createProviderSchema = z.object({
  name: z.string().min(1).max(100),
  type: z.enum(PROVIDER_TYPES),
  base_url: baseUrl.nullable().default(null),
  api_key: z.string().min(1).max(4096).nullable().default(null),
  enabled: z.boolean().default(true),
});

export const updateProviderSchema = z
  .object({
    name: z.string().min(1).max(100).optional(),
    base_url: baseUrl.nullable().optional(),
    api_key: z.string().min(1).max(4096).nullable().optional(),
    enabled: z.boolean().optional(),
  })
  .refine((v) => Object.keys(v).length > 0, { message: 'almeno un campo da modificare' });

const toResponse = (p: ProviderView) => ({
  id: p.id,
  name: p.name,
  type: p.type,
  base_url: p.baseUrl,
  has_api_key: p.hasApiKey,
  enabled: p.enabled,
  created_at: p.createdAt.toISOString(),
});

/** La chiave del provider si può impostare ma non viene mai restituita. */
@Controller('admin/v1/providers')
@UseGuards(ApiKeyAuthGuard)
@RequireScope('admin')
@ApiTags('Provider')
@ApiBearerAuth()
@ApiAdminErrors()
export class AdminProvidersController {
  constructor(private readonly providers: ProviderService) {}

  @ApiZodBody(createProviderSchema)
  @Post()
  async create(
    @CurrentPrincipal() actor: Principal,
    @Body(new ZodValidationPipe(createProviderSchema)) body: z.output<typeof createProviderSchema>,
  ) {
    const provider = await this.providers.create(actor.keyId, {
      name: body.name,
      type: body.type,
      baseUrl: body.base_url,
      apiKey: body.api_key,
      enabled: body.enabled,
    });
    return toResponse(provider);
  }

  @Get()
  async list() {
    return { data: (await this.providers.list()).map(toResponse) };
  }

  @ApiZodBody(updateProviderSchema)
  @Patch(':id')
  async update(
    @CurrentPrincipal() actor: Principal,
    @Param('id', new ZodValidationPipe(z.uuid())) id: string,
    @Body(new ZodValidationPipe(updateProviderSchema)) body: z.output<typeof updateProviderSchema>,
  ) {
    const provider = await this.providers.update(actor.keyId, id, {
      ...(body.name !== undefined ? { name: body.name } : {}),
      ...(body.base_url !== undefined ? { baseUrl: body.base_url } : {}),
      ...(body.api_key !== undefined ? { apiKey: body.api_key } : {}),
      ...(body.enabled !== undefined ? { enabled: body.enabled } : {}),
    });
    return toResponse(provider);
  }
}
