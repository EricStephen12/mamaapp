import { getCountryById } from './countries';
import {
  priceSingleIngredient,
  resolveCanonicalItemKey,
} from './marketPrices';
import type { PriceConfidence, UserItemPriceRecord } from './types';

export interface WebMarketMealInput {
  title: string;
  ingredients: [string, string][];
  estCostUsd?: number;
}

export interface WebMergedMarketItem {
  key: string;
  itemKey: string;
  name: string;
  combinedAmount: string;
  unit: string;
  unitQty: number;
  unitPriceLocal: number;
  mealCount: number;
  mealTitles: string[];
  isAtHomeStaple: boolean;
  aisle: 'Produce & Fresh' | 'Protein' | 'Grains & Pantry';
  estCostUsd: number;
  estCostLocal: number;
  priceConfidence: PriceConfidence;
}

const ALWAYS_AT_HOME = ['water', 'salt', 'sea salt', 'black pepper', 'cooking oil', 'vegetable oil', 'oil'];

function classifyAisle(nameLower: string): WebMergedMarketItem['aisle'] {
  if (
    /chicken|egg|fish|salmon|beef|turkey|shrimp|prawn|tuna|sardine|tofu|meat|suya|mackerel|catfish/.test(
      nameLower
    )
  ) {
    return 'Protein';
  }
  if (
    /tomato|onion|pepper|spinach|green|ugu|avocado|plantain|dodo|garlic|ginger|cucumber|cabbage|carrot|broccoli|lemon|lime|fruit|berry|banana|yam|potato/.test(
      nameLower
    )
  ) {
    return 'Produce & Fresh';
  }
  return 'Grains & Pantry';
}

function combineAmounts(amounts: string[]): string {
  const cleaned = amounts.map((a) => (a || '').trim()).filter(Boolean);
  if (cleaned.length === 0) return '1 portion';
  if (cleaned.length === 1) return cleaned[0];

  const parsed = cleaned.map((a) => {
    const m = a.match(/^(\d+(?:\.\d+)?)\s*(.*)$/);
    if (!m) return null;
    return { num: parseFloat(m[1]), unit: m[2].trim().toLowerCase().replace(/s$/, '') };
  });

  if (parsed.every((p) => p !== null)) {
    const firstUnit = parsed[0]!.unit;
    if (parsed.every((p) => p!.unit === firstUnit)) {
      const total = parsed.reduce((acc, p) => acc + p!.num, 0);
      const numStr = Number.isInteger(total) ? String(total) : total.toFixed(1);
      if (!firstUnit) return numStr;
      return `${numStr} ${
        total > 1 && !firstUnit.endsWith('g') && !firstUnit.endsWith('ml')
          ? `${firstUnit}s`
          : firstUnit
      }`;
    }
  }

  const unique = Array.from(new Set(cleaned));
  return unique.slice(0, 2).join(' + ') + (unique.length > 2 ? ` (+${unique.length - 2})` : '');
}

