import { isMealCompliantWithPrefs } from './countries';
import { resolveCanonicalItemKey } from './marketPrices';
import { deductMealFromPantry } from './pantryDeduction';
import type {
  GoalId,
  KitchenPassPrefs,
  MealItem,
  PantryItemRecord,
  PlannedMeal,
  PlateLog,
} from './types';

const BASIC_STAPLES = new Set([
  'water',
  'warm water',
  'hot water',
  'cold water',
  'salt',
  'sea salt',
  'kosher salt',
  'black pepper',
  'white pepper',
  'oil',
  'cooking oil',
  'vegetable oil',
  'olive oil',
]);

export interface LowStockWarning {
  itemKey: string;
  name: string;
  quantity: string;
  reason: 'low_now' | 'spoiling_soon' | 'runs_out_in_plan';
  label: string;
}

export interface ThreeDayPlanSlot {
  dayOffset: 0 | 1 | 2;
  dateKey: string;
  dayLabel: string;
  status: 'kept' | 'suggested' | 'eaten_today';
  keptPlanId?: string;
  eatenTitle?: string;
  meal: MealItem | null;
  matchedPantryNames: string[];
  missingIngredients: string[];
  lowNote?: string;
}

export interface ThreeDayPlanResult {
  goal: GoalId;
  slots: ThreeDayPlanSlot[];
  lowStockWarnings: LowStockWarning[];
}

export interface BuildThreeDayPlanInput {
  baseDate?: Date;
  goal?: GoalId | null;
  pantryItems: PantryItemRecord[];
  candidateMeals: MealItem[];
  keptPlans: PlannedMeal[];
  eatenHistory: PlateLog[];
  savedMealTitles?: string[];
  prefs?: Partial<KitchenPassPrefs>;
  rejectedByDate?: Record<string, string[]>;
}

function formatDateKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

function labelForOffset(d: Date, offset: 0 | 1 | 2): string {
  if (offset === 0) return 'Today';
  if (offset === 1) return 'Tomorrow';
  return d.toLocaleDateString('en-US', { weekday: 'long' });
}

function parseSimpleNumber(qtyRaw: string | null | undefined): {
  num: number | null;
  unitLower: string;
} {
  const clean = (qtyRaw || '').trim();
  if (!clean) return { num: null, unitLower: '' };
  const frac = clean.match(/^(\d+)\/(\d+)\s*(.*)$/);
  if (frac) {
    return {
      num: Number(frac[1]) / (Number(frac[2]) || 1),
      unitLower: frac[3].trim().toLowerCase(),
    };
  }
  const dec = clean.match(/^(\d+(?:\.\d+)?)\s*(.*)$/);
  if (dec) {
    return {
      num: Number(dec[1]),
      unitLower: dec[2].trim().toLowerCase(),
    };
  }
  if (/^half\b/i.test(clean)) {
    return {
      num: 0.5,
      unitLower: clean.replace(/^half\b/i, '').trim().toLowerCase(),
    };
  }
  return { num: null, unitLower: clean.toLowerCase() };
}

/**
 * Identifies pantry items that are currently running low or about to spoil.
 * Shared by both Ask Mama (Step 5) and the 3-Day Planner (Step 6).
 */
