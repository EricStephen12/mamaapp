import { getCountryPriceCatalog, resolveCanonicalItemKey } from './marketPrices';
import type { MealItem, PantryItemRecord } from './types';

const SKIP_PANTRY_DEDUCTION = new Set([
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

export interface PantryDeductionChange {
  itemKey: string;
  name: string;
  beforeQty: string;
  afterQty: string;
  usedUp: boolean;
  category?: string;
  spoilDays?: number | null;
}

export interface PantryDeductionResult {
  nextPantry: PantryItemRecord[];
  deductions: PantryDeductionChange[];
  summaryNote: string;
}

type CanonicalQtyUnit =
  | 'g'
  | 'cup'
  | 'tbsp'
  | 'piece'
  | 'slice'
  | 'pack'
  | 'tin'
  | 'bunch'
  | 'portion';

interface ParsedQty {
  amount: number;
  canonicalUnit: CanonicalQtyUnit;
  displayUnit: string;
  hadExplicitNumber: boolean;
}

function parseLeadingNumber(raw: string): { value: number; rest: string } | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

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

  if (/^(?:half|a\s+half)\b/i.test(trimmed)) {
    return {
      value: 0.5,
      rest: trimmed.replace(/^(?:half|a\s+half)(?:\s+a|\s+an)?\b/i, '').trim(),
    };
  }
  if (/^(?:quarter|a\s+quarter)\b/i.test(trimmed)) {
    return {
      value: 0.25,
      rest: trimmed.replace(/^(?:quarter|a\s+quarter)(?:\s+of\s+a)?\b/i, '').trim(),
    };
  }
  if (/^(?:one|a|an)\b/i.test(trimmed)) {
    return { value: 1, rest: trimmed.replace(/^(?:one|a|an)\b/i, '').trim() };
  }
  if (/^two\b/i.test(trimmed)) {
    return { value: 2, rest: trimmed.replace(/^two\b/i, '').trim() };
  }
  if (/^three\b/i.test(trimmed)) {
    return { value: 3, rest: trimmed.replace(/^three\b/i, '').trim() };
  }

  return null;
}

function classifyUnit(unitRaw: string): {
  canonicalUnit: CanonicalQtyUnit;
  multiplier: number;
  displayUnit: string;
} {
  const u = unitRaw.trim().toLowerCase();
  if (!u) {
    return { canonicalUnit: 'piece', multiplier: 1, displayUnit: '' };
  }
  if (/^(?:kg|kilograms?|kilos?)\b/.test(u)) {
    return { canonicalUnit: 'g', multiplier: 1000, displayUnit: 'kg' };
  }
  if (/^(?:g|grams?|grammes?)\b/.test(u)) {
    return { canonicalUnit: 'g', multiplier: 1, displayUnit: 'g' };
  }
  if (/^(?:lbs?|pounds?)\b/.test(u)) {
    return { canonicalUnit: 'g', multiplier: 453.6, displayUnit: 'lb' };
  }
  if (/^(?:oz|ounces?)\b/.test(u)) {
    return { canonicalUnit: 'g', multiplier: 28.35, displayUnit: 'oz' };
  }
  if (/^(?:cups?|derica|mudu)\b/.test(u)) {
    return { canonicalUnit: 'cup', multiplier: 1, displayUnit: 'cup' };
  }
  if (/^(?:tbsp|tablespoons?)\b/.test(u)) {
    return { canonicalUnit: 'tbsp', multiplier: 1, displayUnit: 'tbsp' };
  }
  if (/^(?:tsp|teaspoons?)\b/.test(u)) {
    return { canonicalUnit: 'tbsp', multiplier: 1 / 3, displayUnit: 'tbsp' };
  }
  if (/^(?:slices?)\b/.test(u)) {
    return { canonicalUnit: 'slice', multiplier: 1, displayUnit: 'slice' };
  }
  if (/^(?:packs?|packets?|sachets?|bags?)\b/.test(u)) {
    return { canonicalUnit: 'pack', multiplier: 1, displayUnit: 'pack' };
  }
  if (/^(?:tins?|cans?|jars?)\b/.test(u)) {
    return { canonicalUnit: 'tin', multiplier: 1, displayUnit: 'tin' };
  }
  if (/^(?:bunche?s?|bundles?)\b/.test(u)) {
    return { canonicalUnit: 'bunch', multiplier: 1, displayUnit: 'bunch' };
  }
  if (/^(?:handfuls?)\b/.test(u)) {
    return { canonicalUnit: 'bunch', multiplier: 0.5, displayUnit: 'bunch' };
  }
  if (/^(?:dozens?|crates?)\b/.test(u)) {
    const mult = /^crates?/.test(u) ? 30 : 12;
    return { canonicalUnit: 'piece', multiplier: mult, displayUnit: 'piece' };
  }
  if (/^(?:portions?|servings?|bowls?)\b/.test(u)) {
    return { canonicalUnit: 'portion', multiplier: 1, displayUnit: 'portion' };
  }
  if (
    /^(?:pcs?|pieces?|large|medium|small|whole|fingers?|cloves?|bulbs?|heads?|fillets?|breasts?|thighs?|drumsticks?|eggs?)\b/.test(
      u
    )
  ) {
    const word = u.split(/\s+/)[0].replace(/s$/, '');
    const cleanWord =
      word === 'pc' || word === 'egg' ? 'piece' : word;
    return { canonicalUnit: 'piece', multiplier: 1, displayUnit: cleanWord };
  }
  return { canonicalUnit: 'portion', multiplier: 1, displayUnit: 'portion' };
}

function parseQuantityText(raw: string | null | undefined): ParsedQty {
  const clean = (raw || '').trim();
  if (!clean) {
    return {
      amount: 1,
      canonicalUnit: 'portion',
      displayUnit: 'portion',
      hadExplicitNumber: false,
    };
  }

  const lead = parseLeadingNumber(clean);
  if (!lead || !Number.isFinite(lead.value) || lead.value <= 0) {
    return {
      amount: 1,
      canonicalUnit: 'portion',
      displayUnit: clean.length <= 18 ? clean : 'portion',
      hadExplicitNumber: false,
    };
  }

  const unitInfo = classifyUnit(lead.rest);
  return {
    amount: Number((lead.value * unitInfo.multiplier).toFixed(3)),
    canonicalUnit: unitInfo.canonicalUnit,
    displayUnit: unitInfo.displayUnit,
    hadExplicitNumber: true,
  };
}

function defaultPieceWeightGrams(itemKey: string): number {
  const usCatalog = getCountryPriceCatalog('US');
  const entry = usCatalog?.items?.[itemKey];
  if (entry && entry.unit === '100g' && entry.defaultQty > 0) {
    return entry.defaultQty * 100;
  }
  return 120;
}

/**
 * Converts how much of an ingredient a recipe used into the pantry item's own unit.
 */
function convertUsedToPantryUnit(
  used: ParsedQty,
  pantryParsed: ParsedQty,
  itemKey: string
): number {
  if (!pantryParsed.hadExplicitNumber || pantryParsed.canonicalUnit === 'portion') {
    // If pantry only recorded "1 portion" / "some", a single home meal consumes 1 portion
    return 1;
  }

  const from = used.canonicalUnit;
  const to = pantryParsed.canonicalUnit;

  if (from === to) {
    return used.amount;
  }

  // Volume conversions (cup <-> tbsp)
  if (from === 'tbsp' && to === 'cup') return used.amount / 16;
  if (from === 'cup' && to === 'tbsp') return used.amount * 16;

  // Weight <-> piece conversions (e.g. pantry "500g" chicken, recipe "1 breast" or vice versa)
  const pieceGrams = defaultPieceWeightGrams(itemKey);
  if (from === 'piece' && to === 'g') return used.amount * pieceGrams;
  if (from === 'g' && to === 'piece') return used.amount / pieceGrams;

  // Weight <-> cup conversions (dry rice/beans/oats/chopped veg ~ 160g per cup)
  if (from === 'cup' && to === 'g') return used.amount * 160;
  if (from === 'g' && to === 'cup') return used.amount / 160;
  if (from === 'tbsp' && to === 'g') return used.amount * 15;
  if (from === 'g' && to === 'tbsp') return used.amount / 15;

  // Piece <-> cup conversions (e.g. pantry "5 tomatoes", recipe "1 cup chopped tomatoes" ~ 1.5 pcs)
  if (from === 'cup' && to === 'piece') {
    const pcsPerCup = itemKey === 'onion' || itemKey === 'avocado' ? 1 : 1.5;
    return used.amount * pcsPerCup;
  }
  if (from === 'piece' && to === 'cup') return used.amount * 0.5;
  if (from === 'tbsp' && to === 'piece') return Math.min(1, used.amount * 0.25);

  // Portion fallback against numeric pantry
  if (from === 'portion') {
    if (to === 'g') return pieceGrams;
    return 1;
  }

  return Math.min(pantryParsed.amount, Math.max(0.5, used.amount));
}

function formatNumberClean(val: number): string {
  const rounded = Math.round(val * 4) / 4; // snap to clean quarters (0.25, 0.5, 0.75, 1)
  if (Math.abs(rounded - Math.round(rounded)) < 0.04) {
    return String(Math.round(rounded));
  }
  return String(Number(rounded.toFixed(2)));
}

function pluralizeUnit(unit: string, val: number): string {
  if (!unit) return '';
  if (unit === 'g' || unit === 'kg' || unit === 'lb' || unit === 'oz' || unit === 'tbsp') {
    return unit;
  }
  const isSingular = Math.abs(val - 1) < 0.04 || (val > 0 && val < 1);
  if (isSingular) return unit;
  if (unit === 'bunch') return 'bunches';
  if (unit.endsWith('s')) return unit;
  return `${unit}s`;
}

function formatRemainingQty(remainingCanonical: number, pantryParsed: ParsedQty): string {
  if (pantryParsed.canonicalUnit === 'g') {
    if (pantryParsed.displayUnit === 'kg' && remainingCanonical >= 1000) {
      const kg = Number((remainingCanonical / 1000).toFixed(2));
      return `${kg} kg`;
    }
    const grams = Math.max(10, Math.round(remainingCanonical / 10) * 10);
    return `${grams}g`;
  }

  const numStr = formatNumberClean(remainingCanonical);
  const baseUnit =
    pantryParsed.displayUnit ||
    (pantryParsed.canonicalUnit === 'piece' ? '' : pantryParsed.canonicalUnit);
  if (!baseUnit) {
    return numStr;
  }
  if (baseUnit === 'large' || baseUnit === 'medium' || baseUnit === 'small' || baseUnit === 'whole') {
    return `${numStr} ${baseUnit}`;
  }
  return `${numStr} ${pluralizeUnit(baseUnit, Number(numStr))}`;
}

function expandIngredientSegments(rawName: string, rawAmt: string): Array<{ key: string; amt: string }> {
  const clean = (rawName || '').trim();
  if (!clean || SKIP_PANTRY_DEDUCTION.has(clean.toLowerCase())) return [];

  const parts = clean
    .split(/\s*(?:&|\+|\/|,|\band\b)\s*/i)
    .map((p) => p.trim())
    .filter((p) => p.length >= 2 && !SKIP_PANTRY_DEDUCTION.has(p.toLowerCase()));

  if (parts.length <= 1) {
    const key = resolveCanonicalItemKey(clean);
    return key ? [{ key, amt: rawAmt }] : [];
  }

  const seen = new Set<string>();
  const out: Array<{ key: string; amt: string }> = [];
  for (const part of parts) {
    const key = resolveCanonicalItemKey(part);
    if (key && !seen.has(key)) {
      seen.add(key);
      out.push({ key, amt: rawAmt });
    }
  }
  return out;
}

/**
 * Subtracts a cooked meal's ingredients from the user's current pantry.
 * Pure & deterministic: returns `nextPantry`, detailed `deductions`, and a short human `summaryNote`.
 */
export function deductMealFromPantry(
  pantryItems: PantryItemRecord[],
  meal: Pick<MealItem, 'title' | 'ingredients'>,
  servings = 1
): PantryDeductionResult {
  if (!Array.isArray(pantryItems) || pantryItems.length === 0) {
    return {
      nextPantry: [],
      deductions: [],
      summaryNote: '',
    };
  }

  const usageByKey = new Map<string, ParsedQty[]>();
  for (const pair of meal.ingredients || []) {
    const rawName = (pair?.[0] || '').trim();
    const rawAmt = (pair?.[1] || '').trim();
    if (!rawName || rawName.toLowerCase() === 'ingredients') continue;

    const segments = expandIngredientSegments(rawName, rawAmt);
    for (const seg of segments) {
      const parsed = parseQuantityText(seg.amt);
      const scaled: ParsedQty = {
        ...parsed,
        amount: parsed.amount * Math.max(1, servings),
      };
      const list = usageByKey.get(seg.key) || [];
      list.push(scaled);
      usageByKey.set(seg.key, list);
    }
  }

  if (usageByKey.size === 0) {
    return {
      nextPantry: [...pantryItems],
      deductions: [],
      summaryNote: '',
    };
  }

  const nextPantry: PantryItemRecord[] = [];
  const deductions: PantryDeductionChange[] = [];
  const consumedKeys = new Set<string>();
  const nowIso = new Date().toISOString();

  for (const item of pantryItems) {
    const itemKey = resolveCanonicalItemKey(item.name);
    const usages = itemKey ? usageByKey.get(itemKey) : undefined;

    if (!itemKey || !usages || usages.length === 0 || consumedKeys.has(itemKey)) {
      nextPantry.push(item);
      continue;
    }

    consumedKeys.add(itemKey);
    const beforeLabel = (item.quantity || '1 portion').trim();
    const pantryParsed = parseQuantityText(beforeLabel);

    let totalDeduct = 0;
    for (const u of usages) {
      totalDeduct += convertUsedToPantryUnit(u, pantryParsed, itemKey);
    }

    const remaining = pantryParsed.amount - totalDeduct;
    // Consider item used up if <= 5% of a unit (or <= 15g for weight items)
    const zeroThreshold = pantryParsed.canonicalUnit === 'g' ? 15 : 0.12;

    if (remaining <= zeroThreshold) {
      deductions.push({
        itemKey,
        name: item.name,
        beforeQty: beforeLabel,
        afterQty: '0 (used up)',
        usedUp: true,
        category: item.category,
        spoilDays: item.spoilDays ?? null,
      });
    } else {
      const afterLabel = formatRemainingQty(remaining, pantryParsed);
      nextPantry.push({
        ...item,
        quantity: afterLabel,
        updatedAt: nowIso,
      });
      deductions.push({
        itemKey,
        name: item.name,
        beforeQty: beforeLabel,
        afterQty: afterLabel,
        usedUp: false,
        category: item.category,
        spoilDays: item.spoilDays ?? null,
      });
    }
  }

  let summaryNote = '';
  if (deductions.length === 1) {
    const d = deductions[0];
    summaryNote = d.usedUp
      ? `${d.name} used up`
      : `${d.name} → ${d.afterQty}`;
  } else if (deductions.length > 1) {
    summaryNote = `Pantry updated (${deductions.length} items)`;
  }

  return {
    nextPantry,
    deductions,
    summaryNote,
  };
}
