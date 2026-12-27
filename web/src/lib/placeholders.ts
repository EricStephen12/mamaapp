/**
 * Mama Brand Icon Placeholder Helpers (mirrors mobile `MealImageService` + `MamaPlatePlaceholder`).
 * Never uses stock food photos (TheMealDB / Unsplash / Pexels) as placeholders —
 * dishes show a real video cover ONLY when a real video resolves, and show the
 * signature Mama plate + bowl icon placeholder otherwise.
 */

export const MAMA_PLACEHOLDER_ASSET = '/meal-placeholder.png';

export const VERIFIED_FOOD_PLACEHOLDERS: string[] = [''];

export function isRealVideoCoverUrl(url?: string | null): url is string {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!/^https?:\/\//i.test(trimmed)) return false;
  if (
    trimmed.includes('themealdb.com') ||
    trimmed.includes('unsplash.com') ||
    trimmed.includes('pexels.com') ||
    trimmed.includes('picsum.photos') ||
    trimmed.endsWith('/meal-placeholder.png')
  ) {
    return false;
  }
  return true;
}

export function pickRandomPlaceholders(count: number, _extraPool?: string[]): string[] {
  return Array.from({ length: Math.max(1, count) }, () => '');
}

export function pickOneRandomPlaceholder(_extraPool?: string[]): string {
  return '';
}
