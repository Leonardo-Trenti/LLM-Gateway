import { Body, Controller, Get, HttpCode, Param, Patch, Post, UseGuards } from '@nestjs/common';
import type { z } from 'zod';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ZodValidationPipe } from '../../../../shared/http/index.js';
import { ApiAdminErrors, ApiZodBody } from '../../../../shared/openapi/zod-openapi.js';
import { ApiKeyService, TeamService } from '../../application/index.js';
import type { Principal } from '../../domain/index.js';
import { ApiKeyAuthGuard, CurrentPrincipal, RequireScope } from './auth.guard.js';
import {
  createApiKeySchema,
  createTeamSchema,
  rotateApiKeySchema,
  toApiKeyResponse,
  toTeamResponse,
  updateTeamSchema,
  uuidParamSchema,
} from './dto.js';

const uuidPipe = new ZodValidationPipe(uuidParamSchema);

@Controller('admin/v1')
@UseGuards(ApiKeyAuthGuard)
@RequireScope('admin')
@ApiTags('Teams e chiavi')
@ApiBearerAuth()
@ApiAdminErrors()
export class AdminAccessController {
  constructor(
    private readonly teams: TeamService,
    private readonly keys: ApiKeyService,
  ) {}

  @ApiZodBody(createTeamSchema)
  @Post('teams')
  async createTeam(
    @CurrentPrincipal() actor: Principal,
    @Body(new ZodValidationPipe(createTeamSchema)) body: z.output<typeof createTeamSchema>,
  ) {
    const team = await this.teams.create(actor, {
      name: body.name,
      monthlyBudgetMicros: body.monthly_budget_micros,
    });
    return toTeamResponse(team);
  }

  @Get('teams')
  async listTeams(@CurrentPrincipal() actor: Principal) {
    return { data: (await this.teams.list(actor)).map(toTeamResponse) };
  }

  @ApiZodBody(updateTeamSchema)
  @Patch('teams/:id')
  async updateTeam(
    @CurrentPrincipal() actor: Principal,
    @Param('id', uuidPipe) id: string,
    @Body(new ZodValidationPipe(updateTeamSchema)) body: z.output<typeof updateTeamSchema>,
  ) {
    const team = await this.teams.update(actor, id, {
      ...(body.name !== undefined ? { name: body.name } : {}),
      ...(body.monthly_budget_micros !== undefined
        ? { monthlyBudgetMicros: body.monthly_budget_micros }
        : {}),
    });
    return toTeamResponse(team);
  }

  @ApiZodBody(createApiKeySchema)
  @Post('teams/:id/keys')
  async createKey(
    @CurrentPrincipal() actor: Principal,
    @Param('id', uuidPipe) teamId: string,
    @Body(new ZodValidationPipe(createApiKeySchema)) body: z.output<typeof createApiKeySchema>,
  ) {
    const issued = await this.keys.create(actor, teamId, {
      name: body.name,
      scopes: body.scopes,
      rpmLimit: body.rpm_limit,
      tpmLimit: body.tpm_limit,
      monthlyBudgetMicros: body.monthly_budget_micros,
      allowedAliases: body.allowed_aliases,
      expiresAt: body.expires_at,
    });
    // La chiave in chiaro compare solo in questa risposta (RF-03).
    return { ...toApiKeyResponse(issued.key), key: issued.plaintext };
  }

  @Get('teams/:id/keys')
  async listKeys(@CurrentPrincipal() actor: Principal, @Param('id', uuidPipe) teamId: string) {
    return { data: (await this.keys.list(actor, teamId)).map(toApiKeyResponse) };
  }

  @Post('keys/:id/revoke')
  @HttpCode(200)
  async revokeKey(@CurrentPrincipal() actor: Principal, @Param('id', uuidPipe) id: string) {
    return toApiKeyResponse(await this.keys.revoke(actor, id));
  }

  @ApiZodBody(rotateApiKeySchema)
  @Post('keys/:id/rotate')
  async rotateKey(
    @CurrentPrincipal() actor: Principal,
    @Param('id', uuidPipe) id: string,
    @Body(new ZodValidationPipe(rotateApiKeySchema)) body: z.output<typeof rotateApiKeySchema>,
  ) {
    const rotated = await this.keys.rotate(actor, id, body.grace_seconds);
    return {
      ...toApiKeyResponse(rotated.key),
      key: rotated.plaintext,
      previous: toApiKeyResponse(rotated.previous),
    };
  }
}
