import { NextRequest, NextResponse } from 'next/server';
import { getMealsForGoal, isGoalId, isMealPeriod } from '@/lib/server/catalog';
import { BACKEND_URL } from '@/lib/server/mamaBackend';
import type { MealItem } from '@/lib/types';

export const dynamic = 'force-dynamic';

interface BackendMeal {
  id?: string;
  title?: string;
  subtitle?: string;
  cookTimeMinutes?: number;
  timeOfDay?: string;
  imageUrl?: string;
  videoUrl?: string;
  videoCover?: string;
  videoAuthor?: { unique_id?: string };
  ingredients?: { name?: string; amount?: string }[];
  steps?: string[];
}

function normalizeBackendMeal(
  m: BackendMeal,
  fallbackPeriod: 'morning' | 'lunch' | 'dinner' | 'late_night'
): MealItem | null {
  if (!m || typeof m.title !== 'string' || !m.title.trim()) return null;
  const time = typeof m.cookTimeMinutes === 'number' && m.cookTimeMinutes > 0 ? Math.round(m.cookTimeMinutes) : 15;
  const tod =
    m.timeOfDay === 'morning' ||
    m.timeOfDay === 'lunch' ||
    m.timeOfDay === 'dinner' ||
    m.timeOfDay === 'late_night'
      ? m.timeOfDay
      : fallbackPeriod;
  const ingredients: [string, string][] = Array.isArray(m.ingredients)
    ? m.ingredients
        .filter((x) => x && typeof x.name === 'string')
        .slice(0, 8)
        .map((x) => [x.name!.trim(), (x.amount || '1 serving').trim()])
    : [['Main ingredients', '1 serving']];
  const steps = Array.isArray(m.steps)
    ? m.steps.filter((s) => typeof s === 'string' && s.trim()).slice(0, 8)
    : ['Prepare fresh ingredients and cook until tender.'];

  return {
    id: typeof m.id === 'string' && m.id ? m.id : `ai-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title: m.title.trim(),
    tag: m.subtitle ? m.subtitle : `${time} min`,
    time,
    estCostUsd: 2.4,
    timeOfDay: tod,
    video: typeof m.videoUrl === 'string' && m.videoUrl.startsWith('https://')
      ? `/api/video/stream?url=${encodeURIComponent(m.videoUrl)}`
      : '',
    poster:
      typeof m.videoCover === 'string' && m.videoCover.startsWith('https://')
        ? m.videoCover
        : typeof m.imageUrl === 'string' && m.imageUrl.startsWith('https://')
        ? m.imageUrl
        : '/assets/photos/hero-jollof-chicken.jpg',
    author: m.videoAuthor?.unique_id ? String(m.videoAuthor.unique_id).replace(/^@/, '') : '',
    ingredients,
    steps,
    source: 'ai',
  };
}

export async function GET(req: NextRequest) {
  const rawGoal = req.nextUrl.searchParams.get('goal');
  const rawPeriod = req.nextUrl.searchParams.get('period');
  const goal = isGoalId(rawGoal) ? rawGoal : 'balanced';
  const period = isMealPeriod(rawPeriod) ? rawPeriod : 'all';

  const catalogMeals = getMealsForGoal(goal, period);
  const liveMeals: MealItem[] = [];

  // Pull live goal-tuned meals from the real Render backend (non-blocking timeout)
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3800);
    const upstream = await fetch(`${BACKEND_URL}/api/daily-edit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        pantryItems: ['Eggs', 'Tomatoes', 'Rice', 'Chicken', 'Onions', 'Greens'],
        kitchenPass: { bodyGoal: goal },
      }),
      signal: controller.signal,
      cache: 'no-store',
    });
    clearTimeout(timer);

    if (upstream.ok) {
      const data = (await upstream.json()) as {
        morning?: BackendMeal;
        lunch?: BackendMeal;
        dinner?: BackendMeal;
        meals?: BackendMeal[];
      };
      const candidates: Array<[BackendMeal | undefined, 'morning' | 'lunch' | 'dinner']> = [
        [data.morning, 'morning'],
        [data.lunch, 'lunch'],
        [data.dinner, 'dinner'],
      ];
      for (const [entry, tod] of candidates) {
        if (!entry) continue;
        if (period !== 'all' && tod !== period) continue;
        const norm = normalizeBackendMeal(entry, tod);
        if (norm && !catalogMeals.some((c) => c.title.toLowerCase() === norm.title.toLowerCase())) {
          liveMeals.push(norm);
        }
      }
      if (Array.isArray(data.meals)) {
        for (const entry of data.meals.slice(0, 4)) {
          const norm = normalizeBackendMeal(entry, period === 'all' ? 'lunch' : period);
          if (
            norm &&
            !catalogMeals.some((c) => c.title.toLowerCase() === norm.title.toLowerCase()) &&
            !liveMeals.some((l) => l.title.toLowerCase() === norm.title.toLowerCase())
          ) {
            liveMeals.push(norm);
          }
        }
      }
    }
  } catch {
    // Render AI unreachable or timed out — seamlessly serve rich goal-matched catalog below
  }

  return NextResponse.json({
    goal,
    period,
    liveCount: liveMeals.length,
    meals: [...liveMeals, ...catalogMeals],
  });
}
