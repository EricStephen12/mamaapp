import { NextResponse } from 'next/server';
import {
  getActorContext,
  getGuestCookieOptions,
  GUEST_COOKIE,
} from '@/lib/server/mamaBackend';

export const dynamic = 'force-dynamic';

export async function GET() {
  const ctx = await getActorContext();
  const res = NextResponse.json({
    user: ctx.user,
    guestId: ctx.isGuest ? ctx.guestId : null,
    isGuest: ctx.isGuest,
  });
  if (ctx.mintedGuest) {
    res.cookies.set(GUEST_COOKIE, ctx.guestId, getGuestCookieOptions());
  }
  return res;
}
