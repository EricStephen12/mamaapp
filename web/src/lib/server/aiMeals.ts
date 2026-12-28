import 'server-only';
import { getCountryById } from '@/lib/countries';
import { getGoalLabel } from '@/lib/server/catalog';
import { getServerRandomPlaceholders } from '@/lib/server/geo';
import { callServerOpenRouterJson } from '@/lib/server/openrouter';
import type { GoalId, MealItem, MealPeriod } from '@/lib/types';

const GOAL_RULES: Record<GoalId, string> = {
  muscle_gym:
    'High-protein recovery meals (~35g-50g protein) using real meats, fish, eggs, Greek yogurt, legumes, and smart carbs.',
  curves_glutes:
    'Glute & lower-body training fuel pairing quality protein (~30g-42g) with slow complex carbs (sweet potato, rice, oats, plantain, pasta) and healthy fats (avocado, salmon, eggs).',
  reduce_weight:
    'Light, high-volume, high-satiety fat-loss & debloat meals (~300-460 kcal, high protein, low oil, zero calorie-dense junk).',
  clear_skin:
    'Anti-inflammatory, low-grease skin-glow meals rich in omega-3 fish, avocado, greens, eggs, berries, sweet potato, ginger/turmeric broths — NO deep-frying or heavy dairy grease.',
  add_weight:
    'Clean calorie-dense surplus meals (~620-820 kcal) from real whole foods (steak, chicken thighs, rice, pasta, avocado, eggs, peanut oats) — easy to finish.',
  balanced:
    'Everyday balanced 10-20 minute home-cooked meals with steady protein, carbs, and color for zero afternoon crash.',
};

const VARIETY_SEEDS = [
  'Focus on viral TikTok-style rice bowls, crispy seared proteins, and quick pan meals.',
  'Mix street-inspired home favorites, vibrant skillet plates, and cozy 15-minute classics.',
  'Highlight fresh market staples, bold herb/garlic sauces, wraps, pastas, and high-flavor bowls.',
  'Include craveable weeknight hits people actually film on TikTok — sizzling pans, glossy sauces, crisp edges.',
  'Blend quick 1-pan meals, protein bowls, breakfast/brunch favorites, and comforting local staples.',
];

interface RawAiMeal {
  title?: unknown;
  tag?: unknown;
  time?: unknown;
  estCostUsd?: unknown;
  timeOfDay?: unknown;
  mamaTip?: unknown;
  ingredients?: unknown;
  steps?: unknown;
}

