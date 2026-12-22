import { NextRequest, NextResponse } from 'next/server';
import { BACKEND_URL, getSessionToken } from '@/lib/server/mamaBackend';

export const dynamic = 'force-dynamic';

export async function GET() {
  const token = await getSessionToken();
  if (!token) {
    return NextResponse.json({ signedIn: false, user: null });
  }
  try {
    const upstream = await fetch(`${BACKEND_URL}/api/user/preferences`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
    });
    if (!upstream.ok) {
      return NextResponse.json({ signedIn: false, user: null });
    }
    const user = await upstream.json();
    return NextResponse.json({ signedIn: true, user });
  } catch {
    return NextResponse.json({ signedIn: false, user: null });
  }
}

export async function POST(req: NextRequest) {
  const token = await getSessionToken();
  if (!token) {
    return NextResponse.json({ synced: false });
  }
  try {
    const body = await req.json().catch(() => ({}));
    const upstream = await fetch(`${BACKEND_URL}/api/user/preferences`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(body),
      cache: 'no-store',
    });
    if (!upstream.ok) {
      return NextResponse.json({ synced: false }, { status: upstream.status });
    }
    const data = await upstream.json();
    return NextResponse.json({ synced: true, ...data });
  } catch {
    return NextResponse.json({ synced: false }, { status: 500 });
  }
}
