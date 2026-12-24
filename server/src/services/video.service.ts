import dotenv from 'dotenv';
import path from 'path';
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

// L1 In-Memory Cache (0ms, per instance)
interface CacheEntry {
  data: VideoResult;
  timestamp: number;
}

const videoCache = new Map<string, CacheEntry>();
// Single-flight map: deduplicates concurrent requests for the same dish across all users
const inFlightRequests = new Map<string, Promise<VideoResult | null>>();

// TikTok signed CDN links remain fresh for ~4-6h; 3.5h TTL prevents expired links while cutting API calls by 99%
const CACHE_TTL_MS = 3.5 * 60 * 60 * 1000;

// Circuit breaker if RapidAPI returns 429 rate-limit / monthly quota exceeded
let rateLimitedUntil = 0;
let lastFailureReason: 'quota_exceeded' | 'rate_limited' | 'not_configured' | 'unavailable' | null = null;

// Serialized outbound queue so burst requests never trip RapidAPI's 1 req/sec BASIC limit
const MIN_RAPIDAPI_GAP_MS = 1150;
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

// Lazy DB table bootstrap for L2 Shared Postgres Cache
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
        cached_at BIGINT NOT NULL
      );
    `);
    dbTableReady = true;
    return true;
  } catch (err) {
    console.warn('[VideoService] Postgres video_cache bootstrap skipped:', (err as Error)?.message);
    return false;
  }
}

async function readFromDbCache(cacheKey: string): Promise<VideoResult | null> {
  if (!(await ensureVideoCacheTable())) return null;
  try {
    const rows = await prisma.$queryRawUnsafe<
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
      }>
    >(
      `SELECT video_id, video_url, cover_url, title, duration, author_nickname, author_unique_id, author_avatar, cached_at
       FROM video_cache WHERE cache_key = $1 LIMIT 1`,
      cacheKey,
    );
    const row = rows?.[0];
    if (!row) return null;

    const ageMs = Date.now() - Number(row.cached_at);
    if (ageMs >= CACHE_TTL_MS) return null;

    return {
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
    };
  } catch {
    return null;
  }
}

async function writeToDbCache(cacheKey: string, video: VideoResult): Promise<void> {
  if (!(await ensureVideoCacheTable())) return;
  try {
    await prisma.$executeRawUnsafe(
      `INSERT INTO video_cache (cache_key, video_id, video_url, cover_url, title, duration, author_nickname, author_unique_id, author_avatar, cached_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       ON CONFLICT (cache_key) DO UPDATE SET
         video_id = EXCLUDED.video_id,
         video_url = EXCLUDED.video_url,
         cover_url = EXCLUDED.cover_url,
         title = EXCLUDED.title,
         duration = EXCLUDED.duration,
         author_nickname = EXCLUDED.author_nickname,
         author_unique_id = EXCLUDED.author_unique_id,
         author_avatar = EXCLUDED.author_avatar,
         cached_at = EXCLUDED.cached_at`,
      cacheKey,
      video.id,
      video.videoUrl,
      video.coverUrl,
      video.title,
      Math.round(video.duration || 0),
      video.author.nickname,
      video.author.unique_id,
      video.author.avatar || null,
      Date.now(),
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
   * 3-Tier Big-Company Video Lookup:
   * L1 Memory -> L2 Shared Postgres Cache -> Single-Flight RapidAPI Fetch
   */
  static async searchCookingVideo(
    dishName: string,
    ingredients?: string[],
    forceRefresh: boolean = false,
    options?: { goal?: string; mode?: string },
  ): Promise<VideoResult | null> {
    const rapidApiKey = process.env.RAPIDAPI_KEY;
    const rapidApiHost = process.env.RAPIDAPI_TIKTOK_HOST || 'tiktok-download-video1.p.rapidapi.com';

    if (!rapidApiKey) {
      lastFailureReason = 'not_configured';
      console.warn('[VideoService] RAPIDAPI_KEY is not configured in environment.');
      return null;
    }

    const baseKey = this.normalizeCacheKey(dishName);
    const modeTag = options?.mode === 'outside' ? 'out' : 'home';
    const goalTag = options?.goal && options.goal !== 'balanced' ? options.goal : 'gen';
    const cacheKey = `${baseKey}__${modeTag}_${goalTag}`;

    // 1. L1 In-Memory Cache (instant 0ms)
    if (!forceRefresh) {
      const memEntry = videoCache.get(cacheKey);
      if (memEntry && Date.now() - memEntry.timestamp < CACHE_TTL_MS) {
        return { ...memEntry.data, source: 'cache', cached: true };
      }
    } else {
      videoCache.delete(cacheKey);
    }

    // 2. Single-Flight Coalescing (if another user is already fetching this dish, wait for it)
    const inFlight = !forceRefresh ? inFlightRequests.get(cacheKey) : undefined;
    if (inFlight) {
      return inFlight;
    }

    const job = (async (): Promise<VideoResult | null> => {
      // 3. L2 Shared Postgres Cache (survives Render sleep/restarts & shared across all users)
      if (!forceRefresh) {
        const dbHit = await readFromDbCache(cacheKey);
        if (dbHit) {
          videoCache.set(cacheKey, { data: dbHit, timestamp: Date.now() });
          return dbHit;
        }
      }

      // 4. Circuit Breaker guard if RapidAPI recently returned 429
      if (Date.now() < rateLimitedUntil) {
        if (!lastFailureReason) lastFailureReason = 'rate_limited';
        return null;
      }

      // 5. Fresh RapidAPI Fetch through serialized queue (only runs ONCE per dish+goal every 3.5 hours globally!)
      const query = this.buildSearchQuery(dishName, ingredients, options);

      try {
        const searchPath =
          process.env.RAPIDAPI_TIKTOK_SEARCH_PATH ||
          (rapidApiHost.includes('tiktok-download-video1') ? '/feedSearch' : '/feed/search');
        const url = `https://${rapidApiHost}${searchPath}?keywords=${encodeURIComponent(query)}&count=12&cursor=0`;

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
            return null;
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
            return null;
          }
        }

        if (!response.ok) {
          lastFailureReason = 'unavailable';
          console.error(`[VideoService] RapidAPI error: ${response.status} ${response.statusText}`);
          return null;
        }

        const json = await response.json();
        if (!json || json.code !== 0 || !json.data || !Array.isArray(json.data.videos)) {
          lastFailureReason = 'unavailable';
          return null;
        }

        const ranked = this.rankTopCookingVideos(json.data.videos, 4);
        if (ranked.length === 0) {
          lastFailureReason = 'unavailable';
          return null;
        }
        lastFailureReason = null;

        const mapItem = (v: any): Omit<VideoResult, 'alternates'> => ({
          id: v.video_id || v.aweme_id || String(Date.now()),
          videoUrl: v.play || v.wmplay,
          coverUrl: v.cover || v.origin_cover || '',
          title: v.title || dishName,
          duration: typeof v.duration === 'number' ? v.duration : 0,
          author: {
            nickname: v.author?.nickname || 'Food Creator',
            unique_id: v.author?.unique_id || 'chef',
            avatar: v.author?.avatar,
          },
          source: 'tiktok',
        });

        const [primary, ...rest] = ranked.map(mapItem);
        const result: VideoResult = {
          ...primary,
          alternates: rest.length > 0 ? rest : undefined,
        };

        // Write to both L1 (Memory) and L2 (Shared Neon Postgres)
        videoCache.set(cacheKey, { data: result, timestamp: Date.now() });
        await writeToDbCache(cacheKey, result);
        return result;
      } catch (error) {
        console.error('[VideoService] Failed to search cooking video:', error);
        return null;
      }
    })().finally(() => {
      inFlightRequests.delete(cacheKey);
    });

    inFlightRequests.set(cacheKey, job);
    return job;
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
