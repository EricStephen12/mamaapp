import { NextRequest, NextResponse } from 'next/server';
import { BACKEND_URL, isAllowedVideoUrl } from '@/lib/server/mamaBackend';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const raw = req.nextUrl.searchParams.get('url') || '';
  const target = isAllowedVideoUrl(raw);
  if (!target) {
    return NextResponse.json({ error: 'Invalid video URL' }, { status: 400 });
  }

  const upstreamHeaders: Record<string, string> = {};
  const range = req.headers.get('range');
  if (range) upstreamHeaders.Range = range;

  try {
    const upstream = await fetch(
      `${BACKEND_URL}/api/videos/stream?url=${encodeURIComponent(target.toString())}`,
      {
        headers: upstreamHeaders,
        cache: 'no-store',
      }
    );

    if (!upstream.ok || !upstream.body) {
      return new NextResponse(null, { status: upstream.status || 502 });
    }

    const headers = new Headers();
    const copyList = ['content-type', 'content-length', 'content-range', 'accept-ranges'];
    for (const h of copyList) {
      const val = upstream.headers.get(h);
      if (val) headers.set(h, val);
    }
    headers.set('Cache-Control', 'public, max-age=600');

    return new NextResponse(upstream.body, {
      status: upstream.status,
      headers,
    });
  } catch {
    return new NextResponse(null, { status: 502 });
  }
}
