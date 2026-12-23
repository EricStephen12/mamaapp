import 'server-only';
import type { GoalId, MealItem } from '@/lib/types';
import { findMealById, getGoalLabel, isGoalId } from './catalog';

export interface SeoTopicCluster {
  slug: string;
  title: string;
  h1: string;
  eyebrow: string;
  description: string;
  goal: GoalId;
  keywords: string[];
  highlights: string[];
  faqs: { q: string; a: string }[];
}

export const SEO_TOPICS: SeoTopicCluster[] = [
  {
    slug: 'what-to-eat-tonight',
    title: 'What Should I Eat Tonight? Decide Dinner in 10 Seconds',
    h1: 'Stop staring at the fridge. Decide what to eat tonight in 10 seconds.',
    eyebrow: 'Instant Meal Decider · Free Food Video Feed',
    description:
      'Can’t decide what to eat tonight? Swipe short cooking videos matched to your budget, time limit, and kitchen gear — or roll Mama’s Pick Dice for one instant winner.',
    goal: 'balanced',
    keywords: [
      'what should I eat tonight',
      'what to cook for dinner tonight',
      'dinner decider app',
      'random meal picker',
      'quick dinner ideas',
      'what to make for dinner fast',
    ],
    highlights: [
      'Roll the 3D Pick Dice when decision fatigue hits at 7 PM',
      'Every video comes with an instant 1-screen recipe & step timer',
      'Filter by < 15 mins, 1-Pan, or Air Fryer so cleanup stays zero',
    ],
    faqs: [
      {
        q: 'How do I decide what to eat when nothing sounds good?',
        a: 'Open Mama Dish and tap the Pick Dice on the right rail. Mama picks one real home-cooked meal matched to your time limit and ingredients in under 3 seconds.',
      },
      {
        q: 'Can I filter meals if I only have 15 minutes?',
        a: 'Yes. Set Cook Time to Under 15 mins in Taste settings so every video in your feed is a fast weeknight plate.',
      },
    ],
  },
  {
    slug: 'food-tiktok-recipe-app',
    title: 'Food TikTok Recipe App — Swipe Short Cooking Videos With Full Recipes',
    h1: 'The Food TikTok feed where every video has a real, cookable recipe.',
    eyebrow: 'Swipe Food Videos · Instant Measurements & Timers',
    description:
      'Love watching Food TikTok and Reels but hate hunting comments for measurements? Mama Dish pairs vertical cooking clips with exact ingredients, local grocery cost, and live AI swaps.',
    goal: 'balanced',
    keywords: [
      'food tiktok app',
      'tiktok recipes with measurements',
      'swipe food videos app',
      'short cooking video app',
      'food reels recipe finder',
      'viral food recipes easy',
    ],
    highlights: [
      'Vertical full-screen food videos with 1-tap Recipe drawer',
      'Scale portions 1x or 2x and tap built-in countdown timers on steps',
      'Double-tap any food clip to save it to your personal cookbook',
    ],
    faqs: [
      {
        q: 'Does every food video on Mama Dish include measurements and steps?',
        a: 'Yes. Every single card in the Mama Dish feed has exact ingredient quantities, step-by-step instructions, cook time, and estimated cost.',
      },
      {
        q: 'What if I am missing an ingredient from a viral recipe video?',
        a: 'Tap Ask Mama right beside the video and tell her what is missing — she gives you an instant swap using staples you already have.',
      },
    ],
  },
  {
    slug: 'budget-meal-planner',
    title: 'Weekly Budget Meal Planner — Cheap Homemade Meals in Your Currency',
    h1: 'Eat genuinely good food without blowing your weekly budget.',
    eyebrow: '34 Currencies · Real Cost Per Plate',
    description:
      'Set your weekly food budget in $, £, €, ₦, C$, A$, GH₵, KSh, R, or ₹ and see the real home-cooked cost on every plate before you cook instead of overspending on delivery apps.',
    goal: 'balanced',
    keywords: [
      'weekly budget meal planner',
      'cheap meals on a budget',
      'student budget recipes',
      'cheap healthy dinner ideas',
      'save money on groceries app',
      'low cost high protein meals',
    ],
    highlights: [
      'Automatic local currency pricing across 34 countries',
      'Tracks weekly spend and remaining food budget as you log cooked plates',
      'Built to beat expensive delivery fees with 10-to-20 minute home plates',
    ],
    faqs: [
      {
        q: 'Does Mama Dish support local currencies outside the US?',
        a: 'Yes — Mama Dish supports 34 countries including USD, GBP, EUR, NGN, CAD, AUD, GHS, KES, ZAR, INR, AED, and more.',
      },
      {
        q: 'Is the budget meal planner free to use?',
        a: 'Yes! Swiping the meal feed, viewing recipes, setting your weekly budget, and logging your cooked streak are completely free.',
      },
    ],
  },
  {
    slug: 'fridge-scanner-recipes',
    title: 'AI Fridge & Pantry Scanner — Snap Ingredients, Get Instant Recipes',
    h1: 'Point your camera at your fridge. Cook with what you already have.',
    eyebrow: 'Mama Vision AI · Zero Food Waste',
    description:
      'Snap a photo of open fridge shelves, countertop groceries, or leftover ingredients. Mama Vision detects every item and immediately re-tunes your video feed to dishes you can make right now.',
    goal: 'balanced',
    keywords: [
      'fridge scanner recipe app',
      'what can I cook with what I have',
      'AI recipe generator from photo',
      'snap ingredients get recipe',
      'pantry recipe finder',
      'leftover ingredient meal maker',
    ],
    highlights: [
      'Switch the camera scanner to Fridge / Ingredients mode in one tap',
      'Add or edit detected ingredients before matching recipes',
      'Also includes a Keypad button if you prefer typing 2–3 ingredients manually',
    ],
    faqs: [
      {
        q: 'How does the AI Fridge Scanner work?',
        a: 'Tap Scan on the feed, select Fridge / Ingredients, and snap your ingredients. Mama Vision identifies your items and surfaces matching video recipes immediately.',
      },
      {
        q: 'Can I type my ingredients without using the camera?',
        a: 'Yes — tap the Keypad icon inside the scanner or tell Ask Mama "I only have eggs, rice, and tomatoes".',
      },
    ],
  },
  {
    slug: 'ai-plate-calorie-goal-scanner',
    title: 'AI Food & Plate Scanner — Snap Any Meal for Protein & Goal Fit Score',
    h1: 'Snap your plate. Know in seconds how it fits your body goal.',
    eyebrow: 'Instant Protein Estimate · Goal Fit Score · Mama Tip',
    description:
      'No tedious gram-by-gram food logging. Snap your cooked plate or restaurant meal and Mama Vision gives you an instant protein estimate, Goal Fit %, and one practical tweak.',
    goal: 'muscle_gym',
    keywords: [
      'AI food scanner app',
      'photo protein estimator',
      'snap meal nutrition check',
      'visual food tracker',
      'healthy plate checker AI',
    ],
    highlights: [
      'Instant protein estimate and +Goal% progress boost',
      'Works on homemade dishes, takeout bowls, and local meals worldwide',
      'Logs straight into your daily streak and 90-day Food Calendar',
    ],
    faqs: [
      {
        q: 'Does the AI food scanner recognize local and cultural dishes?',
        a: 'Yes. Mama Vision recognizes global home cooking — from Chipotle bowls and salmon plates to Jollof rice, curries, pasta, and street food.',
      },
    ],
  },
  {
    slug: 'high-protein-gym-meals',
    title: 'High-Protein & Gym Muscle Meals — Fast 35g–50g Protein Recipes',
    h1: 'High-protein gym meals that actually taste crazy good.',
    eyebrow: 'Gym Muscle Goal · 35g–50g Protein Per Plate',
    description:
      'Tired of dry plain chicken breast? Tune Mama Dish to Gym Muscle for juicy skillet bowls, steak & eggs, crispy salmon rice, and high-protein local classics you can cook in 15 minutes.',
    goal: 'muscle_gym',
    keywords: [
      'high protein meal planner',
      'gym muscle meal ideas',
      'post workout dinner recipes',
      '40g protein meals fast',
      'easy high protein recipes on a budget',
      'bodybuilding home cooking',
    ],
    highlights: [
      'Every plate tuned for muscle recovery and high leucine protein',
      'Fast 1-pan and air-fryer prep after heavy training sessions',
      'Budget-friendly protein swaps whenever meat or fish prices spike',
    ],
    faqs: [
      {
        q: 'How much protein do Gym Muscle dishes on Mama Dish have?',
        a: 'Most Gym Muscle plates deliver 35g to 50g of complete protein using accessible staples like eggs, chicken thighs, lean beef, tuna, salmon, Greek yogurt, and beans.',
      },
    ],
  },
  {
    slug: 'weight-loss-clean-meals',
    title: 'Slim & Debloat Meals — Filling Weight Loss Recipes Without Starving',
    h1: 'Light, high-satiety plates that leave you full and debloated.',
    eyebrow: 'Slim & Debloat Goal · High Protein & Fiber · Low Grease',
    description:
      'Skip miserable tiny salads. Swipe warm, flavorful, high-volume plates built around lean protein, fiber, potassium-rich greens, and light oil so you slim down while loving dinner.',
    goal: 'reduce_weight',
    keywords: [
      'weight loss meal planner free',
      'slim and debloat meals',
      'high volume low calorie dinners',
      'filling healthy dinner recipes',
      'fat loss home cooking ideas',
    ],
    highlights: [
      'High-volume, high-protein meals engineered to stop late-night snacking',
      'Low excess oil and smart sodium balance to reduce morning bloat',
      'Visual daily consistency tracker instead of obsessive calorie anxiety',
    ],
    faqs: [
      {
        q: 'Can I still eat carbs on Slim & Debloat?',
        a: 'Yes! Mama pairs smart portions of whole carbs like potatoes, rice, oats, or beans with high protein and greens so your energy never crashes.',
      },
    ],
  },
  {
    slug: 'curves-and-glutes-meals',
    title: 'Curves, Hips & Glutes Meal Plan — Protein + Slow-Carb Fuel',
    h1: 'Feed your lower-body training with real protein and slow carbs.',
    eyebrow: 'Curves & Hips Goal · Glute Recovery Nutrition',
    description:
      'Growing curves and glutes requires enough protein AND quality carbs — not undereating. Swipe delicious salmon, chicken, sweet potato, plantain, avocado, and rice bowls tuned for shape and strength.',
    goal: 'curves_glutes',
    keywords: [
      'curves and glutes meal plan',
      'meals to grow glutes',
      'healthy weight gain for curves',
      'glute workout nutrition recipes',
      'protein and slow carb meals',
    ],
    highlights: [
      'Pairs complete protein with slow-digesting carbs (sweet potato, rice, oats, plantain)',
      'Healthy fats from avocado, eggs, olive oil, and salmon for hormone balance',
      'Quick post-leg-day dinners ready in 15–20 minutes',
    ],
    faqs: [
      {
        q: 'Why does Curves & Hips pair protein with slow carbs?',
        a: 'Heavy glute and lower-body workouts burn glycogen fast. Pairing 30g+ protein with slow carbs replenishes muscle glycogen and supports lean curve growth.',
      },
    ],
  },
  {
    slug: 'clear-skin-glow-meals',
    title: 'Clear Skin & Glow Diet — Anti-Inflammatory, Omega-3 & Low-Grease Meals',
    h1: 'Eat for clear, calm, glowing skin starting with tonight’s plate.',
    eyebrow: 'Clear Skin Goal · Omega-3 · Zinc · Colorful Greens',
    description:
      'Tune your feed to Clear Skin for omega-rich salmon and mackerel, vibrant carotenoids, gut-friendly fiber, and low-grease cooking methods that support a calm, radiant complexion.',
    goal: 'clear_skin',
    keywords: [
      'clear skin diet meal plan',
      'foods for glowing skin recipes',
      'anti inflammatory dinner ideas',
      'omega 3 skin glow meals',
      'low dairy low grease recipes',
    ],
    highlights: [
      'Rich in Omega-3s, vitamin C, beta-carotene, and zinc',
      'Gentle sear, steam, and bake methods instead of heavy deep-frying',
      '1-tap Dairy-Free and Gluten-Free filters built into Taste settings',
    ],
    faqs: [
      {
        q: 'Can I exclude dairy or sugar for my skin?',
        a: 'Yes — open Profile > Taste and tap Dairy-Free or add any personal trigger ingredient so Mama filters it out of your feed.',
      },
    ],
  },
  {
    slug: 'clean-bulk-weight-gain-meals',
    title: 'Clean Bulk Meal Planner — Dense Whole-Food Calories Without Junk',
    h1: 'Put on clean size with real food, not dirty fast-food bulking.',
    eyebrow: 'Clean Bulk Goal · Calorie-Dense Whole Foods',
    description:
      'Struggling to eat enough calories cleanly? Swipe hearty, nutrient-dense bowls, pastas, wraps, eggs, peanut/avocado boosts, and rice plates that pack easy-to-digest calories and protein.',
    goal: 'add_weight',
    keywords: [
      'clean bulk meal planner',
      'healthy weight gain meals',
      'high calorie whole food recipes',
      'hardgainer dinner ideas',
      'cheap bulking meals for students',
    ],
    highlights: [
      'Calorie-dense whole ingredients that go down easy even with a small appetite',
      'Affordable staples like eggs, rice, pasta, oats, peanut butter, thighs, and beef',
      'Portion scaler lets you double any recipe to 2x with one tap',
    ],
    faqs: [
      {
        q: 'How do I add calories without feeling sluggish?',
        a: 'Clean Bulk recipes use olive oil, avocado, eggs, nut butters, thighs, and rice/pasta so calories stay dense without heavy deep-fried grease.',
      },
    ],
  },
  {
    slug: 'quick-15-minute-meals',
    title: '15-Minute One-Pan Meals — Fast Weeknight Dinners With Zero Extra Dishes',
    h1: 'Real homemade dinner in 15 minutes. One pan. Zero sink nightmare.',
    eyebrow: 'Under 15 Mins · 1 Pan & Air Fryer Friendly',
    description:
      'Too tired to cook after work or class? Every meal here finishes in 8 to 15 minutes using one skillet or an air fryer — faster than waiting 45 minutes for lukewarm delivery.',
    goal: 'balanced',
    keywords: [
      '15 minute dinner ideas',
      'one pan weeknight meals',
      'quick healthy dinners for tired nights',
      'air fryer 15 minute meals',
      'lazy high protein dinners',
    ],
    highlights: [
      'Faster and 4x cheaper than ordering delivery',
      'Built-in step countdown timers keep cooking effortless',
      'Designed specifically for 1 burner, 1 skillet, or an air fryer',
    ],
    faqs: [
      {
        q: 'Can I filter Mama Dish for 1-Pan or Air Fryer only?',
        a: 'Yes! In Profile > Taste, choose 1 Pan or Air Fryer under Kitchen Gear and < 15m under Cook Time.',
      },
    ],
  },
  {
    slug: 'african-nigerian-caribbean-meals',
    title: 'Modern Nigerian, African & Caribbean Meals — Goal-Tuned Home Cooking',
    h1: 'Your favorite Nigerian, African & Caribbean flavors — tuned to your goal.',
    eyebrow: 'Cultural Flavors · Party Jollof, Plantain, Yam, Suya & Jerk',
    description:
      'Healthy eating shouldn’t force you onto bland boiled broccoli. Enjoy Smoky Jollof & Grilled Chicken, Dodo & Peppered Eggs, Asaro & Titus Fish, Suya Bowls, and Jerk Chicken tuned for muscle, skin, or fat loss.',
    goal: 'balanced',
    keywords: [
      'Nigerian meal planner app',
      'healthy Nigerian recipes',
      'high protein African meals',
      'budget Nigerian student food ideas',
      'Caribbean jerk chicken meal prep',
      'West African home cooking recipes',
    ],
    highlights: [
      'Real local ingredients & Naira / Cedis / Shillings / Rand pricing built in',
      'Smart oil and protein ratios that keep cultural soul 100% intact',
      'Geo-aware feed automatically adapts to your country from visit one',
    ],
    faqs: [
      {
        q: 'Does Mama Dish show local dishes for my country automatically?',
        a: 'Yes! On your very first visit, Mama Dish detects your country and serves familiar local dishes and local currency pricing right away.',
      },
    ],
  },
];

