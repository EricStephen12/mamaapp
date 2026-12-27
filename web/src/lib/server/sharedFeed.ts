import 'server-only';
import {
  getCountryById,
  getCulinaryRegion,
} from '@/lib/countries';
import { priceMealIngredients } from '@/lib/marketPrices';
import { generateLiveAiMeals } from '@/lib/server/aiMeals';
import { getAllCatalogMeals, getMealsForGoal } from '@/lib/server/catalog';
import {
  getDynamicFoodPhotoPool,
  getServerRandomPlaceholders,
} from '@/lib/server/geo';
import type {
  GoalId,
  KitchenFeedMode,
  MealItem,
  MealPeriod,
  UserItemPriceRecord,
} from '@/lib/types';

export interface SharedKitchenFeedInput {
  mode: KitchenFeedMode;
  goal: GoalId;
  period: MealPeriod;
  countryId: string;
  pantryItems?: string[];
  budgetLocal?: number | null;
  userItemPrices?: UserItemPriceRecord[];
  cuisineAnchor?: string;
  cookingGear?: string;
  timeLimitMinutes?: number;
  favoriteStaples?: string[];
  dietaryRestrictions?: string[];
  excludeTitles?: string[];
  count?: number;
}

const BASIC_PANTRY_IGNORED = new Set([
  'water',
  'salt',
  'sea salt',
  'black pepper',
  'oil',
  'vegetable oil',
  'cooking oil',
  'olive oil',
  'spices',
  'seasoning',
]);

const INGREDIENT_ALIASES: Record<string, string[]> = {
  plantain: ['plantain', 'dodo'],
  dodo: ['plantain', 'dodo'],
  egg: ['egg', 'eggs'],
  eggs: ['egg', 'eggs'],
  ugu: ['ugu', 'pumpkin', 'spinach', 'greens', 'leaf', 'leaves'],
  spinach: ['spinach', 'greens', 'ugu', 'leaf'],
  greens: ['greens', 'spinach', 'ugu', 'sukuma', 'kale'],
  rodo: ['rodo', 'scotch bonnet', 'pepper', 'chili', 'chilli'],
  pepper: ['pepper', 'rodo', 'scotch bonnet', 'bell pepper', 'chili'],
  tomato: ['tomato', 'tomatoes', 'stew'],
  tomatoes: ['tomato', 'tomatoes', 'stew'],
  rice: ['rice', 'jollof', 'waakye'],
  pasta: ['pasta', 'spaghetti', 'linguine'],
  spaghetti: ['pasta', 'spaghetti', 'linguine'],
  noodle: ['noodle', 'noodles', 'indomie', 'ramen'],
  noodles: ['noodle', 'noodles', 'indomie', 'ramen'],
  beans: ['beans', 'bean', 'ewa', 'black beans', 'waakye'],
  fish: ['fish', 'mackerel', 'titus', 'tilapia', 'sardine', 'catfish', 'salmon', 'tuna'],
  chicken: ['chicken'],
  yam: ['yam', 'asaro'],
  bread: ['bread', 'sourdough', 'toast'],
};

function expandPantryTokens(pantryItems: string[]): {
  displayByToken: Map<string, string>;
  tokens: string[];
} {
  const displayByToken = new Map<string, string>();
  for (const raw of pantryItems) {
    const clean = raw.trim();
    if (!clean) continue;
    const words = clean
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 3 && !['fresh', 'ripe', 'large', 'medium', 'small', 'raw', 'cooked'].includes(w));

    for (const w of words) {
      if (!displayByToken.has(w)) displayByToken.set(w, clean);
      const singular = w.replace(/es$/, '').replace(/s$/, '');
      if (singular.length >= 3 && !displayByToken.has(singular)) {
        displayByToken.set(singular, clean);
      }
      for (const alias of INGREDIENT_ALIASES[w] || INGREDIENT_ALIASES[singular] || []) {
        if (!displayByToken.has(alias)) displayByToken.set(alias, clean);
      }
    }
  }
  return {
    displayByToken,
    tokens: Array.from(displayByToken.keys()),
  };
}

