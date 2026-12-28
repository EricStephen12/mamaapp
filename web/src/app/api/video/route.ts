import { NextRequest, NextResponse } from 'next/server';
import { WEB_AI_CONFIG } from '@/lib/server/aiConfig';
import cachedSeedRaw from '@/lib/server/cachedVideoSeed.json';
import { BACKEND_URL, isAllowedVideoUrl } from '@/lib/server/mamaBackend';
import { isGoalId } from '@/lib/server/catalog';
import {
  buildTikTokSearchQueries,
  filterAndRankByDishRelevance,
  isTikTokUrlExpired,
  MENU_FLUFF_REGEX,
  type RankedBackendVideo,
  type RawTikTokApiVideo,
} from '@/lib/server/videoRelevance';

export const dynamic = 'force-dynamic';

let backendCooldownUntil = 0;

type RawBackendVideo = RankedBackendVideo;

const CACHED_SEED = cachedSeedRaw as Record<string, RawBackendVideo[]>;
const localWebVideoCache = new Map<
  string,
  { items: RawBackendVideo[]; ts: number; page?: number }
>();
const WEB_CACHE_TTL_MS = 12 * 60 * 60 * 1000;

interface EdgeCacheLike {
  match(request: Request | string): Promise<Response | undefined>;
  put(request: Request | string, response: Response): Promise<void>;
}

function getEdgeCache(): EdgeCacheLike | null {
  try {
    const c = (globalThis as unknown as { caches?: { default?: EdgeCacheLike } }).caches?.default;
    return c && typeof c.match === 'function' && typeof c.put === 'function' ? c : null;
  } catch {
    return null;
  }
}

function buildEdgeCacheUrl(dishKey: string): string {
  // v3: caption-verified food relevance pool
  return `https://edge-cache.mamadish.pro/video-pool/v3/${encodeURIComponent(dishKey)}`;
}

async function readEdgeVideoPool(
  dishKey: string
): Promise<{ items: RawBackendVideo[]; ts: number; page?: number } | null> {
  const cache = getEdgeCache();
  if (!cache) return null;
  try {
    const hit = await cache.match(buildEdgeCacheUrl(dishKey));
    if (!hit || !hit.ok) return null;
    const parsed = (await hit.json()) as {
      items?: RawBackendVideo[];
      ts?: number;
      page?: number;
    };
    if (!Array.isArray(parsed?.items)) return null;
    const fresh = filterFreshVideos(parsed.items);
    if (fresh.length === 0) return null;
    return {
      items: fresh,
      ts: typeof parsed.ts === 'number' ? parsed.ts : Date.now(),
      page: typeof parsed.page === 'number' ? parsed.page : 0,
    };
  } catch {
    return null;
  }
}

async function writeEdgeVideoPool(
  dishKey: string,
  entry: { items: RawBackendVideo[]; ts: number; page?: number }
): Promise<void> {
  const cache = getEdgeCache();
  if (!cache || entry.items.length === 0) return;
  try {
    const res = new Response(JSON.stringify(entry), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'public, max-age=21600',
      },
    });
    await cache.put(buildEdgeCacheUrl(dishKey), res);
  } catch {
    // non-fatal
  }
}

