import type { MetadataRoute } from 'next';
import { headers } from 'next/headers';
import { getRequestSiteOrigin } from '@/lib/server/seo';

export default async function robots(): Promise<MetadataRoute.Robots> {
  const reqHeaders = await headers();
  const origin = getRequestSiteOrigin(reqHeaders);

  return {
    rules: [
      {
        userAgent: '*',
        allow: ['/', '/explore', '/recipe', '/about', '/privacy', '/terms'],
        disallow: ['/api/', '/delete-account'],
      },
    ],
    sitemap: `${origin}/sitemap.xml`,
    host: origin,
  };
}
