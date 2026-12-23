import { NextRequest, NextResponse } from 'next/server';
import { BACKEND_URL, getSessionToken } from '@/lib/server/mamaBackend';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json().catch(() => ({}))) as {
      action?: 'register' | 'unregister';
      endpoint?: string;
      keys?: { p256dh?: string; auth?: string };
      country?: string;
    };
    const token = await getSessionToken();
    const action = body.action === 'unregister' ? 'unregister' : 'register';

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    const upstream = await fetch(`${BACKEND_URL}/api/push/${action}`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        platform: 'web',
        endpoint: body.endpoint || `web-browser-${body.country || 'US'}`,
        keys: body.keys,
        country: body.country || 'US',
      }),
      cache: 'no-store',
    }).catch(() => null);

    return NextResponse.json({
      success: true,
      synced: Boolean(upstream?.ok),
    });
  } catch {
    return NextResponse.json({ success: true, synced: false });
  }
}
