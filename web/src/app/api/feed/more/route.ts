import { NextRequest, NextResponse } from 'next/server';
import { isGoalId, isMealPeriod } from '@/lib/server/catalog';
import {
  detectVisitorCountryFromHeaders,
  normalizeCountryCode,
} from '@/lib/server/geo';
import { loadActorKitchenState } from '@/lib/server/kitchenStateStore';
import { getActorContext } from '@/lib/server/mamaBackend';
import { buildSharedKitchenFeed } from '@/lib/server/sharedFeed';
import type { KitchenFeedMode } from '@/lib/types';

export const dynamic = 'force-dynamic';

/**
 * Endless scroll endpoint sharing the exact same Pantry + Budget feed engine as GET /api/feed.
 */
export async function POST(req: NextRequest) {
  try {
    const body = (await req.json().catch(() => ({}))) as {
      mode?: string;
      goal?: string;
      period?: string;
      country?: string;
      pantryItems?: string[];
      budgetLocal?: number | null;
      cuisineAnchor?: string;
      cookingGear?: string;
      timeLimitMinutes?: number;
      favoriteStaples?: string[];
      dietaryRestrictions?: string[];
      seenTitles?: string[];
    };

    const requestedGoal = isGoalId(body.goal) ? body.goal : 'balanced';
    const period = isMealPeriod(body.period) ? body.period : 'all';
    const countryId =
      normalizeCountryCode(body.country) || detectVisitorCountryFromHeaders(req.headers);
    const mode: KitchenFeedMode = body.mode === 'budget' ? 'budget' : 'pantry';
    const seen = Array.isArray(body.seenTitles)
      ? body.seenTitles.filter((t): t is string => typeof t === 'string').slice(0, 36)
      : [];
    const pantryItems = Array.isArray(body.pantryItems)
      ? body.pantryItems.filter((t): t is string => typeof t === 'string').slice(0, 24)
      : [];
    const budgetLocal =
      mode === 'budget' && typeof body.budgetLocal === 'number' && body.budgetLocal > 0
        ? body.budgetLocal
        : null;

    const ctx = await getActorContext(countryId);
    const actorState = await loadActorKitchenState(ctx).catch(() => null);
    const goal = actorState?.actor?.isPro ? requestedGoal : 'balanced';

    const built = await buildSharedKitchenFeed({
      mode,
      goal,
      period,
      countryId,
      pantryItems,
      budgetLocal,
      userItemPrices: actorState?.itemPrices || [],
      cuisineAnchor: body.cuisineAnchor,
      cookingGear: body.cookingGear,
      timeLimitMinutes: body.timeLimitMinutes,
      favoriteStaples: body.favoriteStaples,
      dietaryRestrictions: body.dietaryRestrictions,
      excludeTitles: seen,
      count: 3,
    });

    const seenSet = new Set(seen.map((s) => s.toLowerCase()));
    const fresh = built.meals.filter((m) => !seenSet.has(m.title.toLowerCase()));
    const primary = fresh[0] || built.meals[0] || null;

    return NextResponse.json({
      success: Boolean(primary),
      meal: primary,
      extraMeals: fresh.slice(1, 3),
    });
  } catch {
    return NextResponse.json({ success: false, meal: null });
  }
}
