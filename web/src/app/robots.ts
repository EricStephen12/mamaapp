import type { MetadataRoute } from 'next';
import { headers } from 'next/headers';
import { getRequestSiteOrigin } from '@/lib/server/seo';

const PUBLIC_ALLOW = [
  '/',
  '/explore',
  '/ideas',
  '/ingredients',
  '/cuisines',
  '/recipe',
  '/about',
  '/privacy',
  '/terms',
];

const PRIVATE_DISALLOW = ['/api/', '/delete-account'];

export default async function robots(): Promise<MetadataRoute.Robots> {
  const reqHeaders = await headers();
  const origin = getRequestSiteOrigin(reqHeaders);

  return {
    rules: [
      {
        userAgent: '*',
        allow: PUBLIC_ALLOW,
        disallow: PRIVATE_DISALLOW,
      },
      {
        userAgent: [
          'Googlebot',
          'Googlebot-Image',
          'Googlebot-Video',
          'Bingbot',
          'Applebot',
          'OAI-SearchBot',
          'ChatGPT-User',
          'PerplexityBot',
          'ClaudeBot',
          'Google-Extended',
        ],
        allow: PUBLIC_ALLOW,
        disallow: PRIVATE_DISALLOW,
      },
    ],
    sitemap: `${origin}/sitemap.xml`,
    host: origin,
  };
}
