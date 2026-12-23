import type { MetadataRoute } from 'next';
import { headers } from 'next/headers';
import { getAllCatalogMeals } from '@/lib/server/catalog';
import {
  DISCOVER_IDEA_PAGES,
  getAllCountrySeoHubs,
  INGREDIENT_HUBS,
} from '@/lib/server/programmaticSeo';
import { getRequestSiteOrigin, SEO_TOPICS } from '@/lib/server/seo';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const reqHeaders = await headers();
  const origin = getRequestSiteOrigin(reqHeaders);
  const now = new Date();

  const corePages: MetadataRoute.Sitemap = [
    { url: `${origin}/`, lastModified: now, changeFrequency: 'daily', priority: 1.0 },
    { url: `${origin}/explore`, lastModified: now, changeFrequency: 'daily', priority: 0.96 },
    { url: `${origin}/ideas`, lastModified: now, changeFrequency: 'daily', priority: 0.95 },
    { url: `${origin}/ingredients`, lastModified: now, changeFrequency: 'weekly', priority: 0.93 },
    { url: `${origin}/cuisines`, lastModified: now, changeFrequency: 'weekly', priority: 0.92 },
    { url: `${origin}/about`, lastModified: now, changeFrequency: 'weekly', priority: 0.8 },
    { url: `${origin}/privacy`, lastModified: now, changeFrequency: 'monthly', priority: 0.4 },
    { url: `${origin}/terms`, lastModified: now, changeFrequency: 'monthly', priority: 0.4 },
  ];

  const topicPages: MetadataRoute.Sitemap = SEO_TOPICS.map((topic) => ({
    url: `${origin}/explore/${topic.slug}`,
    lastModified: now,
    changeFrequency: 'weekly',
    priority: 0.92,
  }));

  const ideaPages: MetadataRoute.Sitemap = DISCOVER_IDEA_PAGES.map((idea) => ({
    url: `${origin}/ideas/${idea.slug}`,
    lastModified: now,
    changeFrequency: 'weekly',
    priority: 0.9,
  }));

  const ingredientPages: MetadataRoute.Sitemap = INGREDIENT_HUBS.map((hub) => ({
    url: `${origin}/ingredients/${hub.slug}`,
    lastModified: now,
    changeFrequency: 'weekly',
    priority: 0.88,
  }));

  const countryPages: MetadataRoute.Sitemap = getAllCountrySeoHubs().map((hub) => ({
    url: `${origin}/cuisines/${hub.slug}`,
    lastModified: now,
    changeFrequency: 'weekly',
    priority: 0.88,
  }));

  const seenSlugs = new Set<string>();
  const recipePages: MetadataRoute.Sitemap = [];
  for (const entry of getAllCatalogMeals()) {
    if (seenSlugs.has(entry.slug)) continue;
    seenSlugs.add(entry.slug);
    recipePages.push({
      url: `${origin}/recipe/${entry.slug}`,
      lastModified: now,
      changeFrequency: 'weekly',
      priority: 0.87,
    });
  }

  return [
    ...corePages,
    ...topicPages,
    ...ideaPages,
    ...ingredientPages,
    ...countryPages,
    ...recipePages,
  ];
}
