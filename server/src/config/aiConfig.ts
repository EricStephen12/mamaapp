import dotenv from 'dotenv';
import path from 'path';

dotenv.config();
dotenv.config({ path: path.resolve(process.cwd(), 'server/.env') });

export type VideoProviderMode = 'rapidapi_cached_proxy' | 'owned_mp4' | 'disabled';

function parseVideoMode(raw?: string): VideoProviderMode {
  if (raw === 'owned_mp4' || raw === 'disabled' || raw === 'rapidapi_cached_proxy') {
    return raw;
  }
  return 'rapidapi_cached_proxy';
}

/**
 * Central Server AI & Video Configuration.
 * Keep all model slugs, token caps, and video-source switches here (overridable via env).
 */
export const AI_CONFIG = {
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
  freeScanLimit: Math.max(1, Number(process.env.FREE_SCAN_LIMIT) || 2),

  videoProviderMode: parseVideoMode(process.env.VIDEO_PROVIDER_MODE?.trim()),
  /**
   * Policy guard: Never extract frames from TikTok videos.
   * Mama uses caption, ingredients, pantry, calendar, and user memory instead.
   */
  allowTikTokFrameExtraction: false as const,
};

export function getVisionModelChain(): string[] {
  return Array.from(
    new Set([
      AI_CONFIG.visionPrimaryModel,
      AI_CONFIG.visionFastModel,
      AI_CONFIG.visionFallbackModel,
    ].filter(Boolean))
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
