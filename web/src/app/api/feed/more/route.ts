import { NextRequest, NextResponse } from 'next/server';
import { generateLiveAiMeals } from '@/lib/server/aiMeals';
import { getMealsForGoal, isGoalId, isMealPeriod } from '@/lib/server/catalog';
import {
  detectVisitorCountryFromHeaders,
  getDynamicFoodPhotoPool,
  getServerOneRandomPlaceholder,
  normalizeCountryCode,
} from '@/lib/server/geo';
import { BACKEND_URL } from '@/lib/server/mamaBackend';
import type { MealItem } from '@/lib/types';

export const dynamic = 'force-dynamic';

/**
 * Generates a fresh non-repeating AI dish via OpenRouter (with Render /api/roll + regional catalog fallback)
 * for endless vertical scrolling and Pick dice rolls.
 */
export async function POST(req: NextRequest) {
  try {
    const body = (await req.json().catch(() => ({}))) as {
      goal?: string;
      period?: string;
      country?: string;
      cuisineAnchor?: string;
      cookingGear?: string;
      timeLimitMinutes?: number;
      favoriteStaples?: string[];
      dietaryRestrictions?: string[];
      seenTitles?: string[];
    };
    const goal = isGoalId(body.goal) ? body.goal : 'balanced';
    const period = isMealPeriod(body.period) ? body.period : 'all';
    const countryId =
      normalizeCountryCode(body.country) || detectVisitorCountryFromHeaders(req.headers);
    const seen = Array.isArray(body.seenTitles)
      ? body.seenTitles.filter((t): t is string => typeof t === 'string').slice(0, 36)
      : [];
    const effectivePeriod = period === 'all' ? 'dinner' : period;

    // 1. Primary: Live OpenRouter AI generation tailored to visitor's country & goal
    const aiBatch = await generateLiveAiMeals({
      countryId,
      goal,
      period,
      count: 2,
      excludeTitles: seen,
      cuisineAnchor: body.cuisineAnchor,
      cookingGear: body.cookingGear,
      timeLimitMinutes: body.timeLimitMinutes,
      favoriteStaples: body.favoriteStaples,
      dietaryRestrictions: body.dietaryRestrictions,
    });
    if (aiBatch.length > 0) {
      return NextResponse.json({
        success: true,
        meal: aiBatch[0],
        extraMeals: aiBatch.slice(1),
      });
    }

    // 2. Secondary: Upstream Render /api/roll
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 4500);
      const upstream = await fetch(`${BACKEND_URL}/api/roll`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          timeOfDay: effectivePeriod,
          pantryItems: ['Eggs', 'Rice', 'Chicken', 'Tomatoes', 'Garlic', 'Fish', 'Greens'],
          passedTitles: seen,
          recentCookedTitles: [],
          kitchenPass: {
            bodyGoal: goal,
            country: countryId,
            cuisineAnchor: body.cuisineAnchor,
            dietaryRestrictions: body.dietaryRestrictions,
          },
        }),
        signal: controller.signal,
        cache: 'no-store',
      });
      clearTimeout(timer);

      if (upstream.ok) {
        const m = (await upstream.json()) as {
          id?: string;
          title?: string;
          subtitle?: string;
          cookTimeMinutes?: number;
          ingredients?: { name?: string; amount?: string }[];
          steps?: string[];
        };

        if (m && typeof m.title === 'string' && m.title.trim()) {
          const cleanTitle = m.title.trim();
          const isDup = seen.some((s) => s.toLowerCase() === cleanTitle.toLowerCase());
          if (!isDup) {
            const time =
              typeof m.cookTimeMinutes === 'number' && m.cookTimeMinutes > 0
                ? Math.round(m.cookTimeMinutes)
                : 15;
            const poster = await getServerOneRandomPlaceholder();
            const meal: MealItem = {
              id: typeof m.id === 'string' && m.id ? m.id : `roll-${Date.now()}`,
              title: cleanTitle,
              tag: m.subtitle ? m.subtitle : `${time} min`,
              time,
              estCostUsd: 2.6,
              timeOfDay: effectivePeriod,
              video: '',
              poster,
              author: '',
              ingredients: Array.isArray(m.ingredients)
                ? m.ingredients
                    .filter((i) => i && typeof i.name === 'string')
                    .slice(0, 8)
                    .map((i) => [i.name!.trim(), (i.amount || '1 serving').trim()])
                : [['Main ingredients', '1 serving']],
              steps: Array.isArray(m.steps)
                ? m.steps.filter((s) => typeof s === 'string' && s.trim()).slice(0, 8)
                : ['Season and cook gently until ready.'],
              source: 'ai',
            };
            return NextResponse.json({ success: true, meal });
          }
        }
      }
    } catch {
      // ignore
    }

    // 3. Fallback: unseen meal from regional catalog
    const photoPool = await getDynamicFoodPhotoPool();
    const goalPool = getMealsForGoal(goal, period, countryId, photoPool);
    const unseen = goalPool.find(
      (c) => !seen.some((s) => s.toLowerCase() === c.title.toLowerCase())
    );
    return NextResponse.json({
      success: Boolean(unseen),
      meal: unseen || null,
    });
  } catch {
    return NextResponse.json({ success: false, meal: null });
  }
}
