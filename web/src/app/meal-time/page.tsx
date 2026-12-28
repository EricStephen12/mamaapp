import type { Metadata } from 'next';
import Link from 'next/link';
import { ScanLine } from 'lucide-react';
import { FunnelTracker } from '@/components/FunnelTracker';
import { GuideCardGrid } from '@/components/GuideCardGrid';
import { SiteFooter } from '@/components/SiteFooter';
import { SiteHeader } from '@/components/SiteHeader';
import { COOK_GUIDES } from '@/lib/server/cookGuides';
import { BRAND_SOCIAL_IMAGE, getCanonicalSiteUrl, getEnAlternates } from '@/lib/server/siteConfig';

export const metadata: Metadata = {
  title: 'Meals by Time of Day — Breakfast, Lunch & Dinner Guides',
  description:
    'Quick breakfast ideas, simple lunches, and practical weeknight dinners you can cook from everyday staples.',
  alternates: getEnAlternates('/meal-time'),
  openGraph: {
    siteName: 'Mama Dish',
    title: 'Meals by Time of Day — Mama Dish',
    description: 'Browse straightforward breakfast, lunch, and dinner cooking guides.',
    url: `${getCanonicalSiteUrl()}/meal-time`,
    type: 'website',
    images: [{ url: BRAND_SOCIAL_IMAGE, width: 1200, height: 630, alt: 'Meals by time of day' }],
  },
};

export default function MealTimeHubPage() {
  const origin = getCanonicalSiteUrl();
  const breakfast = COOK_GUIDES.filter(
    (g) => g.mealTime === 'Breakfast' || g.mealTime === 'Breakfast or Dinner'
  );
  const lunchDinner = COOK_GUIDES.filter(
    (g) => g.mealTime === 'Lunch' || g.mealTime === 'Dinner'
  );
  const breadcrumbLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: `${origin}/` },
      { '@type': 'ListItem', position: 2, name: 'Meal time', item: `${origin}/meal-time` },
    ],
  };

  return (
    <div className="doc-shell" style={{ background: '#FAF7F2', color: '#242820' }}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbLd) }}
      />
      <FunnelTracker source="/meal-time" />
      <SiteHeader active="meal-time" />

      <main className="doc-main" style={{ maxWidth: 960, paddingTop: 32, paddingBottom: 64 }}>
        <p className="doc-eyebrow">Breakfast &middot; Lunch &middot; Dinner</p>
        <h1 className="doc-h1">Simple meals by time of day</h1>
        <p className="doc-lead">
          Whether it&rsquo;s a 10-minute morning bowl or a one-pan weeknight dinner, pick a meal slot below or scan your kitchen to see what fits right now.
        </p>
        <div className="doc-actions" style={{ marginBottom: 32 }}>
          <Link href="/feed?scan=1" className="doc-btn-primary" style={{ gap: 7 }}>
            <ScanLine size={16} />
            <span>Scan your kitchen</span>
          </Link>
        </div>

        <h2 style={{ fontFamily: 'var(--font-serif), Georgia, serif', fontSize: 22, marginBottom: 14 }}>
          Breakfast &amp; all-day plates
        </h2>
        <GuideCardGrid guides={breakfast} />

        <h2 style={{ fontFamily: 'var(--font-serif), Georgia, serif', fontSize: 22, margin: '36px 0 14px' }}>
          Lunch &amp; dinner
        </h2>
        <GuideCardGrid guides={lunchDinner} />
      </main>

      <SiteFooter />
    </div>
  );
}