function evaluateMealAgainstPantry(
  meal: MealItem,
  pantryItems: string[]
): {
  matchedNames: string[];
  missingIngredients: string[];
  score: number;
  note?: string;
} {
  if (!pantryItems.length) {
    return { matchedNames: [], missingIngredients: [], score: 0 };
  }

  const { displayByToken, tokens } = expandPantryTokens(pantryItems);
  const matchedSet = new Set<string>();
  const missingIngredients: string[] = [];

  for (const [ingName] of meal.ingredients) {
    const lower = ingName.toLowerCase().trim();
    if (!lower || BASIC_PANTRY_IGNORED.has(lower)) continue;

    let hitToken: string | null = null;
    for (const tok of tokens) {
      if (lower.includes(tok)) {
        hitToken = tok;
        break;
      }
    }
    if (hitToken) {
      matchedSet.add(displayByToken.get(hitToken) || hitToken);
    } else if (!/\b(salt|oil|water|spice|pepper flakes)\b/.test(lower)) {
      missingIngredients.push(ingName.split(/[,&]/)[0].trim());
    }
  }

  // Also check dish title for direct pantry hits
  const titleLower = meal.title.toLowerCase();
  for (const tok of tokens) {
    if (titleLower.includes(tok)) {
      matchedSet.add(displayByToken.get(tok) || tok);
    }
  }

  const matchedNames = Array.from(matchedSet);
  if (matchedNames.length === 0) {
    return { matchedNames: [], missingIngredients, score: -10 };
  }

  // Highest priority: 100% cookable from pantry (0 missing), followed by "+1 ingredient unlocks this"
  let score = matchedNames.length * 30;
  if (missingIngredients.length === 0) score += 65;
  else if (missingIngredients.length === 1) score += 35;
  else score -= missingIngredients.length * 8;

  const usedShort = matchedNames.slice(0, 2).join(', ');
  const note =
    missingIngredients.length === 0
      ? `Ready with your ${usedShort}`
      : missingIngredients.length === 1
      ? `Uses your ${usedShort} · +1 item: ${missingIngredients[0]}`
      : `Uses your ${usedShort}`;

  return { matchedNames, missingIngredients, score, note };
}

/**
 * Ultra-budget everyday staple meals (US$0.95 - US$1.90) so even tight local budgets
 * always return real, cheap, delicious home meals in the user's region.
 */
