import { NextRequest, NextResponse } from 'next/server';
import { BACKEND_URL, getSessionToken } from '@/lib/server/mamaBackend';

export const dynamic = 'force-dynamic';

export async function GET() {
  const token = await getSessionToken();
  if (!token) return NextResponse.json({ meals: [] });
  try {
    const upstream = await fetch(`${BACKEND_URL}/api/saved-meals`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
    });
    if (!upstream.ok) return NextResponse.json({ meals: [] });
    const meals = await upstream.json();
    return NextResponse.json({ meals: Array.isArray(meals) ? meals : [] });
  } catch {
    return NextResponse.json({ meals: [] });
  }
}

export async function POST(req: NextRequest) {
  const token = await getSessionToken();
  if (!token) return NextResponse.json({ synced: false });
  try {
    const body = await req.json().catch(() => ({}));
    const upstream = await fetch(`${BACKEND_URL}/api/saved-meals`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(body),
      cache: 'no-store',
    });
    const data = await upstream.json().catch(() => ({}));
    return NextResponse.json({ synced: upstream.ok, ...data });
  } catch {
    return NextResponse.json({ synced: false }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const token = await getSessionToken();
  const id = req.nextUrl.searchParams.get('id') || '';
  if (!token || !id) return NextResponse.json({ synced: false });
  try {
    const upstream = await fetch(
      `${BACKEND_URL}/api/saved-meals/${encodeURIComponent(id)}`,
      {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      }
    );
    return NextResponse.json({ synced: upstream.ok });
  } catch {
    return NextResponse.json({ synced: false }, { status: 500 });
  }
}
