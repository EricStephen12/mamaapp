import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { FeedApp } from '@/components/FeedApp';
import {
  getAllCatalogMeals,
  getMealsForGoal,
  GOALS,
  isGoalId,
  isMealPeriod,
} from '@/lib/server/catalog';
import {
  detectVisitorCountryFromHeaders,
  getDynamicFoodPhotoPool,
  normalizeCountryCode,
} from '@/lib/server/geo';
import { getSessionUser } from '@/lib/server/mamaBackend';
import {
  resolveSharedDishFromParams,
  type SharedDishParams,
} from '@/lib/server/seo';
import { getCanonicalSiteUrl } from '@/lib/server/siteConfig';
import type { GoalId, MealItem, MealPeriod } from '@/lib/types';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Your Kitchen Feed',
  description: 'Private interactive Mama Dish kitchen feed and scanner.',
  robots: { index: false, follow: false },
};

interface FeedSearchParams extends SharedDishParams {
  period?: string;
  q?: string;
  country?: string;
  scan?: string;
}

export default async function FeedPage({
  searchParams,
}: {
  searchParams: Promise<FeedSearchParams>;
}) {
  const [params, reqHeaders, user, photoPool] = await Promise.all([
    searchParams,
    headers(),
    getSessionUser(),
    getDynamicFoodPhotoPool(),
  ]);

  const origin = getCanonicalSiteUrl();
  const explicitCountry = normalizeCountryCode(params.country);
  const detectedCountry = explicitCountry || detectVisitorCountryFromHeaders(reqHeaders);
  const shared = resolveSharedDishFromParams(params, origin, photoPool);

  // Specialized body goals require Mama Dish Pro; standard opens boot on free 'balanced' (Daily Energy)
  const goal: GoalId = shared ? shared.goal : 'balanced';
  const period: MealPeriod = isMealPeriod(params.period) ? params.period : 'all';
  const focusQuery =
    typeof params.q === 'string' && params.q.trim() ? params.q.trim().slice(0, 48) : undefined;

  let meals = getMealsForGoal(goal, period, detectedCountry, photoPool);
  let dishId: string | undefined;

  if (focusQuery) {
    const qLow = focusQuery.toLowerCase();
    const allPool = getAllCatalogMeals(photoPool).map((e) => e.meal);
    const matching = allPool.filter((m) =>
      `${m.title} ${m.tag} ${m.ingredients.map((i) => i[0]).join(' ')}`
        .toLowerCase()
        .includes(qLow)
    );
    if (matching.length > 0) {
      const seen = new Set<string>();
      const combined: MealItem[] = [];
      for (const m of [...matching, ...meals]) {
        const k = m.title.toLowerCase();
        if (seen.has(k)) continue;
        seen.add(k);
        combined.push(m);
      }
      meals = combined;
    }
  }

  if (shared) {
    dishId = shared.meal.id;
    const existsIdx = meals.findIndex((m) => m.id === shared.meal.id);
    if (existsIdx >= 0) {
      meals = [
        { ...meals[existsIdx], poster: shared.meal.poster || meals[existsIdx].poster },
        ...meals.filter((_, i) => i !== existsIdx),
      ];
    } else {
      meals = [shared.meal, ...meals];
    }
  }

  return (
    <FeedApp
      goals={GOALS}
      initialGoal={goal}
      initialPeriod={period}
      initialCountry={detectedCountry}
      initialCountryExplicit={Boolean(explicitCountry)}
      initialFocusQuery={focusQuery}
      initialMeals={meals}
      initialDishId={dishId}
      initialUser={user}
      initialOpenScan={params.scan === '1'}
    />
  );
}