export function detectLowPantryItems(pantryItems: PantryItemRecord[]): LowStockWarning[] {
  const warnings: LowStockWarning[] = [];
  const seen = new Set<string>();

  for (const item of pantryItems) {
    if (!item?.name?.trim()) continue;
    const key = resolveCanonicalItemKey(item.name);
    if (!key || BASIC_STAPLES.has(item.name.trim().toLowerCase()) || seen.has(key)) continue;

    const qtyText = (item.quantity || '1 portion').trim();
    const { num, unitLower } = parseSimpleNumber(qtyText);

    if (typeof item.spoilDays === 'number' && item.spoilDays <= 2) {
      seen.add(key);
      warnings.push({
        itemKey: key,
        name: item.name.trim(),
        quantity: qtyText,
        reason: 'spoiling_soon',
        label: `${item.name.trim()} (use soon)`,
      });
      continue;
    }

    if (num === null) continue;

    let isLow = false;
    if (/^(?:kg|kilograms?)\b/.test(unitLower)) {
      isLow = num <= 0.18;
    } else if (/^(?:g|grams?)\b/.test(unitLower)) {
      isLow = num <= 160;
    } else if (/^(?:cups?)\b/.test(unitLower)) {
      isLow = num <= 0.75;
    } else if (/^(?:tbsp|tablespoons?)\b/.test(unitLower)) {
      isLow = num <= 1.5;
    } else {
      // Countable items: eggs low at <= 2, other items low at <= 1
      const threshold = key === 'egg' ? 2 : 1;
      isLow = num <= threshold;
    }

    if (isLow) {
      seen.add(key);
      warnings.push({
        itemKey: key,
        name: item.name.trim(),
        quantity: qtyText,
        reason: 'low_now',
        label: `${item.name.trim()} (${qtyText})`,
      });
    }
  }

  return warnings;
}

function splitIngredientKeys(rawName: string): string[] {
  const clean = (rawName || '').trim();
  if (!clean || BASIC_STAPLES.has(clean.toLowerCase())) return [];
  const parts = clean
    .split(/\s*(?:&|\+|\/|,|\band\b)\s*/i)
    .map((p) => p.trim())
    .filter((p) => p.length >= 2 && !BASIC_STAPLES.has(p.toLowerCase()));
  const keys = (parts.length > 0 ? parts : [clean])
    .map((p) => resolveCanonicalItemKey(p))
    .filter(Boolean);
  return Array.from(new Set(keys));
}

function scoreCandidateForVirtualPantry(
  meal: MealItem,
  virtualPantry: PantryItemRecord[],
  savedSet: Set<string>,
  dayOffset: 0 | 1 | 2
): {
  score: number;
  matchedPantryNames: string[];
  missingIngredients: string[];
  usesLastOf: string[];
} {
  const pantryByKey = new Map<string, PantryItemRecord>();
  for (const p of virtualPantry) {
    if (!p?.name?.trim()) continue;
    const k = resolveCanonicalItemKey(p.name);
    if (k && !pantryByKey.has(k)) pantryByKey.set(k, p);
  }

  const matchedNames = new Set<string>();
  const missingIngredients: string[] = [];

  for (const [ingName] of meal.ingredients || []) {
    const clean = (ingName || '').trim();
    if (!clean || clean.toLowerCase() === 'ingredients' || BASIC_STAPLES.has(clean.toLowerCase())) {
      continue;
    }
    const keys = splitIngredientKeys(clean);
    let anyHit = false;
    for (const k of keys) {
      const hit = pantryByKey.get(k);
      if (hit) {
        matchedNames.add(hit.name.trim());
        anyHit = true;
      }
    }
    if (!anyHit && !/\b(salt|oil|water|spice|seasoning)\b/i.test(clean)) {
      missingIngredients.push(clean.split(/[,&]/)[0].trim());
    }
  }

  // Simulate deduction to see if quantities are sufficient or if an item is completely used up
  const sim = deductMealFromPantry(virtualPantry, meal, 1);
  const usesLastOf = sim.deductions.filter((d) => d.usedUp).map((d) => d.name);

  let score = 0;
  if (virtualPantry.length > 0) {
    if (matchedNames.size === 0) {
      score -= 40;
    } else {
      score += matchedNames.size * 34;
      if (missingIngredients.length === 0) score += 72;
      else if (missingIngredients.length === 1) score += 28;
      else score -= missingIngredients.length * 14;
    }

    // Prefer using quick-spoiling produce earlier (Today / Tomorrow)
    for (const p of virtualPantry) {
      if (
        matchedNames.has(p.name.trim()) &&
        typeof p.spoilDays === 'number' &&
        p.spoilDays <= 3
      ) {
        score += dayOffset === 0 ? 22 : 12;
      }
    }
  } else {
    // Empty pantry: favor quick, everyday meals
    score += Math.max(0, 30 - meal.time);
  }

  if (savedSet.has(meal.title.trim().toLowerCase())) {
    score += 10;
  }

  return {
    score,
    matchedPantryNames: Array.from(matchedNames),
    missingIngredients,
    usesLastOf,
  };
}

