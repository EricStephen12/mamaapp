import { NextRequest, NextResponse } from 'next/server';
import { getCountryById } from '@/lib/countries';
import { priceMealIngredients } from '@/lib/marketPrices';
import { buildThreeDayPantryPlan } from '@/lib/pantryPlanner';
import { getAllCatalogMeals, getMealsForGoal, isGoalId } from '@/lib/server/catalog';
import { loadActorKitchenState } from '@/lib/server/kitchenStateStore';
import {
  getActorContext,
  getGuestCookieOptions,
  GUEST_COOKIE,
} from '@/lib/server/mamaBackend';
import type { GoalId, MealItem, PlannedMeal, PlateLog } from '@/lib/types';

export const dynamic = 'force-dynamic';

/**
 * GET /api/plan
 * Returns a broad zero-cost regional + cross-country candidate meal pool AND Mama's live
 * 3-day pantry plan (Today, Tomorrow, Next Day) without spending any RapidAPI video searches.
 * Nothing is written to the calendar by this endpoint — items remain unconfirmed suggestions
 * until the user taps "Keep".
 */
export async function GET(req: NextRequest) {
  const ctx = await getActorContext();
  const state = await loadActorKitchenState(ctx);
  const url = new URL(req.url);

  const rawGoal = url.searchParams.get('goal') || state.actor.bodyGoal;
  const requestedGoal: GoalId = isGoalId(rawGoal) ? rawGoal : 'balanced';
  const goal: GoalId = state.actor.isPro ? requestedGoal : 'balanced';
  const country = getCountryById(url.searchParams.get('country') || state.actor.country || 'US');

  const regional = getMealsForGoal(goal, 'all', country.id);
  const allCatalog = getAllCatalogMeals().map((e) => e.meal);

  const seen = new Set<string>();
  const candidatePool: MealItem[] = [];
  const pantryNames = state.pantry.map((p) => p.name);

  for (const m of [...regional, ...allCatalog]) {
    const k = m.title.trim().toLowerCase();
    if (!k || seen.has(k)) continue;
    seen.add(k);
    const priced = priceMealIngredients(m, country.id, state.itemPrices, pantryNames);
    candidatePool.push({
      ...m,
      estCostLocal: priced.totalLocal,
      estCostUsd: priced.estCostUsdEquivalent > 0 ? priced.estCostUsdEquivalent : m.estCostUsd,
      priceConfidence: priced.confidence,
    });
  }

  const keptPlans: PlannedMeal[] = state.calendar
    .filter((c) => c.status === 'planned')
    .map((c) => ({
      id: c.id,
      dateKey: c.dateKey,
      mealId: c.mealId || c.id,
      title: c.dishTitle,
      mode: c.source === 'outside' ? 'outside' : 'home',
      timeMinutes: c.cookTimeMinutes || 15,
      ingredients: Array.isArray(c.ingredients) ? c.ingredients : [],
      addedAt: c.createdAt ? new Date(c.createdAt).getTime() : Date.now(),
    }));

  const eatenHistory: PlateLog[] = state.calendar
    .filter((c) => c.status === 'cooked' || c.status === 'ordered')
    .map((c) => ({
      id: c.id,
      dishName: c.dishTitle,
      verdictTag: c.verdictTag || 'Logged',
      goalDelta: c.goalDelta || 34,
      dateKey: c.dateKey,
      source: c.source === 'outside' ? 'outside' : 'home',
    }));

  const plan = buildThreeDayPantryPlan({
    goal,
    pantryItems: state.pantry,
    candidateMeals: candidatePool,
    keptPlans,
    eatenHistory,
    savedMealTitles: state.savedMeals.map((s) => s.title),
  });

  const res = NextResponse.json({
    success: true,
    plan,
    candidatePool,
  });
  if (ctx.mintedGuest) {
    res.cookies.set(GUEST_COOKIE, ctx.guestId, getGuestCookieOptions());
  }
  return res;
}