export async function generateLiveAiMeals(opts: {
  countryId: string;
  goal: GoalId;
  period: MealPeriod;
  count?: number;
  excludeTitles?: string[];
  cuisineAnchor?: string;
  cookingGear?: string;
  timeLimitMinutes?: number;
  favoriteStaples?: string[];
  dietaryRestrictions?: string[];
  pantryItems?: string[];
  budgetLocal?: number | null;
}): Promise<MealItem[]> {
  const country = getCountryById(opts.countryId);
  const count = Math.max(1, Math.min(6, opts.count || 5));
  const goalLabel = getGoalLabel(opts.goal);
  const varietyAngle = VARIETY_SEEDS[Math.floor(Math.random() * VARIETY_SEEDS.length)];
  const excludes = (opts.excludeTitles || [])
    .map((t) => t.trim())
    .filter(Boolean)
    .slice(0, 28);

  const dietClean = (opts.dietaryRestrictions || [])
    .map((d) => d.trim())
    .filter((d) => d && d.toLowerCase() !== 'none');

  const defaultRegionalVibe = ['NG', 'GH', 'KE', 'ZA', 'CM', 'SN', 'CI', 'TZ', 'UG', 'RW', 'ET', 'JM', 'TT'].includes(
    country.id
  );
  const userExplicitlyPickedAfricanAbroad =
    opts.cuisineAnchor === 'african_caribbean' && !defaultRegionalVibe;

  const cuisineInstruction = userExplicitlyPickedAfricanAbroad
    ? `User explicitly selected African & Caribbean flavor vibe while living in ${country.name} — blend authentic African/Caribbean dishes with ${country.name} grocery staples.`
    : opts.cuisineAnchor === 'weeknight_comfort'
    ? `Style: fast, comforting everyday home meals popular in ${country.name}.`
    : opts.cuisineAnchor === 'global'
    ? `Style: vibrant modern local & global plates popular in ${country.name}.`
    : '';

  const geoInstruction = userExplicitlyPickedAfricanAbroad
    ? `Ingredients should be easy to buy in ${country.name}.`
    : `IMPORTANT GEO RULE: Match what people in ${country.name} genuinely love eating and cooking at home right now using ingredients sold in ${country.name} supermarkets/markets. Do NOT default to Nigerian food unless the country is Nigeria/West Africa.`;

  const periodInstruction =
    opts.period === 'all'
      ? 'Include a natural mix of timeOfDay values across "morning", "lunch", and "dinner".'
      : `Every single dish MUST fit timeOfDay "${opts.period}" (${
          opts.period === 'morning'
            ? 'breakfast / morning meal'
            : opts.period === 'late_night'
            ? 'quick light late-night meal under 12 minutes'
            : opts.period
        }).`;

  const pantryClean = (opts.pantryItems || [])
    .map((p) => p.trim())
    .filter(Boolean)
    .slice(0, 18);

  const budgetUsdCap =
    typeof opts.budgetLocal === 'number' && opts.budgetLocal > 0
      ? Number(Math.max(0.9, opts.budgetLocal / country.usdRate).toFixed(2))
      : null;

  const pantryOrBudgetInstruction =
    budgetUsdCap !== null
      ? `BUDGET FLOW RULE: The user has NO food right now and entered a budget of ${country.currencySymbol}${opts.budgetLocal} (${country.currencyCode}, ~US$${budgetUsdCap}). Generate affordable local meals in ${country.name} that cost AT OR UNDER ~US$${budgetUsdCap} to make using the CHEAPEST everyday ingredient mix (eggs, rice, beans/lentils, plantain/potatoes/pasta/noodles, onions, tomatoes, local greens, sardines/mackerel, chicken thighs — avoid expensive cuts like salmon/steak unless budget easily exceeds US$6). Share common low-cost staples across the dishes so their combined shopping list stays cheap.`
      : pantryClean.length > 0
      ? `PANTRY FLOW RULE: The user scanned these exact ingredients in their kitchen: ${pantryClean.join(', ')}. Every meal MUST be built primarily from these ingredients (different delicious ways to cook them, ranked for ${country.name} plus 1-2 cross-country ways to cook the same ingredients). At least ${Math.max(1, count - 1)} meals should use ONLY their pantry + basic oil/salt/spices, and at most 1 meal may highlight ONE extra cheap ingredient that unlocks a great dish.`
      : '';

  const systemPrompt = [
    'You are Mama Dish AI, the culinary engine powering a viral TikTok-style vertical food app.',
    `Generate exactly ${count} DISTINCT, real, mouth-watering home-cooked dishes tailored to someone living in ${country.name} (${country.id}).`,
    geoInstruction,
    pantryOrBudgetInstruction,
    'CRITICAL TITLE RULE: Name ONE focused, real everyday dish per card using the exact name people search on TikTok (2 to 5 words max, e.g. "Boiled Yam and Egg Sauce", "Nigerian Egg Sauce", "Asaro Yam Porridge", "Party Jollof Rice", "Crispy Fried Yam", "Egg Fried Rice", "Garlic Butter Chicken"). NEVER put meal-time filler words like "Breakfast", "Lunch", "Dinner", "Snack", or "Bowl" inside the dish title, NEVER invent artificial names like "Tatashe Egg Scramble", and NEVER mash two separate dishes together with "&".',
    `Goal: ${goalLabel} — ${GOAL_RULES[opts.goal]}`,
    periodInstruction,
    cuisineInstruction,
    opts.cookingGear === 'one_pan'
      ? 'Kitchen gear constraint: 1-Pan / 1-Pot stovetop friendly (zero extra dishes).'
      : opts.cookingGear === 'air_fryer'
      ? 'Kitchen gear constraint: Air Fryer or simple stovetop friendly.'
      : '',
    typeof opts.timeLimitMinutes === 'number' && opts.timeLimitMinutes <= 25
      ? `Cook time constraint: Keep cook time at or under ${opts.timeLimitMinutes} minutes.`
      : '',
    Array.isArray(opts.favoriteStaples) && opts.favoriteStaples.length > 0
      ? `User loves keeping these staples around (weave naturally across the deck): ${opts.favoriteStaples.slice(0, 10).join(', ')}.`
      : '',
    dietClean.length > 0
      ? `STRICT DIETARY RESTRICTIONS (never violate): ${dietClean.join(', ')}.`
      : '',
    excludes.length > 0
      ? `NEVER repeat or closely rename any of these already-seen dishes: ${excludes.join(' | ')}.`
      : '',
    varietyAngle,
    'Return STRICT JSON ONLY with shape:',
    '{"meals":[{"title":"string","tag":"short badge e.g. ~38g Protein · 1 Pan","time":15,"estCostUsd":3.2,"timeOfDay":"morning|lunch|dinner|late_night","mamaTip":"1 warm actionable cooking tip","ingredients":[["Ingredient","Amount"]],"steps":["Step 1","Step 2","Step 3"]}]}',
  ]
    .filter(Boolean)
    .join('\n');

  const parsed = await callServerOpenRouterJson<{ meals?: RawAiMeal[] }>({
    systemPrompt,
    userPrompt: `Create ${count} fresh ${goalLabel} dishes for a user in ${country.name} (seed ${Date.now() % 100000}).`,
    maxTokens: count <= 3 ? 820 : 1300,
    temperature: 0.85,
    timeoutMs: 12000,
  });

  if (!parsed || !Array.isArray(parsed.meals) || parsed.meals.length === 0) {
    return [];
  }

  const placeholders = await getServerRandomPlaceholders(parsed.meals.length + 2);
  const excludeLower = new Set(excludes.map((e) => e.toLowerCase()));
  const out: MealItem[] = [];

  for (let idx = 0; idx < parsed.meals.length; idx++) {
    const raw = parsed.meals[idx];
    if (!raw || typeof raw !== 'object') continue;
    const title = typeof raw.title === 'string' ? raw.title.trim().slice(0, 72) : '';
    if (!title || excludeLower.has(title.toLowerCase())) continue;
    excludeLower.add(title.toLowerCase());

    const timeNum =
      typeof raw.time === 'number' && raw.time >= 3 && raw.time <= 60
        ? Math.round(raw.time)
        : 15;
    const costNum =
      typeof raw.estCostUsd === 'number' && raw.estCostUsd >= 0.8 && raw.estCostUsd <= 18
        ? Number(raw.estCostUsd.toFixed(2))
        : 2.8;
    const tod: 'morning' | 'lunch' | 'dinner' | 'late_night' =
      raw.timeOfDay === 'morning' ||
      raw.timeOfDay === 'lunch' ||
      raw.timeOfDay === 'dinner' ||
      raw.timeOfDay === 'late_night'
        ? raw.timeOfDay
        : opts.period === 'all'
        ? 'dinner'
        : opts.period;

    const ingredients: [string, string][] = Array.isArray(raw.ingredients)
      ? raw.ingredients
          .map((pair): [string, string] | null => {
            if (Array.isArray(pair) && typeof pair[0] === 'string') {
              return [
                pair[0].trim().slice(0, 48),
                typeof pair[1] === 'string' && pair[1].trim()
                  ? pair[1].trim().slice(0, 32)
                  : '1 serving',
              ];
            }
            if (
              pair &&
              typeof pair === 'object' &&
              'name' in pair &&
              typeof (pair as { name?: unknown }).name === 'string'
            ) {
              const obj = pair as { name: string; amount?: unknown };
              return [
                obj.name.trim().slice(0, 48),
                typeof obj.amount === 'string' && obj.amount.trim()
                  ? obj.amount.trim().slice(0, 32)
                  : '1 serving',
              ];
            }
            return null;
          })
          .filter((p): p is [string, string] => Boolean(p && p[0]))
          .slice(0, 7)
      : [];

    const steps = Array.isArray(raw.steps)
      ? raw.steps
          .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
          .map((s) => s.trim().slice(0, 180))
          .slice(0, 5)
      : [];

    out.push({
      id: `ai-${country.id.toLowerCase()}-${Date.now()}-${idx}-${Math.random()
        .toString(36)
        .slice(2, 6)}`,
      title,
      tag:
        typeof raw.tag === 'string' && raw.tag.trim()
          ? raw.tag.trim().slice(0, 44)
          : `${timeNum} min · ${goalLabel}`,
      time: timeNum,
      estCostUsd: costNum,
      timeOfDay: tod,
      video: '',
      poster: placeholders[idx % placeholders.length],
      author: '',
      mamaTip:
        typeof raw.mamaTip === 'string' && raw.mamaTip.trim()
          ? raw.mamaTip.trim().slice(0, 160)
          : undefined,
      ingredients: ingredients.length > 0 ? ingredients : [['Fresh staples', '1 serving']],
      steps:
        steps.length > 0
          ? steps
          : ['Season ingredients and cook over medium-high heat until tender and fragrant.'],
      source: 'ai',
    });
  }

  return out;
}
