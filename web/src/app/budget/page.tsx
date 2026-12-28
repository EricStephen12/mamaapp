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
  title: 'Low-Cost Pantry Meals & Budget Cooking Guides',
  description:
    'Stretch groceries further with practical low-cost recipes built around eggs, beans, rice, lentils, pasta, oats, potatoes, and canned fish.',
  alternates: getEnAlternates('/budget'),
  openGraph: {
    siteName: 'Mama Dish',
    title: 'Budget Cooking Guides — Mama Dish',
    description: 'Simple low-cost pantry meals and smart local shopping tips.',
    url: `${getCanonicalSiteUrl()}/budget`,
    type: 'website',
    images: [{ url: BRAND_SOCIAL_IMAGE, width: 1200, height: 630, alt: 'Budget cooking guides' }],
  },
};

export default function BudgetHubPage() {
  const origin = getCanonicalSiteUrl();
  const lowCost = COOK_GUIDES.filter((g) => g.budgetTier === 'low');
  const breadcrumbLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: `${origin}/` },
      { '@type': 'ListItem', position: 2, name: 'Budget cooking', item: `${origin}/budget` },
    ],
  };

  return (
    <div className="doc-shell" style={{ background: '#FAF7F2', color: '#242820' }}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbLd) }}
      />
      <FunnelTracker source="/budget" />
      <SiteHeader active="budget" />

      <main className="doc-main" style={{ maxWidth: 960, paddingTop: 32, paddingBottom: 64 }}>
        <p className="doc-eyebrow">Budget cooking</p>
        <h1 className="doc-h1">Low-cost meals from everyday staples</h1>
        <p className="doc-lead">
          No food at home? Open Mama Dish to enter your budget in your local currency, pick affordable meals, and build a simple shopping list. Below are low-cost pantry ideas you can make anytime.
        </p>
        <div className="doc-actions" style={{ marginBottom: 32 }}>
          <Link href="/feed?scan=1" className="doc-btn-primary" style={{ gap: 7 }}>
            <ScanLine size={16} />
            <span>Scan your kitchen</span>
          </Link>
          <Link href="/feed" className="doc-btn-ghost">Open budget mode in app</Link>
        </div>

        <GuideCardGrid guides={lowCost} />
      </main>

      <SiteFooter />
    </div>
  );
}
