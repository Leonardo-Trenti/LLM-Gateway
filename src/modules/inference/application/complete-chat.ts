import type { ApiKey } from '../../access/domain/index.js';
import type { ChatMessage, ChatResponse } from '../../providers/domain/index.js';
import { AllProvidersUnavailableError } from '../../routing/domain/index.js';
import type { ProviderResolver, Router } from './ports.js';

export interface CompleteChatCommand {
  key: ApiKey;
  /** Alias del gateway richiesto dal client nel campo "model". */
  alias: string;
  messages: ChatMessage[];
  maxTokens?: number;
  temperature?: number;
  topP?: number;
  stop?: string[];
  user?: string;
}

export interface CompleteChatResult {
  response: ChatResponse;
  deploymentId: string;
}

/**
 * Use case "completa la chat": orchestra i passi della pipeline (sezione 5.2).
 * In M1: autorizzazione dell'alias → router → primo deployment disponibile → provider.
 * Rate limit, budget, cache, fallback e metering si aggiungono come passi nelle milestone successive.
 */
export class CompleteChat {
  constructor(
    private readonly router: Router,
    private readonly providers: ProviderResolver,
  ) {}

  async execute(command: CompleteChatCommand, signal: AbortSignal): Promise<CompleteChatResult> {
    command.key.assertCanUseAlias(command.alias);
    const candidates = await this.router.resolve(command.key.orgId, command.alias);

    for (const candidate of candidates) {
      const provider = await this.providers.resolve(candidate.providerId);
      if (!provider) continue; // provider disabilitato: si passa al successivo
      const response = await provider.complete(
        {
          model: candidate.providerModel,
          messages: command.messages,
          ...(command.maxTokens !== undefined ? { maxTokens: command.maxTokens } : {}),
          ...(command.temperature !== undefined ? { temperature: command.temperature } : {}),
          ...(command.topP !== undefined ? { topP: command.topP } : {}),
          ...(command.stop ? { stop: command.stop } : {}),
          ...(command.user ? { user: command.user } : {}),
        },
        signal,
      );
      return { response, deploymentId: candidate.deploymentId };
    }

    throw new AllProvidersUnavailableError(command.alias, 0);
  }
}

/** GET /v1/models: gli alias dell'organizzazione che la chiave può usare. */
export class ListModels {
  constructor(private readonly router: Router) {}

  async execute(key: ApiKey): Promise<string[]> {
    const aliases = await this.router.listAliases(key.orgId);
    return aliases.filter((alias) => key.canUseAlias(alias));
  }
}
