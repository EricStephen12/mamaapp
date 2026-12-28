import { NextRequest, NextResponse } from 'next/server';
import {
  ADMIN_SESSION_COOKIE,
  checkAdminBruteForce,
  clearAdminLoginFailures,
  constantTimeEqual,
  createSignedAdminCookieValue,
  getAdminCookieOptions,
  getRuntimeAdminKey,
  recordAdminLoginFailure,
} from '@/lib/server/adminAuth';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const expectedKey = getRuntimeAdminKey();
  if (expectedKey.length < 8) {
    return NextResponse.json(
      {
        ok: false,
        configured: false,
        error:
          'MAMA_ADMIN_KEY is not configured yet (must be at least 8 characters in Variables & Secrets).',
      },
      { status: 503 }
    );
  }

  const guard = await checkAdminBruteForce(req);
  if (!guard.allowed) {
    return NextResponse.json(
      {
        ok: false,
        error: `Too many failed attempts. Please wait ${guard.retryAfterSec} seconds and try again.`,
      },
      {
        status: 429,
        headers: { 'Retry-After': String(guard.retryAfterSec) },
      }
    );
  }

  const body = (await req.json().catch(() => null)) as { adminKey?: unknown } | null;
  const provided = typeof body?.adminKey === 'string' ? body.adminKey.trim() : '';
  if (!provided || !constantTimeEqual(provided, expectedKey)) {
    recordAdminLoginFailure(guard.ipHash);
    return NextResponse.json(
      { ok: false, error: 'Incorrect admin key.' },
      { status: 401 }
    );
  }

  clearAdminLoginFailures(guard.ipHash);
  const signed = await createSignedAdminCookieValue();
  if (!signed) {
    return NextResponse.json({ ok: false, error: 'Could not create session.' }, { status: 500 });
  }

  const res = NextResponse.json({ ok: true });
  res.cookies.set(ADMIN_SESSION_COOKIE, signed, getAdminCookieOptions());
  return res;
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.set(ADMIN_SESSION_COOKIE, '', {
    ...getAdminCookieOptions(),
    maxAge: 0,
  });
  return res;
}
