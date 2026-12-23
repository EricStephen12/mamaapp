import 'server-only';

/**
 * Direct server-only OpenRouter helper.
 * Runs strictly on the Next.js Node server using process.env.OPENROUTER_API_KEY
 * (never bundled into client JS) when the upstream Render server's key hasn't been refreshed yet.
 */
const OPENROUTER_URL = 'https://openrouter.ai/api/v1/chat/completions';

function extractJson<T>(raw: string): T | null {
  if (!raw || typeof raw !== 'string') return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    const cleaned = raw
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/```$/i, '')
      .trim();
    const s = cleaned.indexOf('{');
    const e = cleaned.lastIndexOf('}');
    if (s !== -1 && e > s) {
      try {
        return JSON.parse(cleaned.slice(s, e + 1)) as T;
      } catch {
        return null;
      }
    }
    return null;
  }
}

export async function callServerOpenRouterJson<T>(opts: {
  systemPrompt: string;
  userPrompt: string;
  imageDataUrl?: string;
  maxTokens?: number;
  temperature?: number;
  timeoutMs?: number;
}): Promise<T | null> {
  const apiKey = (process.env.OPENROUTER_API_KEY || '').trim();
  if (!apiKey) return null;

  const isVision = Boolean(opts.imageDataUrl);
  const models = isVision
    ? [
        'google/gemini-2.0-flash-001',
        'openai/gpt-4o-mini',
        'meta-llama/llama-3.2-11b-vision-instruct',
      ]
    : [
        'google/gemini-2.0-flash-001',
        'openai/gpt-4o-mini',
        'meta-llama/llama-3.3-70b-instruct',
      ];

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
      ? 0.3
      : 0.72;
  const timeout = opts.timeoutMs || 11000;

  for (const model of models) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeout);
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
          max_tokens: opts.maxTokens || 320,
          response_format: { type: 'json_object' },
        }),
        signal: controller.signal,
        cache: 'no-store',
      });
      clearTimeout(timer);

      if (!res.ok) continue;
      const json = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const content = json?.choices?.[0]?.message?.content;
      const parsed = typeof content === 'string' ? extractJson<T>(content) : null;
      if (parsed) return parsed;
    } catch {
      // try next model
    }
  }

  return null;
}
