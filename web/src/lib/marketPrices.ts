import priceCatalogJson from './data/countryMarketPrices.json';
import { getCountryById } from './countries';
import type { MealItem, PriceConfidence, UserItemPriceRecord } from './types';

export interface CatalogItemPriceDef {
  label: string;
  unit: string;
  unitPrice: number;
  defaultQty: number;
}

export interface CountryMarketCatalog {
  country: string;
  countryName: string;
  currencyCode: string;
  currencySymbol: string;
  updatedAt: string;
  items: Record<string, CatalogItemPriceDef>;
}

const COUNTRY_PRICE_TABLES: Record<string, CountryMarketCatalog> =
  (priceCatalogJson as { countries: Record<string, CountryMarketCatalog> }).countries || {};

const ALWAYS_AT_HOME_STAPLES = new Set([
  'water',
  'salt',
  'sea salt',
  'black pepper',
  'cooking oil',
  'vegetable oil',
  'oil',
]);

/**
 * Global (country-agnostic) canonical ingredient key matcher.
 * Maps everyday recipe phrasing across cuisines onto shared item keys in `countryMarketPrices.json`.
 */
const GLOBAL_ITEM_KEY_PATTERNS: [string, RegExp][] = [
  ['tomato_paste', /\btomato\s+paste\b/i],
  ['sweet_potato', /\bsweet\s+potato(?:es)?\b/i],
  ['soy_sauce', /\bsoy(?:\s+sauce)?\b/i],
  ['salmon', /\bsalmon\b/i],
  ['shrimp', /\b(?:prawns?|shrimps?)\b/i],
  ['sardine', /\bsardines?\b/i],
  ['chicken', /\bchicken\b/i],
  ['turkey', /\bturkey\b/i],
  ['beef', /\b(?:beef|steak|suya|carne\s+asada|goat|meat)\b/i],
  ['fish', /\b(?:fish|mackerel|titus|tilapia|catfish|tuna|cod)\b/i],
  ['tofu', /\b(?:tofu|wara)\b/i],
  ['egg', /\beggs?\b/i],
  ['plantain', /\b(?:plantains?|dodo)\b/i],
  ['egusi', /\begusi\b/i],
  ['garri', /\bgarri\b/i],
  ['yam', /\byams?\b/i],
  ['potato', /\bpotato(?:es)?\b/i],
  ['rice', /\b(?:rice|waakye)\b/i],
  ['pasta', /\b(?:pasta|spaghetti|linguine|penne|macaroni)\b/i],
  ['noodles', /\b(?:noodles?|indomie|ramen)\b/i],
  ['beans', /\b(?:beans?|chickpeas?|lentils?|ewa|peas)\b/i],
  ['bread', /\b(?:bread|sourdough|toast|roti|tortillas?|chapati|wraps?)\b/i],
  ['oats', /\boats?\b/i],
  ['avocado', /\b(?:avocados?|guacamole)\b/i],
  ['greens', /\b(?:ugu|pumpkin\s+leaves|spinach|greens|sukuma|kale|rocket|parsley|coriander|cilantro|herbs?)\b/i],
  ['tomato', /\b(?:tomato(?:es)?|pico\s+de\s+gallo|pepper\s+base)\b/i],
  ['pepper', /\b(?:ata\s+rodo|scotch\s+bonnet|bell\s+peppers?|peppers?|chill?i)\b/i],
  ['onion', /\b(?:onions?|scallions?|spring\s+onions?|shallots?)\b/i],
  ['cucumber', /\bcucumbers?\b/i],
  ['carrot', /\bcarrots?\b/i],
  ['cabbage', /\b(?:cabbage|slaw)\b/i],
  ['yogurt', /\b(?:yogurt|yoghurt|raita)\b/i],
  ['cheese', /\b(?:cheese|cheddar|parmesan|feta|mozzarella)\b/i],
  ['butter', /\bbutter\b/i],
  ['milk', /\bmilk\b/i],
  ['honey', /\bhoney\b/i],
  ['lemon', /\b(?:lemons?|limes?)\b/i],
  ['garlic', /\bgarlic\b/i],
  ['ginger', /\bginger\b/i],
];

