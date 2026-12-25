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
const SEEN_VIDEOS_STORAGE_KEY = 'mama_seen_videos_v1';
const MAX_PERSISTED_VIDEOS = 28;
const MAX_SEEN_VIDEO_IDS = 80;

const videoResolutionCache = new Map<string, CachedVideoEntry>();
const negativeLookupCache = new Map<string, number>();
const pendingFetches = new Map<string, Promise<MealVideoData | null>>();
let seenVideoIds: string[] = [];
let hydratedFromDisk = false;

function flattenPool(data: MealVideoData): MealVideoData[] {
  const rest = Array.isArray(data.alternates) ? data.alternates : [];
  const base: MealVideoData = { ...data, alternates: undefined };
  const map = new Map<string, MealVideoData>();
  for (const item of [base, ...rest]) {
    if (item?.videoUrl) {
      const k = item.id || item.videoUrl;
      if (!map.has(k)) map.set(k, { ...item, alternates: undefined });
    }
  }
  return Array.from(map.values());
}

function pickFromClientPool(
  data: MealVideoData,
  extraExcludeIds?: string[]
): { picked: MealVideoData; hasUnseen: boolean } {
  const pool = flattenPool(data);
  const exclude = new Set([...seenVideoIds, ...(extraExcludeIds || [])]);
  const unseen = pool.filter((v) => !exclude.has(v.id));
  const seen = pool.filter((v) => exclude.has(v.id));

  if (unseen.length > 0) {
    const [lead, ...restUnseen] = unseen;
    return {
      picked: { ...lead, alternates: [...restUnseen, ...seen] },
      hasUnseen: true,
    };
  }
  const [lead, ...rest] = pool;
  return {
    picked: { ...lead, alternates: rest },
    hasUnseen: false,
  };
}

async function persistSeenVideosToDisk(): Promise<void> {
  try {
    const json = JSON.stringify(seenVideoIds.slice(-MAX_SEEN_VIDEO_IDS));
    if (Platform.OS === 'web') {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(SEEN_VIDEOS_STORAGE_KEY, json);
      }
      return;
    }
    const options =
      Platform.OS === 'ios'
        ? { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY }
        : undefined;
    await SecureStore.setItemAsync(SEEN_VIDEOS_STORAGE_KEY, json, options);
  } catch {
    // Best-effort
  }
}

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
      const seenRaw =
        Platform.OS === 'web'
          ? typeof localStorage !== 'undefined'
            ? localStorage.getItem(SEEN_VIDEOS_STORAGE_KEY)
            : null
          : await SecureStore.getItemAsync(SEEN_VIDEOS_STORAGE_KEY);
      if (seenRaw) {
        const parsedSeen = JSON.parse(seenRaw);
        if (Array.isArray(parsedSeen)) {
          seenVideoIds = parsedSeen
            .map((x) => String(x || '').trim())
            .filter(Boolean)
            .slice(-MAX_SEEN_VIDEO_IDS);
        }
      }
    } catch {
      // Ignore corrupt seen list
    }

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

  markVideoSeen(videoId?: string | null): void {
    const clean = (videoId || '').trim();
    if (!clean) return;
    if (seenVideoIds[seenVideoIds.length - 1] === clean) return;
    seenVideoIds = [
      ...seenVideoIds.filter((id) => id !== clean),
      clean,
    ].slice(-MAX_SEEN_VIDEO_IDS);
    persistSeenVideosToDisk().catch(() => {});
  },

  getSeenVideoIds(): string[] {
    return seenVideoIds.slice(-60);
  },

  /**
   * Resolves a real cooking video with L1 memory + L2 persisted disk cache + single-flight dedupe.
   * Always prefers unseen clips per user and passes `excludeIds` to rotate through the server's 10-clip pool.
   */
  async resolveCookingVideo(
    dishTitle: string,
    ingredients?: string[],
    options?: { forceFresh?: boolean; goal?: string; mode?: string; excludeIds?: string[] }
  ): Promise<MealVideoData | null> {
    await this.hydrateCache();
    const key = makeClientCacheKey(dishTitle, options);
    if (!key) return null;

    const forceFresh = Boolean(options?.forceFresh);
    const existingEntry = videoResolutionCache.get(key);
    const isFreshCache =
      Boolean(existingEntry) && Date.now() - (existingEntry?.fetchedAt || 0) < CLIENT_CACHE_TTL_MS;

    // 1. Check local multi-clip pool for an unseen video first (0ms, zero API cost)
    if (existingEntry && isFreshCache) {
      const { picked, hasUnseen } = pickFromClientPool(
        existingEntry.data,
        options?.excludeIds
      );
      if (!forceFresh && hasUnseen) {
        return picked;
      }
      if (forceFresh && hasUnseen && picked.id !== existingEntry.data.id) {
        videoResolutionCache.set(key, { data: picked, fetchedAt: existingEntry.fetchedAt });
        persistVideoCacheToDisk().catch(() => {});
        return picked;
      }
    } else if (!forceFresh) {
      // Short 3-min negative cache so unmatched titles don't re-hammer RapidAPI
      const negAt = negativeLookupCache.get(key);
      if (negAt && Date.now() - negAt < 3 * 60 * 1000) {
        return null;
      }
    }

    if (forceFresh) {
      negativeLookupCache.delete(key);
    }

    // 2. Single-flight deduplication
    if (!forceFresh && pendingFetches.has(key)) {
      return pendingFetches.get(key)!;
    }

    const excludePayload = Array.from(
      new Set([
        ...this.getSeenVideoIds(),
        ...(options?.excludeIds || []),
        ...(forceFresh && existingEntry?.data?.id ? [existingEntry.data.id] : []),
      ])
    ).slice(-60);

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
            excludeIds: excludePayload.length > 0 ? excludePayload : undefined,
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
          const { picked } = pickFromClientPool(videoData, options?.excludeIds);
          videoResolutionCache.set(key, { data: picked, fetchedAt: Date.now() });
          persistVideoCacheToDisk().catch(() => {});
          return picked;
        } else {
          negativeLookupCache.set(key, Date.now());
          return existingEntry && isFreshCache ? existingEntry.data : null;
        }
      } catch {
        return existingEntry && isFreshCache ? existingEntry.data : null;
      } finally {
        pendingFetches.delete(key);
      }
    })();

    pendingFetches.set(key, fetchPromise);
    return fetchPromise;
  },

  /**
   * Evicts a broken/timed-out video URL; if an alternate creator clip is cached, rotates to it.
   */
  invalidateCachedVideo(
    dishTitle: string,
    options?: { goal?: string; mode?: string }
  ): void {
    const key = makeClientCacheKey(dishTitle, options);
    if (!key) return;
    const existing = videoResolutionCache.get(key)?.data;
    if (existing?.id) {
      this.markVideoSeen(existing.id);
    }
    if (existing?.alternates && existing.alternates.length > 0) {
      const [nextAlt, ...rest] = existing.alternates;
      videoResolutionCache.set(key, {
        data: { ...nextAlt, alternates: rest },
        fetchedAt: Date.now(),
      });
      persistVideoCacheToDisk().catch(() => {});
      return;
    }
    if (videoResolutionCache.delete(key)) {
      persistVideoCacheToDisk().catch(() => {});
    }
    negativeLookupCache.delete(key);
  },

  /**
   * Synchronous cache check for instant 0ms rendering across screens.
   * Returns `null` if every clip in the local entry has already been seen so the caller
   * can ask the backend 10-clip pool for an unseen video!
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
    const { picked, hasUnseen } = pickFromClientPool(cached.data);
    return hasUnseen ? picked : null;
  },
};