export function getSeoTopicBySlug(slug: string): SeoTopicCluster | null {
  return SEO_TOPICS.find((t) => t.slug === slug) || null;
}

export function getRequestSiteOrigin(reqHeaders: Headers): string {
  const envUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (envUrl && /^https?:\/\//i.test(envUrl) && !envUrl.includes('localhost')) {
    return envUrl.replace(/\/$/, '');
  }
  const forwardedHost = reqHeaders.get('x-forwarded-host') || reqHeaders.get('host');
  if (forwardedHost) {
    const cleanHost = forwardedHost.split(',')[0].trim();
    const proto =
      cleanHost.startsWith('localhost') || cleanHost.startsWith('127.0.0.1')
        ? 'http'
        : reqHeaders.get('x-forwarded-proto')?.split(',')[0].trim() || 'https';
    return `${proto}://${cleanHost}`;
  }
  return 'https://mamadish.app';
}

const SAFE_MEDIA_HOST_SUFFIXES = [
  '.themealdb.com',
  '.unsplash.com',
  '.tiktokcdn.com',
  '.tiktokcdn-us.com',
  '.tiktokcdn-eu.com',
  '.tiktokv.com',
  '.ibytedtos.com',
  '.byteoversea.com',
  '.tikwm.com',
  '.mamadish.app',
  '.workers.dev',
];

