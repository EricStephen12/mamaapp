import type { Metadata } from 'next';
import { headers } from 'next/headers';
import Link from 'next/link';
import { ArrowRight, ScanLine } from 'lucide-react';
import { SiteFooter } from '@/components/SiteFooter';
import { SiteHeader } from '@/components/SiteHeader';
import { INGREDIENT_HUBS } from '@/lib/server/programmaticSeo';
import { getRequestSiteOrigin } from '@/lib/server/seo';

export async function generateMetadata(): Promise<Metadata> {
  const reqHeaders = await headers();
  const origin = getRequestSiteOrigin(reqHeaders);
  const title = 'Cook With What You Have — 36 Pantry & Fridge Ingredient Recipe Hubs';
  const description =
    'Pick any ingredient in your kitchen — eggs, chicken breast, salmon, canned tuna, ground beef, plantain, rice, sweet potato, tofu, chickpeas — and get 15-minute video recipes.';

  return {
    metadataBase: new URL(origin),
    title,
    description,
    alternates: { canonical: `${origin}/ingredients` },
    openGraph: {
      siteName: 'Mama Dish',
      title: `${title} — Mama Dish`,
      description,
      url: `${origin}/ingredients`,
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

export default async function IngredientsIndexPage() {
  const reqHeaders = await headers();
  const origin = getRequestSiteOrigin(reqHeaders);

  const itemListSchema = {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: 'Cook by Ingredient — Mama Dish',
    itemListElement: INGREDIENT_HUBS.map((hub, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      name: `${hub.name} Recipes & Quick Meal Ideas`,
      url: `${origin}/ingredients/${hub.slug}`,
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
          <p className="doc-eyebrow">Pantry &amp; Fridge Finder &middot; Zero Food Waste</p>
          <h1 className="doc-h1">What’s sitting in your kitchen right now?</h1>
          <p className="doc-lead">
            Tap any staple below to see fast 10-to-20 minute recipes, macro notes, and best flavor pairings — or point Mama’s AI camera straight at your fridge shelves.
          </p>
          <div className="doc-actions">
            <Link href="/" className="doc-btn-primary" style={{ gap: 6 }}>
              <ScanLine size={15} />
              <span>Open Feed &amp; Scan My Fridge</span>
            </Link>
            <Link href="/ideas" className="doc-btn-ghost">
              Trending Meal Ideas
            </Link>
          </div>
        </div>

        <hr className="doc-hr" />

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(255px, 1fr))',
            gap: 13,
          }}
        >
          {INGREDIENT_HUBS.map((hub) => (
            <Link
              key={hub.slug}
              href={`/ingredients/${hub.slug}`}
              style={{
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                gap: 8,
                padding: 17,
                borderRadius: 18,
                background: '#FFFFFF',
                border: '1px solid rgba(36, 40, 32, 0.08)',
                textDecoration: 'none',
                color: '#242820',
              }}
            >
              <div>
                <strong
                  style={{
                    display: 'block',
                    fontFamily: 'var(--font-serif), Georgia, serif',
                    fontSize: 20,
                    marginBottom: 4,
                  }}
                >
                  {hub.name}
                </strong>
                <span style={{ display: 'block', fontSize: 12.5, color: '#58673A', fontWeight: 700, marginBottom: 6 }}>
                  {hub.proteinNote}
                </span>
                <p style={{ margin: 0, fontSize: 13, color: '#666B5F', lineHeight: 1.45 }}>
                  {hub.pairings.slice(0, 2).join(' · ')}
                </p>
              </div>
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                  fontSize: 12.5,
                  fontWeight: 800,
                  color: '#58673A',
                }}
              >
                <span>View {hub.name} recipes</span>
                <ArrowRight size={13} />
              </span>
            </Link>
          ))}
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
