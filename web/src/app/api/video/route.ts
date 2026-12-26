import { NextRequest, NextResponse } from 'next/server';
import { WEB_AI_CONFIG } from '@/lib/server/aiConfig';
import { BACKEND_URL, isAllowedVideoUrl } from '@/lib/server/mamaBackend';
import { isGoalId } from '@/lib/server/catalog';

export const dynamic = 'force-dynamic';

// Circuit breaker: skip waiting 5.5s on Render when it was just unreachable
let backendCooldownUntil = 0;

interface RawBackendVideo {
  id?: string;
  videoUrl?: string;
  coverUrl?: string;
  author?: { unique_id?: string };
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

async function tryDirectRapidApiVideo(
  dish: string,
  goal: string,
  mode: string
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

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 9000);
  try {
    const res = await fetch(
      `https://${host}${searchPath}?keywords=${encodeURIComponent(query)}&count=12&cursor=0`,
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
    return list
      .filter((v) => {
        if (v.is_ad) return false;
        if (Array.isArray(v.images) && v.images.length > 0) return false;
        const playUrl = String(v.play || v.wmplay || '');
        if (!playUrl || /\.mp3(\?|$)/i.test(playUrl)) return false;
        if (typeof v.duration === 'number' && v.duration > 0 && v.duration < 4) return false;
        return true;
      })
      .map((v) => ({
        id: String(v.video_id || v.aweme_id || ''),
        videoUrl: String(v.play || v.wmplay || ''),
        coverUrl: String(v.cover || v.origin_cover || ''),
        author: { unique_id: v.author?.unique_id },
      }));
  } catch (err) {
    console.warn('[api/video] Direct RapidAPI fallback failed:', (err as Error)?.message);
    return [];
  } finally {
    clearTimeout(timer);
  }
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
      const bodyForOwned = (await req.json().catch(() => ({}))) as { dish?: string };
      const rawDish = typeof bodyForOwned.dish === 'string' ? bodyForOwned.dish.trim() : '';
      if (!rawDish) {
        return NextResponse.json({ success: false, error: 'Missing dish name' }, { status: 400 });
      }
      const slug = rawDish
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, ' ')
        .trim()
        .replace(/\s+/g, '-');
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

    const body = (await req.json().catch(() => ({}))) as {
      dish?: string;
      goal?: string;
      mode?: string;
      forceRefresh?: boolean;
      excludeIds?: string[];
    };
    const dish = typeof body.dish === 'string' ? body.dish.trim().slice(0, 80) : '';
    if (!dish) {
      return NextResponse.json({ success: false, error: 'Missing dish name' }, { status: 400 });
    }
    const goal = isGoalId(body.goal) ? body.goal : 'balanced';
    const mode = body.mode === 'outside' ? 'outside' : 'home';
    const excludeIds = Array.isArray(body.excludeIds)
      ? body.excludeIds
          .map((id) => String(id || '').trim())
          .filter(Boolean)
          .slice(-60)
      : undefined;

    let candidates: RawBackendVideo[] = [];
    let backendSuccess = false;
    let backendReason = 'unavailable';

    // 1. Primary: Mama backend (uses Postgres 16-clip cache + serialized RapidAPI queue)
    if (Date.now() >= backendCooldownUntil || !process.env.RAPIDAPI_KEY) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      try {
        const upstream = await fetch(`${BACKEND_URL}/api/videos/search`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            dish,
            goal,
            mode,
            forceRefresh: Boolean(body.forceRefresh),
            excludeIds,
          }),
          signal: controller.signal,
          cache: 'no-store',
        });

        if (upstream.ok) {
          backendCooldownUntil = 0;
          const json = (await upstream.json()) as {
            success?: boolean;
            video?: RawBackendVideo | null;
            alternates?: RawBackendVideo[];
            reason?: string;
          };
          backendSuccess = Boolean(json?.success);
          backendReason = json?.reason || 'unavailable';
          candidates = [
            ...(json?.video ? [json.video] : []),
            ...(Array.isArray(json?.alternates) ? json.alternates : []),
          ];
        } else {
          backendReason = upstream.status === 429 ? 'rate_limited' : 'unavailable';
          console.warn(`[api/video] Backend ${BACKEND_URL} returned HTTP ${upstream.status}`);
        }
      } catch (err) {
        backendReason = 'backend_unreachable';
        backendCooldownUntil = Date.now() + 90_000;
        console.warn(
          `[api/video] Backend unreachable (skipping for 90s):`,
          (err as Error)?.message || err
        );
      } finally {
        clearTimeout(timer);
      }
    } else {
      backendReason = 'backend_unreachable';
    }

    // 2. Fallback: server-only RAPIDAPI_KEY direct search when Render backend is down/unreachable
    if ((!backendSuccess || candidates.length === 0) && process.env.RAPIDAPI_KEY) {
      const direct = await tryDirectRapidApiVideo(dish, goal, mode);
      if (direct.length > 0) {
        candidates = direct;
        backendSuccess = true;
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
      if (candidates[0]?.videoUrl) {
        try {
          console.warn(
            '[api/video] Rejected video host:',
            new URL(candidates[0].videoUrl).hostname
          );
        } catch {
          console.warn('[api/video] Rejected invalid videoUrl');
        }
      }
      return NextResponse.json({
        success: false,
        video: null,
        alternates: [],
        reason: backendReason,
      });
    }

    return NextResponse.json({
      success: true,
      video: primary,
      alternates: alternates.slice(0, 8),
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
