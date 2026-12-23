import type { MetadataRoute } from 'next';
import { headers } from 'next/headers';
import { getAllCatalogMeals } from '@/lib/server/catalog';
import { getRequestSiteOrigin, SEO_TOPICS } from '@/lib/server/seo';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const reqHeaders = await headers();
  const origin = getRequestSiteOrigin(reqHeaders);
  const now = new Date();

  const corePages: MetadataRoute.Sitemap = [
    {
      url: `${origin}/`,
      lastModified: now,
      changeFrequency: 'daily',
      priority: 1.0,
    },
    {
      url: `${origin}/explore`,
      lastModified: now,
      changeFrequency: 'daily',
      priority: 0.95,
    },
    {
      url: `${origin}/about`,
      lastModified: now,
      changeFrequency: 'weekly',
      priority: 0.8,
    },
    {
      url: `${origin}/privacy`,
      lastModified: now,
      changeFrequency: 'monthly',
      priority: 0.4,
    },
    {
      url: `${origin}/terms`,
      lastModified: now,
      changeFrequency: 'monthly',
      priority: 0.4,
    },
  ];

  const topicPages: MetadataRoute.Sitemap = SEO_TOPICS.map((topic) => ({
    url: `${origin}/explore/${topic.slug}`,
    lastModified: now,
    changeFrequency: 'weekly',
    priority: 0.9,
  }));

  const seenMealIds = new Set<string>();
  const recipePages: MetadataRoute.Sitemap = [];
  for (const entry of getAllCatalogMeals()) {
    if (seenMealIds.has(entry.meal.id)) continue;
    seenMealIds.add(entry.meal.id);
    recipePages.push({
      url: `${origin}/recipe/${entry.meal.id}`,
      lastModified: now,
      changeFrequency: 'weekly',
      priority: 0.85,
    });
  }

  return [...corePages, ...topicPages, ...recipePages];
}
