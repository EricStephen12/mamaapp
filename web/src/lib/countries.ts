import type { CountryConfig, KitchenPassPrefs, MealItem } from './types';

export const SUPPORTED_COUNTRIES: CountryConfig[] = [
  { id: 'NG', name: 'Nigeria', currencyCode: 'NGN', currencySymbol: '₦', usdRate: 1550, defaultWeeklyBudget: 35000, proMonthly: '₦1,900/mo', proYearly: '₦14,900/yr' },
  { id: 'GB', name: 'United Kingdom', currencyCode: 'GBP', currencySymbol: '£', usdRate: 0.79, defaultWeeklyBudget: 65, proMonthly: '£1.99/mo', proYearly: '£9.99/yr' },
  { id: 'US', name: 'United States', currencyCode: 'USD', currencySymbol: '$', usdRate: 1, defaultWeeklyBudget: 85, proMonthly: '$1.99/mo', proYearly: '$9.99/yr' },
  { id: 'GH', name: 'Ghana', currencyCode: 'GHS', currencySymbol: 'GH₵', usdRate: 15.2, defaultWeeklyBudget: 450, proMonthly: 'GH₵22/mo', proYearly: 'GH₵150/yr' },
  { id: 'KE', name: 'Kenya', currencyCode: 'KES', currencySymbol: 'KSh', usdRate: 129, defaultWeeklyBudget: 6500, proMonthly: 'KSh199/mo', proYearly: 'KSh1,299/yr' },
  { id: 'CA', name: 'Canada', currencyCode: 'CAD', currencySymbol: 'CA$', usdRate: 1.38, defaultWeeklyBudget: 110, proMonthly: 'CA$2.49/mo', proYearly: 'CA$13.99/yr' },
  { id: 'ZA', name: 'South Africa', currencyCode: 'ZAR', currencySymbol: 'R', usdRate: 18.2, defaultWeeklyBudget: 950, proMonthly: 'R35/mo', proYearly: 'R189/yr' },
  { id: 'AU', name: 'Australia', currencyCode: 'AUD', currencySymbol: 'A$', usdRate: 1.54, defaultWeeklyBudget: 120, proMonthly: 'A$2.99/mo', proYearly: 'A$14.99/yr' },
  { id: 'CM', name: 'Cameroon', currencyCode: 'XAF', currencySymbol: 'FCFA', usdRate: 610, defaultWeeklyBudget: 25000, proMonthly: '1,200 FCFA/mo', proYearly: '6,500 FCFA/yr' },
  { id: 'SN', name: 'Senegal', currencyCode: 'XOF', currencySymbol: 'CFA', usdRate: 610, defaultWeeklyBudget: 25000, proMonthly: '1,200 CFA/mo', proYearly: '6,500 CFA/yr' },
  { id: 'CI', name: "Côte d'Ivoire", currencyCode: 'XOF', currencySymbol: 'CFA', usdRate: 610, defaultWeeklyBudget: 25000, proMonthly: '1,200 CFA/mo', proYearly: '6,500 CFA/yr' },
  { id: 'TZ', name: 'Tanzania', currencyCode: 'TZS', currencySymbol: 'TSh', usdRate: 2650, defaultWeeklyBudget: 60000, proMonthly: 'TSh4,900/mo', proYearly: 'TSh26,000/yr' },
  { id: 'UG', name: 'Uganda', currencyCode: 'UGX', currencySymbol: 'USh', usdRate: 3700, defaultWeeklyBudget: 95000, proMonthly: 'USh6,900/mo', proYearly: 'USh36,000/yr' },
  { id: 'RW', name: 'Rwanda', currencyCode: 'RWF', currencySymbol: 'RF', usdRate: 1350, defaultWeeklyBudget: 35000, proMonthly: 'RF2,500/mo', proYearly: 'RF13,500/yr' },
  { id: 'ET', name: 'Ethiopia', currencyCode: 'ETB', currencySymbol: 'Br', usdRate: 122, defaultWeeklyBudget: 3500, proMonthly: 'Br220/mo', proYearly: 'Br1,200/yr' },
  { id: 'EG', name: 'Egypt', currencyCode: 'EGP', currencySymbol: 'E£', usdRate: 49, defaultWeeklyBudget: 1800, proMonthly: 'E£89/mo', proYearly: 'E£490/yr' },
  { id: 'MA', name: 'Morocco', currencyCode: 'MAD', currencySymbol: 'DH', usdRate: 9.9, defaultWeeklyBudget: 450, proMonthly: '19 DH/mo', proYearly: '99 DH/yr' },
  { id: 'IE', name: 'Ireland', currencyCode: 'EUR', currencySymbol: '€', usdRate: 0.93, defaultWeeklyBudget: 75, proMonthly: '€1.99/mo', proYearly: '€9.99/yr' },
  { id: 'FR', name: 'France', currencyCode: 'EUR', currencySymbol: '€', usdRate: 0.93, defaultWeeklyBudget: 80, proMonthly: '€1.99/mo', proYearly: '€9.99/yr' },
  { id: 'DE', name: 'Germany', currencyCode: 'EUR', currencySymbol: '€', usdRate: 0.93, defaultWeeklyBudget: 75, proMonthly: '€1.99/mo', proYearly: '€9.99/yr' },
  { id: 'NL', name: 'Netherlands', currencyCode: 'EUR', currencySymbol: '€', usdRate: 0.93, defaultWeeklyBudget: 75, proMonthly: '€1.99/mo', proYearly: '€9.99/yr' },
  { id: 'ES', name: 'Spain', currencyCode: 'EUR', currencySymbol: '€', usdRate: 0.93, defaultWeeklyBudget: 65, proMonthly: '€1.99/mo', proYearly: '€9.99/yr' },
  { id: 'IT', name: 'Italy', currencyCode: 'EUR', currencySymbol: '€', usdRate: 0.93, defaultWeeklyBudget: 70, proMonthly: '€1.99/mo', proYearly: '€9.99/yr' },
  { id: 'PT', name: 'Portugal', currencyCode: 'EUR', currencySymbol: '€', usdRate: 0.93, defaultWeeklyBudget: 60, proMonthly: '€1.99/mo', proYearly: '€9.99/yr' },
  { id: 'SE', name: 'Sweden', currencyCode: 'SEK', currencySymbol: 'kr', usdRate: 10.6, defaultWeeklyBudget: 850, proMonthly: '22 kr/mo', proYearly: '109 kr/yr' },
  { id: 'AE', name: 'United Arab Emirates', currencyCode: 'AED', currencySymbol: 'AED', usdRate: 3.67, defaultWeeklyBudget: 350, proMonthly: 'AED 7.99/mo', proYearly: 'AED 39.99/yr' },
  { id: 'SA', name: 'Saudi Arabia', currencyCode: 'SAR', currencySymbol: 'SAR', usdRate: 3.75, defaultWeeklyBudget: 320, proMonthly: 'SAR 7.99/mo', proYearly: 'SAR 39.99/yr' },
  { id: 'IN', name: 'India', currencyCode: 'INR', currencySymbol: '₹', usdRate: 84, defaultWeeklyBudget: 2500, proMonthly: '₹149/mo', proYearly: '₹799/yr' },
  { id: 'PK', name: 'Pakistan', currencyCode: 'PKR', currencySymbol: 'Rs', usdRate: 278, defaultWeeklyBudget: 7500, proMonthly: 'Rs490/mo', proYearly: 'Rs2,500/yr' },
  { id: 'JM', name: 'Jamaica', currencyCode: 'JMD', currencySymbol: 'J$', usdRate: 157, defaultWeeklyBudget: 9500, proMonthly: 'J$299/mo', proYearly: 'J$1,550/yr' },
  { id: 'TT', name: 'Trinidad & Tobago', currencyCode: 'TTD', currencySymbol: 'TT$', usdRate: 6.8, defaultWeeklyBudget: 550, proMonthly: 'TT$14/mo', proYearly: 'TT$69/yr' },
  { id: 'BR', name: 'Brazil', currencyCode: 'BRL', currencySymbol: 'R$', usdRate: 5.7, defaultWeeklyBudget: 320, proMonthly: 'R$9,90/mo', proYearly: 'R$49,90/yr' },
  { id: 'MX', name: 'Mexico', currencyCode: 'MXN', currencySymbol: 'MX$', usdRate: 20.1, defaultWeeklyBudget: 1400, proMonthly: 'MX$39/mo', proYearly: 'MX$199/yr' },
];

