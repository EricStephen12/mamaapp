import { NextRequest, NextResponse } from 'next/server';
import {
  BACKEND_URL,
  getActorContext,
  getGuestCookieOptions,
  GUEST_COOKIE,
} from '@/lib/server/mamaBackend';
import {
  deleteFallbackSavedMeal,
  getFallbackSavedMeals,
  upsertFallbackSavedMeal,
} from '@/lib/server/kitchenStateStore';

export const dynamic = 'force-dynamic';

export async function GET() {
  const ctx = await getActorContext();
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    const upstream = await fetch(`${BACKEND_URL}/api/saved-meals`, {
      headers: ctx.headers,
      signal: controller.signal,
      cache: 'no-store',
    });
    clearTimeout(timer);
    if (upstream.ok) {
      const meals = await upstream.json();
      const res = NextResponse.json({ meals: Array.isArray(meals) ? meals : [] });
      if (ctx.mintedGuest) res.cookies.set(GUEST_COOKIE, ctx.guestId, getGuestCookieOptions());
      return res;
    }
  } catch {
    // fallback below
  }

  const res = NextResponse.json({ meals: getFallbackSavedMeals(ctx.user, ctx.guestId) });
  if (ctx.mintedGuest) res.cookies.set(GUEST_COOKIE, ctx.guestId, getGuestCookieOptions());
  return res;
}

export async function POST(req: NextRequest) {
  const ctx = await getActorContext();
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    const upstream = await fetch(`${BACKEND_URL}/api/saved-meals`, {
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
      const data = await upstream.json().catch(() => ({}));
      const res = NextResponse.json({ synced: true, ...data });
      if (ctx.mintedGuest) res.cookies.set(GUEST_COOKIE, ctx.guestId, getGuestCookieOptions());
      return res;
    }
  } catch {
    // fallback below
  }

  if (typeof body.title === 'string' && body.title.trim()) {
    const saved = upsertFallbackSavedMeal(ctx.user, ctx.guestId, {
      mealId: typeof body.mealId === 'string' ? body.mealId : undefined,
      title: body.title.trim(),
      cookTime: typeof body.cookTime === 'string' ? body.cookTime : '15 min',
      cost: typeof body.cost === 'string' ? body.cost : '$2.50',
      costNumeric: typeof body.costNumeric === 'number' ? body.costNumeric : 2.5,
      imageUrl: typeof body.imageUrl === 'string' ? body.imageUrl : '',
      recipeSteps: Array.isArray(body.recipeSteps) ? (body.recipeSteps as string[]) : [],
      ingredients: Array.isArray(body.ingredients)
        ? (body.ingredients as [string, string][])
        : undefined,
    });
    const res = NextResponse.json({ synced: true, meal: saved });
    if (ctx.mintedGuest) res.cookies.set(GUEST_COOKIE, ctx.guestId, getGuestCookieOptions());
    return res;
  }

  return NextResponse.json({ synced: false }, { status: 400 });
}

export async function DELETE(req: NextRequest) {
  const ctx = await getActorContext();
  const id = req.nextUrl.searchParams.get('id') || '';
  if (!id) return NextResponse.json({ synced: false }, { status: 400 });

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    const upstream = await fetch(
      `${BACKEND_URL}/api/saved-meals/${encodeURIComponent(id)}`,
      {
        method: 'DELETE',
        headers: ctx.headers,
        signal: controller.signal,
        cache: 'no-store',
      }
    );
    clearTimeout(timer);
    if (upstream.ok) {
      const res = NextResponse.json({ synced: true });
      if (ctx.mintedGuest) res.cookies.set(GUEST_COOKIE, ctx.guestId, getGuestCookieOptions());
      return res;
    }
  } catch {
    // fallback below
  }

  deleteFallbackSavedMeal(ctx.user, ctx.guestId, id);
  const res = NextResponse.json({ synced: true });
  if (ctx.mintedGuest) res.cookies.set(GUEST_COOKIE, ctx.guestId, getGuestCookieOptions());
  return res;
}