function getUltraBudgetStapleMeals(countryId: string, posters: string[]): MealItem[] {
  const region = getCulinaryRegion(countryId);
  const p = (i: number) => posters[i % posters.length];

  const africanStaples: MealItem[] = [
    {
      id: 'bud-af-1',
      title: 'Dodo & Peppered Eggs',
      tag: 'Low-Cost Classic · 1 Pan',
      time: 10,
      estCostUsd: 1.35,
      timeOfDay: 'morning',
      video: '',
      poster: p(0),
      author: '',
      ingredients: [
        ['Ripe Plantain', '1 medium'],
        ['Eggs', '2 large'],
        ['Tomato, Onion & Ata Rodo', '1/2 cup'],
      ],
      steps: [
        'Slice ripe plantain and shallow-fry 4 mins until golden.',
        'Scramble eggs with diced onion, tomato, and pepper in the same pan for 3 mins.',
      ],
      source: 'catalog',
    },
    {
      id: 'bud-af-2',
      title: 'One-Pot Jollof Spaghetti & Egg',
      tag: 'Budget Stretcher · 15 min',
      time: 15,
      estCostUsd: 1.25,
      timeOfDay: 'dinner',
      video: '',
      poster: p(1),
      author: '',
      ingredients: [
        ['Spaghetti', '150g'],
        ['Tomato Paste & Onion', '2 tbsp'],
        ['Eggs', '2 large'],
      ],
      steps: [
        'Boil eggs 8 mins and peel; simmer tomato paste, onion, and curry in 1 tbsp oil.',
        'Add broken spaghetti and water directly into the pepper base and simmer 10 mins until saucy.',
      ],
      source: 'catalog',
    },
    {
      id: 'bud-af-3',
      title: 'Ewa Agoyin Beans & Soft Dodo',
      tag: 'High Protein · Market Saver',
      time: 18,
      estCostUsd: 1.45,
      timeOfDay: 'lunch',
      video: '',
      poster: p(2),
      author: '',
      ingredients: [
        ['Honey or Black-Eyed Beans', '1.5 cups cooked'],
        ['Ripe Plantain', '1 medium'],
        ['Onion & Dried Pepper Sauce', '3 tbsp'],
      ],
      steps: [
        'Mash warm tender beans slightly with a wooden spoon.',
        'Spoon slow-fried onion and pepper sauce on top and serve with golden dodo.',
      ],
      source: 'catalog',
    },
    {
      id: 'bud-af-4',
      title: 'White Rice & Sardine Tomato Stew',
      tag: 'Fast & Filling · 14 min',
      time: 14,
      estCostUsd: 1.65,
      timeOfDay: 'dinner',
      video: '',
      poster: p(3),
      author: '',
      ingredients: [
        ['Parboiled Rice', '1 cup'],
        ['Tinned Sardines or Mackerel', '1 tin'],
        ['Fresh Tomatoes, Onion & Pepper', '1 cup'],
      ],
      steps: [
        'Simmer chopped tomatoes, onion, and pepper in a little sardine oil for 6 mins.',
        'Flake sardines gently into the stew for 2 mins and serve over hot rice.',
      ],
      source: 'catalog',
    },
  ];

  const globalBudgetStaples: MealItem[] = [
    {
      id: 'bud-gl-1',
      title: '10-Min Egg Fried Rice',
      tag: 'Cheapest 1-Pan · High Satiety',
      time: 10,
      estCostUsd: 1.2,
      timeOfDay: 'dinner',
      video: '',
      poster: p(4),
      author: '',
      ingredients: [
        ['Rice', '1 cup'],
        ['Eggs', '3 large'],
        ['Onion or Scallions & Peas', '1/2 cup'],
        ['Soy Sauce & Garlic', '1 tbsp'],
      ],
      steps: [
        'Scramble eggs quickly in a hot pan and push to the side.',
        'Toss in rice, garlic, veggies, and soy sauce over high heat for 4 mins.',
      ],
      source: 'catalog',
    },
    {
      id: 'bud-gl-2',
      title: 'Garlic Chili Oil Noodles & Crisp Egg',
      tag: 'Under 8 Mins · Ultra Budget',
      time: 7,
      estCostUsd: 1.05,
      timeOfDay: 'late_night',
      video: '',
      poster: p(5),
      author: '',
      ingredients: [
        ['Noodles', '1 pack'],
        ['Eggs', '2 large'],
        ['Garlic, Soy Sauce & Chili Flakes', '1 tbsp'],
      ],
      steps: [
        'Boil noodles 3 mins and drain.',
        'Toss noodles in sizzled garlic soy oil and top with two crispy-edged fried eggs.',
      ],
      source: 'catalog',
    },
    {
      id: 'bud-gl-3',
      title: 'Spiced Black Bean & Egg Skillet Rice',
      tag: 'Cheap Complete Protein · 12 min',
      time: 12,
      estCostUsd: 1.4,
      timeOfDay: 'lunch',
      video: '',
      poster: p(6),
      author: '',
      ingredients: [
        ['Black Beans', '1 can'],
        ['Rice', '1 cup'],
        ['Eggs', '2 large'],
        ['Onion, Garlic & Cumin', '1/2 cup'],
      ],
      steps: [
        'Simmer black beans with diced onion, garlic, and cumin for 5 mins.',
        'Spoon over warm rice and top with two soft fried eggs.',
      ],
      source: 'catalog',
    },
    {
      id: 'bud-gl-4',
      title: 'Garlic Butter Herb Pasta',
      tag: 'Pantry Saver · 12 min',
      time: 12,
      estCostUsd: 1.3,
      timeOfDay: 'dinner',
      video: '',
      poster: p(7),
      author: '',
      ingredients: [
        ['Pasta or Spaghetti', '150g'],
        ['Garlic & Butter', '1.5 tbsp'],
        ['Parsley or Spinach', '1 handful'],
      ],
      steps: [
        'Boil pasta in salted water and reserve 1/4 cup pasta water.',
        'Sizzle sliced garlic gently, toss with pasta, greens, and starchy water until glossy.',
      ],
      source: 'catalog',
    },
    {
      id: 'bud-gl-5',
      title: 'Spiced Tomato & Herb Eggs',
      tag: 'Everyday Saver · 11 min',
      time: 11,
      estCostUsd: 1.25,
      timeOfDay: 'morning',
      video: '',
      poster: p(8),
      author: '',
      ingredients: [
        ['Eggs', '3 large'],
        ['Ripe Tomatoes', '2 medium'],
        ['Onion & Bread Toast', '1 slice'],
      ],
      steps: [
        'Simmer chopped tomatoes and onion until jammy (5 mins).',
        'Crack or fold in eggs for 3 mins and serve with toasted bread.',
      ],
      source: 'catalog',
    },
  ];

  return region === 'africa'
    ? [...africanStaples, ...globalBudgetStaples]
    : [...globalBudgetStaples, ...africanStaples.slice(0, 1)];
}

