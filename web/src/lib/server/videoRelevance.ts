export interface RawTikTokApiVideo {
  video_id?: string;
  aweme_id?: string;
  title?: string;
  play?: string;
  wmplay?: string;
  cover?: string;
  origin_cover?: string;
  is_ad?: boolean;
  images?: unknown[];
  duration?: number;
  play_count?: number;
  digg_count?: number;
  author?: { unique_id?: string };
}

export interface RankedBackendVideo {
  id?: string;
  videoUrl?: string;
  coverUrl?: string;
  title?: string;
  duration?: number;
  author?: { unique_id?: string };
}

export const MENU_FLUFF_REGEX =
  /\b(mama'?s|smoky|party|special|ultimate|classic|quick|easy|authentic|homemade|delicious|crispy|crisp|spicy|spiced|sizzled|warm|fresh|street|style|bowl|plate|skillet|cup|one-?pan|1-?pan|one-?pot|1-?pot|10-?min|15-?min|20-?min|whole-?wheat|crusty|soft|jammy|velvety|golden|loaded|pan-?seared|seared|breakfast|lunch|dinner|brunch|supper|morning|late|night|snack|meal|dish|feast|hash|simple|basic|everyday)\b/gi;

export function isTikTokUrlExpired(url: string): boolean {
  if (!url) return true;
  const match = url.match(/\/([0-9a-f]{8})\/video\//i);
  if (!match) return false;
  const expSec = parseInt(match[1], 16);
  if (!Number.isFinite(expSec) || expSec < 1_700_000_000 || expSec > 2_200_000_000) {
    return false;
  }
  return expSec * 1000 <= Date.now() + 5 * 60 * 1000;
}

function stripAccents(s: string): string {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

export function cleanFoodPhrase(raw: string): string {
  return stripAccents(raw)
    .replace(MENU_FLUFF_REGEX, ' ')
    .replace(/[^a-zA-Z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Rewrites AI/menu dish phrasings into the exact natural terms creators write in TikTok captions.
 */
function rewriteNaturalTikTokPhrase(cleaned: string): string {
  const low = cleaned.toLowerCase();
  if (/\btatashe\b/.test(low) && /\begg/.test(low)) {
    return /\b(bread|toast)\b/.test(low)
      ? 'Nigerian egg sauce and bread'
      : 'Nigerian egg sauce';
  }
  if (/\byam\b/.test(low) && /\begg/.test(low) && /\b(fry|scramble)\b/.test(low)) {
    return 'Yam and egg sauce';
  }
  if (/\broasted\s+yam\b/.test(low)) {
    return 'Roasted yam boli';
  }
  if (/\bboiled\s+yam\b/.test(low) && low.split(/\s+/).length <= 2) {
    return 'Boiled yam and egg sauce';
  }
  if (/\byam\s+(fries|fritters|cakes)\b/.test(low)) {
    return 'Crispy fried yam dundun';
  }
  if (/\bdodo\b/.test(low) && !/\bplantain/.test(low) && !/\begg/.test(low)) {
    return `${cleaned} fried plantain`;
  }
  if (/\bewa\b|\bagoyin\b/.test(low)) {
    return 'Ewa agoyin beans';
  }
  if (/\basaro\b/.test(low) && !/\byam\b/.test(low)) {
    return 'Asaro yam porridge';
  }
  return cleaned;
}

/**
 * Builds concise, natural TikTok search queries (2-5 food words + "recipe")
 * and splits compound "Food A & Food B" titles so multi-food names always match real cooking clips.
 */
export function buildTikTokSearchQueries(
  dish: string,
  goal: string,
  mode: string,
  page: number
): string[] {
  const variants = ['', ' easy', ' how to make', ' homemade', ' step by step', ' quick'];
  const suffixVariant = variants[page % variants.length];

  const makeFinal = (core: string): string => {
    const rewritten = rewriteNaturalTikTokPhrase(core);
    const words = rewritten.split(/\s+/).filter(Boolean).slice(0, 5);
    const base = words.join(' ') || dish.trim();
    if (mode === 'outside') return `${base} food${suffixVariant}`;
    if (words.length <= 2) {
      if (goal === 'muscle_gym') return `${base} high protein recipe${suffixVariant}`;
      if (goal === 'reduce_weight') return `${base} healthy recipe${suffixVariant}`;
    }
    return /\brecipe\b/i.test(base) ? `${base}${suffixVariant}` : `${base} recipe${suffixVariant}`;
  };

  const rawLow = stripAccents(dish).toLowerCase();
  const preNormalizedDish = /\bcrispy\s+yam\b/.test(rawLow)
    ? dish.replace(/\bcrispy\s+yam\b/gi, 'fried yam dundun')
    : dish;

  const splitParts = preNormalizedDish
    .split(/\s*(?:&|\+|\/|\bwith\b|\band\b)\s*/i)
    .map(cleanFoodPhrase)
    .filter((p) => p.length >= 3);

  const fullCleaned = cleanFoodPhrase(preNormalizedDish.replace(/&/g, ' '));
  const queries: string[] = [];
  const pushUnique = (q: string) => {
    if (q && !queries.includes(q)) queries.push(q);
  };

  if (fullCleaned) {
    const fullWords = fullCleaned.split(/\s+/);
    if (fullWords.length > 5 && splitParts.length >= 1) {
      pushUnique(makeFinal(splitParts[0]));
      pushUnique(makeFinal(fullWords.slice(0, 4).join(' ')));
    } else {
      pushUnique(makeFinal(fullCleaned));
      if (/\bdodo\b/i.test(fullCleaned) && /\begg/i.test(fullCleaned)) {
        pushUnique(makeFinal('Fried plantain and egg sauce'));
      }
      if (splitParts.length >= 2) {
        pushUnique(makeFinal(splitParts[0]));
      }
    }
  } else {
    pushUnique(makeFinal(dish));
  }

  return queries;
}

const NON_IDENTITY_FOOD_WORDS = new Set([
  'with',
  'and',
  'the',
  'for',
  'fry',
  'fried',
  'boil',
  'boiled',
  'roast',
  'roasted',
  'grill',
  'grilled',
  'bake',
  'baked',
  'steam',
  'steamed',
  'mash',
  'mashed',
  'sear',
  'seared',
  'pan',
  'pot',
  'sauce',
  'stew',
  'pepper',
  'peppered',
  'garlic',
  'butter',
  'herb',
  'honey',
  'chili',
  'chilli',
  'oil',
  'glazed',
  'glaze',
  'spicy',
  'spiced',
  'scramble',
  'scrambled',
  'recipe',
  'nigerian',
  'african',
  'mexican',
  'turkish',
  'asian',
  'korean',
]);

const FOOD_CONCEPT_SYNONYMS: Record<string, string[]> = {
  dodo: ['dodo', 'plantain'],
  plantain: ['plantain', 'dodo'],
  plantains: ['plantain', 'dodo'],
  yam: ['yam', 'asaro', 'dundun', 'pottage', 'boli'],
  yams: ['yam', 'asaro', 'dundun', 'pottage'],
  asaro: ['asaro', 'yam porridge', 'yamporridge', 'yam pottage', 'yampottage'],
  egg: ['egg', 'omelet', 'omelette', 'shakshuka', 'cilbir', 'bhurji'],
  eggs: ['egg', 'omelet', 'omelette', 'shakshuka', 'cilbir', 'bhurji'],
  omelette: ['omelet', 'omelette', 'egg'],
  tatashe: ['egg sauce', 'eggsauce', 'tatashe', 'nigerian egg', 'stew'],
  jollof: ['jollof'],
  rice: ['rice', 'jollof', 'waakye'],
  beans: ['bean', 'ewa', 'agoyin', 'aganyin', 'akara', 'moi'],
  bean: ['bean', 'ewa', 'agoyin'],
  ewa: ['ewa', 'agoyin', 'aganyin', 'bean'],
  agoyin: ['agoyin', 'aganyin', 'ewa', 'bean'],
  spaghetti: ['spaghetti', 'pasta'],
  pasta: ['pasta', 'spaghetti', 'linguine', 'macaroni', 'penne'],
  linguine: ['linguine', 'pasta', 'spaghetti'],
  noodle: ['noodle', 'indomie', 'ramen'],
  noodles: ['noodle', 'indomie', 'ramen'],
  indomie: ['indomie', 'noodle'],
  chicken: ['chicken'],
  turkey: ['turkey'],
  beef: ['beef', 'steak', 'suya', 'mince'],
  steak: ['steak', 'beef'],
  salmon: ['salmon'],
  sardine: ['sardine', 'mackerel', 'titus'],
  sardines: ['sardine', 'mackerel', 'titus'],
  prawn: ['prawn', 'shrimp'],
  prawns: ['prawn', 'shrimp'],
  shrimp: ['shrimp', 'prawn'],
  fish: ['fish', 'mackerel', 'titus', 'tilapia', 'catfish', 'panla', 'croaker', 'sardine', 'salmon'],
  bread: ['bread', 'toast', 'sourdough', 'sandwich'],
  sourdough: ['sourdough', 'toast', 'bread'],
  toast: ['toast', 'bread', 'sourdough'],
  roti: ['roti', 'chapati', 'paratha', 'flatbread'],
  avocado: ['avocado', 'guac'],
  potato: ['potato'],
  potatoes: ['potato'],
  oat: ['oat', 'porridge'],
  oats: ['oat', 'porridge'],
  lentil: ['lentil', 'dal', 'daal'],
  lentils: ['lentil', 'dal', 'daal'],
  spinach: ['spinach', 'ugu', 'efo', 'greens', 'vegetable'],
  ugu: ['ugu', 'pumpkin leaf', 'efo', 'vegetable', 'greens', 'spinach'],
  shakshuka: ['shakshuka', 'tomato egg', 'eggs'],
  cilbir: ['cilbir', 'turkish egg'],
  bhurji: ['bhurji', 'anda', 'masala egg'],
  taco: ['taco'],
  tacos: ['taco'],
  porridge: ['porridge', 'pottage', 'asaro'],
};

const SECONDARY_SIDE_TOKENS = new Set(['bread', 'toast', 'sourdough', 'roti']);

const INTRUDER_DISH_WORDS = [
  'pizza',
  'burger',
  'shawarma',
  'spaghetti',
  'pasta',
  'noodle',
  'indomie',
  'ramen',
  'cake',
  'cupcake',
  'cookie',
  'brownie',
  'ice cream',
  'smoothie',
  'oatmeal',
  'pancake',
  'waffle',
  'sushi',
  'biryani',
  'burrito',
  'dumpling',
];

interface FoodConceptGroup {
  token: string;
  synonyms: string[];
  isSecondarySide: boolean;
}

function extractDishConceptGroups(dish: string, ingredients?: string[]): FoodConceptGroup[] {
  const cleaned = cleanFoodPhrase(dish).toLowerCase();
  const tokens = cleaned
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !NON_IDENTITY_FOOD_WORDS.has(w));

  const groups: FoodConceptGroup[] = [];
  const seenPrimarySyn = new Set<string>();

  const addToken = (tok: string) => {
    const singular = tok.replace(/es$/, '').replace(/s$/, '');
    const syns =
      FOOD_CONCEPT_SYNONYMS[tok] ||
      FOOD_CONCEPT_SYNONYMS[singular] ||
      Array.from(new Set([tok, singular.length >= 3 ? singular : tok]));
    const canonical = syns[0];
    if (seenPrimarySyn.has(canonical)) return;
    seenPrimarySyn.add(canonical);
    groups.push({
      token: tok,
      synonyms: syns,
      isSecondarySide: SECONDARY_SIDE_TOKENS.has(tok) || SECONDARY_SIDE_TOKENS.has(singular),
    });
  };

  for (const t of tokens) addToken(t);

  if (groups.length === 0 && Array.isArray(ingredients)) {
    for (const ing of ingredients.slice(0, 2)) {
      const ingWords = cleanFoodPhrase(ing)
        .toLowerCase()
        .split(/\s+/)
        .filter((w) => w.length >= 3 && !NON_IDENTITY_FOOD_WORDS.has(w));
      if (ingWords[0]) addToken(ingWords[0]);
    }
  }

  groups.sort((a, b) => Number(a.isSecondarySide) - Number(b.isSecondarySide));
  return groups.slice(0, 4);
}

/**
 * Filters out wrong-food / non-food TikTok search noise by checking each video's
 * actual caption & hashtags (`v.title`) against the dish's core food concepts.
 */
export function filterAndRankByDishRelevance(
  rawList: RawTikTokApiVideo[],
  dish: string,
  ingredients?: string[]
): RankedBackendVideo[] {
  const validMedia = rawList.filter((v) => {
    if (v.is_ad) return false;
    if (Array.isArray(v.images) && v.images.length > 0) return false;
    const playUrl = String(v.play || v.wmplay || '');
    if (!playUrl || /\.mp3(\?|$)/i.test(playUrl)) return false;
    if (isTikTokUrlExpired(playUrl)) return false;
    if (typeof v.duration === 'number' && v.duration > 0 && v.duration < 4) return false;
    return true;
  });

  if (validMedia.length === 0) return [];

  const groups = extractDishConceptGroups(dish, ingredients);
  const dishContextLower = stripAccents(
    `${dish} ${(ingredients || []).join(' ')}`
  ).toLowerCase();

  const activeIntruders = INTRUDER_DISH_WORDS.filter((word) => {
    if (dishContextLower.includes(word)) return false;
    if (
      (word === 'spaghetti' || word === 'pasta') &&
      /\b(pasta|spaghetti|linguine|macaroni|penne)\b/.test(dishContextLower)
    ) {
      return false;
    }
    if (
      (word === 'noodle' || word === 'indomie' || word === 'ramen') &&
      /\b(noodle|noodles|indomie|ramen)\b/.test(dishContextLower)
    ) {
      return false;
    }
    return true;
  });

  interface ScoredCandidate {
    item: RankedBackendVideo;
    score: number;
    fullMatch: boolean;
    hasIntruder: boolean;
    authorKey: string;
  }

  const scored: ScoredCandidate[] = [];

  for (const v of validMedia) {
    const caption = stripAccents(String(v.title || '')).toLowerCase();

    let matchedCount = 0;
    let matchedPrimary = false;
    let matchedNonSide = false;

    groups.forEach((g, idx) => {
      const hit = g.synonyms.some((syn) => caption.includes(syn));
      if (hit) {
        matchedCount += 1;
        if (idx === 0) matchedPrimary = true;
        if (!g.isSecondarySide) matchedNonSide = true;
      }
    });

    if (groups.length > 0 && matchedCount === 0) {
      continue;
    }
    if (groups.length >= 2 && !matchedNonSide) {
      continue;
    }

    const hasIntruder = activeIntruders.some((intruder) => caption.includes(intruder));
    const fullMatch =
      groups.length > 0 && matchedCount >= Math.min(groups.length, 2) && matchedPrimary;

    let score = matchedCount * 120;
    if (matchedCount === groups.length) score += 90;
    if (matchedPrimary) score += 50;
    if (/\b(recipe|ingredient|cook|how to|kitchen|homemade|food|meal)\b/.test(caption)) {
      score += 25;
    }

    const dur = typeof v.duration === 'number' ? v.duration : 45;
    if (dur >= 12 && dur <= 80) score += 20;
    else if (dur > 140) score -= 40;

    if (hasIntruder) score -= 240;

    scored.push({
      item: {
        id: String(v.video_id || v.aweme_id || ''),
        videoUrl: String(v.play || v.wmplay || ''),
        coverUrl: String(v.cover || v.origin_cover || ''),
        title: String(v.title || '').slice(0, 140),
        duration: dur,
        author: { unique_id: v.author?.unique_id },
      },
      score,
      fullMatch,
      hasIntruder,
      authorKey: String(v.author?.unique_id || v.video_id || Math.random()),
    });
  }

  scored.sort((a, b) => b.score - a.score);

  const gold = scored.filter((s) => !s.hasIntruder && s.fullMatch);
  const silver = scored.filter((s) => !s.hasIntruder && !s.fullMatch && s.score > 0);

  let chosen: ScoredCandidate[];
  if (gold.length >= 3) {
    chosen = gold;
  } else if (gold.length + silver.length > 0) {
    chosen = [...gold, ...silver];
  } else {
    chosen = scored.slice(0, 6);
  }

  const out: RankedBackendVideo[] = [];
  const overflow: RankedBackendVideo[] = [];
  const seenAuthors = new Set<string>();
  for (const c of chosen) {
    if (!seenAuthors.has(c.authorKey)) {
      seenAuthors.add(c.authorKey);
      out.push(c.item);
    } else {
      overflow.push(c.item);
    }
  }
  return [...out, ...overflow].slice(0, 18);
}
