import { z } from 'zod';
import { config } from '../config/index.js';
import { ProviderError } from './provider-log.js';

export type TextProvider = 'mistral' | 'gemini';

/** Share the feature’s existing timeout budget across the configured providers. */
export function textProviderAttempts(budgetMs: number) {
  const providers: TextProvider[] = [];
  if (config.MISTRAL_API_KEY && config.MISTRAL_MODEL) providers.push('mistral');
  if (config.GEMINI_API_KEY && config.GEMINI_MODEL) providers.push('gemini');
  return providers.map(provider => ({ provider, timeoutMs: Math.floor(budgetMs / providers.length) }));
}

const mistralEnvelope = z.object({
  choices: z.array(z.object({ message: z.object({ content: z.string().min(1) }) })).min(1),
});
const geminiEnvelope = z.object({
  candidates: z.array(z.object({ content: z.object({ parts: z.array(z.object({ text: z.string().min(1) })).min(1) }) })).min(1),
});

export async function requestModelJson(provider: TextProvider, instruction: string, context: string,
  options: { timeoutMs: number; temperature: number; maxTokens?: number }
): Promise<{ json: unknown; model: string }> {
  const mistral = provider === 'mistral';
  const model = mistral ? config.MISTRAL_MODEL : (process.env.GEMINI_MODEL || config.GEMINI_MODEL);
  const url = mistral ? 'https://api.mistral.ai/v1/chat/completions'
    : `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (mistral) headers.Authorization = 'Bearer ' + config.MISTRAL_API_KEY;
  else headers['x-goog-api-key'] = config.GEMINI_API_KEY;
  const body = mistral ? {
    model, temperature: options.temperature, max_tokens: options.maxTokens, response_format: { type: 'json_object' },
    messages: [{ role: 'system', content: instruction }, { role: 'user', content: context }],
  } : {
    contents: [{ role: 'user', parts: [{ text: `${instruction}\n\nContext Data:\n${context}` }] }],
    generationConfig: { temperature: options.temperature, responseMimeType: 'application/json', maxOutputTokens: options.maxTokens },
  };
  const response = await fetch(url, {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(options.timeoutMs), headers, body: JSON.stringify(body),
  });
  if (!response.ok) {
    throw new ProviderError(provider, `${mistral ? 'Mistral' : 'Gemini'} HTTP error ${response.status}`, response.status);
  }
  const envelope: unknown = await response.json();
  const content = mistral ? mistralEnvelope.parse(envelope).choices[0].message.content
    : geminiEnvelope.parse(envelope).candidates[0].content.parts[0].text;
  return { model, json: JSON.parse(content) as unknown };
}
