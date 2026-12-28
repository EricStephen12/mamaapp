import 'server-only';

/**
 * Single source of truth for canonical domain, brand identity, and public contact gating.
 * Never exposes support@mamadish.pro until NEXT_PUBLIC_CONTACT_EMAIL is explicitly set.
 */
export const CANONICAL_SITE_URL = 'https://mamadish.pro';

export function getCanonicalSiteUrl(): string {
  const raw = (process.env.NEXT_PUBLIC_SITE_URL || '').trim();
  if (raw && /^https?:\/\//i.test(raw) && !raw.includes('localhost') && !raw.includes('127.0.0.1')) {
    return raw.replace(/\/$/, '').replace(/^https:\/\/www\./i, 'https://');
  }
  return CANONICAL_SITE_URL;
}

/**
 * Gated contact email — stays empty/hidden until your support inbox is confirmed working.
 */
export function getPublicContactEmail(): string | null {
  const raw = (process.env.NEXT_PUBLIC_CONTACT_EMAIL || '').trim();
  if (!raw || !raw.includes('@')) return null;
  return raw;
}

/**
 * Planned hreflang locales. Only emit languages with real human-translated pages.
 */
export const PUBLISHED_LOCALES = ['en'] as const;

export const PLANNED_LOCALES = [
  { code: 'es', name: 'Spanish', status: 'planned_not_published' },
  { code: 'fr', name: 'French', status: 'planned_not_published' },
  { code: 'pt', name: 'Portuguese', status: 'planned_not_published' },
  { code: 'yo', name: 'Yoruba', status: 'planned_not_published' },
] as const;

export function getEnAlternates(path: string): {
  canonical: string;
  languages: Record<string, string>;
} {
  const origin = getCanonicalSiteUrl();
  const normalized = path.startsWith('/') ? path : `/${path}`;
  const fullUrl = normalized === '/' ? `${origin}/` : `${origin}${normalized}`;
  return {
    canonical: fullUrl,
    languages: {
      en: fullUrl,
      'x-default': fullUrl,
    },
  };
}

export const BRAND_NAME = 'Mama Dish';
export const TEAM_NAME = 'Mama Dish team';
export const BRAND_TAGLINE = 'Scan what you have, see what you can cook, and let Mama handle the rest.';
export const BRAND_SOCIAL_IMAGE = '/og-banner.png';