export type CulinaryRegion =
  | 'africa'
  | 'north_america'
  | 'uk_europe_anz'
  | 'south_asia'
  | 'mena'
  | 'latam_caribbean';

const AFRICA_IDS = new Set([
  'NG', 'GH', 'KE', 'ZA', 'CM', 'SN', 'CI', 'TZ', 'UG', 'RW', 'ET',
]);
const NORTH_AMERICA_IDS = new Set(['US', 'CA']);
const SOUTH_ASIA_IDS = new Set(['IN', 'PK']);
const MENA_IDS = new Set(['AE', 'SA', 'EG', 'MA']);
const LATAM_CARIBBEAN_IDS = new Set(['BR', 'MX', 'JM', 'TT']);

export function getCulinaryRegion(countryId: string): CulinaryRegion {
  const id = (countryId || 'US').toUpperCase();
  if (AFRICA_IDS.has(id)) return 'africa';
  if (NORTH_AMERICA_IDS.has(id)) return 'north_america';
  if (SOUTH_ASIA_IDS.has(id)) return 'south_asia';
  if (MENA_IDS.has(id)) return 'mena';
  if (LATAM_CARIBBEAN_IDS.has(id)) return 'latam_caribbean';
  return 'uk_europe_anz';
}

export function getDefaultCuisineAnchorForCountry(
  countryId: string
): KitchenPassPrefs['cuisineAnchor'] {
  const id = (countryId || 'US').toUpperCase();
  if (AFRICA_IDS.has(id) || id === 'JM' || id === 'TT') return 'african_caribbean';
  if (NORTH_AMERICA_IDS.has(id) || ['GB', 'IE', 'AU'].includes(id)) {
    return 'weeknight_comfort';
  }
  return 'global';
}

