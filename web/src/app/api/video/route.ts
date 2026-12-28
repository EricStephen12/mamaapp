import { NextRequest, NextResponse } from 'next/server';
import { WEB_AI_CONFIG } from '@/lib/server/aiConfig';
import cachedSeedRaw from '@/lib/server/cachedVideoSeed.json';
import { BACKEND_URL, isAllowedVideoUrl } from '@/lib/server/mamaBackend';
import { isGoalId } from '@/lib/server/catalog';

export const dynamic = 'force-dynamic';

let backendCooldownUntil = 0;

interface RawBackendVideo {
  id?: string;
  videoUrl?: string;
  coverUrl?: string;
  author?: { unique_id?: string };
}

const CACHED_SEED = cachedSeedRaw as Record<string, RawBackendVideo[]>;
const localWebVideoCache = new Map<
  string,
  { items: RawBackendVideo[]; ts: number; page?: number }
>();
const WEB_CACHE_TTL_MS = 12 * 60 * 60 * 1000;

/**
 * TikTok signed CDN URLs embed their Unix expiry timestamp in hex right before `/video/`.
 * Example: https://v19.tiktokcdn.com/<sig>/6b33bb01/video/...
 * Reject any expired (or nearly expired) link so Cloudflare/browser never streams a 403 URL.
 */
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

function filterFreshVideos(list: RawBackendVideo[]): RawBackendVideo[] {
  return list.filter((v) => Boolean(v?.videoUrl && !isTikTokUrlExpired(v.videoUrl)));
}