function getCurrentServerTimePeriod(): Exclude<MealPeriod, 'all'> {
  const h = new Date().getHours();
  if (h >= 5 && h < 11) return 'morning';
  if (h >= 11 && h < 16) return 'lunch';
  if (h >= 16 && h < 22) return 'dinner';
  return 'late_night';
}

export async function buildSharedKitchenFeed(
  input: SharedKitchenFeedInput
): Promise<{ meals: MealItem[]; liveCount: number; mode: KitchenFeedMode }> {
  const country = getCountryById(input.countryId);
  const pantryClean = (input.pantryItems || []).map((p) => p.trim()).filter(Boolean);
  const budgetLocal =
    input.mode === 'budget' && typeof input.budgetLocal === 'number' && input.budgetLocal > 0
      ? input.budgetLocal
      : null;

  const excludeTitles = (input.excludeTitles || [])
    .map((t) => t.trim())
    .filter(Boolean)
    .slice(0, 32);
  const excludeSet = new Set(excludeTitles.map((t) => t.toLowerCase()));

  const [photoPool, budgetPlaceholders] = await Promise.all([
    getDynamicFoodPhotoPool(),
    getServerRandomPlaceholders(10),
  ]);

  // 1. Live AI meals tailored to the shared structure (either Pantry ingredients OR Budget ceiling)
  const liveMeals = await generateLiveAiMeals({
    countryId: country.id,
    goal: input.goal,
    period: input.period,
    count: input.count || 4,
    excludeTitles,
    cuisineAnchor: input.cuisineAnchor,
    cookingGear: input.cookingGear,
    timeLimitMinutes: input.timeLimitMinutes,
    favoriteStaples: pantryClean.length > 0 ? pantryClean : input.favoriteStaples,
    dietaryRestrictions: input.dietaryRestrictions,
    pantryItems: input.mode === 'pantry' ? pantryClean : undefined,
    budgetLocal,
  });

  // 2. Shared catalog pool (regional + cross-country + ultra-budget staples)
  const regionalGoalCatalog = getMealsForGoal(input.goal, input.period, country.id, photoPool);
  const allCatalog = getAllCatalogMeals(photoPool).map((e) => e.meal);
  const budgetStaples = getUltraBudgetStapleMeals(country.id, budgetPlaceholders);

  const combinedCandidates: MealItem[] = [];
  const seenTitles = new Set<string>();

  const pushUnique = (list: MealItem[]) => {
    for (const m of list) {
      const k = m.title.trim().toLowerCase();
      if (!k || seenTitles.has(k)) continue;
      seenTitles.add(k);
      combinedCandidates.push(m);
    }
  };

  const userPrices = input.userItemPrices || [];

  const attachMealPricing = (meal: MealItem): MealItem => {
    const priced = priceMealIngredients(meal, country.id, userPrices, pantryClean);
    return {
      ...meal,
      estCostLocal: priced.totalLocal,
      estCostUsd: priced.estCostUsdEquivalent > 0 ? priced.estCostUsdEquivalent : meal.estCostUsd,
      priceConfidence: priced.confidence,
    };
  };

  if (budgetLocal !== null) {
    pushUnique(liveMeals);
    pushUnique(budgetStaples);
    pushUnique(regionalGoalCatalog);
    pushUnique(allCatalog);

    // Price every candidate meal using the user's saved item prices + country table (NG/US) + fallback
    const withLocalCost = combinedCandidates.map((rawMeal) => {
      const meal = attachMealPricing(rawMeal);
      return {
        meal,
        localCost: meal.estCostLocal ?? 0,
        isUnseen: !excludeSet.has(meal.title.toLowerCase()),
      };
    });

    const fitting = withLocalCost.filter(
      (x) => x.localCost > 0 && x.localCost <= budgetLocal * 1.05
    );
    const pool =
      fitting.length >= 2
        ? fitting
        : [...withLocalCost].sort((a, b) => a.localCost - b.localCost).slice(0, 8);

    // Rank unseen first, then cheapest-fitting realistic meals
    pool.sort((a, b) => {
      if (a.isUnseen !== b.isUnseen) return a.isUnseen ? -1 : 1;
      return a.localCost - b.localCost;
    });

    return {
      mode: 'budget',
      liveCount: liveMeals.length,
      meals: pool.map(({ meal }) => meal),
    };
  }

  // PANTRY MODE (or default feed when pantry is empty)
  pushUnique(liveMeals);
  pushUnique(regionalGoalCatalog);
  if (pantryClean.length > 0) {
    pushUnique(allCatalog);
    pushUnique(budgetStaples);
  }

  if (pantryClean.length === 0) {
    const pricedAll = combinedCandidates.map(attachMealPricing);
    const unseen = pricedAll.filter((m) => !excludeSet.has(m.title.toLowerCase()));
    const seen = pricedAll.filter((m) => excludeSet.has(m.title.toLowerCase()));
    return {
      mode: 'pantry',
      liveCount: liveMeals.length,
      meals: [...unseen, ...seen],
    };
  }

  const targetPeriod =
    input.period === 'all' ? getCurrentServerTimePeriod() : input.period;
  const regionalIds = new Set(regionalGoalCatalog.map((m) => m.id));

  const scored = combinedCandidates.map((rawMeal) => {
    const meal = attachMealPricing(rawMeal);
    const ev = evaluateMealAgainstPantry(meal, pantryClean);
    const timeBonus = meal.timeOfDay === targetPeriod ? 14 : 0;
    const regionBonus = regionalIds.has(meal.id) || meal.source === 'ai' ? 12 : 0;
    const unseenBonus = !excludeSet.has(meal.title.toLowerCase()) ? 18 : 0;
    return {
      meal: ev.note ? { ...meal, pantryMatchNote: ev.note } : meal,
      totalScore: ev.score + timeBonus + regionBonus + unseenBonus,
      hasMatch: ev.matchedNames.length > 0,
    };
  });

  scored.sort((a, b) => b.totalScore - a.totalScore);
  const matching = scored.filter((s) => s.hasMatch).map((s) => s.meal);
  const remainder = scored.filter((s) => !s.hasMatch).map((s) => s.meal);

  return {
    mode: 'pantry',
    liveCount: liveMeals.length,
    meals: matching.length > 0 ? [...matching, ...remainder.slice(0, 4)] : scored.map((s) => s.meal),
  };
}
