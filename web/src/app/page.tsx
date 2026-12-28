import type { Metadata } from 'next';
import { cookies, headers } from 'next/headers';
import { FeedApp } from '@/components/FeedApp';
import { LandingHome } from '@/components/LandingHome';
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
import {
  BRAND_NAME,
  BRAND_SOCIAL_IMAGE,
  BRAND_TAGLINE,
  getCanonicalSiteUrl,
  getEnAlternates,
} from '@/lib/server/siteConfig';
import type { GoalId, MealItem, MealPeriod } from '@/lib/types';

export const dynamic = 'force-dynamic';

interface HomeSearchParams extends SharedDishParams {
  period?: string;
  q?: string;
  country?: string;
  scan?: string;
  landing?: string;
}

interface HomeProps {
  searchParams: Promise<HomeSearchParams>;
}

export async function generateMetadata(): Promise<Metadata> {
  const origin = getCanonicalSiteUrl();
  return {
    title: 'Mama Dish — Scan What You Have, See What You Can Cook',
    description:
      'Scan your kitchen ingredients, get practical meal ideas from what you already own, track your pantry, and plan the next three days. Works worldwide.',
    alternates: getEnAlternates('/'),
    openGraph: {
      siteName: BRAND_NAME,
      title: `Mama Dish — ${BRAND_TAGLINE}`,
      description:
        'Scan your kitchen ingredients, see what you can cook with what you already have, and let Mama handle your meal plan.',
      url: `${origin}/`,
      type: 'website',
      images: [
        {
          url: BRAND_SOCIAL_IMAGE,
          width: 1200,
          height: 630,
          alt: `Mama Dish — ${BRAND_TAGLINE}`,
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title: `Mama Dish — ${BRAND_TAGLINE}`,
      description:
        'Scan your kitchen ingredients, see what you can cook right now, and plan the next three days.',
      images: [BRAND_SOCIAL_IMAGE],
    },
  };
}

export default async function RootPage({ searchParams }: HomeProps) {
  const [params, cookieStore] = await Promise.all([searchParams, cookies()]);

  const hasAppParams = Boolean(
    params.dish || params.goal || params.period || params.q || params.scan === '1'
  );
  const hasSavedPantryCookie = cookieStore.get('mama_has_pantry')?.value === '1';

  // Fast, public, server-rendered landing page for search engines & first-time visitors
  if (params.landing === '1' || (!hasAppParams && !hasSavedPantryCookie)) {
    return <LandingHome />;
  }

  // Returning users with a saved pantry (or deep-linked app params) go straight to their feed
  const [reqHeaders, user, photoPool] = await Promise.all([
    headers(),
    getSessionUser(),
    getDynamicFoodPhotoPool(),
  ]);
  const origin = getCanonicalSiteUrl();
  const explicitCountry = normalizeCountryCode(params.country);
  const detectedCountry = explicitCountry || detectVisitorCountryFromHeaders(reqHeaders);
  const shared = resolveSharedDishFromParams(params, origin, photoPool);

  const goal: GoalId = shared
    ? shared.goal
    : isGoalId(params.goal)
    ? params.goal
    : 'balanced';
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