function normalizeDishKey(dishName: string): string {
  return (
    dishName
      .toLowerCase()
      .replace(
        /\b(mama'?s|smoky|party|special|ultimate|classic|quick|easy|authentic|homemade|delicious|crispy|spicy|sizzled|warm|fresh|street|style|bowl|plate|skillet|one-?pan|1-?pan|with|and)\b/gi,
        ' '
      )
      .replace(/[^a-z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim() || dishName.toLowerCase().trim()
  );
}

function lookupSeedOrLocalCache(
  dish: string,
  excludeIds?: string[],
  allowStaticSeed = true
): RawBackendVideo[] {
  const norm = normalizeDishKey(dish);
  const mem = localWebVideoCache.get(norm);
  let pool: RawBackendVideo[] =
    mem && Date.now() - mem.ts < WEB_CACHE_TTL_MS ? filterFreshVideos(mem.items) : [];

  if (allowStaticSeed && pool.length === 0 && CACHED_SEED[norm]) {
    pool = filterFreshVideos(CACHED_SEED[norm]);
  }

  // Token-overlap match against seeded Neon video_cache entries only in cache-only mode
  if (allowStaticSeed && pool.length === 0) {
    const SYNONYMS: Record<string, string[]> = {
      dodo: ['plantain'],
      plantain: ['dodo', 'plantain'],
      egg: ['egg', 'eggs'],
      eggs: ['egg', 'eggs'],
      jollof: ['jollof'],
      pasta: ['pasta', 'spaghetti'],
      noodles: ['noodles', 'chili'],
      yam: ['yam', 'asaro'],
      beans: ['beans', 'ewa', 'bean'],
      salmon: ['salmon'],
      sardine: ['sardine', 'mackerel'],
      fish: ['fish', 'tilapia', 'mackerel', 'catfish'],
      chicken: ['chicken'],
    };
    const rawTokens = norm.split(/\s+/).filter((t) => t.length >= 3);
    const expanded = new Set<string>();
    for (const t of rawTokens) {
      expanded.add(t);
      for (const s of SYNONYMS[t] || []) expanded.add(s);
    }

    let bestKey = '';
    let bestScore = 0;
    for (const candidateKey of Object.keys(CACHED_SEED)) {
      const candTokens = candidateKey.split(/\s+/).filter((t) => t.length >= 3);
      let hits = 0;
      for (const ct of candTokens) {
        if (expanded.has(ct)) hits += 1;
      }
      if (hits > bestScore && (hits >= 2 || (hits === 1 && rawTokens.length <= 2))) {
        bestScore = hits;
        bestKey = candidateKey;
      }
    }
    if (bestKey) {
      pool = CACHED_SEED[bestKey];
    }
  }

  if (!pool.length) return [];
  const excludeSet = new Set(excludeIds || []);
  const unseen = pool.filter((v) => !v.id || !excludeSet.has(v.id));
  const seen = pool.filter((v) => v.id && excludeSet.has(v.id));
  // Shuffle unseen so repeat visitors and different users don't all land on the same first clip
  for (let i = unseen.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [unseen[i], unseen[j]] = [unseen[j], unseen[i]];
  }
  return unseen.length > 0 ? [...unseen, ...seen] : pool;
}

function countUnseen(pool: RawBackendVideo[], excludeIds?: string[]): number {
  const excludeSet = new Set(excludeIds || []);
  return pool.filter((v) => !v.id || !excludeSet.has(v.id)).length;
}

function mergePools(...lists: RawBackendVideo[][]): RawBackendVideo[] {
  const seen = new Set<string>();
  const out: RawBackendVideo[] = [];
  for (const list of lists) {
    for (const v of list) {
      const key = v.id || v.videoUrl || '';
      if (!key || seen.has(key)) continue;
      seen.add(key);
      out.push(v);
    }
  }
  return out.slice(0, 40);
}

function toSafeVideo(v: RawBackendVideo) {
  const safeUrl = v?.videoUrl ? isAllowedVideoUrl(v.videoUrl) : null;
  if (!safeUrl) return null;
  const coverRaw = v.coverUrl;
  const safeCover = coverRaw && coverRaw.startsWith('https://') ? coverRaw : '';
  const handle = v.author?.unique_id
    ? String(v.author.unique_id).replace(/^@/, '').slice(0, 48)
    : '';
  return {
    id: v.id ? String(v.id) : '',
    streamUrl: `/api/video/stream?url=${encodeURIComponent(safeUrl.toString())}`,
    coverUrl: safeCover,
    author: handle,
  };
}

async function fetchRapidApiVideosOnce(
  dish: string,
  goal: string,
  mode: string,
  page = 0,
  count = 30
): Promise<RawBackendVideo[]> {
  const key = process.env.RAPIDAPI_KEY;
  if (!key) return [];
  const host = process.env.RAPIDAPI_TIKTOK_HOST || 'tiktok-download-video1.p.rapidapi.com';
  const searchPath =
    process.env.RAPIDAPI_TIKTOK_SEARCH_PATH ||
    (host.includes('tiktok-download-video1') ? '/feedSearch' : '/feed/search');

  let query = dish;
  if (mode === 'outside') query += ' healthy food order';
  else if (goal === 'clear_skin') query += ' healthy clear skin meal';
  else if (goal === 'muscle_gym') query += ' high protein';
  else if (goal === 'reduce_weight') query += ' healthy low calorie';
  else query += ' recipe';
  // Rotate query wording + paginate so each refill brings genuinely NEW clips, not the same top 12
  const variants = ['', ' easy', ' how to make', ' homemade', ' step by step', ' quick'];
  query += variants[page % variants.length];
  const cursor = page * 30;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), count > 12 ? 12000 : 9000);
  try {
    const res = await fetch(
      `https://${host}${searchPath}?keywords=${encodeURIComponent(query)}&count=${count}&cursor=${cursor}`,
      {
        headers: {
          'x-rapidapi-key': key,
          'x-rapidapi-host': host,
        },
        signal: controller.signal,
        cache: 'no-store',
      }
    );
    if (!res.ok) return [];
    const json = (await res.json()) as {
      code?: number;
      data?: {
        videos?: Array<{
          video_id?: string;
          aweme_id?: string;
          play?: string;
          wmplay?: string;
          cover?: string;
          origin_cover?: string;
          is_ad?: boolean;
          images?: unknown[];
          duration?: number;
          author?: { unique_id?: string };
        }>;
      };
    };
    const list = json?.data?.videos;
    if (!Array.isArray(list)) return [];
    const mapped = list
      .filter((v) => {
        if (v.is_ad) return false;
        if (Array.isArray(v.images) && v.images.length > 0) return false;
        const playUrl = String(v.play || v.wmplay || '');
        if (!playUrl || /\.mp3(\?|$)/i.test(playUrl)) return false;
        if (isTikTokUrlExpired(playUrl)) return false;
        if (typeof v.duration === 'number' && v.duration > 0 && v.duration < 4) return false;
        return true;
      })
      .map((v) => ({
        id: String(v.video_id || v.aweme_id || ''),
        videoUrl: String(v.play || v.wmplay || ''),
        coverUrl: String(v.cover || v.origin_cover || ''),
        author: { unique_id: v.author?.unique_id },
      }));
    return mapped;
  } catch (err) {
    const e = err as { name?: string; message?: string; cause?: { code?: string } };
    console.warn('[api/video] Direct RapidAPI failed:', e?.cause?.code || e?.message);
    // Slow response under load: retry once with a smaller, faster page
    if (count > 12 && (e?.name === 'AbortError' || /abort/i.test(e?.message || ''))) {
      clearTimeout(timer);
      return fetchRapidApiVideosOnce(dish, goal, mode, page, 12);
    }
    return [];
  } finally {
    clearTimeout(timer);
  }
}

// Share one in-flight search per dish+page so parallel prefetches never duplicate RapidAPI calls
const rapidApiInFlight = new Map<string, Promise<RawBackendVideo[]>>();

function tryDirectRapidApiVideo(
  dish: string,
  goal: string,
  mode: string,
  page = 0
): Promise<RawBackendVideo[]> {
  const key = `${normalizeDishKey(dish)}::${goal}::${mode}::${page}`;
  const existing = rapidApiInFlight.get(key);
  if (existing) return existing;
  const job = fetchRapidApiVideosOnce(dish, goal, mode, page).finally(() => {
    rapidApiInFlight.delete(key);
  });
  rapidApiInFlight.set(key, job);
  return job;
}

export async function POST(req: NextRequest) {
  try {
    if (WEB_AI_CONFIG.videoProviderMode === 'disabled') {
      return NextResponse.json({
        success: false,
        video: null,
        alternates: [],
        reason: 'provider_disabled',
      });
    }

    const body = (await req.json().catch(() => ({}))) as {
      dish?: string;
      goal?: string;
      mode?: string;
      forceRefresh?: boolean;
      excludeIds?: string[];
      cacheOnly?: boolean;
    };
    const dish = typeof body.dish === 'string' ? body.dish.trim().slice(0, 80) : '';
    if (!dish) {
      return NextResponse.json({ success: false, error: 'Missing dish name' }, { status: 400 });
    }

    if (WEB_AI_CONFIG.videoProviderMode === 'owned_mp4') {
      const ownedBase = (process.env.OWNED_VIDEO_BASE_URL || '').trim().replace(/\/$/, '');
      if (!ownedBase) {
        return NextResponse.json({
          success: false,
          video: null,
          alternates: [],
          reason: 'not_configured',
        });
      }
      const slug = normalizeDishKey(dish).replace(/\s+/g, '-');
      return NextResponse.json({
        success: true,
        video: {
          id: `owned-${slug}`,
          streamUrl: `${ownedBase}/${encodeURIComponent(slug)}.mp4`,
          coverUrl: `${ownedBase}/${encodeURIComponent(slug)}.jpg`,
          author: 'mamadish',
        },
        alternates: [],
      });
    }

    const isCacheOnly = Boolean(
      body.cacheOnly || WEB_AI_CONFIG.videoProviderMode === 'cache_only'
    );
    const goal = isGoalId(body.goal) ? body.goal : 'balanced';
    const mode = body.mode === 'outside' ? 'outside' : 'home';
    const excludeIds = Array.isArray(body.excludeIds)
      ? body.excludeIds
          .map((id) => String(id || '').trim())
          .filter(Boolean)
          .slice(-60)
      : undefined;

    // 1. Instant L1 cache lookup (36h TTL). Only use old static seed when in cache_only mode so live Pro always serves fresh playable CDN links.
    const forceRefresh = !isCacheOnly && Boolean(body.forceRefresh);
    let candidates: RawBackendVideo[] = forceRefresh
      ? []
      : lookupSeedOrLocalCache(dish, excludeIds, isCacheOnly);
    let usedCache = candidates.length > 0;
    let backendSuccess = candidates.length > 0;
    let backendReason = isCacheOnly ? 'cache_only' : 'unavailable';

    // 2. Fast DB cache check on backend (1.4s cap so sleeping Render never stalls playback!)
    // When web has its own RAPIDAPI_KEY, ask backend for cacheOnly first so a miss jumps straight to RapidAPI Pro from the edge.
    const hasEdgeRapidApi = !isCacheOnly && Boolean(process.env.RAPIDAPI_KEY);
    if (candidates.length === 0 && Date.now() >= backendCooldownUntil) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), hasEdgeRapidApi ? 1400 : 4500);
      try {
        const upstream = await fetch(`${BACKEND_URL}/api/videos/search`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            dish,
            goal,
            mode,
            forceRefresh,
            excludeIds,
            cacheOnly: isCacheOnly || hasEdgeRapidApi,
          }),
          signal: controller.signal,
          cache: 'no-store',
        });

        if (upstream.ok) {
          backendCooldownUntil = 0;
          const json = (await upstream.json()) as {
            success?: boolean;
            cached?: boolean;
            video?: RawBackendVideo | null;
            alternates?: RawBackendVideo[];
            reason?: string;
          };
          backendSuccess = Boolean(json?.success);
          backendReason = json?.reason || backendReason;
          usedCache = Boolean(json?.cached);
          candidates = filterFreshVideos([
            ...(json?.video ? [json.video] : []),
            ...(Array.isArray(json?.alternates) ? json.alternates : []),
          ]);
          backendSuccess = candidates.length > 0;
          if (candidates.length > 0) {
            localWebVideoCache.set(normalizeDishKey(dish), {
              items: candidates,
              ts: Date.now(),
            });
          }
        } else {
          backendReason = upstream.status === 429 ? 'rate_limited' : backendReason;
        }
      } catch {
        backendCooldownUntil = Date.now() + 30_000;
      } finally {
        clearTimeout(timer);
      }
    }

    // 3. Live RapidAPI Pro: first fill when empty, and AUTO-REFILL with a new page/query
    // whenever this user has seen almost every clip in the cached pool (keeps the feed fresh, not repeated).
    const dishKey = normalizeDishKey(dish);
    if (!isCacheOnly && process.env.RAPIDAPI_KEY) {
      const existing = localWebVideoCache.get(dishKey);
      const basePool = filterFreshVideos(existing?.items || candidates);
      const unseenCount = countUnseen(basePool, excludeIds);
      const needsRefill = basePool.length === 0 || unseenCount < 3 || forceRefresh;
      if (needsRefill) {
        const nextPage = basePool.length === 0 ? 0 : (existing?.page ?? 0) + 1;
        const direct = await tryDirectRapidApiVideo(dish, goal, mode, nextPage);
        if (direct.length > 0) {
          const merged = mergePools(direct, basePool);
          localWebVideoCache.set(dishKey, { items: merged, ts: Date.now(), page: nextPage });
          candidates = lookupSeedOrLocalCache(dish, excludeIds, false);
          backendSuccess = candidates.length > 0;
          usedCache = false;
        } else if (basePool.length > 0) {
          candidates = lookupSeedOrLocalCache(dish, excludeIds, false);
          backendSuccess = candidates.length > 0;
        }
      } else if (candidates.length === 0) {
        candidates = lookupSeedOrLocalCache(dish, excludeIds, false);
        backendSuccess = candidates.length > 0;
      }
    }

    const safeList: NonNullable<ReturnType<typeof toSafeVideo>>[] = [];
    const seenUrls = new Set<string>();
    for (const item of candidates) {
      const safe = toSafeVideo(item);
      if (safe && !seenUrls.has(safe.streamUrl)) {
        seenUrls.add(safe.streamUrl);
        safeList.push(safe);
      }
    }

    const [primary, ...alternates] = safeList;
    if (!backendSuccess || !primary) {
      return NextResponse.json({
        success: false,
        video: null,
        alternates: [],
        reason: isCacheOnly ? 'cache_only' : backendReason,
      });
    }

    return NextResponse.json({
      success: true,
      video: primary,
      alternates: alternates.slice(0, 8),
      cached: usedCache,
    });
  } catch (err) {
    console.error('[api/video] Unexpected error:', (err as Error)?.message || err);
    return NextResponse.json({
      success: false,
      video: null,
      alternates: [],
      reason: 'unavailable',
    });
  }
}
