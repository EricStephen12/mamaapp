import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { FeedApp } from '@/components/FeedApp';
import { getGoalLabel, getMealsForGoal, GOALS, isGoalId } from '@/lib/server/catalog';
import {
  detectVisitorCountryFromHeaders,
  getDynamicFoodPhotoPool,
} from '@/lib/server/geo';
import { getSessionUser } from '@/lib/server/mamaBackend';
import {
  getRequestSiteOrigin,
  resolveSharedDishFromParams,
  type SharedDishParams,
} from '@/lib/server/seo';
import type { GoalId } from '@/lib/types';

export const dynamic = 'force-dynamic';

interface HomeFeedProps {
  searchParams: Promise<SharedDishParams>;
}

export async function generateMetadata({ searchParams }: HomeFeedProps): Promise<Metadata> {
  const [params, reqHeaders, photoPool] = await Promise.all([
    searchParams,
    headers(),
    getDynamicFoodPhotoPool(),
  ]);
  const origin = getRequestSiteOrigin(reqHeaders);
  const shared = resolveSharedDishFromParams(params, origin, photoPool);

  if (shared) {
    const title = `${shared.meal.title} (${shared.meal.time} min · ${shared.goalLabel})`;
    const description = `Watch & cook ${shared.meal.title} in ${shared.meal.time} mins on Mama Dish (${shared.meal.tag}). Get exact ingredients, step timers, local grocery cost, and live Mama swaps.`;
    return {
      metadataBase: new URL(origin),
      title,
      description,
      openGraph: {
        siteName: 'Mama Dish',
        title: `${title} — Mama Dish`,
        description,
        url: `${origin}/?goal=${encodeURIComponent(shared.goal)}&dish=${encodeURIComponent(shared.meal.id)}`,
        type: shared.ogVideo ? 'video.other' : 'article',
        images: [
          {
            url: shared.ogImage,
            width: 1200,
            height: 630,
            alt: shared.meal.title,
          },
        ],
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
        title: `${title} — Mama Dish`,
        description,
        images: [shared.ogImage],
      },
    };
  }

  if (isGoalId(params.goal)) {
    const gLabel = getGoalLabel(params.goal);
    const title = `${gLabel} Food Video Feed & Easy Recipes`;
    const description = `Swipe short cooking videos tuned for ${gLabel} on Mama Dish. Instant 1-screen recipes, local budget tracking, and AI fridge scanner.`;
    return {
      metadataBase: new URL(origin),
      title,
      description,
      openGraph: {
        siteName: 'Mama Dish',
        title: `${title} — Mama Dish`,
        description,
        url: `${origin}/?goal=${encodeURIComponent(params.goal)}`,
        type: 'website',
        images: [{ url: `${origin}/og-banner.png`, width: 1200, height: 630, alt: title }],
      },
      twitter: {
        card: 'summary_large_image',
        title: `${title} — Mama Dish`,
        description,
        images: [`${origin}/og-banner.png`],
      },
    };
  }

  return {
    metadataBase: new URL(origin),
    alternates: { canonical: `${origin}/` },
    openGraph: {
      siteName: 'Mama Dish',
      title: 'Mama Dish — Breakfast, Lunch, Dinner decided in ten seconds.',
      description:
        'Swipe food videos tuned to your goal & budget, scan your fridge or plate with AI, get instant recipes, and track your streak.',
      url: `${origin}/`,
      type: 'website',
      images: [
        {
          url: `${origin}/og-banner.png`,
          width: 1200,
          height: 630,
          alt: 'Mama Dish — Breakfast, Lunch, Dinner decided in ten seconds.',
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title: 'Mama Dish — Breakfast, Lunch, Dinner decided in ten seconds.',
      description:
        'Swipe food videos tuned to your goal & budget, scan your fridge with AI, and cook in minutes.',
      images: [`${origin}/og-banner.png`],
    },
  };
}

export default async function HomeFeedPage({ searchParams }: HomeFeedProps) {
  const [params, reqHeaders, user, photoPool] = await Promise.all([
    searchParams,
    headers(),
    getSessionUser(),
    getDynamicFoodPhotoPool(),
  ]);

  const origin = getRequestSiteOrigin(reqHeaders);
  const detectedCountry = detectVisitorCountryFromHeaders(reqHeaders);
  const shared = resolveSharedDishFromParams(params, origin, photoPool);

  const goal: GoalId = shared
    ? shared.goal
    : isGoalId(params.goal)
    ? params.goal
    : 'balanced';

  let meals = getMealsForGoal(goal, 'all', detectedCountry, photoPool);
  let dishId: string | undefined;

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
      initialCountry={detectedCountry}
      initialMeals={meals}
      initialDishId={dishId}
      initialUser={user}
    />
  );
}
