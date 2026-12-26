import { NextRequest, NextResponse } from 'next/server';
import {
  BACKEND_URL,
  getCookieOptions,
  getGuestId,
  GUEST_COOKIE,
  SESSION_COOKIE,
  USER_COOKIE,
} from '@/lib/server/mamaBackend';
import { mergeFallbackGuestIntoUser } from '@/lib/server/kitchenStateStore';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json().catch(() => ({}))) as {
      email?: string;
      password?: string;
    };
    const email = typeof body.email === 'string' ? body.email.trim() : '';
    const password = typeof body.password === 'string' ? body.password : '';

    if (!email || !password) {
      return NextResponse.json({ error: 'Email and password are required.' }, { status: 400 });
    }

    const guestId = await getGuestId();

    const upstream = await fetch(`${BACKEND_URL}/api/auth/signin`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(guestId ? { 'X-Mama-Guest-Id': guestId } : {}),
      },
      body: JSON.stringify({ email, password, ...(guestId ? { guestId } : {}) }),
      cache: 'no-store',
    });

    const json = (await upstream.json().catch(() => ({}))) as {
      token?: string;
      user?: { id?: string; email?: string; name?: string };
      guestMigrated?: boolean;
      error?: string;
    };

    if (!upstream.ok || !json.token || !json.user?.email) {
      return NextResponse.json(
        { error: json.error || 'Invalid email or password.' },
        { status: upstream.status >= 400 ? upstream.status : 401 }
      );
    }

    const safeUser = {
      id: json.user.id || '',
      email: json.user.email,
      name: json.user.name || "Mama's Child",
    };

    const localMerged = mergeFallbackGuestIntoUser(guestId, safeUser);
    const guestMigrated = Boolean(json.guestMigrated || localMerged);

    const res = NextResponse.json({ user: safeUser, guestMigrated });
    const opts = getCookieOptions();
    res.cookies.set(SESSION_COOKIE, json.token, opts);
    res.cookies.set(USER_COOKIE, JSON.stringify(safeUser), opts);
    res.cookies.delete(GUEST_COOKIE);
    return res;
  } catch {
    return NextResponse.json({ error: 'Sign in failed. Please try again.' }, { status: 500 });
  }
}
