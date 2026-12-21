import type { ImageSourcePropType } from 'react-native';

/**
 * Meal Poster / Image URL Validator
 * Guarantees non-HTTP schemes (such as legacy 'mama://plate-placeholder') NEVER reach
 * React Native <Image source={{ uri }} />, preventing 'No suitable image URL loader' errors.
 */

export const MAMA_MEAL_PLACEHOLDER_ASSET: ImageSourcePropType = require('../../assets/meal-placeholder.png');
export const MAMA_MEAL_PLACEHOLDER_URI = '';

export const MealImageService = {
  /**
   * True only when `url` is a real network HTTP(S) image URL (not empty, not mama://, not mock).
   */
  isValidImageUrl(url?: string | null): url is string {
    if (!url || typeof url !== 'string') return false;
    const trimmed = url.trim();
    if (!/^https?:\/\//i.test(trimmed)) return false;
    if (
      trimmed.includes('unsplash.com') ||
      trimmed.includes('pexels.com') ||
      trimmed.includes('picsum.photos')
    ) {
      return false;
    }
    return true;
  },

  /**
   * True when the URL is empty, points to a legacy internal sentinel, or is a mock URL.
   */
  isPlaceholderImage(url?: string | null): boolean {
    return !MealImageService.isValidImageUrl(url);
  },

  /**
   * Backwards-compatible alias used across collection/cards to detect placeholders.
   */
  isCatalogImage(url?: string | null): boolean {
    return !MealImageService.isValidImageUrl(url);
  },

  /**
   * Returns either a valid HTTP(S) image URI source or the bundled asset fallback.
   */
  getImageSource(url?: string | null): ImageSourcePropType {
    if (MealImageService.isValidImageUrl(url)) {
      return { uri: url.trim() };
    }
    return MAMA_MEAL_PLACEHOLDER_ASSET;
  },

  getFallbackMealImage(
    _title?: string,
    _ingredients: { name: string }[] = [],
    _cuisineAnchor: string = 'african_caribbean'
  ): string {
    return MAMA_MEAL_PLACEHOLDER_URI;
  },

  getCarouselDeckImages(
    meals: { title: string; ingredients?: { name: string }[]; imageUrl?: string }[],
    _cuisineAnchor: string = 'african_caribbean'
  ): string[] {
    return meals.map((meal) =>
      MealImageService.isValidImageUrl(meal.imageUrl) ? meal.imageUrl.trim() : ''
    );
  },

  resolveMealImage(
    _title?: string,
    _ingredients: { name: string }[] = [],
    _cuisineAnchor: string = 'african_caribbean'
  ): string {
    return MAMA_MEAL_PLACEHOLDER_URI;
  },

  async generateMealImage(
    _title?: string,
    _ingredients: { name: string }[] = [],
    _cuisineAnchor: string = 'african_caribbean'
  ): Promise<string> {
    return MAMA_MEAL_PLACEHOLDER_URI;
  },

  async resolveMealImageAsync(
    _title?: string,
    _ingredients: { name: string }[] = [],
    _cuisineAnchor: string = 'african_caribbean'
  ): Promise<string> {
    return MAMA_MEAL_PLACEHOLDER_URI;
  },
};
