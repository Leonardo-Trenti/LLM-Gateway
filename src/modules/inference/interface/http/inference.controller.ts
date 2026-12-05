import { Body, Controller, Get, HttpCode, Post, Req, Res, UseGuards } from '@nestjs/common';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { ValidationError } from '../../../../shared/kernel/index.js';
import { ZodValidationPipe } from '../../../../shared/http/index.js';
import type { Principal } from '../../../access/domain/index.js';
import {
  ApiKeyAuthGuard,
  CurrentPrincipal,
  RequireScope,
} from '../../../access/interface/http/auth.guard.js';
import { CompleteChat, ListModels } from '../../application/index.js';
import { type ChatCompletionBody, chatCompletionSchema, toChatMessages } from './openai.dto.js';

/** Data plane compatibile con OpenAI (ADR 0003). */
@Controller('v1')
@UseGuards(ApiKeyAuthGuard)
@RequireScope('inference')
export class InferenceController {
  constructor(
    private readonly completeChat: CompleteChat,
    private readonly listModels: ListModels,
  ) {}

  @Post('chat/completions')
  @HttpCode(200)
  async chatCompletions(
    @CurrentPrincipal() principal: Principal,
    @Body(new ZodValidationPipe(chatCompletionSchema)) body: ChatCompletionBody,
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    if (body.stream) {
      // Lo streaming SSE arriva con la milestone M2.
      throw new ValidationError('Lo streaming non è ancora supportato', [
        { path: 'stream', message: 'non supportato' },
      ]);
    }

    // Se il client si disconnette, l'annullamento arriva fino alla chiamata al provider:
    // non si pagano token che nessuno leggerà (sezione 5.4).
    const controller = new AbortController();
    const onClose = () => {
      if (!reply.raw.writableFinished) controller.abort();
    };
    request.raw.once('close', onClose);

    const maxTokens = body.max_completion_tokens ?? body.max_tokens;
    try {
      const { response, deploymentId } = await this.completeChat.execute(
        {
          key: principal.key,
          alias: body.model,
          messages: toChatMessages(body),
          ...(maxTokens !== undefined ? { maxTokens } : {}),
          ...(body.temperature !== undefined ? { temperature: body.temperature } : {}),
          ...(body.top_p !== undefined ? { topP: body.top_p } : {}),
          ...(body.stop !== undefined
            ? { stop: typeof body.stop === 'string' ? [body.stop] : body.stop }
            : {}),
          ...(body.user !== undefined ? { user: body.user } : {}),
        },
        controller.signal,
      );

      void reply.header('x-gateway-provider', deploymentId);
      void reply.header('x-gateway-cache', 'MISS');
      return {
        id: `chatcmpl-${String(request.id)}`,
        object: 'chat.completion',
        created: response.created,
        // Il client vede l'alias che ha chiesto, non il modello reale.
        model: body.model,
        choices: [
          {
            index: 0,
            message: { role: 'assistant', content: response.content },
            finish_reason: response.finishReason,
            logprobs: null,
          },
        ],
        usage: {
          prompt_tokens: response.usage.inputTokens,
          completion_tokens: response.usage.outputTokens,
          total_tokens: response.usage.inputTokens + response.usage.outputTokens,
        },
      };
    } finally {
      request.raw.off('close', onClose);
    }
  }

  @Get('models')
  async models(@CurrentPrincipal() principal: Principal) {
    const aliases = await this.listModels.execute(principal.key);
    return {
      object: 'list',
      data: aliases.map((id) => ({ id, object: 'model', created: 0, owned_by: 'llm-gateway' })),
    };
  }
}
