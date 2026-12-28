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
  title: 'Global Kitchen Guides — Everyday Meals Across Regions',
  description:
    'Cook simple dishes inspired by West African, Caribbean, East Asian, Mediterranean, Middle Eastern, and global everyday home kitchens.',
  alternates: getEnAlternates('/cuisines'),
  openGraph: {
    siteName: 'Mama Dish',
    title: 'Global Kitchen Guides — Mama Dish',
    description: 'Practical home-cooked meals across global kitchens using everyday ingredients.',
    url: `${getCanonicalSiteUrl()}/cuisines`,
    type: 'website',
    images: [{ url: BRAND_SOCIAL_IMAGE, width: 1200, height: 630, alt: 'Global kitchen guides' }],
  },
};

export default function CuisinesHubPage() {
  const origin = getCanonicalSiteUrl();
  const regional = COOK_GUIDES.filter((g) => g.intent === 'cuisine' || g.regionLabel !== 'Global Quick Meal');
  const breadcrumbLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: `${origin}/` },
      { '@type': 'ListItem', position: 2, name: 'Global cuisines', item: `${origin}/cuisines` },
    ],
  };

  return (
    <div className="doc-shell" style={{ background: '#FAF7F2', color: '#242820' }}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbLd) }}
      />
      <FunnelTracker source="/cuisines" />
      <SiteHeader active="cuisines" />

      <main className="doc-main" style={{ maxWidth: 960, paddingTop: 32, paddingBottom: 64 }}>
        <p className="doc-eyebrow">Global kitchens</p>
        <h1 className="doc-h1">Everyday food across global regions</h1>
        <p className="doc-lead">
          Same kitchen staples, different flavors. Mama Dish is built for kitchens worldwide — not just one country or diet style.
        </p>
        <div className="doc-actions" style={{ marginBottom: 32 }}>
          <Link href="/feed?scan=1" className="doc-btn-primary" style={{ gap: 7 }}>
            <ScanLine size={16} />
            <span>Scan your kitchen</span>
          </Link>
        </div>

        <GuideCardGrid guides={regional} />
      </main>

      <SiteFooter />
    </div>
  );
}
