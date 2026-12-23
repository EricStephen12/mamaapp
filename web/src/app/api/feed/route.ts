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

async function normalizeBackendMeal(
  m: BackendMeal,
  fallbackPeriod: 'morning' | 'lunch' | 'dinner' | 'late_night'
): Promise<MealItem | null> {
  if (!m || typeof m.title !== 'string' || !m.title.trim()) return null;
  const time =
    typeof m.cookTimeMinutes === 'number' && m.cookTimeMinutes > 0
      ? Math.round(m.cookTimeMinutes)
      : 15;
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

  const fallbackPoster = await getServerOneRandomPlaceholder();

  return {
    id:
      typeof m.id === 'string' && m.id
        ? m.id
        : `ai-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title: m.title.trim(),
    tag: m.subtitle ? m.subtitle : `${time} min`,
    time,
    estCostUsd: 2.6,
    timeOfDay: tod,
    video:
      typeof m.videoUrl === 'string' && m.videoUrl.startsWith('https://')
        ? `/api/video/stream?url=${encodeURIComponent(m.videoUrl)}`
        : '',
    poster:
      typeof m.videoCover === 'string' && m.videoCover.startsWith('https://')
        ? m.videoCover
        : typeof m.imageUrl === 'string' && m.imageUrl.startsWith('https://')
        ? m.imageUrl
        : fallbackPoster,
    author: m.videoAuthor?.unique_id ? String(m.videoAuthor.unique_id).replace(/^@/, '') : '',
    ingredients,
    steps,
    source: 'ai',
  };
}

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const rawGoal = sp.get('goal');
  const rawPeriod = sp.get('period');
  const rawCountry = sp.get('country');
  const rawCuisine = sp.get('cuisine') || undefined;
  const rawGear = sp.get('gear') || undefined;
  const rawTime = Number(sp.get('time')) || undefined;
  const rawStaples = sp.get('staples') || '';
  const rawDiet = sp.get('diet') || '';
  const rawExclude = sp.get('exclude') || '';

  const goal = isGoalId(rawGoal) ? rawGoal : 'balanced';
  const period = isMealPeriod(rawPeriod) ? rawPeriod : 'all';
  const countryId =
    normalizeCountryCode(rawCountry) || detectVisitorCountryFromHeaders(req.headers);

  const excludeTitles = rawExclude
    .split('|')
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 28);
  const dietaryRestrictions = rawDiet
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const favoriteStaples = rawStaples
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const photoPool = await getDynamicFoodPhotoPool();
  const catalogMeals = getMealsForGoal(goal, period, countryId, photoPool);

  // 1. Primary: Generate fresh country- & goal-tailored AI dishes via OpenRouter
  let liveMeals: MealItem[] = await generateLiveAiMeals({
    countryId,
    goal,
    period,
    count: 5,
    excludeTitles,
    cuisineAnchor: rawCuisine,
    cookingGear: rawGear,
    timeLimitMinutes: rawTime,
    favoriteStaples,
    dietaryRestrictions,
  });

  // 2. Fallback to upstream Render backend only if direct OpenRouter returned nothing
  if (liveMeals.length === 0) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3600);
      const upstream = await fetch(`${BACKEND_URL}/api/daily-edit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pantryItems: ['Eggs', 'Tomatoes', 'Rice', 'Chicken', 'Garlic', 'Greens'],
          kitchenPass: {
            bodyGoal: goal,
            country: countryId,
            cuisineAnchor: rawCuisine,
            dietaryRestrictions,
          },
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
        const candidates: [BackendMeal | undefined, 'morning' | 'lunch' | 'dinner'][] = [
          [data.morning, 'morning'],
          [data.lunch, 'lunch'],
          [data.dinner, 'dinner'],
        ];
        for (const [entry, tod] of candidates) {
          if (!entry) continue;
          if (period !== 'all' && tod !== period) continue;
          const norm = await normalizeBackendMeal(entry, tod);
          if (norm) liveMeals.push(norm);
        }
        if (Array.isArray(data.meals)) {
          for (const entry of data.meals.slice(0, 4)) {
            const norm = await normalizeBackendMeal(entry, period === 'all' ? 'dinner' : period);
            if (
              norm &&
              !liveMeals.some((l) => l.title.toLowerCase() === norm.title.toLowerCase())
            ) {
              liveMeals.push(norm);
            }
          }
        }
      }
    } catch {
      // Upstream unavailable; regional shuffled catalog below covers seamlessly
    }
  }

  const usedTitles = new Set(liveMeals.map((m) => m.title.toLowerCase()));
  const excludeSet = new Set(excludeTitles.map((t) => t.toLowerCase()));

  // Append unseen regional catalog dishes after fresh AI dishes, then seen catalog dishes last
  const unseenCatalog = catalogMeals.filter(
    (c) => !usedTitles.has(c.title.toLowerCase()) && !excludeSet.has(c.title.toLowerCase())
  );
  const seenCatalog = catalogMeals.filter(
    (c) => !usedTitles.has(c.title.toLowerCase()) && excludeSet.has(c.title.toLowerCase())
  );

  return NextResponse.json({
    goal,
    period,
    country: countryId,
    liveCount: liveMeals.length,
    meals: [...liveMeals, ...unseenCatalog, ...seenCatalog],
  });
}
