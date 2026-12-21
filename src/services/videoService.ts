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
    options?: { forceFresh?: boolean }
  ): Promise<MealVideoData | null> {
    await this.hydrateCache();
    const key = normalizeDishKey(dishTitle);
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
      videoResolutionCache.delete(key);
      negativeLookupCache.delete(key);
    }

    // 2. Single-flight deduplication
    if (!forceFresh && pendingFetches.has(key)) {
      return pendingFetches.get(key)!;
    }

    const fetchPromise = (async () => {
      try {
        const response = await apiClient<{ success: boolean; video: MealVideoData | null }>(
          '/api/videos/search',
          {
            method: 'POST',
            skipAuth: true,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              dish: dishTitle,
              ingredients,
              forceRefresh: forceFresh || undefined,
            }),
            timeoutMs: 20000,
          }
        );

        const videoData =
          response?.success && response?.video?.videoUrl ? response.video : null;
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
   * Evicts a broken/timed-out cached video URL so the next lookup pulls a fresh link.
   */
  invalidateCachedVideo(dishTitle: string): void {
    const key = normalizeDishKey(dishTitle);
    if (!key) return;
    if (videoResolutionCache.delete(key)) {
      persistVideoCacheToDisk().catch(() => {});
    }
    negativeLookupCache.delete(key);
  },

  /**
   * Synchronous cache check for instant 0ms rendering across screens.
   */
  getCachedVideo(dishTitle: string): MealVideoData | null {
    const key = normalizeDishKey(dishTitle);
    const cached = videoResolutionCache.get(key);
    if (!cached) return null;
    if (Date.now() - cached.fetchedAt >= CLIENT_CACHE_TTL_MS) {
      videoResolutionCache.delete(key);
      return null;
    }
    return cached.data;
  },
};