export function normalizeFallbackItemKey(rawName: string): string {
  return (
    rawName
      .toLowerCase()
      .replace(
        /\b(fresh|ripe|large|medium|small|chopped|diced|sliced|minced|boneless|skinless|lean|organic|raw|whole|warm|cooked|steamed|seasoned)\b/g,
        ''
      )
      .replace(/[^a-z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .replace(/es$/, '')
      .replace(/s$/, '') || 'item'
  );
}

export function resolveCanonicalItemKey(rawName: string): string {
  const clean = (rawName || '').trim();
  for (const [key, regex] of GLOBAL_ITEM_KEY_PATTERNS) {
    if (regex.test(clean)) return key;
  }
  return normalizeFallbackItemKey(clean);
}

export function hasLocalCountryPriceCatalog(countryId: string): boolean {
  const code = (countryId || '').trim().toUpperCase();
  return Boolean(COUNTRY_PRICE_TABLES[code]);
}

export function getCountryPriceCatalog(countryId: string): CountryMarketCatalog | null {
  const code = (countryId || '').trim().toUpperCase();
  return COUNTRY_PRICE_TABLES[code] || null;
}

function parseLeadingFractionOrNumber(text: string): { value: number; rest: string } | null {
  const trimmed = text.trim();
  const mixed = trimmed.match(/^(\d+)\s+(\d+)\/(\d+)\b(.*)$/);
  if (mixed) {
    const whole = Number(mixed[1]);
    const num = Number(mixed[2]);
    const den = Number(mixed[3]) || 1;
    return { value: whole + num / den, rest: mixed[4].trim() };
  }
  const frac = trimmed.match(/^(\d+)\/(\d+)\b(.*)$/);
  if (frac) {
    const num = Number(frac[1]);
    const den = Number(frac[2]) || 1;
    return { value: num / den, rest: frac[3].trim() };
  }
  const dec = trimmed.match(/^(\d+(?:\.\d+)?)\s*(.*)$/);
  if (dec) {
    return { value: Number(dec[1]), rest: dec[2].trim() };
  }
  if (/^half\b/i.test(trimmed)) {
    return { value: 0.5, rest: trimmed.replace(/^half\b/i, '').trim() };
  }
  return null;
}

export interface ParsedUnitQuantity {
  unit: string;
  qty: number;
}

/**
 * Normalizes recipe quantity text (e.g. "200g", "3 large", "1.25 cups", "1/2", "1 tin")
 * into a clean `(unit, qty)` pair aligned with canonical market units.
 */
export function parseIngredientUnitAndQty(
  rawAmount: string,
  preferredUnit: string = 'portion',
  defaultQty: number = 1
): ParsedUnitQuantity {
  const clean = (rawAmount || '').trim();
  if (!clean) return { unit: preferredUnit, qty: defaultQty };

  const parsed = parseLeadingFractionOrNumber(clean);
  if (!parsed || !Number.isFinite(parsed.value) || parsed.value <= 0) {
    return { unit: preferredUnit, qty: defaultQty };
  }

  const n = parsed.value;
  const uRaw = parsed.rest.toLowerCase();

  if (/^(?:kg|kilograms?)\b/.test(uRaw)) {
    return { unit: '100g', qty: Number((n * 10).toFixed(2)) };
  }
  if (/^(?:g|grams?)\b/.test(uRaw)) {
    return { unit: '100g', qty: Number(Math.max(0.25, n / 100).toFixed(2)) };
  }
  if (/^(?:lbs?|pounds?)\b/.test(uRaw)) {
    return { unit: '100g', qty: Number((n * 4.54).toFixed(2)) };
  }
  if (/^(?:oz|ounces?)\b/.test(uRaw)) {
    return { unit: '100g', qty: Number(Math.max(0.25, (n * 28.35) / 100).toFixed(2)) };
  }
  if (/^(?:cups?)\b/.test(uRaw)) {
    return { unit: 'cup', qty: Number(n.toFixed(2)) };
  }
  if (/^(?:tbsp|tablespoons?)\b/.test(uRaw)) {
    return { unit: 'tbsp', qty: Number(n.toFixed(2)) };
  }
  if (/^(?:tsp|teaspoons?)\b/.test(uRaw)) {
    return { unit: 'tbsp', qty: Number(Math.max(0.25, n / 3).toFixed(2)) };
  }
  if (/^(?:tins?|cans?)\b/.test(uRaw)) {
    return { unit: 'tin', qty: Number(n.toFixed(2)) };
  }
  if (/^(?:packs?|packets?|bundles?)\b/.test(uRaw)) {
    return { unit: 'pack', qty: Number(n.toFixed(2)) };
  }
  if (/^(?:bunche?s?)\b/.test(uRaw)) {
    return { unit: 'bunch', qty: Number(n.toFixed(2)) };
  }
  if (/^(?:handfuls?)\b/.test(uRaw)) {
    return { unit: 'bunch', qty: Number((n * 0.5).toFixed(2)) };
  }
  if (/^(?:slices?)\b/.test(uRaw)) {
    return { unit: 'slice', qty: Number(n.toFixed(2)) };
  }
  if (/^(?:dozens?)\b/.test(uRaw)) {
    return { unit: 'piece', qty: Number((n * 12).toFixed(2)) };
  }
  if (!uRaw || /^(?:large|medium|small|whole|pcs|pieces?|fingers?|cloves?|fillets?|breasts?)\b/.test(uRaw)) {
    if (preferredUnit === 'slice') {
      return { unit: 'slice', qty: Number(n.toFixed(2)) };
    }
    return { unit: 'piece', qty: Number(n.toFixed(2)) };
  }

  return { unit: preferredUnit, qty: Number(n.toFixed(2)) };
}

/**
 * Converts quantity when a recipe expresses an ingredient in a different unit than the saved/catalog unit
 * (e.g. recipe says "1 fillet" [piece] while catalog/saved price is per "100g").
 */
function convertQtyBetweenUnits(
  fromUnit: string,
  fromQty: number,
  targetUnit: string,
  catalogDefaultQty = 1.5
): number {
  if (fromUnit === targetUnit) return fromQty;
  if (fromUnit === 'tbsp' && targetUnit === 'cup') return Math.max(0.1, fromQty / 16);
  if (fromUnit === 'cup' && targetUnit === 'tbsp') return fromQty * 16;
  if (fromUnit === 'tin' && targetUnit === 'cup') return fromQty * 1.5;
  if (fromUnit === 'cup' && targetUnit === 'tin') return Math.max(0.5, fromQty / 1.5);
  if (fromUnit === 'piece' && targetUnit === '100g') return fromQty * catalogDefaultQty;
  if (fromUnit === '100g' && targetUnit === 'piece') {
    return Math.max(0.5, fromQty / Math.max(0.5, catalogDefaultQty));
  }
  if (fromUnit === 'piece' && targetUnit === 'cup') return fromQty * 0.5;
  if (fromUnit === 'cup' && targetUnit === 'piece') return fromQty * 2;
  return fromQty;
}

export function roundCleanLocalCurrency(amount: number, countryId: string): number {
  if (!Number.isFinite(amount) || amount <= 0) return 0;
  const country = getCountryById(countryId);
  if (country.usdRate >= 500) {
    return Math.max(50, Math.round(amount / 50) * 50);
  }
  if (country.usdRate >= 20) {
    return Math.max(5, Math.round(amount / 5) * 5);
  }
  if (country.usdRate >= 5) {
    return Math.max(1, Math.round(amount));
  }
  return Number(amount.toFixed(2));
}

export function findSavedUserPrice(
  userPrices: UserItemPriceRecord[] | undefined,
  itemKey: string,
  preferredUnit: string,
  countryId: string,
  currencyCode: string
): UserItemPriceRecord | null {
  if (!userPrices || userPrices.length === 0) return null;
  const cUpper = countryId.toUpperCase();
  const curUpper = currencyCode.toUpperCase();
  const keyLower = itemKey.toLowerCase();

  const exactUnit = userPrices.find(
    (p) =>
      p.itemKey.toLowerCase() === keyLower &&
      p.unit.toLowerCase() === preferredUnit.toLowerCase() &&
      p.country.toUpperCase() === cUpper &&
      p.currencyCode.toUpperCase() === curUpper
  );
  if (exactUnit) return exactUnit;

  return (
    userPrices.find(
      (p) =>
        p.itemKey.toLowerCase() === keyLower &&
        p.country.toUpperCase() === cUpper &&
        p.currencyCode.toUpperCase() === curUpper
    ) || null
  );
}

export interface PricedIngredientLine {
  itemKey: string;
  unit: string;
  qty: number;
  unitPriceLocal: number;
  linePriceLocal: number;
  confidence: PriceConfidence;
}

export function priceSingleIngredient(opts: {
  rawName: string;
  rawAmount: string;
  countryId: string;
  userPrices?: UserItemPriceRecord[];
  fallbackUsdShare?: number;
}): PricedIngredientLine {
  const country = getCountryById(opts.countryId);
  const itemKey = resolveCanonicalItemKey(opts.rawName);
  const catalog = getCountryPriceCatalog(country.id);
  const catalogEntry = catalog?.items?.[itemKey] || null;

  const preferredUnit = catalogEntry?.unit || 'portion';
  const defaultQty = catalogEntry?.defaultQty || 1;
  const parsed = parseIngredientUnitAndQty(opts.rawAmount, preferredUnit, defaultQty);

  // 1. User-confirmed saved price for this item + country + currency wins first
  const saved = findSavedUserPrice(
    opts.userPrices,
    itemKey,
    parsed.unit,
    country.id,
    country.currencyCode
  );
  if (saved && saved.unitPrice > 0) {
    const convertedQty = Number(
      convertQtyBetweenUnits(parsed.unit, parsed.qty, saved.unit, defaultQty).toFixed(2)
    );
    const rawLine = convertedQty * saved.unitPrice;
    const linePriceLocal =
      country.usdRate >= 10 ? Math.round(rawLine) : Number(rawLine.toFixed(2));
    return {
      itemKey,
      unit: saved.unit,
      qty: Math.max(0.25, convertedQty),
      unitPriceLocal: saved.unitPrice,
      linePriceLocal: Math.max(0, linePriceLocal),
      confidence: 'saved',
    };
  }

  // 2. Country baseline catalog price (e.g. NG or US) -> labeled "estimate"
  if (catalogEntry && catalog?.currencyCode === country.currencyCode) {
    const convertedQty = Number(
      convertQtyBetweenUnits(parsed.unit, parsed.qty, catalogEntry.unit, defaultQty).toFixed(2)
    );
    const linePriceLocal = roundCleanLocalCurrency(
      convertedQty * catalogEntry.unitPrice,
      country.id
    );
    return {
      itemKey,
      unit: catalogEntry.unit,
      qty: Math.max(0.25, convertedQty),
      unitPriceLocal: catalogEntry.unitPrice,
      linePriceLocal,
      confidence: 'estimate',
    };
  }

  // 3. Fallback when country or rare item has no local catalog entry -> labeled "rough_conversion"
  const usdGuess = Math.max(0.25, opts.fallbackUsdShare ?? 0.65);
  const linePriceLocal = roundCleanLocalCurrency(usdGuess * country.usdRate, country.id);
  const safeQty = Math.max(0.25, parsed.qty);
  const unitPriceLocal =
    country.usdRate >= 10
      ? Math.max(1, Math.round(linePriceLocal / safeQty))
      : Number((linePriceLocal / safeQty).toFixed(2));

  return {
    itemKey,
    unit: parsed.unit,
    qty: safeQty,
    unitPriceLocal,
    linePriceLocal,
    confidence: 'rough_conversion',
  };
}

/**
 * Computes a meal's local cost and price provenance from its ingredients,
 * respecting user-saved item prices, country baseline catalogs (NG / US),
 * and fallback rough conversion for other countries.
 */
export function priceMealIngredients(
  meal: Pick<MealItem, 'ingredients' | 'estCostUsd'>,
  countryId: string,
  userPrices?: UserItemPriceRecord[],
  homeOwnedNames: string[] = []
): {
  totalLocal: number;
  estCostUsdEquivalent: number;
  confidence: PriceConfidence;
} {
  const country = getCountryById(countryId);
  const ownedKeys = new Set(
    homeOwnedNames.map((n) => resolveCanonicalItemKey(n)).filter(Boolean)
  );

  const validIngs = (meal.ingredients || []).filter(([rawName]) => {
    const clean = (rawName || '').trim().toLowerCase();
    return clean.length > 0 && clean !== 'ingredients' && !ALWAYS_AT_HOME_STAPLES.has(clean);
  });

  if (validIngs.length === 0) {
    const fallbackLocal = roundCleanLocalCurrency(
      Math.max(0.9, meal.estCostUsd || 2.0) * country.usdRate,
      country.id
    );
    return {
      totalLocal: fallbackLocal,
      estCostUsdEquivalent: Number((fallbackLocal / country.usdRate).toFixed(2)),
      confidence: hasLocalCountryPriceCatalog(country.id) ? 'estimate' : 'rough_conversion',
    };
  }

  const perIngFallbackUsd = Math.max(0.9, meal.estCostUsd || 2.2) / validIngs.length;
  let totalLocal = 0;
  let sawRough = false;
  let sawEstimate = false;
  let sawSaved = false;

  for (const [rawName, rawAmt] of validIngs) {
    const key = resolveCanonicalItemKey(rawName);
    if (ownedKeys.has(key)) continue;

    const priced = priceSingleIngredient({
      rawName,
      rawAmount: rawAmt,
      countryId: country.id,
      userPrices,
      fallbackUsdShare: perIngFallbackUsd,
    });
    totalLocal += priced.linePriceLocal;
    if (priced.confidence === 'rough_conversion') sawRough = true;
    else if (priced.confidence === 'estimate') sawEstimate = true;
    else if (priced.confidence === 'saved') sawSaved = true;
  }

  const roundedTotal =
    totalLocal > 0
      ? country.usdRate >= 10
        ? Math.round(totalLocal)
        : Number(totalLocal.toFixed(2))
      : 0;

  const confidence: PriceConfidence = sawRough
    ? 'rough_conversion'
    : sawEstimate
    ? 'estimate'
    : sawSaved
    ? 'saved'
    : hasLocalCountryPriceCatalog(country.id)
    ? 'estimate'
    : 'rough_conversion';

  return {
    totalLocal: roundedTotal,
    estCostUsdEquivalent: Number((roundedTotal / country.usdRate).toFixed(2)),
    confidence,
  };
}

export function formatPriceConfidenceLabel(confidence: PriceConfidence): string {
  if (confidence === 'saved') return 'saved price';
  if (confidence === 'rough_conversion') return 'rough conversion';
  return 'estimate';
}
