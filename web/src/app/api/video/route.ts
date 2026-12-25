import { NextRequest, NextResponse } from 'next/server';
import { BACKEND_URL, isAllowedVideoUrl } from '@/lib/server/mamaBackend';
import { isGoalId } from '@/lib/server/catalog';

export const dynamic = 'force-dynamic';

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

export async function POST(req: NextRequest) {
  try {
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
      cache: 'no-store',
    });

    if (!upstream.ok) {
      return NextResponse.json({
        success: false,
        video: null,
        alternates: [],
        reason: upstream.status === 429 ? 'rate_limited' : 'unavailable',
      });
    }

    const json = (await upstream.json()) as {
      success?: boolean;
      video?: RawBackendVideo | null;
      alternates?: RawBackendVideo[];
      reason?: string;
    };

    const primary = json?.video ? toSafeVideo(json.video) : null;
    if (!json?.success || !primary) {
      return NextResponse.json({
        success: false,
        video: null,
        alternates: [],
        reason: json?.reason || 'unavailable',
      });
    }

    const alternates = Array.isArray(json.alternates)
      ? json.alternates
          .map(toSafeVideo)
          .filter((item): item is NonNullable<typeof item> => Boolean(item && item.streamUrl !== primary.streamUrl))
          .slice(0, 8)
      : [];

    return NextResponse.json({
      success: true,
      video: primary,
      alternates,
    });
  } catch {
    return NextResponse.json({ success: false, video: null, alternates: [] });
  }
}
