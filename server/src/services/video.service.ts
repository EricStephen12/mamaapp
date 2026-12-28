import dotenv from 'dotenv';
import path from 'path';
import { AI_CONFIG } from '../config/aiConfig.js';
import { prisma } from '../db/prisma.js';

// Load server/.env or root .env
dotenv.config();
dotenv.config({ path: path.resolve(process.cwd(), 'server/.env') });

export interface VideoAuthor {
  nickname: string;
  unique_id: string;
  avatar?: string;
}

export interface VideoResult {
  id: string;
  videoUrl: string;
  coverUrl: string;
  title: string;
  duration: number;
  author: VideoAuthor;
  source: 'tiktok' | 'cache';
  cached?: boolean;
  alternates?: Omit<VideoResult, 'alternates'>[];
}

export type VideoPoolItem = Omit<VideoResult, 'alternates'>;

// L1 In-Memory Cache (0ms, per instance) — stores up to 16 ranked real clips per dish+goal
interface CacheEntry {
  pool: VideoPoolItem[];
  timestamp: number;
  nextCursor: number;
}

const videoCache = new Map<string, CacheEntry>();
// Single-flight map: deduplicates concurrent requests for the same dish+cursor across all users
const inFlightRequests = new Map<string, Promise<CacheEntry | null>>();

// TikTok signed CDN links embed their exact Unix expiry in hex right before `/video/`.
// Cap cache TTL at 12h AND explicitly reject any expired signed URL so users never hit 403.
const CACHE_TTL_MS = 12 * 60 * 60 * 1000;
const MAX_POOL_SIZE = 16;

