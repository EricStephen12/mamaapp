import { NextRequest, NextResponse } from 'next/server';
import {
  BACKEND_URL,
  getActorContext,
  getGuestCookieOptions,
  GUEST_COOKIE,
} from '@/lib/server/mamaBackend';
import {
  loadActorKitchenState,
  patchActorKitchenState,
} from '@/lib/server/kitchenStateStore';

export const dynamic = 'force-dynamic';

export async function GET() {
  const ctx = await getActorContext();
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    const upstream = await fetch(`${BACKEND_URL}/api/user/preferences`, {
      headers: ctx.headers,
      signal: controller.signal,
      cache: 'no-store',
    });
    clearTimeout(timer);
    if (upstream.ok) {
      const user = await upstream.json();
      const res = NextResponse.json({
        signedIn: !ctx.isGuest,
        isGuest: ctx.isGuest,
        user,
      });
      if (ctx.mintedGuest) res.cookies.set(GUEST_COOKIE, ctx.guestId, getGuestCookieOptions());
      return res;
    }
  } catch {
    // Fall through to kitchenStateStore fallback
  }

  const state = await loadActorKitchenState(ctx);
  const res = NextResponse.json({
    signedIn: !ctx.isGuest,
    isGuest: ctx.isGuest,
    user: {
      ...state.actor,
      tasteProfile: state.tasteProfile,
    },
  });
  if (ctx.mintedGuest) res.cookies.set(GUEST_COOKIE, ctx.guestId, getGuestCookieOptions());
  return res;
}

export async function POST(req: NextRequest) {
  const ctx = await getActorContext();
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const stateBefore = await loadActorKitchenState(ctx).catch(() => null);
  const isActorPro = Boolean(stateBefore?.actor?.isPro);
  // Security: never forward client-supplied isPro / scansUsed, and clamp non-Pro bodyGoal to 'balanced'
  const safeBody = { ...body };
  delete safeBody.isPro;
  delete safeBody.scansUsed;
  if (!isActorPro && typeof safeBody.bodyGoal === 'string' && safeBody.bodyGoal !== 'balanced') {
    safeBody.bodyGoal = 'balanced';
  }
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    const upstream = await fetch(`${BACKEND_URL}/api/user/preferences`, {
      method: 'POST',
      headers: {
        ...ctx.headers,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(safeBody),
      signal: controller.signal,
      cache: 'no-store',
    });
    clearTimeout(timer);
    if (upstream.ok) {
      const data = await upstream.json();
      const res = NextResponse.json({ synced: true, ...data });
      if (ctx.mintedGuest) res.cookies.set(GUEST_COOKIE, ctx.guestId, getGuestCookieOptions());
      return res;
    }
  } catch {
    // Fall through to local fallback patch
  }

  const updated = await patchActorKitchenState(ctx, {
    bodyGoal: typeof safeBody.bodyGoal === 'string' ? safeBody.bodyGoal : undefined,
    preferences: {
      country: typeof body.country === 'string' ? body.country : undefined,
      countryName: typeof body.countryName === 'string' ? body.countryName : undefined,
      currencyCode: typeof body.currencyCode === 'string' ? body.currencyCode : undefined,
      currencySymbol: typeof body.currencySymbol === 'string' ? body.currencySymbol : undefined,
      weeklyBudget: typeof body.weeklyBudget === 'number' ? body.weeklyBudget : undefined,
      spentThisWeek: typeof body.spentThisWeek === 'number' ? body.spentThisWeek : undefined,
      cuisineAnchor: typeof body.cuisineAnchor === 'string' ? body.cuisineAnchor : undefined,
      cookingGear: typeof body.cookingGear === 'string' ? body.cookingGear : undefined,
      timeLimitMinutes:
        typeof body.timeLimitMinutes === 'number' ? body.timeLimitMinutes : undefined,
      dietaryRestrictions: Array.isArray(body.dietaryRestrictions)
        ? (body.dietaryRestrictions as string[])
        : undefined,
    },
  });

  const res = NextResponse.json({
    synced: true,
    user: { ...updated.actor, tasteProfile: updated.tasteProfile },
  });
  if (ctx.mintedGuest) res.cookies.set(GUEST_COOKIE, ctx.guestId, getGuestCookieOptions());
  return res;
}
