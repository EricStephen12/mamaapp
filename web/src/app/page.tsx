import { FeedApp } from '@/components/FeedApp';
import { findMealById, getMealsForGoal, GOALS, isGoalId } from '@/lib/server/catalog';
import { getSessionUser } from '@/lib/server/mamaBackend';
import type { GoalId } from '@/lib/types';

export const dynamic = 'force-dynamic';

interface HomeFeedProps {
  searchParams: Promise<{ goal?: string; dish?: string }>;
}

export default async function HomeFeedPage({ searchParams }: HomeFeedProps) {
  const params = await searchParams;
  const user = await getSessionUser();

  let goal: GoalId = isGoalId(params.goal) ? params.goal : 'balanced';
  let dishId: string | undefined;

  if (typeof params.dish === 'string' && params.dish.trim()) {
    const found = findMealById(params.dish.trim());
    if (found) {
      if (!isGoalId(params.goal)) {
        goal = found.goal;
      }
      dishId = found.meal.id;
    }
  }

  const meals = getMealsForGoal(goal);

  return (
    <FeedApp
      goals={GOALS}
      initialGoal={goal}
      initialMeals={meals}
      initialDishId={dishId}
      initialUser={user}
    />
  );
}
