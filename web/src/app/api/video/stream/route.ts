import { NextRequest, NextResponse } from 'next/server';
import { BACKEND_URL, isAllowedVideoUrl } from '@/lib/server/mamaBackend';

export const dynamic = 'force-dynamic';

function buildCopyHeaders(upstream: Response): Headers {
  const headers = new Headers();
  const copyList = ['content-type', 'content-length', 'content-range', 'accept-ranges'];
  for (const h of copyList) {
    const val = upstream.headers.get(h);
    if (val) headers.set(h, val);
  }
  if (!headers.get('accept-ranges')) {
    headers.set('Accept-Ranges', 'bytes');
  }
  if (!headers.get('content-type')) {
    headers.set('Content-Type', 'video/mp4');
  }
  headers.set('Cache-Control', 'public, max-age=3600');
  return headers;
}

export async function GET(req: NextRequest) {
  const raw = req.nextUrl.searchParams.get('url') || '';
  const target = isAllowedVideoUrl(raw);
  if (!target) {
    return NextResponse.json({ error: 'Invalid video URL' }, { status: 400 });
  }

  const range = req.headers.get('range');

  // 1. Try direct fetch to TikTok CDN from edge first (avoids Render sleep/proxy bottleneck)
  try {
    const directHeaders: Record<string, string> = {
      Referer: 'https://www.tiktok.com/',
      'User-Agent':
        'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
    };
    if (range) directHeaders.Range = range;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);
    const direct = await fetch(target.toString(), {
      method: 'GET',
      headers: directHeaders,
      signal: controller.signal,
      cache: 'no-store',
    }).finally(() => clearTimeout(timer));

    if ((direct.ok || direct.status === 206) && direct.body) {
      return new NextResponse(direct.body, {
        status: direct.status,
        headers: buildCopyHeaders(direct),
      });
    }
    // Link is dead/expired: fail fast so the app jumps to the next clip instead of waiting on a proxy
    if (direct.status === 403 || direct.status === 404 || direct.status === 410) {
      return new NextResponse(null, { status: direct.status });
    }
  } catch {
    // Fall through to Render proxy
  }

  // 2. Fallback to Render backend streaming proxy (short cap so a dead proxy never stalls playback)
  try {
    const upstreamHeaders: Record<string, string> = {};
    if (range) upstreamHeaders.Range = range;

    const proxyController = new AbortController();
    const proxyTimer = setTimeout(() => proxyController.abort(), 4000);
    const upstream = await fetch(
      `${BACKEND_URL}/api/videos/stream?url=${encodeURIComponent(target.toString())}`,
      {
        headers: upstreamHeaders,
        signal: proxyController.signal,
        cache: 'no-store',
      }
    ).finally(() => clearTimeout(proxyTimer));

    if ((!upstream.ok && upstream.status !== 206) || !upstream.body) {
      return new NextResponse(null, { status: upstream.status || 502 });
    }

    return new NextResponse(upstream.body, {
      status: upstream.status,
      headers: buildCopyHeaders(upstream),
    });
  } catch {
    return new NextResponse(null, { status: 502 });
  }
}
