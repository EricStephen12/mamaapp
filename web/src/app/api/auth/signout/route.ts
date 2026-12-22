import { NextResponse } from 'next/server';
import { SESSION_COOKIE, USER_COOKIE } from '@/lib/server/mamaBackend';

export const dynamic = 'force-dynamic';

export async function POST() {
  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE, '', { httpOnly: true, path: '/', maxAge: 0 });
  res.cookies.set(USER_COOKIE, '', { httpOnly: true, path: '/', maxAge: 0 });
  return res;
}