function getCleanRapidApiKey(): string {
  return (process.env.RAPIDAPI_KEY || '').trim().replace(/^['"]|['"]$/g, '').trim();
}

function filterFreshVideos(list: RawBackendVideo[]): RawBackendVideo[] {
  return list.filter((v) => Boolean(v?.videoUrl && !isTikTokUrlExpired(v.videoUrl)));
}

function normalizeDishKey(dishName: string): string {
  return (
    dishName
      .toLowerCase()
      .replace(MENU_FLUFF_REGEX, ' ')
      .replace(/\b(with|and)\b/gi, ' ')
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
      pool = filterFreshVideos(CACHED_SEED[bestKey]);
    }
  }

  if (!pool.length) return [];
  const excludeSet = new Set(excludeIds || []);
  const unseen = pool.filter((v) => !v.id || !excludeSet.has(v.id));
  const seen = pool.filter((v) => v.id && excludeSet.has(v.id));
  // Only shuffle within the top 5 highest-relevance unseen matches so weaker tail clips never jump ahead
  const topWindow = Math.min(5, unseen.length);
  for (let i = topWindow - 1; i > 0; i--) {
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
  return out.slice(0, 24);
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

async function fetchRapidApiQueryRaw(
  key: string,
  host: string,
  searchPath: string,
  query: string,
  cursor: number,
  count: number,
  dish: string,
  ingredients?: string[]
): Promise<RawBackendVideo[]> {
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
      data?: { videos?: RawTikTokApiVideo[] };
    };
    const list = json?.data?.videos;
    if (!Array.isArray(list)) return [];
    return filterAndRankByDishRelevance(list, dish, ingredients);
  } catch (err) {
    const e = err as { name?: string; message?: string; cause?: { code?: string } };
    console.warn('[api/video] Direct RapidAPI failed:', e?.cause?.code || e?.message);
    if (count > 12 && (e?.name === 'AbortError' || /abort/i.test(e?.message || ''))) {
      clearTimeout(timer);
      return fetchRapidApiQueryRaw(key, host, searchPath, query, cursor, 12, dish, ingredients);
    }
    return [];
  } finally {
    clearTimeout(timer);
  }
}

async function fetchRapidApiVideosOnce(
  dish: string,
  goal: string,
  mode: string,
  page = 0,
  count = 30,
  ingredients?: string[]
): Promise<RawBackendVideo[]> {
  const key = getCleanRapidApiKey();
  if (!key) return [];
  const host =
    (process.env.RAPIDAPI_TIKTOK_HOST || '').trim().replace(/^['"]|['"]$/g, '') ||
    'tiktok-download-video1.p.rapidapi.com';
  const searchPath =
    (process.env.RAPIDAPI_TIKTOK_SEARCH_PATH || '').trim().replace(/^['"]|['"]$/g, '') ||
    (host.includes('tiktok-download-video1') ? '/feedSearch' : '/feed/search');

  const queries = buildTikTokSearchQueries(dish, goal, mode, page);
  const cursor = page * 30;

  const first = await fetchRapidApiQueryRaw(
    key,
    host,
    searchPath,
    queries[0],
    cursor,
    count,
    dish,
    ingredients
  );
  if (first.length >= 4 || queries.length < 2) {
    return first;
  }
  const second = await fetchRapidApiQueryRaw(
    key,
    host,
    searchPath,
    queries[1],
    cursor,
    count,
    dish,
    ingredients
  );
  return mergePools(first, second);
}

// Share one in-flight search per dish+page so parallel prefetches never duplicate RapidAPI calls
const rapidApiInFlight = new Map<string, Promise<RawBackendVideo[]>>();

function tryDirectRapidApiVideo(
  dish: string,
  goal: string,
  mode: string,
  page = 0,
  ingredients?: string[]
): Promise<RawBackendVideo[]> {
  const key = `${normalizeDishKey(dish)}::${goal}::${mode}::${page}`;
  const existing = rapidApiInFlight.get(key);
  if (existing) return existing;
  const job = fetchRapidApiVideosOnce(dish, goal, mode, page, 30, ingredients).finally(() => {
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
      ingredients?: string[];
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
    const ingredients = Array.isArray(body.ingredients)
      ? body.ingredients
          .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
          .map((s) => s.trim().slice(0, 48))
          .slice(0, 5)
      : undefined;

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

    // 1. Instant L1 memory + Cloudflare Edge Cache (`caches.default`) lookup.
    const dishKey = normalizeDishKey(dish);
    const forceRefresh = !isCacheOnly && Boolean(body.forceRefresh);
    let videoSource: 'memory_cache' | 'edge_cache' | 'backend' | 'edge_rapidapi' | 'none' = 'none';

    if (!forceRefresh && !localWebVideoCache.has(dishKey)) {
      const edgeHit = await readEdgeVideoPool(dishKey);
      if (edgeHit) {
        localWebVideoCache.set(dishKey, edgeHit);
        videoSource = 'edge_cache';
      }
    }

    let candidates: RawBackendVideo[] = forceRefresh
      ? []
      : lookupSeedOrLocalCache(dish, excludeIds, isCacheOnly);
    if (candidates.length > 0 && videoSource === 'none') {
      videoSource = 'memory_cache';
    }
    let usedCache = candidates.length > 0;
    let backendSuccess = candidates.length > 0;
    const rapidApiKey = getCleanRapidApiKey();
    const hasEdgeRapidApi = !isCacheOnly && Boolean(rapidApiKey);
    let backendReason = isCacheOnly
      ? 'cache_only'
      : hasEdgeRapidApi
      ? 'unavailable'
      : 'missing_rapidapi_key';

    // 2. Shared DB cache / backend check on Render.
    if (candidates.length === 0 && Date.now() >= backendCooldownUntil) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), hasEdgeRapidApi ? 1400 : 11000);
      try {
        const upstream = await fetch(`${BACKEND_URL}/api/videos/search`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            dish,
            ingredients,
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
          if (json?.reason && json.reason !== 'cache_only') {
            backendReason = json.reason;
          }
          usedCache = Boolean(json?.cached);
          candidates = filterFreshVideos([
            ...(json?.video ? [json.video] : []),
            ...(Array.isArray(json?.alternates) ? json.alternates : []),
          ]);
          backendSuccess = candidates.length > 0;
          if (candidates.length > 0) {
            videoSource = 'backend';
            const entry = { items: candidates, ts: Date.now(), page: 0 };
            localWebVideoCache.set(dishKey, entry);
            await writeEdgeVideoPool(dishKey, entry);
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

    // 3. Live RapidAPI Pro directly from Cloudflare edge: first fill when empty, and AUTO-REFILL
    // with a new page/query whenever this user has seen almost every clip in the cached pool.
    if (hasEdgeRapidApi) {
      const existing = localWebVideoCache.get(dishKey);
      const basePool = filterFreshVideos(existing?.items || candidates);
      const unseenCount = countUnseen(basePool, excludeIds);
      const needsRefill = basePool.length === 0 || unseenCount < 3 || forceRefresh;
      if (needsRefill) {
        const nextPage = basePool.length === 0 ? 0 : (existing?.page ?? 0) + 1;
        const direct = await tryDirectRapidApiVideo(dish, goal, mode, nextPage, ingredients);
        if (direct.length > 0) {
          const merged = mergePools(direct, basePool);
          const entry = { items: merged, ts: Date.now(), page: nextPage };
          localWebVideoCache.set(dishKey, entry);
          await writeEdgeVideoPool(dishKey, entry);
          candidates = lookupSeedOrLocalCache(dish, excludeIds, false);
          backendSuccess = candidates.length > 0;
          usedCache = false;
          videoSource = 'edge_rapidapi';
        } else if (basePool.length > 0) {
          candidates = lookupSeedOrLocalCache(dish, excludeIds, false);
          backendSuccess = candidates.length > 0;
        } else {
          backendReason = 'rapidapi_empty';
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
        source: 'none',
        reason: isCacheOnly ? 'cache_only' : backendReason,
      });
    }

    return NextResponse.json({
      success: true,
      video: primary,
      alternates: alternates.slice(0, 8),
      cached: usedCache,
      source: videoSource,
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