/**
 * Builds Mama's 3-day plan (Today, Tomorrow, Next Day) from the user's live pantry.
 * - Nothing goes on the calendar until the user taps Keep (`status: 'suggested'` vs `'kept'`).
 * - Never repeats dishes across the 3 days or dishes recently eaten.
 * - Simulates pantry depletion day-by-day so Day 2 & Day 3 adapt to what earlier days consume,
 *   and flags items that are running low or will run out.
 * - Goals are optional and default cleanly to `'balanced'`.
 */
export function buildThreeDayPantryPlan(input: BuildThreeDayPlanInput): ThreeDayPlanResult {
  const effectiveGoal: GoalId = input.goal || 'balanced';
  const base = input.baseDate ? new Date(input.baseDate) : new Date();
  const todayStr = formatDateKey(base);

  const minRecentDate = new Date(base);
  minRecentDate.setDate(base.getDate() - 2);
  const minRecentKey = formatDateKey(minRecentDate);

  // Deduplicate candidate pool and enforce user taste/dietary filters
  const uniquePool: MealItem[] = [];
  const seenPoolTitles = new Set<string>();
  for (const m of input.candidateMeals || []) {
    if (!m?.title?.trim()) continue;
    const key = m.title.trim().toLowerCase();
    if (seenPoolTitles.has(key)) continue;
    if (input.prefs && !isMealCompliantWithPrefs(m, input.prefs as KitchenPassPrefs)) {
      continue;
    }
    seenPoolTitles.add(key);
    uniquePool.push(m);
  }
  const pool = uniquePool.length > 0 ? uniquePool : (input.candidateMeals || []);

  // Avoid repeating anything eaten recently or already kept on any of the 3 days
  const usedTitles = new Set<string>();
  for (const log of input.eatenHistory || []) {
    if (log?.dishName && log.dateKey >= minRecentKey) {
      usedTitles.add(log.dishName.trim().toLowerCase());
    }
  }

  const threeDates: Array<{ offset: 0 | 1 | 2; dateKey: string; label: string }> = (
    [0, 1, 2] as const
  ).map((offset) => {
    const d = new Date(base);
    d.setDate(base.getDate() + offset);
    return {
      offset,
      dateKey: formatDateKey(d),
      label: labelForOffset(d, offset),
    };
  });

  const threeDateSet = new Set(threeDates.map((d) => d.dateKey));
  for (const kp of input.keptPlans || []) {
    if (kp?.title && threeDateSet.has(kp.dateKey)) {
      usedTitles.add(kp.title.trim().toLowerCase());
    }
  }

  const savedSet = new Set(
    (input.savedMealTitles || []).map((t) => t.trim().toLowerCase()).filter(Boolean)
  );

  // Start with current pantry (which already reflects any meal tapped "Ate" today!)
  let virtualPantry: PantryItemRecord[] = (input.pantryItems || []).map((p) => ({ ...p }));
  const lowWarnings = detectLowPantryItems(virtualPantry);
  const lowKeySet = new Set(lowWarnings.map((w) => w.itemKey));

  const slots: ThreeDayPlanSlot[] = [];

  for (const { offset, dateKey, label } of threeDates) {
    const keptForDay = (input.keptPlans || []).find((p) => p.dateKey === dateKey);
    const eatenTodayLogs =
      offset === 0
        ? (input.eatenHistory || []).filter((e) => e.dateKey === todayStr)
        : [];
    const latestEatenToday =
      eatenTodayLogs.length > 0 ? eatenTodayLogs[eatenTodayLogs.length - 1] : null;

    // Case 1: User already confirmed/kept a planned meal on the calendar for this day
    if (keptForDay) {
      const matchedCatalog =
        pool.find(
          (m) =>
            m.id === keptForDay.mealId ||
            m.title.trim().toLowerCase() === keptForDay.title.trim().toLowerCase()
        ) || {
          id: keptForDay.mealId,
          title: keptForDay.title,
          tag: 'Planned',
          time: keptForDay.timeMinutes || 15,
          estCostUsd: 2.5,
          timeOfDay: 'dinner' as const,
          video: '',
          poster: '',
          author: '',
          ingredients: keptForDay.ingredients || [],
          steps: [],
        };

      const evalKept = scoreCandidateForVirtualPantry(
        matchedCatalog,
        virtualPantry,
        savedSet,
        offset
      );
      if (keptForDay.mode === 'home') {
        const sim = deductMealFromPantry(virtualPantry, matchedCatalog, 1);
        for (const d of sim.deductions) {
          if (d.usedUp && !lowKeySet.has(d.itemKey)) {
            lowKeySet.add(d.itemKey);
            lowWarnings.push({
              itemKey: d.itemKey,
              name: d.name,
              quantity: d.beforeQty,
              reason: 'runs_out_in_plan',
              label: `${d.name} (finishes ${label.toLowerCase()})`,
            });
          }
        }
        virtualPantry = sim.nextPantry;
      }

      slots.push({
        dayOffset: offset,
        dateKey,
        dayLabel: label,
        status: 'kept',
        keptPlanId: keptForDay.id,
        eatenTitle: latestEatenToday?.dishName,
        meal: matchedCatalog,
        matchedPantryNames: evalKept.matchedPantryNames,
        missingIngredients: evalKept.missingIngredients,
      });
      continue;
    }

    // Case 2: Suggest a non-repeating meal from remaining `virtualPantry` (unconfirmed -> NOT on calendar!)
    const rejectedList = (input.rejectedByDate?.[dateKey] || []).map((t) =>
      t.trim().toLowerCase()
    );
    const rejectedSet = new Set(rejectedList);

    let eligible = pool.filter((m) => {
      const t = m.title.trim().toLowerCase();
      return !usedTitles.has(t) && !rejectedSet.has(t);
    });

    // If user clicked "Another" through every dish in the pool, clear rejections for this day while still avoiding other days' dishes
    if (eligible.length === 0) {
      eligible = pool.filter((m) => !usedTitles.has(m.title.trim().toLowerCase()));
    }
    if (eligible.length === 0) {
      eligible = [...pool];
    }

    const scored = eligible.map((m) => ({
      meal: m,
      ...scoreCandidateForVirtualPantry(m, virtualPantry, savedSet, offset),
    }));
    scored.sort((a, b) => b.score - a.score);

    const winner = scored[0] || null;
    if (!winner) {
      slots.push({
        dayOffset: offset,
        dateKey,
        dayLabel: label,
        status: latestEatenToday ? 'eaten_today' : 'suggested',
        eatenTitle: latestEatenToday?.dishName,
        meal: null,
        matchedPantryNames: [],
        missingIngredients: [],
      });
      continue;
    }

    usedTitles.add(winner.meal.title.trim().toLowerCase());

    const sim = deductMealFromPantry(virtualPantry, winner.meal, 1);
    for (const d of sim.deductions) {
      if (d.usedUp && !lowKeySet.has(d.itemKey)) {
        lowKeySet.add(d.itemKey);
        lowWarnings.push({
          itemKey: d.itemKey,
          name: d.name,
          quantity: d.beforeQty,
          reason: 'runs_out_in_plan',
          label: `${d.name} (used up ${label.toLowerCase()})`,
        });
      }
    }
    virtualPantry = sim.nextPantry;

    const lowNote =
      winner.usesLastOf.length > 0
        ? `Uses last ${winner.usesLastOf[0].toLowerCase()}`
        : winner.missingIngredients.length === 1 && input.pantryItems.length > 0
        ? `+1 needed: ${winner.missingIngredients[0]}`
        : undefined;

    slots.push({
      dayOffset: offset,
      dateKey,
      dayLabel: label,
      status: 'suggested',
      eatenTitle: latestEatenToday?.dishName,
      meal: winner.meal,
      matchedPantryNames: winner.matchedPantryNames,
      missingIngredients: winner.missingIngredients,
      lowNote,
    });
  }

  return {
    goal: effectiveGoal,
    slots,
    lowStockWarnings: lowWarnings.slice(0, 4),
  };
}
