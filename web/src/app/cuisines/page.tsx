import type { Metadata } from 'next';
import { headers } from 'next/headers';
import Link from 'next/link';
import { ArrowRight, MapPin } from 'lucide-react';
import { SiteFooter } from '@/components/SiteFooter';
import { SiteHeader } from '@/components/SiteHeader';
import { getAllCountrySeoHubs } from '@/lib/server/programmaticSeo';
import { getRequestSiteOrigin } from '@/lib/server/seo';

export async function generateMetadata(): Promise<Metadata> {
  const reqHeaders = await headers();
  const origin = getRequestSiteOrigin(reqHeaders);
  const title = 'Local Meal Planners & Home Cooking Budgets Across 34 Countries';
  const description =
    'Explore Mama Dish regional food video feeds and weekly grocery budget planners in 34 countries and currencies — USA, Nigeria, UK, Canada, Ghana, Kenya, South Africa, India, Jamaica, Australia & more.';

  return {
    metadataBase: new URL(origin),
    title,
    description,
    alternates: { canonical: `${origin}/cuisines` },
    openGraph: {
      siteName: 'Mama Dish',
      title: `${title} — Mama Dish`,
      description,
      url: `${origin}/cuisines`,
      type: 'website',
      images: [{ url: `${origin}/og-banner.png`, width: 1200, height: 630, alt: title }],
    },
    twitter: {
      card: 'summary_large_image',
      title: `${title} — Mama Dish`,
      description,
      images: [`${origin}/og-banner.png`],
    },
  };
}

export default async function CuisinesIndexPage() {
  const reqHeaders = await headers();
  const origin = getRequestSiteOrigin(reqHeaders);
  const hubs = getAllCountrySeoHubs();

  const itemListSchema = {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: 'Mama Dish Local Meal Planners by Country',
    itemListElement: hubs.map((h, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      name: `${h.country.name} Meal Planner & Recipes (${h.country.currencyCode})`,
      url: `${origin}/cuisines/${h.slug}`,
    })),
  };

  return (
    <div className="doc-shell">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(itemListSchema) }}
      />
      <SiteHeader active="explore" />

      <main className="doc-main" style={{ maxWidth: 940 }}>
        <div className="doc-about-head">
          <p className="doc-eyebrow">34 Countries &middot; Local Currencies &middot; Local Dishes</p>
          <h1 className="doc-h1">Local food &amp; budget meal planners worldwide</h1>
          <p className="doc-lead">
            Mama Dish automatically tunes your cooking videos, supermarket ingredients, and per-plate grocery costs to your country and local currency.
          </p>
          <div className="doc-actions">
            <Link href="/" className="doc-btn-primary" style={{ gap: 6 }}>
              <span>Open My Local Video Feed</span>
              <ArrowRight size={15} />
            </Link>
            <Link href="/ideas" className="doc-btn-ghost">
              Trending Meal Searches
            </Link>
          </div>
        </div>

        <hr className="doc-hr" />

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))',
            gap: 13,
          }}
        >
          {hubs.map((h) => (
            <Link
              key={h.country.id}
              href={`/cuisines/${h.slug}`}
              style={{
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                gap: 8,
                padding: 16,
                borderRadius: 18,
                background: '#FFFFFF',
                border: '1px solid rgba(36, 40, 32, 0.08)',
                textDecoration: 'none',
                color: '#242820',
              }}
            >
              <div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                  <strong style={{ fontFamily: 'var(--font-serif), Georgia, serif', fontSize: 19 }}>
                    {h.country.name}
                  </strong>
                  <span
                    style={{
                      padding: '3px 9px',
                      borderRadius: 999,
                      background: 'rgba(88, 103, 58, 0.12)',
                      color: '#58673A',
                      fontSize: 11.5,
                      fontWeight: 800,
                    }}
                  >
                    {h.country.currencySymbol} {h.country.currencyCode}
                  </span>
                </div>
                <p style={{ margin: 0, fontSize: 13, color: '#666B5F', lineHeight: 1.45 }}>
                  Avg home plate ~{h.homeMealAvgCost} vs {h.typicalDeliveryCost} on {h.deliveryApp}
                </p>
              </div>
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                  fontSize: 12.5,
                  fontWeight: 800,
                  color: '#58673A',
                }}
              >
                <MapPin size={12.5} />
                <span>Open {h.country.name} recipes</span>
              </span>
            </Link>
          ))}
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
