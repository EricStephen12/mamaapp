import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { apiClient } from './api/client';

export interface MealVideoData {
  id: string;
  videoUrl: string;
  coverUrl: string;
  title: string;
  duration: number;
  author: {
    nickname: string;
    unique_id: string;
    avatar?: string;
  };
  cached?: boolean;
  alternates?: MealVideoData[];
}

interface CachedVideoEntry {
  data: MealVideoData;
  fetchedAt: number;
}

const CLIENT_CACHE_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours (within TikTok signed URL TTL)
const VIDEO_STORAGE_KEY = 'mama_video_cache_v2';
const MAX_PERSISTED_VIDEOS = 28;

const videoResolutionCache = new Map<string, CachedVideoEntry>();
const negativeLookupCache = new Map<string, number>();
const pendingFetches = new Map<string, Promise<MealVideoData | null>>();
let hydratedFromDisk = false;

function normalizeDishKey(dishTitle: string): string {
  return (
    dishTitle
      .toLowerCase()
      .replace(
        /\b(mama'?s|smoky|party|special|ultimate|classic|quick|easy|authentic|homemade|delicious|crispy|spicy|sizzled|warm|fresh|street|style|bowl|plate|skillet|one-?pan|1-?pan)\b/gi,
        ''
      )
      .replace(/[^a-z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim() || dishTitle.toLowerCase().trim()
  );
}

function makeClientCacheKey(
  dishTitle: string,
  options?: { goal?: string; mode?: string }
): string {
  const base = normalizeDishKey(dishTitle);
  if (!base) return '';
  const modeTag = options?.mode === 'outside' ? 'out' : 'home';
  const goalTag = options?.goal && options.goal !== 'balanced' ? options.goal : 'gen';
  return `${base}__${modeTag}_${goalTag}`;
}

async function persistVideoCacheToDisk(): Promise<void> {
  try {
    const now = Date.now();
    const entries: [string, CachedVideoEntry][] = [];
    videoResolutionCache.forEach((val, key) => {
      if (now - val.fetchedAt < CLIENT_CACHE_TTL_MS && val.data?.videoUrl) {
        entries.push([key, val]);
      }
    });
    const trimmed = entries
      .sort((a, b) => b[1].fetchedAt - a[1].fetchedAt)
      .slice(0, MAX_PERSISTED_VIDEOS);
    const json = JSON.stringify(trimmed);

    if (Platform.OS === 'web') {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(VIDEO_STORAGE_KEY, json);
      }
      return;
    }
    const options =
      Platform.OS === 'ios'
        ? { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY }
        : undefined;
    await SecureStore.setItemAsync(VIDEO_STORAGE_KEY, json, options);
  } catch {
    // Best-effort disk cache
  }
}

export const VideoService = {
  async hydrateCache(): Promise<void> {
    if (hydratedFromDisk) return;
    hydratedFromDisk = true;
    try {
      const raw =
        Platform.OS === 'web'
          ? typeof localStorage !== 'undefined'
            ? localStorage.getItem(VIDEO_STORAGE_KEY)
            : null
          : await SecureStore.getItemAsync(VIDEO_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as [string, CachedVideoEntry][];
      if (!Array.isArray(parsed)) return;
      const now = Date.now();
      for (const [key, entry] of parsed) {
        if (
          typeof key === 'string' &&
          entry?.data?.videoUrl &&
          now - entry.fetchedAt < CLIENT_CACHE_TTL_MS
        ) {
          videoResolutionCache.set(key, entry);
        }
      }
    } catch {
      // Ignore corrupt cache
    }
  },

  /**
   * Resolves a real cooking video with L1 memory + L2 persisted disk cache + single-flight dedupe.
   */
  async resolveCookingVideo(
    dishTitle: string,
    ingredients?: string[],
    options?: { forceFresh?: boolean; goal?: string; mode?: string }
  ): Promise<MealVideoData | null> {
    await this.hydrateCache();
    const key = makeClientCacheKey(dishTitle, options);
    if (!key) return null;

    const forceFresh = Boolean(options?.forceFresh);

    // 1. Fresh positive hit (0ms)
    if (!forceFresh) {
      const cached = videoResolutionCache.get(key);
      if (cached && Date.now() - cached.fetchedAt < CLIENT_CACHE_TTL_MS) {
        return cached.data;
      }

      // Short 3-min negative cache so unmatched titles don't re-hammer RapidAPI
      const negAt = negativeLookupCache.get(key);
      if (negAt && Date.now() - negAt < 3 * 60 * 1000) {
        return null;
      }
    } else {
      // If we already cached alternate creators for this dish, promote the next one instantaneously!
      const existing = videoResolutionCache.get(key)?.data;
      if (existing?.alternates && existing.alternates.length > 0) {
        const [nextAlt, ...remaining] = existing.alternates;
        const promoted: MealVideoData = { ...nextAlt, alternates: remaining };
        videoResolutionCache.set(key, { data: promoted, fetchedAt: Date.now() });
        persistVideoCacheToDisk().catch(() => {});
        return promoted;
      }
      videoResolutionCache.delete(key);
      negativeLookupCache.delete(key);
    }

    // 2. Single-flight deduplication
    if (!forceFresh && pendingFetches.has(key)) {
      return pendingFetches.get(key)!;
    }

    const fetchPromise = (async () => {
      try {
        const response = await apiClient<{
          success: boolean;
          video: MealVideoData | null;
          alternates?: MealVideoData[];
        }>('/api/videos/search', {
          method: 'POST',
          skipAuth: true,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            dish: dishTitle,
            ingredients,
            forceRefresh: forceFresh || undefined,
            goal: options?.goal,
            mode: options?.mode,
          }),
          timeoutMs: 20000,
        });

        const rawVideo =
          response?.success && response?.video?.videoUrl ? response.video : null;
        const videoData = rawVideo
          ? {
              ...rawVideo,
              alternates:
                Array.isArray(response?.alternates) && response.alternates.length > 0
                  ? response.alternates
                  : rawVideo.alternates,
            }
          : null;
        if (videoData) {
          videoResolutionCache.set(key, { data: videoData, fetchedAt: Date.now() });
          persistVideoCacheToDisk().catch(() => {});
        } else {
          negativeLookupCache.set(key, Date.now());
        }
        return videoData;
      } catch {
        return null;
      } finally {
        pendingFetches.delete(key);
      }
    })();

    pendingFetches.set(key, fetchPromise);
    return fetchPromise;
  },

  /**
   * Evicts a broken/timed-out video URL; if an alternate creator clip is cached, keeps it ready.
   */
  invalidateCachedVideo(
    dishTitle: string,
    options?: { goal?: string; mode?: string }
  ): void {
    const key = makeClientCacheKey(dishTitle, options);
    if (!key) return;
    const existing = videoResolutionCache.get(key)?.data;
    if (existing?.alternates && existing.alternates.length > 0) {
      return; // resolveCookingVideo({ forceFresh: true }) will immediately promote the next clip
    }
    if (videoResolutionCache.delete(key)) {
      persistVideoCacheToDisk().catch(() => {});
    }
    negativeLookupCache.delete(key);
  },

  /**
   * Synchronous cache check for instant 0ms rendering across screens.
   */
  getCachedVideo(
    dishTitle: string,
    options?: { goal?: string; mode?: string }
  ): MealVideoData | null {
    const key = makeClientCacheKey(dishTitle, options);
    const cached = videoResolutionCache.get(key);
    if (!cached) return null;
    if (Date.now() - cached.fetchedAt >= CLIENT_CACHE_TTL_MS) {
      videoResolutionCache.delete(key);
      return null;
    }
    return cached.data;
  },
};
