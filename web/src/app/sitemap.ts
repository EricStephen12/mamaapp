import type { MetadataRoute } from 'next';
import { COOK_GUIDES } from '@/lib/server/cookGuides';
import { getCanonicalSiteUrl } from '@/lib/server/siteConfig';

export default function sitemap(): MetadataRoute.Sitemap {
  const origin = getCanonicalSiteUrl();
  const now = new Date();

  const corePages: MetadataRoute.Sitemap = [
    { url: `${origin}/`, lastModified: now, changeFrequency: 'weekly', priority: 1.0 },
    { url: `${origin}/ingredients`, lastModified: now, changeFrequency: 'weekly', priority: 0.9 },
    { url: `${origin}/meal-time`, lastModified: now, changeFrequency: 'weekly', priority: 0.9 },
    { url: `${origin}/budget`, lastModified: now, changeFrequency: 'weekly', priority: 0.9 },
    { url: `${origin}/cuisines`, lastModified: now, changeFrequency: 'weekly', priority: 0.9 },
    { url: `${origin}/cook`, lastModified: now, changeFrequency: 'weekly', priority: 0.85 },
    { url: `${origin}/about`, lastModified: now, changeFrequency: 'monthly', priority: 0.6 },
    { url: `${origin}/pricing`, lastModified: now, changeFrequency: 'weekly', priority: 0.8 },
    { url: `${origin}/contact`, lastModified: now, changeFrequency: 'monthly', priority: 0.5 },
    { url: `${origin}/privacy`, lastModified: now, changeFrequency: 'monthly', priority: 0.3 },
    { url: `${origin}/terms`, lastModified: now, changeFrequency: 'monthly', priority: 0.3 },
    { url: `${origin}/refund`, lastModified: now, changeFrequency: 'monthly', priority: 0.3 },
  ];

  // 20 focused, interlinked cooking guides (draft-marked until owner reviews)
  const guidePages: MetadataRoute.Sitemap = COOK_GUIDES.map((guide) => ({
    url: `${origin}/cook/${guide.slug}`,
    lastModified: new Date(guide.updatedAt),
    changeFrequency: 'monthly',
    priority: 0.8,
  }));

  return [...corePages, ...guidePages];
}
