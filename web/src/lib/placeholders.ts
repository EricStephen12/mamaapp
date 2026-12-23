/**
 * Random real food photography placeholder pool.
 * Replaces static local '/assets/photos/...' placeholders while live TikTok cooking
 * videos and video covers resolve in the background.
 */

export const VERIFIED_FOOD_PLACEHOLDERS: string[] = [
  'https://www.themealdb.com/images/media/meals/1525872619.jpg',
  'https://www.themealdb.com/images/media/meals/z0ageu1511818167.jpg',
  'https://www.themealdb.com/images/media/meals/uuuspp1511297945.jpg',
  'https://www.themealdb.com/images/media/meals/1550440197.jpg',
  'https://www.themealdb.com/images/media/meals/wvpsxx1468256321.jpg',
  'https://www.themealdb.com/images/media/meals/ustsqw1468250014.jpg',
  'https://www.themealdb.com/images/media/meals/llcbn01574260722.jpg',
  'https://www.themealdb.com/images/media/meals/sutysw1468247559.jpg',
];

/**
 * Picks `count` shuffled placeholder image URLs from `pool` without immediate repeats.
 */
export function pickRandomPlaceholders(
  count: number,
  extraPool?: string[]
): string[] {
  const combined = Array.from(
    new Set([...(extraPool || []), ...VERIFIED_FOOD_PLACEHOLDERS])
  ).filter((u) => typeof u === 'string' && u.startsWith('https://'));

  const source = combined.length > 0 ? [...combined] : [...VERIFIED_FOOD_PLACEHOLDERS];
  // Fisher-Yates shuffle
  for (let i = source.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = source[i];
    source[i] = source[j];
    source[j] = tmp;
  }

  const out: string[] = [];
  for (let i = 0; i < Math.max(1, count); i++) {
    out.push(source[i % source.length]);
  }
  return out;
}

export function pickOneRandomPlaceholder(extraPool?: string[]): string {
  return pickRandomPlaceholders(1, extraPool)[0];
}
