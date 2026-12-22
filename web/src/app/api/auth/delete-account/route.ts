import { NextRequest, NextResponse } from 'next/server';
import { BACKEND_URL, SESSION_COOKIE, USER_COOKIE } from '@/lib/server/mamaBackend';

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
      return NextResponse.json(
        { error: 'Email and password are required to verify account ownership.' },
        { status: 400 }
      );
    }

    const upstream = await fetch(`${BACKEND_URL}/api/auth/delete-account-web`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
      cache: 'no-store',
    });

    const json = (await upstream.json().catch(() => ({}))) as {
      success?: boolean;
      message?: string;
      error?: string;
    };

    if (!upstream.ok) {
      return NextResponse.json(
        { error: json.error || 'Could not delete account. Please check your credentials.' },
        { status: upstream.status }
      );
    }

    const res = NextResponse.json({
      success: true,
      message:
        json.message ||
        'Your Mama Dish account and all associated data have been permanently deleted.',
    });
    res.cookies.set(SESSION_COOKIE, '', { httpOnly: true, path: '/', maxAge: 0 });
    res.cookies.set(USER_COOKIE, '', { httpOnly: true, path: '/', maxAge: 0 });
    return res;
  } catch {
    return NextResponse.json(
      { error: 'Failed to process account deletion. Please try again.' },
      { status: 500 }
    );
  }
}