export const DEFAULT_KITCHEN_PASS: KitchenPassPrefs = {
  country: 'US',
  currencyCode: 'USD',
  currencySymbol: '$',
  weeklyBudget: 85,
  spentThisWeek: 0,
  cookingGear: 'one_pan',
  timeLimitMinutes: 25,
  cuisineAnchor: 'weeknight_comfort',
  dietaryRestrictions: ['none'],
  favoriteStaples: ['Eggs', 'Chicken', 'Fish'],
  neverShowDishes: [],
  notificationsEnabled: false,
  isPro: false,
};

export function getCountryById(id: string): CountryConfig {
  const norm = (id || '').trim().toUpperCase();
  return (
    SUPPORTED_COUNTRIES.find((c) => c.id === norm) ||
    SUPPORTED_COUNTRIES.find((c) => c.id === 'US') ||
    SUPPORTED_COUNTRIES[0]
  );
}

export function buildPrefsForCountry(countryId: string): KitchenPassPrefs {
  const c = getCountryById(countryId);
  return {
    ...DEFAULT_KITCHEN_PASS,
    country: c.id,
    currencyCode: c.currencyCode,
    currencySymbol: c.currencySymbol,
    weeklyBudget: c.defaultWeeklyBudget,
    cuisineAnchor: getDefaultCuisineAnchorForCountry(c.id),
  };
}

/**
 * Refines cold-start country detection in the browser using OS IANA TimeZone
 * (e.g. 'Africa/Lagos' -> 'NG', 'America/New_York' -> 'US', 'Europe/London' -> 'GB')
 * so even localhost or generic Accept-Language browsers get the visitor's real country.
 */
export function detectBrowserCountry(fallbackCountryId = 'US'): string {
  if (typeof window === 'undefined') return getCountryById(fallbackCountryId).id;
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    const tzMap: Record<string, string> = {
      'Africa/Lagos': 'NG',
      'Africa/Accra': 'GH',
      'Africa/Nairobi': 'KE',
      'Africa/Johannesburg': 'ZA',
      'Africa/Douala': 'CM',
      'Africa/Dakar': 'SN',
      'Africa/Abidjan': 'CI',
      'Africa/Dar_es_Salaam': 'TZ',
      'Africa/Kampala': 'UG',
      'Africa/Kigali': 'RW',
      'Africa/Addis_Ababa': 'ET',
      'Africa/Cairo': 'EG',
      'Africa/Casablanca': 'MA',
      'Europe/London': 'GB',
      'Europe/Belfast': 'GB',
      'Europe/Dublin': 'IE',
      'Europe/Paris': 'FR',
      'Europe/Berlin': 'DE',
      'Europe/Amsterdam': 'NL',
      'Europe/Madrid': 'ES',
      'Europe/Rome': 'IT',
      'Europe/Lisbon': 'PT',
      'Europe/Stockholm': 'SE',
      'Asia/Dubai': 'AE',
      'Asia/Riyadh': 'SA',
      'Asia/Kolkata': 'IN',
      'Asia/Calcutta': 'IN',
      'Asia/Karachi': 'PK',
      'America/Jamaica': 'JM',
      'America/Port_of_Spain': 'TT',
      'America/Sao_Paulo': 'BR',
      'America/Mexico_City': 'MX',
      'America/Toronto': 'CA',
      'America/Vancouver': 'CA',
      'America/Montreal': 'CA',
      'America/Edmonton': 'CA',
      'America/Winnipeg': 'CA',
      'America/Halifax': 'CA',
    };
    if (tzMap[tz]) return tzMap[tz];
    if (tz.startsWith('Australia/')) return 'AU';
    if (tz.startsWith('America/')) return 'US';

    const langs = navigator.languages || [navigator.language || ''];
    for (const l of langs) {
      const m = l.match(/\b[a-z]{2,3}[-_]([A-Za-z]{2})\b/);
      if (m?.[1]) {
        const found = SUPPORTED_COUNTRIES.find((c) => c.id === m[1].toUpperCase());
        if (found) return found.id;
      }
    }
  } catch {
    // ignore
  }
  return getCountryById(fallbackCountryId).id;
}

