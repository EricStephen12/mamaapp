import { NextRequest, NextResponse } from 'next/server';
import {
  BACKEND_URL,
  getActorContext,
  getGuestCookieOptions,
  GUEST_COOKIE,
} from '@/lib/server/mamaBackend';
import {
  getFallbackDecisions,
  recordFallbackDecision,
} from '@/lib/server/kitchenStateStore';

export const dynamic = 'force-dynamic';

export async function GET() {
  const ctx = await getActorContext();
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    const upstream = await fetch(`${BACKEND_URL}/api/decisions?limit=60`, {
      headers: ctx.headers,
      signal: controller.signal,
      cache: 'no-store',
    });
    clearTimeout(timer);
    if (upstream.ok) {
      const decisions = await upstream.json();
      const res = NextResponse.json({ decisions: Array.isArray(decisions) ? decisions : [] });
      if (ctx.mintedGuest) res.cookies.set(GUEST_COOKIE, ctx.guestId, getGuestCookieOptions());
      return res;
    }
  } catch {
    // fallback below
  }

  const res = NextResponse.json({ decisions: getFallbackDecisions(ctx.user, ctx.guestId) });
  if (ctx.mintedGuest) res.cookies.set(GUEST_COOKIE, ctx.guestId, getGuestCookieOptions());
  return res;
}

export async function POST(req: NextRequest) {
  const ctx = await getActorContext();
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    const upstream = await fetch(`${BACKEND_URL}/api/decisions`, {
      method: 'POST',
      headers: {
        ...ctx.headers,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
      signal: controller.signal,
      cache: 'no-store',
    });
    clearTimeout(timer);
    if (upstream.ok) {
      const res = NextResponse.json({ synced: true });
      if (ctx.mintedGuest) res.cookies.set(GUEST_COOKIE, ctx.guestId, getGuestCookieOptions());
      return res;
    }
  } catch {
    // fallback below
  }

  const recorded = recordFallbackDecision(ctx.user, ctx.guestId, {
    dishId: typeof body.dishId === 'string' ? body.dishId : undefined,
    dishTitle: typeof body.dishTitle === 'string' ? body.dishTitle : undefined,
    action: typeof body.action === 'string' ? body.action : undefined,
    mealCost: typeof body.mealCost === 'number' ? body.mealCost : undefined,
    passReason: typeof body.passReason === 'string' ? body.passReason : undefined,
  });
  const res = NextResponse.json({ synced: true, decision: recorded });
  if (ctx.mintedGuest) res.cookies.set(GUEST_COOKIE, ctx.guestId, getGuestCookieOptions());
  return res;
}
