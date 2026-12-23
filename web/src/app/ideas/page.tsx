import type { Metadata } from 'next';
import { headers } from 'next/headers';
import Link from 'next/link';
import { ArrowRight, Flame } from 'lucide-react';
import { SiteFooter } from '@/components/SiteFooter';
import { SiteHeader } from '@/components/SiteHeader';
import { getGoalLabel } from '@/lib/server/catalog';
import { DISCOVER_IDEA_PAGES } from '@/lib/server/programmaticSeo';
import { getRequestSiteOrigin } from '@/lib/server/seo';

export async function generateMetadata(): Promise<Metadata> {
  const reqHeaders = await headers();
  const origin = getRequestSiteOrigin(reqHeaders);
  const title = 'Trending Meal Ideas, Viral TikTok Recipes & Quick Dinner Searches';
  const description =
    'Browse 60+ trending meal searches on Mama Dish — from lazy 10-minute healthy dinners and viral TikTok bowls to high-protein gym meals, clear skin recipes, and student budget plans.';

  return {
    metadataBase: new URL(origin),
    title,
    description,
    alternates: { canonical: `${origin}/ideas` },
    openGraph: {
      siteName: 'Mama Dish',
      title: `${title} — Mama Dish`,
      description,
      url: `${origin}/ideas`,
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

export default async function IdeasDirectoryPage() {
  const reqHeaders = await headers();
  const origin = getRequestSiteOrigin(reqHeaders);

  const itemListSchema = {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: 'Mama Dish Trending Meal Ideas & Searches',
    itemListElement: DISCOVER_IDEA_PAGES.map((idea, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      name: idea.title,
      url: `${origin}/ideas/${idea.slug}`,
    })),
  };

  return (
    <div className="doc-shell">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(itemListSchema) }}
      />
      <SiteHeader active="explore" />

      <main className="doc-main" style={{ maxWidth: 960 }}>
        <div className="doc-about-head">
          <p className="doc-eyebrow">Discover &middot; Viral Food &middot; Goal-Tuned Ideas</p>
          <h1 className="doc-h1">Trending food &amp; meal searches</h1>
          <p className="doc-lead">
            Jump straight into curated video feeds and 15-minute recipes for every craving, macro target, dietary filter, and budget.
          </p>
          <div className="doc-actions">
            <Link href="/" className="doc-btn-primary" style={{ gap: 6 }}>
              <span>Open Live Food Feed</span>
              <ArrowRight size={15} />
            </Link>
            <Link href="/ingredients" className="doc-btn-ghost">
              Cook by Ingredient
            </Link>
            <Link href="/cuisines" className="doc-btn-ghost">
              By Country &amp; Currency
            </Link>
          </div>
        </div>

        <hr className="doc-hr" />

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(275px, 1fr))',
            gap: 14,
          }}
        >
          {DISCOVER_IDEA_PAGES.map((idea) => (
            <Link
              key={idea.slug}
              href={`/ideas/${idea.slug}`}
              style={{
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                gap: 10,
                padding: 18,
                borderRadius: 20,
                background: '#FFFFFF',
                border: '1px solid rgba(36, 40, 32, 0.08)',
                textDecoration: 'none',
                color: '#242820',
              }}
            >
              <div>
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                    fontSize: 11,
                    fontWeight: 800,
                    textTransform: 'uppercase',
                    letterSpacing: '0.5px',
                    color: '#58673A',
                    marginBottom: 6,
                  }}
                >
                  <Flame size={12} />
                  {getGoalLabel(idea.goal)}
                </span>
                <strong
                  style={{
                    display: 'block',
                    fontFamily: 'var(--font-serif), Georgia, serif',
                    fontSize: 18.5,
                    lineHeight: 1.25,
                    marginBottom: 6,
                  }}
                >
                  {idea.title.split('—')[0].trim()}
                </strong>
                <p style={{ margin: 0, fontSize: 13.5, lineHeight: 1.5, color: '#666B5F' }}>
                  {idea.description}
                </p>
              </div>
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                  fontSize: 13,
                  fontWeight: 800,
                  color: '#58673A',
                }}
              >
                <span>See plates &amp; videos</span>
                <ArrowRight size={14} />
              </span>
            </Link>
          ))}
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
