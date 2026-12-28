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

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const rawGoal = sp.get('goal');
  const rawPeriod = sp.get('period');
  const rawCountry = sp.get('country');
  const rawMode = sp.get('mode');
  const rawPantry = sp.get('pantry') || '';
  const rawBudget = Number(sp.get('budgetLocal'));
  const rawCuisine = sp.get('cuisine') || undefined;
  const rawGear = sp.get('gear') || undefined;
  const rawTime = Number(sp.get('time')) || undefined;
  const rawStaples = sp.get('staples') || '';
  const rawDiet = sp.get('diet') || '';
  const rawExclude = sp.get('exclude') || '';

  const requestedGoal = isGoalId(rawGoal) ? rawGoal : 'balanced';
  const period = isMealPeriod(rawPeriod) ? rawPeriod : 'all';
  const countryId =
    normalizeCountryCode(rawCountry) || detectVisitorCountryFromHeaders(req.headers);

  const mode: KitchenFeedMode = rawMode === 'budget' ? 'budget' : 'pantry';
  const pantryItems = rawPantry
    .split(/[|,]/)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 24);
  const budgetLocal =
    mode === 'budget' && Number.isFinite(rawBudget) && rawBudget > 0 ? rawBudget : null;

  const excludeTitles = rawExclude
    .split('|')
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 32);
  const dietaryRestrictions = rawDiet
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const favoriteStaples = rawStaples
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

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
    cuisineAnchor: rawCuisine,
    cookingGear: rawGear,
    timeLimitMinutes: rawTime,
    favoriteStaples,
    dietaryRestrictions,
    excludeTitles,
    count: 5,
  });

  return NextResponse.json({
    goal,
    period,
    country: countryId,
    mode: built.mode,
    liveCount: built.liveCount,
    meals: built.meals,
  });
}
