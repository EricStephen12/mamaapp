import dotenv from 'dotenv';
import path from 'path';

dotenv.config();
dotenv.config({ path: path.resolve(process.cwd(), 'server/.env') });

export type VideoProviderMode =
  | 'rapidapi_cached_proxy'
  | 'cache_only'
  | 'owned_mp4'
  | 'disabled';

function cleanEnv(val?: string): string {
  return (val || '').trim().replace(/^['"]|['"]$/g, '').trim();
}

function isTruthyEnv(val?: string): boolean {
  const v = cleanEnv(val).toLowerCase();
  return v === 'true' || v === '1' || v === 'yes';
}

function isFalsyEnv(val?: string): boolean {
  const v = cleanEnv(val).toLowerCase();
  return v === 'false' || v === '0' || v === 'no';
}

function resolveVideoMode(): VideoProviderMode {
  const raw = cleanEnv(process.env.VIDEO_PROVIDER_MODE).toLowerCase();
  if (raw === 'owned_mp4' || raw === 'disabled' || raw === 'cache_only') {
    return raw;
  }
  const allowRaw = process.env.ALLOW_LIVE_RAPIDAPI_SEARCH;
  if (isFalsyEnv(allowRaw)) {
    return 'cache_only';
  }
  const hasRapidKey = Boolean(cleanEnv(process.env.RAPIDAPI_KEY));
  if (isTruthyEnv(allowRaw) || raw === 'rapidapi_cached_proxy' || hasRapidKey) {
    return 'rapidapi_cached_proxy';
  }
  return 'cache_only';
}

/**
 * Central Server AI & Video Configuration.
 * Uses getters so live runtime env changes are always respected.
 */
export const AI_CONFIG = {
  get visionPrimaryModel(): string {
    return cleanEnv(process.env.VISION_PRIMARY_MODEL) || 'anthropic/claude-sonnet-5.6';
  },
  get visionFastModel(): string {
    return cleanEnv(process.env.VISION_FAST_MODEL) || 'anthropic/claude-haiku-5.5';
  },
  get visionFallbackModel(): string {
    return cleanEnv(process.env.VISION_FALLBACK_MODEL) || 'google/gemini-2.5-flash-lite';
  },

  get textPrimaryModel(): string {
    return cleanEnv(process.env.MAMA_CHAT_MODEL) || 'anthropic/claude-haiku-5.5';
  },
  textFallbackModels: [
    'meta-llama/llama-3.3-70b-instruct',
    'google/gemini-2.5-flash-lite',
  ] as string[],

  get scanMaxTokens(): number {
    return Math.max(600, Number(cleanEnv(process.env.SCAN_MAX_TOKENS)) || 1400);
  },
  get scanMaxItems(): number {
    return Math.max(8, Number(cleanEnv(process.env.SCAN_MAX_ITEMS)) || 18);
  },
  get freeScanLimit(): number {
    return Math.max(1, Number(cleanEnv(process.env.FREE_SCAN_LIMIT)) || 2);
  },
  get dailyIpScanCap(): number {
    return Math.max(1, Number(cleanEnv(process.env.DAILY_IP_SCAN_CAP)) || 40);
  },
  get dailyGlobalScanCap(): number {
    return Math.max(1, Number(cleanEnv(process.env.DAILY_GLOBAL_SCAN_CAP)) || 100);
  },
  get internalProxySecret(): string {
    return cleanEnv(process.env.MAMA_INTERNAL_PROXY_SECRET);
  },

  get videoProviderMode(): VideoProviderMode {
    return resolveVideoMode();
  },
  /**
   * Policy guard: Never extract frames from TikTok videos.
   * Mama uses caption, ingredients, pantry, calendar, and user memory instead.
   */
  allowTikTokFrameExtraction: false as const,
};

export function getVisionModelChain(): string[] {
  return Array.from(
    new Set(
      [
        AI_CONFIG.visionPrimaryModel,
        AI_CONFIG.visionFastModel,
        AI_CONFIG.visionFallbackModel,
      ].filter(Boolean)
    )
  );
}

export function getTextModelChain(): string[] {
  return Array.from(
    new Set([AI_CONFIG.textPrimaryModel, ...AI_CONFIG.textFallbackModels].filter(Boolean))
  );
}

/**
 * OpenAI-style `response_format: { type: 'json_object' }` is not uniformly supported
 * across all Anthropic provider endpoints on OpenRouter; omit it for `anthropic/*`.
 */
export function supportsJsonObjectResponseFormat(modelId: string): boolean {
  return !modelId.toLowerCase().startsWith('anthropic/');
}
