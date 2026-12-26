import 'server-only';

export type VideoProviderMode = 'rapidapi_cached_proxy' | 'owned_mp4' | 'disabled';

function parseVideoMode(raw?: string): VideoProviderMode {
  if (raw === 'owned_mp4' || raw === 'disabled' || raw === 'rapidapi_cached_proxy') {
    return raw;
  }
  return 'rapidapi_cached_proxy';
}

/**
 * Central Web Server AI & Video Configuration.
 * All model IDs, token budgets, and video provider switches live here and read from env.
 */
export const WEB_AI_CONFIG = {
  visionPrimaryModel:
    (process.env.VISION_PRIMARY_MODEL || '').trim() || 'anthropic/claude-sonnet-5.6',
  visionFastModel:
    (process.env.VISION_FAST_MODEL || '').trim() || 'anthropic/claude-haiku-5.5',
  visionFallbackModel:
    (process.env.VISION_FALLBACK_MODEL || '').trim() || 'google/gemini-2.5-flash-lite',

  textPrimaryModel:
    (process.env.MAMA_CHAT_MODEL || '').trim() || 'anthropic/claude-haiku-5.5',
  textFallbackModels: [
    'meta-llama/llama-3.3-70b-instruct',
    'google/gemini-2.5-flash-lite',
  ],

  scanMaxTokens: Math.max(600, Number(process.env.SCAN_MAX_TOKENS) || 1400),
  scanMaxItems: Math.max(8, Number(process.env.SCAN_MAX_ITEMS) || 18),

  freeGuestScanLimit: Math.max(1, Number(process.env.FREE_SCAN_LIMIT) || 2),

  videoProviderMode: parseVideoMode(process.env.VIDEO_PROVIDER_MODE?.trim()),
  /**
   * Policy guard: Never extract frames from TikTok videos.
   * Mama uses caption, ingredients, pantry, calendar, and user memory instead.
   */
  allowTikTokFrameExtraction: false as const,
};

export function getWebVisionModelChain(): string[] {
  return Array.from(
    new Set(
      [
        WEB_AI_CONFIG.visionPrimaryModel,
        WEB_AI_CONFIG.visionFastModel,
        WEB_AI_CONFIG.visionFallbackModel,
      ].filter(Boolean)
    )
  );
}

export function getWebTextModelChain(): string[] {
  return Array.from(
    new Set([WEB_AI_CONFIG.textPrimaryModel, ...WEB_AI_CONFIG.textFallbackModels].filter(Boolean))
  );
}

export function supportsJsonObjectResponseFormat(modelId: string): boolean {
  return !modelId.toLowerCase().startsWith('anthropic/');
}
