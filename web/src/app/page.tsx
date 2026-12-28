import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { FeedApp } from '@/components/FeedApp';
import {
  getAllCatalogMeals,
  getGoalLabel,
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
}

interface HomeProps {
  searchParams: Promise<HomeSearchParams>;
}

export async function generateMetadata({ searchParams }: HomeProps): Promise<Metadata> {
  const [params, photoPool] = await Promise.all([
    searchParams,
    getDynamicFoodPhotoPool(),
  ]);
  const origin = getCanonicalSiteUrl();
  const shared = resolveSharedDishFromParams(params, origin, photoPool);

  if (shared) {
    const title = `${shared.meal.title} (${shared.meal.time} min · ${shared.goalLabel})`;
    const description = `Cook ${shared.meal.title} in ${shared.meal.time} mins on Mama Dish. Get ingredients, steps, local cost, and swaps.`;
    return {
      title,
      description,
      alternates: getEnAlternates('/'),
      openGraph: {
        siteName: BRAND_NAME,
        title: `${title} — ${BRAND_NAME}`,
        description,
        url: `${origin}/?goal=${encodeURIComponent(shared.goal)}&dish=${encodeURIComponent(
          shared.meal.id
        )}`,
        type: shared.ogVideo ? 'video.other' : 'article',
        images: [{ url: shared.ogImage, width: 1200, height: 630, alt: shared.meal.title }],
        ...(shared.ogVideo
          ? {
              videos: [
                {
                  url: shared.ogVideo,
                  secureUrl: shared.ogVideo,
                  type: 'video/mp4',
                  width: 720,
                  height: 1280,
                },
              ],
            }
          : {}),
      },
      twitter: {
        card: 'summary_large_image',
        title: `${title} — ${BRAND_NAME}`,
        description,
        images: [shared.ogImage],
      },
    };
  }

  if (isGoalId(params.goal)) {
    const gLabel = getGoalLabel(params.goal);
    const title = `${gLabel} Meals & Recipes`;
    const description = `Explore ${gLabel} meal ideas matched to your kitchen ingredients and budget on Mama Dish.`;
    return {
      title,
      description,
      alternates: getEnAlternates('/'),
      openGraph: {
        siteName: BRAND_NAME,
        title: `${title} — ${BRAND_NAME}`,
        description,
        url: `${origin}/?goal=${encodeURIComponent(params.goal)}`,
        type: 'website',
        images: [{ url: BRAND_SOCIAL_IMAGE, width: 1200, height: 630, alt: title }],
      },
    };
  }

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
