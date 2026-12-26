import 'server-only';
import {
  getWebTextModelChain,
  getWebVisionModelChain,
  supportsJsonObjectResponseFormat,
  WEB_AI_CONFIG,
} from './aiConfig';
import { parseOrSalvageJson } from './jsonSalvage';

/**
 * Direct server-only OpenRouter helper.
 * Runs strictly on the Next.js server using process.env.OPENROUTER_API_KEY
 * (never bundled into client JS), using model chains from WEB_AI_CONFIG
 * and parseOrSalvageJson so multi-item scans never fail on truncation.
 */
const OPENROUTER_URL = 'https://openrouter.ai/api/v1/chat/completions';

export type OpenRouterFailureReason =
  | 'missing_key'
  | 'insufficient_credits'
  | 'auth_error'
  | 'rate_limited'
  | 'parse_error'
  | 'unavailable';

export async function callServerOpenRouterJsonDetailed<T>(opts: {
  systemPrompt: string;
  userPrompt: string;
  imageDataUrl?: string;
  maxTokens?: number;
  temperature?: number;
  timeoutMs?: number;
}): Promise<{ data: T; errorReason?: undefined } | { data: null; errorReason: OpenRouterFailureReason }> {
  const apiKey = (process.env.OPENROUTER_API_KEY || '').trim();
  if (!apiKey) {
    return { data: null, errorReason: 'missing_key' };
  }

  const isVision = Boolean(opts.imageDataUrl);
  const models = isVision ? getWebVisionModelChain() : getWebTextModelChain();

  const userContent = isVision
    ? [
        { type: 'text', text: opts.userPrompt },
        { type: 'image_url', image_url: { url: opts.imageDataUrl! } },
      ]
    : opts.userPrompt;

  const temp =
    typeof opts.temperature === 'number'
      ? opts.temperature
      : isVision
      ? 0.25
      : 0.7;
  const timeout = opts.timeoutMs || (isVision ? 22000 : 12000);
  const maxTokens = opts.maxTokens || (isVision ? WEB_AI_CONFIG.scanMaxTokens : 420);

  let saw402 = false;
  let saw401 = false;
  let saw429 = false;
  let sawParseFail = false;

  for (const model of models) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeout);
      const useResponseFormat = supportsJsonObjectResponseFormat(model);
      const res = await fetch(OPENROUTER_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
          'HTTP-Referer': 'https://mamadish.app',
          'X-Title': 'Mama Dish',
        },
        body: JSON.stringify({
          model,
          messages: [
            { role: 'system', content: opts.systemPrompt },
            { role: 'user', content: userContent },
          ],
          temperature: temp,
          max_tokens: maxTokens,
          ...(useResponseFormat ? { response_format: { type: 'json_object' } } : {}),
        }),
        signal: controller.signal,
        cache: 'no-store',
      });
      clearTimeout(timer);

      if (!res.ok) {
        if (res.status === 402) saw402 = true;
        else if (res.status === 401 || res.status === 403) saw401 = true;
        else if (res.status === 429) saw429 = true;
        continue;
      }

      const json = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const content = json?.choices?.[0]?.message?.content;
      const parsed = typeof content === 'string' ? parseOrSalvageJson<T>(content) : null;
      if (parsed) {
        return { data: parsed };
      }
      sawParseFail = true;
    } catch {
      // try next model in WEB_AI_CONFIG chain
    }
  }

  const errorReason: OpenRouterFailureReason = saw402
    ? 'insufficient_credits'
    : saw401
    ? 'auth_error'
    : saw429
    ? 'rate_limited'
    : sawParseFail
    ? 'parse_error'
    : 'unavailable';

  return { data: null, errorReason };
}

export async function callServerOpenRouterJson<T>(opts: {
  systemPrompt: string;
  userPrompt: string;
  imageDataUrl?: string;
  maxTokens?: number;
  temperature?: number;
  timeoutMs?: number;
}): Promise<T | null> {
  const res = await callServerOpenRouterJsonDetailed<T>(opts);
  return res.data;
}
