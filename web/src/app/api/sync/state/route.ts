import { NextRequest, NextResponse } from 'next/server';
import {
  getActorContext,
  getGuestCookieOptions,
  GUEST_COOKIE,
} from '@/lib/server/mamaBackend';
import {
  loadActorKitchenState,
  patchActorKitchenState,
  type KitchenStatePatchInput,
} from '@/lib/server/kitchenStateStore';

export const dynamic = 'force-dynamic';

export async function GET() {
  const ctx = await getActorContext();
  const state = await loadActorKitchenState(ctx);
  const res = NextResponse.json({
    success: true,
    ...state,
  });
  if (ctx.mintedGuest) {
    res.cookies.set(GUEST_COOKIE, ctx.guestId, getGuestCookieOptions());
  }
  return res;
}

export async function PATCH(req: NextRequest) {
  const ctx = await getActorContext();
  const body = (await req.json().catch(() => ({}))) as KitchenStatePatchInput;
  const state = await patchActorKitchenState(ctx, body);
  const res = NextResponse.json({
    success: true,
    synced: true,
    ...state,
  });
  if (ctx.mintedGuest) {
    res.cookies.set(GUEST_COOKIE, ctx.guestId, getGuestCookieOptions());
  }
  return res;
}