export function sanitizeSharedMediaUrl(raw: string | undefined, origin: string): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (trimmed.startsWith('/assets/') || trimmed.startsWith('/og-') || trimmed.startsWith('/api/video/stream')) {
    return `${origin}${trimmed}`;
  }
  try {
    const u = new URL(trimmed);
    if (u.origin === origin) return u.toString();
    if (u.protocol !== 'https:') return null;
    const host = u.hostname.toLowerCase();
    if (SAFE_MEDIA_HOST_SUFFIXES.some((s) => host === s.slice(1) || host.endsWith(s))) {
      return u.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export interface SharedDishParams {
  goal?: string;
  dish?: string;
  t?: string;
  img?: string;
  vid?: string;
  m?: string;
  tag?: string;
}

export function resolveSharedDishFromParams(
  params: SharedDishParams,
  origin: string,
  photoPool?: string[]
): {
  goal: GoalId;
  goalLabel: string;
  meal: MealItem;
  ogImage: string;
  ogVideo: string | null;
} | null {
  const dishId = typeof params.dish === 'string' ? params.dish.trim() : '';
  if (!dishId) return null;

  const fallbackGoal: GoalId = isGoalId(params.goal) ? params.goal : 'balanced';
  const catalogHit = findMealById(dishId, photoPool);

  const customImg = sanitizeSharedMediaUrl(params.img, origin);
  const customVid = sanitizeSharedMediaUrl(params.vid, origin);

  if (catalogHit) {
    const effectiveGoal = isGoalId(params.goal) ? params.goal : catalogHit.goal;
    const ogImage = customImg || sanitizeSharedMediaUrl(catalogHit.meal.poster, origin) || `${origin}/og-banner.png`;
    return {
      goal: effectiveGoal,
      goalLabel: getGoalLabel(effectiveGoal),
      meal: {
        ...catalogHit.meal,
        poster: customImg || catalogHit.meal.poster,
        video: customVid || catalogHit.meal.video,
      },
      ogImage,
      ogVideo: customVid,
    };
  }

  // Reconstruct shared live AI dish so both OpenGraph crawlers AND recipients see the exact dish!
  const cleanTitle = typeof params.t === 'string' ? params.t.trim().slice(0, 90) : '';
  if (!cleanTitle) return null;

  const mins = Math.max(5, Math.min(90, Number(params.m) || 15));
  const cleanTag =
    typeof params.tag === 'string' && params.tag.trim()
      ? params.tag.trim().slice(0, 60)
      : `${getGoalLabel(fallbackGoal)} · ${mins} min`;
  const poster = customImg || (photoPool && photoPool[0]) || `${origin}/og-banner.png`;

  const reconstructed: MealItem = {
    id: dishId,
    title: cleanTitle,
    tag: cleanTag,
    time: mins,
    estCostUsd: 3.0,
    timeOfDay: 'dinner',
    video: customVid || '',
    poster,
    author: '',
    mamaTip: `Shared from Mama Dish (${getGoalLabel(fallbackGoal)}). Tap Ask Mama for any ingredient swaps!`,
    ingredients: [
      ['Main protein or base', '1 portion'],
      ['Aromatics & seasoning', 'to taste'],
      ['Fresh greens or side', '1 cup'],
    ],
    steps: [
      `Prep ingredients for ${cleanTitle}.`,
      `Cook over medium-high heat for ${mins} minutes until tender and flavorful.`,
      'Plate warm and tap Ask Mama if you want a custom variation.',
    ],
    source: 'ai',
  };

  return {
    goal: fallbackGoal,
    goalLabel: getGoalLabel(fallbackGoal),
    meal: reconstructed,
    ogImage: poster,
    ogVideo: customVid,
  };
}
