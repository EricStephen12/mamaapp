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
  title: 'Cook With Ingredients You Have — Recipe Guides',
  description:
    'Find practical recipes by what is already in your kitchen: yam and eggs, eggs and rice, chicken and rice, potatoes and eggs, tofu and broccoli, and more.',
  alternates: getEnAlternates('/ingredients'),
  openGraph: {
    siteName: 'Mama Dish',
    title: 'Cook With Ingredients You Have — Mama Dish',
    description: 'Simple recipes matched to everyday fridge and pantry pairings.',
    url: `${getCanonicalSiteUrl()}/ingredients`,
    type: 'website',
    images: [{ url: BRAND_SOCIAL_IMAGE, width: 1200, height: 630, alt: 'Cook with what you have' }],
  },
};

export default function IngredientsHubPage() {
  const origin = getCanonicalSiteUrl();
  const primary = COOK_GUIDES.filter((g) => g.intent === 'ingredients');
  const others = COOK_GUIDES.filter((g) => g.intent !== 'ingredients');
  const breadcrumbLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: `${origin}/` },
      { '@type': 'ListItem', position: 2, name: 'Ingredients', item: `${origin}/ingredients` },
    ],
  };

  return (
    <div className="doc-shell" style={{ background: '#FAF7F2', color: '#242820' }}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbLd) }}
      />
      <FunnelTracker source="/ingredients" />
      <SiteHeader active="ingredients" />

      <main className="doc-main" style={{ maxWidth: 960, paddingTop: 32, paddingBottom: 64 }}>
        <p className="doc-eyebrow">Cook what you have</p>
        <h1 className="doc-h1">Recipes by ingredient pairing</h1>
        <p className="doc-lead">
          Start with two items sitting in your kitchen right now. Every guide uses plain pantry seasoning, clear steps, and easy swaps — or scan your shelf directly.
        </p>
        <div className="doc-actions" style={{ marginBottom: 32 }}>
          <Link href="/feed?scan=1" className="doc-btn-primary" style={{ gap: 7 }}>
            <ScanLine size={16} />
            <span>Scan your kitchen</span>
          </Link>
          <Link href="/cook" className="doc-btn-ghost">All 20 guides</Link>
        </div>

        <h2 style={{ fontFamily: 'var(--font-serif), Georgia, serif', fontSize: 22, marginBottom: 14 }}>
          Featured pantry pairings
        </h2>
        <GuideCardGrid guides={primary} />

        <h2 style={{ fontFamily: 'var(--font-serif), Georgia, serif', fontSize: 22, margin: '36px 0 14px' }}>
          More everyday ingredient guides
        </h2>
        <GuideCardGrid guides={others} />
      </main>

      <SiteFooter />
    </div>
  );
}
