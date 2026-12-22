import { NextRequest, NextResponse } from 'next/server';
import { BACKEND_URL } from '@/lib/server/mamaBackend';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json().catch(() => ({}))) as { email?: string };
    const email = typeof body.email === 'string' ? body.email.trim() : '';

    await fetch(`${BACKEND_URL}/api/auth/forgot-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email }),
      cache: 'no-store',
    }).catch(() => {});

    return NextResponse.json({
      message: 'If that email exists, a 6-digit reset code has been sent.',
    });
  } catch {
    return NextResponse.json({
      message: 'If that email exists, a 6-digit reset code has been sent.',
    });
  }
}