export function buildWebSmartMarketList(
  meals: WebMarketMealInput[],
  homeStaples: string[] = [],
  countryId: string = 'US',
  userPrices: UserItemPriceRecord[] = []
): WebMergedMarketItem[] {
  const country = getCountryById(countryId);
  const alwaysHomeSet = new Set(ALWAYS_AT_HOME);
  const ownedCanonicalKeys = new Set(
    homeStaples.map((s) => resolveCanonicalItemKey(s)).filter(Boolean)
  );

  const map = new Map<
    string,
    {
      itemKey: string;
      displayName: string;
      amounts: string[];
      unit: string;
      totalQty: number;
      unitPriceLocal: number;
      linePricesLocal: number[];
      confidence: PriceConfidence;
      mealTitles: Set<string>;
      isAtHome: boolean;
      aisle: WebMergedMarketItem['aisle'];
    }
  >();

  for (const meal of meals) {
    const validPairs = (meal.ingredients || []).filter((pair) => {
      const n = (pair?.[0] || '').trim();
      return n.length > 0 && n.toLowerCase() !== 'ingredients';
    });
    if (validPairs.length === 0) continue;

    const mealUsd = Math.max(0.9, Number(meal.estCostUsd) || 2.2);
    const fallbackShareUsd = mealUsd / validPairs.length;

    for (const pair of validPairs) {
      const rawName = (pair?.[0] || '').trim();
      const rawAmt = (pair?.[1] || '').trim();
      const lower = rawName.toLowerCase();
      const itemKey = resolveCanonicalItemKey(rawName);
      if (!itemKey) continue;

      const isAtHome =
        alwaysHomeSet.has(lower) || ownedCanonicalKeys.has(itemKey);

      const priced = priceSingleIngredient({
        rawName,
        rawAmount: rawAmt,
        countryId: country.id,
        userPrices,
        fallbackUsdShare: fallbackShareUsd,
      });

      const existing = map.get(itemKey);
      if (existing) {
        if (rawAmt) existing.amounts.push(rawAmt);
        existing.mealTitles.add(meal.title);
        existing.totalQty = Number((existing.totalQty + priced.qty).toFixed(2));
        if (!isAtHome) {
          existing.linePricesLocal.push(priced.linePriceLocal);
        }
        if (priced.confidence === 'saved') {
          existing.confidence = 'saved';
          existing.unit = priced.unit;
          existing.unitPriceLocal = priced.unitPriceLocal;
        }
      } else {
        const pretty = rawName.charAt(0).toUpperCase() + rawName.slice(1);
        map.set(itemKey, {
          itemKey,
          displayName: pretty,
          amounts: rawAmt ? [rawAmt] : [],
          unit: priced.unit,
          totalQty: priced.qty,
          unitPriceLocal: priced.unitPriceLocal,
          linePricesLocal: isAtHome ? [] : [priced.linePriceLocal],
          confidence: priced.confidence,
          mealTitles: new Set([meal.title]),
          isAtHome,
          aisle: classifyAisle(lower),
        });
      }
    }
  }

  const aisleOrder: Record<WebMergedMarketItem['aisle'], number> = {
    'Produce & Fresh': 0,
    Protein: 1,
    'Grains & Pantry': 2,
  };

  return Array.from(map.entries())
    .map(([key, val]) => {
      let estCostLocal = 0;
      if (!val.isAtHome) {
        if (val.confidence === 'saved') {
          // Exact user-confirmed unit price * combined quantity
          const raw = val.totalQty * val.unitPriceLocal;
          estCostLocal =
            country.usdRate >= 10 ? Math.round(raw) : Number(raw.toFixed(2));
        } else {
          // Sum of per-meal ingredient portions
          const rawSum = val.linePricesLocal.reduce((a, b) => a + b, 0);
          estCostLocal =
            country.usdRate >= 10 ? Math.round(rawSum) : Number(rawSum.toFixed(2));
        }
      }

      const estCostUsd = Number((estCostLocal / country.usdRate).toFixed(2));
      return {
        key,
        itemKey: val.itemKey,
        name: val.displayName,
        combinedAmount: combineAmounts(val.amounts),
        unit: val.unit,
        unitQty: Math.max(0.25, val.totalQty),
        unitPriceLocal: val.unitPriceLocal,
        mealCount: val.mealTitles.size,
        mealTitles: Array.from(val.mealTitles),
        isAtHomeStaple: val.isAtHome,
        aisle: val.aisle,
        estCostUsd,
        estCostLocal,
        priceConfidence: val.confidence,
      };
    })
    .sort((a, b) => {
      if (a.isAtHomeStaple !== b.isAtHomeStaple) return a.isAtHomeStaple ? 1 : -1;
      if (aisleOrder[a.aisle] !== aisleOrder[b.aisle]) {
        return aisleOrder[a.aisle] - aisleOrder[b.aisle];
      }
      return b.mealCount - a.mealCount;
    });
}

export function summarizeBudgetMarketList(
  items: WebMergedMarketItem[],
  budgetLocal: number
): {
  toBuyItems: WebMergedMarketItem[];
  totalEstimatedLocal: number;
  remainingLocal: number;
  isOverBudget: boolean;
  hasRoughConversions: boolean;
  hasUnconfirmedEstimates: boolean;
} {
  const toBuyItems = items.filter((i) => !i.isAtHomeStaple);
  const rawTotal = toBuyItems.reduce((sum, item) => sum + (item.estCostLocal || 0), 0);
  const totalEstimatedLocal = Number(rawTotal.toFixed(2));
  const remainingLocal = Number((budgetLocal - totalEstimatedLocal).toFixed(2));
  return {
    toBuyItems,
    totalEstimatedLocal,
    remainingLocal,
    isOverBudget: totalEstimatedLocal > budgetLocal,
    hasRoughConversions: toBuyItems.some((i) => i.priceConfidence === 'rough_conversion'),
    hasUnconfirmedEstimates: toBuyItems.some((i) => i.priceConfidence === 'estimate'),
  };
}

export function formatWebMarketListShareText(
  items: WebMergedMarketItem[],
  checkedKeys: string[],
  mealCount: number,
  currencySymbol?: string
): string {
  const checkedSet = new Set(checkedKeys);
  const toBuy = items.filter((i) => !i.isAtHomeStaple && !checkedSet.has(i.key));
  const atHome = items.filter((i) => i.isAtHomeStaple || checkedSet.has(i.key));

  const lines: string[] = [
    `Mama Dish Shopping List (${mealCount} ${mealCount === 1 ? 'meal' : 'meals'})`,
    '',
  ];
  if (toBuy.length > 0) {
    lines.push('To buy:');
    for (const item of toBuy) {
      const tag =
        item.priceConfidence === 'saved'
          ? 'saved'
          : item.priceConfidence === 'rough_conversion'
          ? 'rough conv.'
          : 'est.';
      const priceNote =
        currencySymbol && item.estCostLocal > 0
          ? ` — ${currencySymbol}${item.estCostLocal.toLocaleString()} (${tag})`
          : '';
      lines.push(`- ${item.name} (${item.combinedAmount})${priceNote}`);
    }
  }
  if (atHome.length > 0) {
    lines.push('');
    lines.push(`Already have: ${atHome.map((i) => i.name).join(', ')}`);
  }
  return lines.join('\n');
}
