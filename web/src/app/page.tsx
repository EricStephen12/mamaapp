import { headers } from 'next/headers';
import { FeedApp } from '@/components/FeedApp';
import { findMealById, getMealsForGoal, GOALS, isGoalId } from '@/lib/server/catalog';
import {
  detectVisitorCountryFromHeaders,
  getDynamicFoodPhotoPool,
} from '@/lib/server/geo';
import { getSessionUser } from '@/lib/server/mamaBackend';
import type { GoalId } from '@/lib/types';

export const dynamic = 'force-dynamic';

interface HomeFeedProps {
  searchParams: Promise<{ goal?: string; dish?: string }>;
}

export default async function HomeFeedPage({ searchParams }: HomeFeedProps) {
  const [params, reqHeaders, user, photoPool] = await Promise.all([
    searchParams,
    headers(),
    getSessionUser(),
    getDynamicFoodPhotoPool(),
  ]);

  const detectedCountry = detectVisitorCountryFromHeaders(reqHeaders);

  let goal: GoalId = isGoalId(params.goal) ? params.goal : 'balanced';
  let dishId: string | undefined;

  if (typeof params.dish === 'string' && params.dish.trim()) {
    const found = findMealById(params.dish.trim(), photoPool);
    if (found) {
      if (!isGoalId(params.goal)) {
        goal = found.goal;
      }
      dishId = found.meal.id;
    }
  }

  const meals = getMealsForGoal(goal, 'all', detectedCountry, photoPool);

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
