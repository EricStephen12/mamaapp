import { NextRequest, NextResponse } from 'next/server';
import { getMealsForGoal, isGoalId, isMealPeriod } from '@/lib/server/catalog';
import { BACKEND_URL } from '@/lib/server/mamaBackend';
import type { MealItem } from '@/lib/types';

export const dynamic = 'force-dynamic';

/**
 * Fetches one fresh AI dish from Render /api/roll (used for endless scrolling & Fresh Pick).
 */
export async function POST(req: NextRequest) {
  try {
    const body = (await req.json().catch(() => ({}))) as {
      goal?: string;
      period?: string;
      seenTitles?: string[];
    };
    const goal = isGoalId(body.goal) ? body.goal : 'balanced';
    const period = isMealPeriod(body.period) ? body.period : 'all';
    const seen = Array.isArray(body.seenTitles)
      ? body.seenTitles.filter((t) => typeof t === 'string').slice(0, 30)
      : [];
    const effectivePeriod = period === 'all' ? 'dinner' : period;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const upstream = await fetch(`${BACKEND_URL}/api/roll`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        timeOfDay: effectivePeriod,
        pantryItems: ['Eggs', 'Rice', 'Chicken', 'Tomatoes', 'Plantain', 'Fish', 'Greens'],
        passedTitles: seen,
        recentCookedTitles: [],
        kitchenPass: { bodyGoal: goal },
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
          const meal: MealItem = {
            id: typeof m.id === 'string' && m.id ? m.id : `roll-${Date.now()}`,
            title: cleanTitle,
            tag: m.subtitle ? m.subtitle : `${time} min`,
            time,
            estCostUsd: 2.4,
            timeOfDay: effectivePeriod,
            video: '',
            poster: '/assets/photos/hero-jollof-chicken.jpg',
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

    // Fallback: pick an unseen meal from catalog (across all goals if current goal exhausted)
    const goalPool = getMealsForGoal(goal, period);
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