export function convertMealCostNumeric(estCostUsd: number, countryId: string): number {
  const country = getCountryById(countryId);
  const raw = Math.max(0.8, estCostUsd || 2.2) * country.usdRate;
  if (country.usdRate >= 100) return Math.round(raw / 100) * 100;
  if (country.usdRate >= 10) return Math.round(raw);
  return Number(raw.toFixed(2));
}

export function formatCurrencyAmount(amount: number, countryId: string): string {
  const country = getCountryById(countryId);
  const safe = Math.max(0, amount || 0);
  if (country.usdRate >= 10) {
    return `${country.currencySymbol}${Math.round(safe).toLocaleString()}`;
  }
  return Number.isInteger(safe)
    ? `${country.currencySymbol}${safe.toLocaleString()}`
    : `${country.currencySymbol}${safe.toFixed(2)}`;
}

export function formatLocalMealCost(estCostUsd: number, countryId: string): string {
  const country = getCountryById(countryId);
  const val = convertMealCostNumeric(estCostUsd, countryId);
  if (country.usdRate >= 10) {
    return `${country.currencySymbol}${Math.round(val).toLocaleString()}`;
  }
  return `${country.currencySymbol}${val.toFixed(2)}`;
}

const MEAT_TERMS = [
  'chicken', 'beef', 'fish', 'tuna', 'sausage', 'sardine', 'mackerel',
  'meat', 'bacon', 'pork', 'gizzard', 'steak', 'shrimp', 'prawn',
  'salmon', 'corned beef', 'turkey', 'goat', 'crayfish', 'catfish',
];
const NON_VEGAN_TERMS = [...MEAT_TERMS, 'egg', 'cheese', 'milk', 'butter', 'honey', 'cheddar', 'cream', 'yogurt'];
const DAIRY_TERMS = ['cheese', 'milk', 'butter', 'cheddar', 'cream', 'yogurt'];
const GLUTEN_TERMS = ['bread', 'spaghetti', 'pasta', 'indomie', 'noodles', 'sourdough', 'flour', 'tortilla', 'toast'];
const NON_HALAL_TERMS = ['pork', 'bacon', 'ham ', 'wine', 'beer'];
const PORK_TERMS = ['pork', 'bacon', 'ham ', 'chorizo', 'pepperoni'];
const HEAVY_SPICE_TERMS = ['scotch bonnet', 'spicy', 'habanero', 'chili', 'chilli', 'pepper soup', 'peri-peri'];

export function isMealCompliantWithPrefs(meal: MealItem, prefs: KitchenPassPrefs): boolean {
  const titleLower = meal.title.toLowerCase();
  if (prefs.neverShowDishes.some((h) => h.toLowerCase() === titleLower)) {
    return false;
  }

  const diets = (prefs.dietaryRestrictions || []).map((d) => d.toLowerCase().trim());
  if (!diets.length || (diets.length === 1 && diets[0] === 'none')) return true;

  const text = `${meal.title} ${meal.tag} ${meal.ingredients.map((i) => i[0]).join(' ')} `.toLowerCase();
  const isVegan = diets.some((d) => d.includes('vegan'));
  const isVeg = isVegan || diets.some((d) => d.includes('vegetarian'));
  const isDairyFree = diets.some((d) => d.includes('dairy'));
  const isGlutenFree = diets.some((d) => d.includes('gluten'));
  const isHalal = diets.some((d) => d.includes('halal'));
  const isNoPork = diets.some((d) => d === 'no-pork' || d === 'no_pork' || d === 'pork');
  const isLowSpice = diets.some((d) => d === 'low-spice' || d === 'low_spice');

  if (isVegan && NON_VEGAN_TERMS.some((t) => text.includes(t))) return false;
  if (isVeg && MEAT_TERMS.some((t) => text.includes(t))) return false;
  if (isDairyFree && DAIRY_TERMS.some((t) => text.includes(t))) return false;
  if (isGlutenFree && GLUTEN_TERMS.some((t) => text.includes(t))) return false;
  if (isHalal && NON_HALAL_TERMS.some((t) => text.includes(t))) return false;
  if (isNoPork && PORK_TERMS.some((t) => text.includes(t))) return false;
  if (isLowSpice && HEAVY_SPICE_TERMS.some((t) => text.includes(t))) return false;

  const standard = new Set([
    'none',
    'vegan',
    'vegetarian',
    'dairy_free',
    'dairy-free',
    'gluten_free',
    'gluten-free',
    'halal',
    'no_pork',
    'no-pork',
    'low_spice',
    'low-spice',
  ]);
  for (const custom of diets) {
    if (standard.has(custom)) continue;
    const cleaned = custom.replace(/\b(no|without|avoid|allergy|allergic to|free)\b/g, '').trim();
    if (cleaned.length >= 3 && text.includes(cleaned)) return false;
  }
  return true;
}