function isTikTokUrlExpired(url: string): boolean {
  if (!url) return true;
  const match = url.match(/\/([0-9a-f]{8})\/video\//i);
  if (!match) return false;
  const expSec = parseInt(match[1], 16);
  if (!Number.isFinite(expSec) || expSec < 1_700_000_000 || expSec > 2_200_000_000) {
    return false;
  }
  return expSec * 1000 <= Date.now() + 5 * 60 * 1000;
}

function filterLivePool(pool: VideoPoolItem[]): VideoPoolItem[] {
  return pool.filter((v) => v && v.videoUrl && !isTikTokUrlExpired(v.videoUrl));
}

// Circuit breaker if RapidAPI returns 429 rate-limit / monthly quota exceeded
let rateLimitedUntil = 0;
let lastFailureReason:
  | 'quota_exceeded'
  | 'rate_limited'
  | 'not_configured'
  | 'cache_only'
  | 'unavailable'
  | null = null;

// Serialized outbound queue tuned for RapidAPI Pro (300 req/min); override with RAPIDAPI_MIN_GAP_MS
const MIN_RAPIDAPI_GAP_MS = Math.max(100, Number(process.env.RAPIDAPI_MIN_GAP_MS) || 250);
let lastRapidApiCallAt = 0;
let rapidApiQueue: Promise<unknown> = Promise.resolve();

function scheduleRapidApiCall<T>(task: () => Promise<T>): Promise<T> {
  const run = async (): Promise<T> => {
    const elapsed = Date.now() - lastRapidApiCallAt;
    if (elapsed < MIN_RAPIDAPI_GAP_MS) {
      await new Promise((r) => setTimeout(r, MIN_RAPIDAPI_GAP_MS - elapsed));
    }
    lastRapidApiCallAt = Date.now();
    return task();
  };
  const next = rapidApiQueue.then(run, run);
  rapidApiQueue = next.catch(() => {});
  return next;
}

function selectUnseenFromPool(
  pool: VideoPoolItem[],
  excludeIds?: string[],
  sourceOverride?: 'tiktok' | 'cache',
): { result: VideoResult; allSeen: boolean } {
  const excludeSet = new Set(
    (excludeIds || []).map((id) => String(id || '').trim()).filter(Boolean),
  );
  const unseen = pool.filter((v) => !excludeSet.has(v.id));
  const seen = pool.filter((v) => excludeSet.has(v.id));

  if (unseen.length > 0) {
    const [primary, ...restUnseen] = unseen;
    const alternates = [...restUnseen, ...seen].slice(0, 9);
    return {
      allSeen: false,
      result: {
        ...primary,
        ...(sourceOverride ? { source: sourceOverride, cached: sourceOverride === 'cache' } : {}),
        alternates: alternates.length > 0 ? alternates : undefined,
      },
    };
  }

  // All clips in pool were seen: rotate offset so fallback never locks onto clip 0
  const offset = pool.length > 1 ? Math.floor(Math.random() * pool.length) : 0;
  const rotated = [...pool.slice(offset), ...pool.slice(0, offset)];
  const [primary, ...rest] = rotated;
  return {
    allSeen: true,
    result: {
      ...primary,
      ...(sourceOverride ? { source: sourceOverride, cached: sourceOverride === 'cache' } : {}),
      alternates: rest.length > 0 ? rest.slice(0, 9) : undefined,
    },
  };
}

// Lazy DB table bootstrap for L2 Shared Postgres Multi-Clip Pool Cache
let dbTableReady = false;
async function ensureVideoCacheTable(): Promise<boolean> {
  if (dbTableReady) return true;
  if (!process.env.DATABASE_URL) return false;
  try {
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS video_cache (
        cache_key TEXT PRIMARY KEY,
        video_id TEXT NOT NULL,
        video_url TEXT NOT NULL,
        cover_url TEXT NOT NULL,
        title TEXT NOT NULL,
        duration INTEGER NOT NULL DEFAULT 0,
        author_nickname TEXT NOT NULL,
        author_unique_id TEXT NOT NULL,
        author_avatar TEXT,
        cached_at BIGINT NOT NULL,
        pool_json TEXT,
        next_cursor INTEGER NOT NULL DEFAULT 12
      );
    `);
    await prisma.$executeRawUnsafe(
      `ALTER TABLE video_cache ADD COLUMN IF NOT EXISTS pool_json TEXT;`,
    );
    await prisma.$executeRawUnsafe(
      `ALTER TABLE video_cache ADD COLUMN IF NOT EXISTS next_cursor INTEGER NOT NULL DEFAULT 12;`,
    );
    dbTableReady = true;
    return true;
  } catch (err) {
    console.warn('[VideoService] Postgres video_cache bootstrap skipped:', (err as Error)?.message);
    return false;
  }
}

async function readFromDbCache(
  cacheKey: string,
  ignoreTtl: boolean = false
): Promise<CacheEntry | null> {
  if (!(await ensureVideoCacheTable())) return null;
  try {
    const baseKey = cacheKey.split('__')[0] || cacheKey;
    let rows = await prisma.$queryRawUnsafe<
      Array<{
        video_id: string;
        video_url: string;
        cover_url: string;
        title: string;
        duration: number;
        author_nickname: string;
        author_unique_id: string;
        author_avatar: string | null;
        cached_at: string | bigint | number;
        pool_json: string | null;
        next_cursor: number | null;
      }>
    >(
      `SELECT video_id, video_url, cover_url, title, duration, author_nickname, author_unique_id, author_avatar, cached_at, pool_json, next_cursor
       FROM video_cache WHERE cache_key = $1 OR cache_key LIKE $2 ORDER BY cached_at DESC LIMIT 1`,
      cacheKey,
      `${baseKey}__%`,
    );

    // Fuzzy token fallback in cache-only mode so close dish variants hit existing cached clips
    if ((!rows || rows.length === 0) && ignoreTtl) {
      const tokens = baseKey
        .split(/\s+/)
        .map((t) => t.trim())
        .filter((t) => t.length >= 4);
      if (tokens.length > 0) {
        rows = await prisma.$queryRawUnsafe(
          `SELECT video_id, video_url, cover_url, title, duration, author_nickname, author_unique_id, author_avatar, cached_at, pool_json, next_cursor
           FROM video_cache WHERE cache_key LIKE $1 ORDER BY cached_at DESC LIMIT 1`,
          `%${tokens[0]}%`,
        );
      }
    }

    const row = rows?.[0];
    if (!row) return null;

    const timestamp = Number(row.cached_at);
    const ageMs = Date.now() - timestamp;
    if (!ignoreTtl && ageMs >= CACHE_TTL_MS) return null;

    let pool: VideoPoolItem[] = [];
    if (row.pool_json) {
      try {
        const parsed = JSON.parse(row.pool_json);
        if (Array.isArray(parsed)) {
          pool = parsed
            .filter((item) => item && typeof item.videoUrl === 'string' && item.videoUrl)
            .map((item) => ({
              id: String(item.id || row.video_id),
              videoUrl: String(item.videoUrl),
              coverUrl: String(item.coverUrl || ''),
              title: String(item.title || row.title),
              duration: Number(item.duration) || 0,
              author: {
                nickname: String(item.author?.nickname || 'Food Creator'),
                unique_id: String(item.author?.unique_id || 'chef'),
                avatar: item.author?.avatar || undefined,
              },
              source: 'cache' as const,
              cached: true,
            }));
        }
      } catch {
        pool = [];
      }
    }

    if (pool.length === 0) {
      pool = [
        {
          id: row.video_id,
          videoUrl: row.video_url,
          coverUrl: row.cover_url,
          title: row.title,
          duration: Number(row.duration) || 0,
          author: {
            nickname: row.author_nickname,
            unique_id: row.author_unique_id,
            avatar: row.author_avatar || undefined,
          },
          source: 'cache',
          cached: true,
        },
      ];
    }

    return {
      pool,
      timestamp,
      nextCursor: typeof row.next_cursor === 'number' ? row.next_cursor : 12,
    };
  } catch {
    return null;
  }
}

async function writeToDbCache(
  cacheKey: string,
  pool: VideoPoolItem[],
  nextCursor: number,
  timestamp: number,
): Promise<void> {
  if (!pool.length || !(await ensureVideoCacheTable())) return;
  const lead = pool[0];
  try {
    await prisma.$executeRawUnsafe(
      `INSERT INTO video_cache (cache_key, video_id, video_url, cover_url, title, duration, author_nickname, author_unique_id, author_avatar, cached_at, pool_json, next_cursor)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
       ON CONFLICT (cache_key) DO UPDATE SET
         video_id = EXCLUDED.video_id,
         video_url = EXCLUDED.video_url,
         cover_url = EXCLUDED.cover_url,
         title = EXCLUDED.title,
         duration = EXCLUDED.duration,
         author_nickname = EXCLUDED.author_nickname,
         author_unique_id = EXCLUDED.author_unique_id,
         author_avatar = EXCLUDED.author_avatar,
         cached_at = EXCLUDED.cached_at,
         pool_json = EXCLUDED.pool_json,
         next_cursor = EXCLUDED.next_cursor`,
      cacheKey,
      lead.id,
      lead.videoUrl,
      lead.coverUrl,
      lead.title,
      Math.round(lead.duration || 0),
      lead.author.nickname,
      lead.author.unique_id,
      lead.author.avatar || null,
      timestamp,
      JSON.stringify(pool),
      nextCursor,
    );
  } catch {
    // Non-fatal: L1 memory cache still holds the entry
  }
}

export class VideoService {
  /**
   * Canonical key so slight variations ("Smoky Party Jollof Rice" vs "Jollof Rice")
   * share a single cached video across ALL users.
   */
  static normalizeCacheKey(dishName: string): string {
    return dishName
      .toLowerCase()
      .replace(/\b(mama'?s|smoky|party|special|ultimate|classic|quick|easy|authentic|homemade|delicious|crispy|spicy|sizzled|warm|fresh|street|style|bowl|plate|skillet|one-?pan|1-?pan)\b/gi, '')
      .replace(/[^a-z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim() || dishName.toLowerCase().trim();
  }

  static getLastFailureReason() {
    return lastFailureReason;
  }

  /**
   * 3-Tier Multi-Clip Pool Video Lookup:
   * L1 Memory Pool -> L2 Shared Postgres Pool -> Single-Flight RapidAPI Fetch (with cursor rotation)
   * Automatically serves unseen videos per user (`excludeIds`) and advances `cursor` when exhausted.
   */
  static async searchCookingVideo(
    dishName: string,
    ingredients?: string[],
    forceRefresh: boolean = false,
    options?: { goal?: string; mode?: string; excludeIds?: string[]; cacheOnly?: boolean },
  ): Promise<VideoResult | null> {
    if (AI_CONFIG.videoProviderMode === 'disabled') {
      lastFailureReason = 'not_configured';
      return null;
    }

    const isCacheOnly = Boolean(
      options?.cacheOnly || AI_CONFIG.videoProviderMode === 'cache_only'
    );

    if (AI_CONFIG.videoProviderMode === 'owned_mp4') {
      const ownedBase = (process.env.OWNED_VIDEO_BASE_URL || '').trim().replace(/\/$/, '');
      if (!ownedBase) {
        lastFailureReason = 'not_configured';
        return null;
      }
      const slug = this.normalizeCacheKey(dishName).replace(/\s+/g, '-');
      return {
        id: `owned-${slug}`,
        videoUrl: `${ownedBase}/${encodeURIComponent(slug)}.mp4`,
        coverUrl: `${ownedBase}/${encodeURIComponent(slug)}.jpg`,
        title: dishName,
        duration: 20,
        author: { nickname: 'Mama Dish Kitchen', unique_id: 'mamadish' },
        source: 'cache',
        cached: true,
      };
    }

    const rapidApiKey = process.env.RAPIDAPI_KEY;
    const rapidApiHost = process.env.RAPIDAPI_TIKTOK_HOST || 'tiktok-download-video1.p.rapidapi.com';

    if (!rapidApiKey && !isCacheOnly) {
      lastFailureReason = 'not_configured';
      console.warn('[VideoService] RAPIDAPI_KEY is not configured in environment.');
      return null;
    }

    const baseKey = this.normalizeCacheKey(dishName);
    const modeTag = options?.mode === 'outside' ? 'out' : 'home';
    const goalTag = options?.goal && options.goal !== 'balanced' ? options.goal : 'gen';
    const cacheKey = `${baseKey}__${modeTag}_${goalTag}`;
    const excludeIds = options?.excludeIds;

    // 1. L1 In-Memory Pool Check (instant 0ms) — drop expired signed TikTok CDN links
    let existingEntry: CacheEntry | null = null;
    const memEntry = videoCache.get(cacheKey);
    if (
      memEntry &&
      (isCacheOnly || Date.now() - memEntry.timestamp < CACHE_TTL_MS) &&
      memEntry.pool.length > 0
    ) {
      const freshPool = filterLivePool(memEntry.pool);
      if (freshPool.length > 0) {
        memEntry.pool = freshPool;
        existingEntry = memEntry;
        if (isCacheOnly) {
          return selectUnseenFromPool(freshPool, excludeIds, 'cache').result;
        }
        const sel = selectUnseenFromPool(freshPool, excludeIds, 'cache');
        if (!sel.allSeen && (!forceRefresh || (excludeIds && excludeIds.length > 0))) {
          return sel.result;
        }
      } else {
        videoCache.delete(cacheKey);
      }
    }

    // 2. Single-Flight Coalescing (if another request is already fetching this dish pool, wait for it)
    const inFlightKey = `${cacheKey}::${isCacheOnly ? 'cache' : forceRefresh ? 'fresh' : 'std'}`;
    const inFlight = inFlightRequests.get(inFlightKey);
    if (inFlight) {
      const entry = await inFlight;
      if (!entry || entry.pool.length === 0) return null;
      return selectUnseenFromPool(entry.pool, excludeIds, 'cache').result;
    }

    const job = (async (): Promise<CacheEntry | null> => {
      // 3. L2 Shared Postgres Pool Check — drop expired signed TikTok CDN links
      if (!existingEntry) {
        const dbHit = await readFromDbCache(cacheKey, isCacheOnly);
        const freshDbPool = dbHit ? filterLivePool(dbHit.pool) : [];
        if (dbHit && freshDbPool.length > 0) {
          dbHit.pool = freshDbPool;
          existingEntry = dbHit;
          videoCache.set(cacheKey, dbHit);
          if (isCacheOnly) {
            return dbHit;
          }
          const sel = selectUnseenFromPool(freshDbPool, excludeIds, 'cache');
          if (!sel.allSeen && (!forceRefresh || (excludeIds && excludeIds.length > 0))) {
            return dbHit;
          }
        }
      }

      // Cache-only mode guard: NEVER call live RapidAPI!
      if (isCacheOnly || !rapidApiKey) {
        lastFailureReason = isCacheOnly ? 'cache_only' : 'not_configured';
        return existingEntry;
      }

      // 4. Circuit Breaker guard if RapidAPI recently returned 429
      if (Date.now() < rateLimitedUntil) {
        if (!lastFailureReason) lastFailureReason = 'rate_limited';
        return existingEntry;
      }

      // 5. Fresh RapidAPI Fetch (uses nextCursor when rotating past an exhausted pool!)
      const query = this.buildSearchQuery(dishName, ingredients, options);
      const cursor = existingEntry ? existingEntry.nextCursor : 0;

      try {
        const searchPath =
          process.env.RAPIDAPI_TIKTOK_SEARCH_PATH ||
          (rapidApiHost.includes('tiktok-download-video1') ? '/feedSearch' : '/feed/search');
        const url = `https://${rapidApiHost}${searchPath}?keywords=${encodeURIComponent(query)}&count=12&cursor=${cursor}`;

        const performFetch = async (): Promise<Response> => {
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 11000);
          try {
            return await fetch(url, {
              signal: controller.signal,
              method: 'GET',
              headers: {
                'x-rapidapi-key': rapidApiKey,
                'x-rapidapi-host': rapidApiHost,
              },
            });
          } finally {
            clearTimeout(timer);
          }
        };

        let response = await scheduleRapidApiCall(performFetch);

        if (response.status === 429) {
          const errText = await response.text().catch(() => '');
          const isMonthlyQuota = /monthly\s+quota|exceeded.*quota/i.test(errText);
          if (isMonthlyQuota) {
            lastFailureReason = 'quota_exceeded';
            console.warn('[VideoService] RapidAPI MONTHLY quota exceeded (429); cooling down 5m');
            rateLimitedUntil = Date.now() + 5 * 60_000;
            return existingEntry;
          }

          // Transient per-second rate limit: wait briefly and retry ONCE through the queue
          console.warn('[VideoService] RapidAPI 1s rate limit (429); retrying once after 1.6s...');
          await new Promise((r) => setTimeout(r, 1600));
          response = await scheduleRapidApiCall(performFetch);

          if (response.status === 429) {
            const retryErr = await response.text().catch(() => '');
            const retryMonthly = /monthly\s+quota|exceeded.*quota/i.test(retryErr);
            lastFailureReason = retryMonthly ? 'quota_exceeded' : 'rate_limited';
            rateLimitedUntil = Date.now() + (retryMonthly ? 5 * 60_000 : 3500);
            return existingEntry;
          }
        }

        if (!response.ok) {
          lastFailureReason = 'unavailable';
          console.error(`[VideoService] RapidAPI error: ${response.status} ${response.statusText}`);
          return existingEntry;
        }

        const json = await response.json();
        if (!json || json.code !== 0 || !json.data || !Array.isArray(json.data.videos)) {
          lastFailureReason = 'unavailable';
          return existingEntry;
        }

        const ranked = this.rankTopCookingVideos(json.data.videos, 10);
        if (ranked.length === 0) {
          lastFailureReason = 'unavailable';
          return existingEntry;
        }
        lastFailureReason = null;

        const toHttps = (raw: unknown): string => {
          const s = String(raw || '').trim();
          return s.startsWith('http://') ? `https://${s.slice('http://'.length)}` : s;
        };

        const mapItem = (v: any): VideoPoolItem => ({
          id: v.video_id || v.aweme_id || String(Date.now()),
          videoUrl: toHttps(v.play || v.wmplay),
          coverUrl: toHttps(v.cover || v.origin_cover || ''),
          title: v.title || dishName,
          duration: typeof v.duration === 'number' ? v.duration : 0,
          author: {
            nickname: v.author?.nickname || 'Food Creator',
            unique_id: v.author?.unique_id || 'chef',
            avatar: v.author?.avatar ? toHttps(v.author.avatar) : undefined,
          },
          source: 'tiktok',
        });

        const freshClips = ranked.map(mapItem);
        const mergedMap = new Map<string, VideoPoolItem>();
        for (const item of freshClips) {
          if (item.videoUrl) mergedMap.set(item.id, item);
        }
        if (existingEntry) {
          for (const prev of existingEntry.pool) {
            if (prev.videoUrl && !mergedMap.has(prev.id) && mergedMap.size < MAX_POOL_SIZE) {
              mergedMap.set(prev.id, prev);
            }
          }
        }

        const mergedPool = Array.from(mergedMap.values()).slice(0, MAX_POOL_SIZE);
        const nextCursor = (cursor + 12) % 48;
        const now = Date.now();
        const nextEntry: CacheEntry = {
          pool: mergedPool,
          timestamp: now,
          nextCursor,
        };

        // Write full multi-clip pool to both L1 (Memory) and L2 (Shared Neon Postgres)
        videoCache.set(cacheKey, nextEntry);
        await writeToDbCache(cacheKey, mergedPool, nextCursor, now);
        return nextEntry;
      } catch (error) {
        console.error('[VideoService] Failed to search cooking video:', error);
        return existingEntry;
      }
    })().finally(() => {
      inFlightRequests.delete(inFlightKey);
    });

    inFlightRequests.set(inFlightKey, job);
    const resolvedEntry = await job;
    if (!resolvedEntry || resolvedEntry.pool.length === 0) return null;
    return selectUnseenFromPool(resolvedEntry.pool, excludeIds).result;
  }

  /**
   * Goal-intent TikTok search query builder so results match the user's actual category
   * instead of generic tutorials (e.g. "healthy clear skin", "high protein", "what to order").
   */
  private static buildSearchQuery(
    dishName: string,
    ingredients?: string[],
    options?: { goal?: string; mode?: string },
  ): string {
    let cleaned = this.normalizeCacheKey(dishName);

    if (ingredients && ingredients.length > 0 && cleaned.split(' ').length < 2) {
      cleaned += ` ${ingredients.slice(0, 2).join(' ')}`;
    }

    if (options?.mode === 'outside') {
      if (!/order|street|restaurant|healthy/i.test(cleaned)) {
        cleaned += ' healthy food order';
      }
      return cleaned;
    }

    switch (options?.goal) {
      case 'clear_skin':
        return /skin|glow/i.test(cleaned) ? cleaned : `${cleaned} healthy clear skin meal`;
      case 'reduce_weight':
        return /low cal|weight loss|debloat/i.test(cleaned) ? cleaned : `${cleaned} healthy low calorie`;
      case 'muscle_gym':
        return /protein|gym/i.test(cleaned) ? cleaned : `${cleaned} high protein`;
      case 'curves_glutes':
        return /protein|healthy/i.test(cleaned) ? cleaned : `${cleaned} healthy protein meal`;
      default:
        return /recipe|cook|food/i.test(cleaned) ? cleaned : `${cleaned} recipe`;
    }
  }

  /**
   * Ranks up to `limit` short, lightweight, engaging clips (10-45s, lower bitrate, higher views/likes)
   * so we can cache a multi-creator pool per dish/goal with zero extra API calls.
   */
  private static rankTopCookingVideos(videos: any[], limit: number = 4): any[] {
    if (!videos.length) return [];
    const valid = videos.filter((v) => {
      if (v.is_ad) return false;
      // Reject TikTok photo-carousel slideshows (they have images[] and audio-only mp3 in `play`)
      if (Array.isArray(v.images) && v.images.length > 0) return false;
      const playUrl = String(v.play || v.wmplay || '');
      if (!playUrl || /\.mp3(\?|$)/i.test(playUrl)) return false;
      if (isTikTokUrlExpired(playUrl)) return false;
      if (typeof v.duration === 'number' && v.duration > 0 && v.duration < 4) return false;
      return true;
    });
    if (!valid.length) return [];

    const estimateBitrateScore = (v: any): number => {
      const url = String(v.play || v.wmplay || '');
      const btMatch = url.match(/[?&]bt=(\d+)/);
      if (btMatch) return parseInt(btMatch[1], 10);
      if (typeof v.size === 'number' && typeof v.duration === 'number' && v.duration > 0) {
        return Math.round((v.size * 8) / (v.duration * 1000));
      }
      return 1400;
    };

    const engagementBonus = (v: any): number => {
      const plays = Number(v.play_count || v.stats?.playCount || 0);
      const likes = Number(v.digg_count || v.stats?.diggCount || 0);
      if (plays <= 0 && likes <= 0) return 0;
      const bonus = Math.min(700, Math.round(Math.log10(plays + likes * 4 + 1) * 110));
      return -bonus; // lower score = better
    };

    const scoreVideo = (v: any): number => {
      const dur = typeof v.duration === 'number' ? v.duration : 60;
      let durPenalty = 0;
      if (dur >= 10 && dur <= 45) durPenalty = 0;
      else if (dur > 45 && dur <= 75) durPenalty = 1100;
      else if (dur > 75 && dur <= 120) durPenalty = 2400;
      else durPenalty = 4000;
      return durPenalty + estimateBitrateScore(v) + engagementBonus(v);
    };

    const dedupedByAuthor: any[] = [];
    const seenAuthors = new Set<string>();
    const sorted = [...valid].sort((a, b) => scoreVideo(a) - scoreVideo(b));

    for (const v of sorted) {
      const authorKey = String(v.author?.unique_id || v.video_id || Math.random());
      if (seenAuthors.has(authorKey)) continue;
      seenAuthors.add(authorKey);
      dedupedByAuthor.push(v);
      if (dedupedByAuthor.length >= limit) break;
    }

    return dedupedByAuthor.length > 0 ? dedupedByAuthor : sorted.slice(0, limit);
  }
}
