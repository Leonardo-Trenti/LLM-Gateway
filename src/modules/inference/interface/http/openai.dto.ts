import { z } from 'zod';
import type { ChatMessage } from '../../../providers/domain/index.js';

/** Limiti di input (sezione 8): proteggono dai payload abnormi. */
export const MAX_MESSAGES = 256;
export const MAX_MESSAGE_CHARS = 200_000;

const textPart = z.object({ type: z.literal('text'), text: z.string() });

/** Il contenuto può essere una stringa o, come in OpenAI, una lista di parti di testo. */
const content = z
  .union([z.string().max(MAX_MESSAGE_CHARS), z.array(textPart).min(1)])
  .transform((value) => (typeof value === 'string' ? value : value.map((p) => p.text).join('')));

const message = z.object({
  role: z.enum(['system', 'user', 'assistant', 'tool', 'developer']),
  content: content.nullable().transform((v) => v ?? ''),
  name: z.string().max(64).optional(),
});

export const chatCompletionSchema = z
  .object({
    model: z.string().min(1).max(64),
    messages: z.array(message).min(1).max(MAX_MESSAGES),
    max_tokens: z.number().int().positive().optional(),
    max_completion_tokens: z.number().int().positive().optional(),
    temperature: z.number().min(0).max(2).optional(),
    top_p: z.number().min(0).max(1).optional(),
    stop: z.union([z.string(), z.array(z.string()).max(4)]).optional(),
    n: z.literal(1).optional(),
    stream: z.boolean().optional(),
    user: z.string().max(256).optional(),
  })
  // Gli altri campi OpenAI non supportati vengono ignorati, come fanno molti provider compatibili.
  .loose();

export type ChatCompletionBody = z.output<typeof chatCompletionSchema>;

/** "developer" è il nuovo nome OpenAI per i messaggi di sistema. */
export function toChatMessages(body: ChatCompletionBody): ChatMessage[] {
  return body.messages.map((m) => ({
    role: m.role === 'developer' ? 'system' : m.role,
    content: m.content,
    ...(m.name ? { name: m.name } : {}),
  }));
}
