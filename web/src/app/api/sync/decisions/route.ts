import { NextRequest, NextResponse } from 'next/server';
import { BACKEND_URL, getSessionToken } from '@/lib/server/mamaBackend';

export const dynamic = 'force-dynamic';

export async function GET() {
  const token = await getSessionToken();
  if (!token) return NextResponse.json({ decisions: [] });
  try {
    const upstream = await fetch(`${BACKEND_URL}/api/decisions?limit=60`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
    });
    if (!upstream.ok) return NextResponse.json({ decisions: [] });
    const decisions = await upstream.json();
    return NextResponse.json({ decisions: Array.isArray(decisions) ? decisions : [] });
  } catch {
    return NextResponse.json({ decisions: [] });
  }
}

export async function POST(req: NextRequest) {
  const token = await getSessionToken();
  if (!token) return NextResponse.json({ synced: false });
  try {
    const body = await req.json().catch(() => ({}));
    const upstream = await fetch(`${BACKEND_URL}/api/decisions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(body),
      cache: 'no-store',
    });
    return NextResponse.json({ synced: upstream.ok });
  } catch {
    return NextResponse.json({ synced: false }, { status: 500 });
  }
}
