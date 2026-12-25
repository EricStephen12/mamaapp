export interface WebMarketMealInput {
  title: string;
  ingredients: [string, string][];
}

export interface WebMergedMarketItem {
  key: string;
  name: string;
  combinedAmount: string;
  mealCount: number;
  mealTitles: string[];
  isAtHomeStaple: boolean;
  aisle: 'Produce & Fresh' | 'Protein' | 'Grains & Pantry';
}

const ALWAYS_AT_HOME = ['water', 'salt', 'black pepper', 'cooking oil', 'vegetable oil', 'oil'];

function normalizeIngKey(rawName: string): string {
  return rawName
    .toLowerCase()
    .replace(
      /\b(fresh|ripe|large|medium|small|chopped|diced|sliced|minced|boneless|skinless|lean|organic|raw|whole)\b/g,
      ''
    )
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/es$/, '')
    .replace(/s$/, '');
}

function classifyAisle(nameLower: string): WebMergedMarketItem['aisle'] {
  if (
    /chicken|egg|fish|salmon|beef|turkey|shrimp|prawn|tuna|sardine|tofu|meat|suya|mackerel|catfish/.test(
      nameLower
    )
  ) {
    return 'Protein';
  }
  if (
    /tomato|onion|pepper|spinach|green|ugu|avocado|plantain|garlic|ginger|cucumber|cabbage|carrot|broccoli|lemon|lime|fruit|berry|banana|yam|potato/.test(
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
  homeStaples: string[] = []
): WebMergedMarketItem[] {
  const stapleKeys = new Set(
    [...ALWAYS_AT_HOME, ...homeStaples].map((s) => normalizeIngKey(s)).filter(Boolean)
  );

  const map = new Map<
    string,
    {
      displayName: string;
      amounts: string[];
      mealTitles: Set<string>;
      isAtHome: boolean;
      aisle: WebMergedMarketItem['aisle'];
    }
  >();

  for (const meal of meals) {
    for (const pair of meal.ingredients || []) {
      const rawName = (pair?.[0] || '').trim();
      const rawAmt = (pair?.[1] || '').trim();
      if (!rawName || rawName.toLowerCase() === 'ingredients') continue;
      const key = normalizeIngKey(rawName);
      if (!key) continue;

      const isAtHome =
        stapleKeys.has(key) ||
        Array.from(stapleKeys).some(
          (sk) => sk.length >= 3 && (key.includes(sk) || sk.includes(key))
        );

      const existing = map.get(key);
      if (existing) {
        if (rawAmt) existing.amounts.push(rawAmt);
        existing.mealTitles.add(meal.title);
      } else {
        const pretty = rawName.charAt(0).toUpperCase() + rawName.slice(1);
        map.set(key, {
          displayName: pretty,
          amounts: rawAmt ? [rawAmt] : [],
          mealTitles: new Set([meal.title]),
          isAtHome,
          aisle: classifyAisle(rawName.toLowerCase()),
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
    .map(([key, val]) => ({
      key,
      name: val.displayName,
      combinedAmount: combineAmounts(val.amounts),
      mealCount: val.mealTitles.size,
      mealTitles: Array.from(val.mealTitles),
      isAtHomeStaple: val.isAtHome,
      aisle: val.aisle,
    }))
    .sort((a, b) => {
      if (a.isAtHomeStaple !== b.isAtHomeStaple) return a.isAtHomeStaple ? 1 : -1;
      if (aisleOrder[a.aisle] !== aisleOrder[b.aisle]) {
        return aisleOrder[a.aisle] - aisleOrder[b.aisle];
      }
      return b.mealCount - a.mealCount;
    });
}

export function formatWebMarketListShareText(
  items: WebMergedMarketItem[],
  checkedKeys: string[],
  mealCount: number
): string {
  const checkedSet = new Set(checkedKeys);
  const toBuy = items.filter((i) => !i.isAtHomeStaple && !checkedSet.has(i.key));
  const atHome = items.filter((i) => i.isAtHomeStaple || checkedSet.has(i.key));

  const lines: string[] = [
    `Mama Dish Market List (${mealCount} ${mealCount === 1 ? 'meal' : 'meals'})`,
    '',
  ];
  if (toBuy.length > 0) {
    lines.push('To pick up:');
    for (const item of toBuy) {
      lines.push(`- ${item.name} (${item.combinedAmount})`);
    }
  }
  if (atHome.length > 0) {
    lines.push('');
    lines.push(`Already at home: ${atHome.map((i) => i.name).join(', ')}`);
  }
  return lines.join('\n');
}
