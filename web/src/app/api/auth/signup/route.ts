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
      name?: string;
      email?: string;
      password?: string;
    };
    const name = typeof body.name === 'string' ? body.name.trim().slice(0, 60) : '';
    const email = typeof body.email === 'string' ? body.email.trim() : '';
    const password = typeof body.password === 'string' ? body.password : '';

    if (!email || !password) {
      return NextResponse.json({ error: 'Email and password are required.' }, { status: 400 });
    }
    if (password.length < 6) {
      return NextResponse.json(
        { error: 'Password must be at least 6 characters.' },
        { status: 400 }
      );
    }

    const guestId = await getGuestId();

    const upstream = await fetch(`${BACKEND_URL}/api/auth/signup`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(guestId ? { 'X-Mama-Guest-Id': guestId } : {}),
      },
      body: JSON.stringify({ name, email, password, ...(guestId ? { guestId } : {}) }),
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
        { error: json.error || 'Sign up failed. Please try again.' },
        { status: upstream.status >= 400 ? upstream.status : 400 }
      );
    }

    const safeUser = {
      id: json.user.id || '',
      email: json.user.email,
      name: json.user.name || name || "Mama's Child",
    };

    const localMerged = mergeFallbackGuestIntoUser(guestId, safeUser);
    const guestMigrated = Boolean(json.guestMigrated || localMerged);

    const res = NextResponse.json({ user: safeUser, guestMigrated }, { status: 201 });
    const opts = getCookieOptions();
    res.cookies.set(SESSION_COOKIE, json.token, opts);
    res.cookies.set(USER_COOKIE, JSON.stringify(safeUser), opts);
    res.cookies.delete(GUEST_COOKIE);
    return res;
  } catch {
    return NextResponse.json({ error: 'Sign up failed. Please try again.' }, { status: 500 });
  }
}
