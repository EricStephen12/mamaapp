import { NextRequest, NextResponse } from 'next/server';
import { getRuntimeAdminKey, verifyWebAdminRequest } from '@/lib/server/adminAuth';
import { BACKEND_URL } from '@/lib/server/mamaBackend';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const admin = await verifyWebAdminRequest(req);
  if (!admin.authorized) {
    return NextResponse.json({ ok: false, error: 'Forbidden' }, { status: 403 });
  }

  const body = (await req.json().catch(() => null)) as {
    email?: unknown;
    isPro?: unknown;
  } | null;
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
  if (!email || !email.includes('@')) {
    return NextResponse.json(
      { ok: false, error: 'Enter a valid registered account email.' },
      { status: 400 }
    );
  }

  const adminKey = getRuntimeAdminKey();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const upstream = await fetch(`${BACKEND_URL}/api/admin/pro`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(adminKey.length >= 8 ? { 'X-Mama-Admin-Key': adminKey } : {}),
      },
      body: JSON.stringify({ email, isPro: Boolean(body?.isPro) }),
      signal: controller.signal,
      cache: 'no-store',
    });
    const json = (await upstream.json().catch(() => ({}))) as Record<string, unknown>;
    return NextResponse.json(json, { status: upstream.status });
  } catch {
    return NextResponse.json(
      { ok: false, error: 'Could not reach backend database. Try again in a few seconds.' },
      { status: 502 }
    );
  } finally {
    clearTimeout(timer);
  }
}
