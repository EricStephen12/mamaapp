import type { MetadataRoute } from 'next';
import { getCanonicalSiteUrl } from '@/lib/server/siteConfig';

const PUBLIC_ALLOW = [
  '/',
  '/cook',
  '/ingredients',
  '/meal-time',
  '/budget',
  '/cuisines',
  '/about',
  '/contact',
  '/privacy',
  '/terms',
];

const PRIVATE_DISALLOW = [
  '/admin',
  '/api/',
  '/feed',
  '/signin',
  '/signup',
  '/forgot-password',
  '/delete-account',
  '/explore',
  '/ideas',
  '/recipe',
];

export default function robots(): MetadataRoute.Robots {
  const origin = getCanonicalSiteUrl();

  return {
    rules: [
      {
        userAgent: '*',
        allow: PUBLIC_ALLOW,
        disallow: PRIVATE_DISALLOW,
      },
    ],
    sitemap: `${origin}/sitemap.xml`,
    host: origin,
  };
}
