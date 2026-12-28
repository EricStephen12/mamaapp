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
  title: '20 Practical Cooking Guides',
  description:
    'Browse 20 draft cooking guides answering everyday searches like yam and eggs, eggs and rice, pasta and tomatoes, and beans and rice.',
  alternates: getEnAlternates('/cook'),
  openGraph: {
    siteName: 'Mama Dish',
    title: '20 Practical Cooking Guides — Mama Dish',
    description: 'Simple, step-by-step meals built from everyday fridge and pantry ingredients.',
    url: `${getCanonicalSiteUrl()}/cook`,
    type: 'website',
    images: [{ url: BRAND_SOCIAL_IMAGE, width: 1200, height: 630, alt: 'Mama Dish cooking guides' }],
  },
};

export default function CookIndexPage() {
  const origin = getCanonicalSiteUrl();
  const breadcrumbLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: `${origin}/` },
      { '@type': 'ListItem', position: 2, name: 'Cooking Guides', item: `${origin}/cook` },
    ],
  };

  return (
    <div className="doc-shell" style={{ background: '#FAF7F2', color: '#242820' }}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbLd) }}
      />
      <FunnelTracker source="/cook" />
      <SiteHeader active="cook" />

      <main className="doc-main" style={{ maxWidth: 960, paddingTop: 32, paddingBottom: 64 }}>
        <p className="doc-eyebrow">Draft Collection &middot; 20 Guides</p>
        <h1 className="doc-h1">20 everyday cooking guides</h1>
        <p className="doc-lead">
          Each guide starts with common kitchen ingredients, lists exact amounts and clear steps, and avoids filler. These are draft guides awaiting kitchen review by the Mama Dish team.
        </p>
        <div className="doc-actions" style={{ marginBottom: 32 }}>
          <Link href="/feed?scan=1" className="doc-btn-primary" style={{ gap: 7 }}>
            <ScanLine size={16} />
            <span>Scan your kitchen</span>
          </Link>
          <Link href="/ingredients" className="doc-btn-ghost">Ingredients hub</Link>
          <Link href="/meal-time" className="doc-btn-ghost">Meal time hub</Link>
          <Link href="/budget" className="doc-btn-ghost">Budget hub</Link>
          <Link href="/cuisines" className="doc-btn-ghost">Global cuisines</Link>
        </div>

        <GuideCardGrid guides={COOK_GUIDES} />
      </main>

      <SiteFooter />
    </div>
  );
}
