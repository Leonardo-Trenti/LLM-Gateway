/** Tipi del dominio per una chat completion, indipendenti dal formato di un singolo provider. */

export type ChatRole = 'system' | 'user' | 'assistant' | 'tool';

export interface ChatMessage {
  role: ChatRole;
  content: string;
  name?: string;
}

export interface ChatRequest {
  /** Nome del modello presso il provider (non l'alias del gateway). */
  model: string;
  messages: ChatMessage[];
  maxTokens?: number;
  temperature?: number;
  topP?: number;
  stop?: string[];
  user?: string;
}

export type FinishReason = 'stop' | 'length' | 'content_filter' | 'tool_calls' | null;

export interface TokenUsage {
  inputTokens: number;
  outputTokens: number;
}

export interface ChatResponse {
  id: string;
  model: string;
  created: number;
  content: string;
  finishReason: FinishReason;
  usage: TokenUsage;
}

/** Un frammento di risposta in streaming (M2). */
export interface ChatChunk {
  delta: string;
  finishReason: FinishReason;
  /** Presente solo nell'ultimo chunk, se il provider lo fornisce. */
  usage?: TokenUsage;
}
