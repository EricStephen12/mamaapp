import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, ArrowRight, Clock, Globe2, ScanLine, Users } from 'lucide-react';
import { FunnelTracker } from '@/components/FunnelTracker';
import { MamaPlatePlaceholder } from '@/components/MamaPlatePlaceholder';
import { SiteFooter } from '@/components/SiteFooter';
import { SiteHeader } from '@/components/SiteHeader';
import {
  COOK_GUIDES,
  COOK_GUIDE_INTENTS,
  getCookGuideBySlug,
  getRelatedCookGuides,
} from '@/lib/server/cookGuides';
import {
  BRAND_NAME,
  BRAND_SOCIAL_IMAGE,
  getCanonicalSiteUrl,
  getEnAlternates,
  TEAM_NAME,
} from '@/lib/server/siteConfig';

interface CookGuidePageProps {
  params: Promise<{ slug: string }>;
}

export function generateStaticParams() {
  return COOK_GUIDES.map((g) => ({ slug: g.slug }));
}

export async function generateMetadata({ params }: CookGuidePageProps): Promise<Metadata> {
  const { slug } = await params;
  const guide = getCookGuideBySlug(slug);
  if (!guide) {
    return { title: 'Guide Not Found', robots: { index: false, follow: true } };
  }

  return {
    title: guide.seoTitle,
    description: guide.metaDescription,
    alternates: getEnAlternates(`/cook/${guide.slug}`),
    openGraph: {
      siteName: BRAND_NAME,
      title: `${guide.seoTitle} | ${BRAND_NAME}`,
      description: guide.metaDescription,
      url: `${getCanonicalSiteUrl()}/cook/${guide.slug}`,
      type: 'article',
      images: [
        {
          url: BRAND_SOCIAL_IMAGE,
          width: 1200,
          height: 630,
          alt: `${guide.title} — ${BRAND_NAME}`,
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title: guide.seoTitle,
      description: guide.metaDescription,
      images: [BRAND_SOCIAL_IMAGE],
    },
  };
}

export default async function CookGuidePage({ params }: CookGuidePageProps) {
  const { slug } = await params;
  const guide = getCookGuideBySlug(slug);
  if (!guide) notFound();

  const origin = getCanonicalSiteUrl();
  const related = getRelatedCookGuides(guide);
  const intentMeta = COOK_GUIDE_INTENTS[guide.intent];
  const hubHref =
    guide.intent === 'meal_time'
      ? '/meal-time'
      : guide.intent === 'budget'
      ? '/budget'
      : guide.intent === 'cuisine'
      ? '/cuisines'
      : '/ingredients';

  // Valid Recipe JSON-LD:
  // - NO fake ratings or reviews
  // - NO `image` property until cleared dish photos are provided by the owner
  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: `${origin}/` },
          { '@type': 'ListItem', position: 2, name: intentMeta.label, item: `${origin}${hubHref}` },
          { '@type': 'ListItem', position: 3, name: guide.title, item: `${origin}/cook/${guide.slug}` },
        ],
      },
      {
        '@type': 'Recipe',
        name: guide.title,
        description: guide.summary,
        author: { '@type': 'Organization', name: TEAM_NAME },
        datePublished: guide.updatedAt,
        dateModified: guide.updatedAt,
        prepTime: `PT${guide.prepMinutes}M`,
        cookTime: `PT${guide.cookMinutes}M`,
        totalTime: `PT${guide.prepMinutes + guide.cookMinutes}M`,
        recipeYield: guide.servings,
        recipeCategory: guide.mealTime,
        recipeCuisine: guide.regionLabel,
        recipeIngredient: guide.ingredients.map((i) => `${i.amount} ${i.item}`),
        recipeInstructions: guide.steps.map((text, idx) => ({
          '@type': 'HowToStep',
          position: idx + 1,
          text,
        })),
      },
    ],
  };

  return (
    <div className="doc-shell" style={{ background: '#FAF7F2', color: '#242820' }}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <FunnelTracker source={`/cook/${guide.slug}`} />
      <SiteHeader active="cook" />

      <main className="doc-main" style={{ maxWidth: 800, paddingTop: 28, paddingBottom: 64 }}>
        <Link
          href={hubHref}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 5,
            fontSize: 13,
            fontWeight: 700,
            color: '#58673A',
            textDecoration: 'none',
            marginBottom: 16,
          }}
        >
          <ArrowLeft size={14} />
          <span>{intentMeta.label}</span>
        </Link>

        {/* Honest Draft Notice */}
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 8,
            padding: '5px 12px',
            borderRadius: 999,
            background: '#ECE8DF',
            color: '#52574C',
            fontSize: 12,
            fontWeight: 700,
            marginBottom: 14,
            marginLeft: 12,
          }}
        >
          Draft guide &middot; awaiting review
        </div>

        <article
          style={{
            background: '#FFFFFF',
            borderRadius: 24,
            border: '1px solid rgba(36, 40, 32, 0.08)',
            overflow: 'hidden',
            boxShadow: '0 12px 32px rgba(36, 40, 32, 0.05)',
          }}
        >
          {/* Owned brand placeholder header (no uncleared stock/dish photos) */}
          <div
            style={{
              background: '#161A13',
              padding: '32px 24px',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 12,
              textAlign: 'center',
            }}
          >
            <MamaPlatePlaceholder
              variant="dark"
              iconSize={140}
              style={{ position: 'relative', width: 180, height: 140 }}
            />
            <span style={{ fontSize: 12, color: 'rgba(248, 245, 239, 0.68)' }}>
              Photo slot &middot; Mama Dish branding until original photography is added
            </span>
          </div>

          <div style={{ padding: '26px 24px 30px' }}>
            <h1
              style={{
                margin: '0 0 10px',
                fontFamily: 'var(--font-serif), Georgia, serif',
                fontSize: 'clamp(28px, 4vw, 38px)',
                lineHeight: 1.15,
                color: '#242820',
              }}
            >
              {guide.title}
            </h1>
            <p style={{ margin: '0 0 18px', fontSize: 15.5, lineHeight: 1.6, color: '#52574C' }}>
              {guide.summary}
            </p>

            {/* Quick metadata row */}
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: 10,
                padding: '12px 14px',
                borderRadius: 14,
                background: '#FAF7F2',
                border: '1px solid rgba(36, 40, 32, 0.07)',
                fontSize: 13,
                fontWeight: 600,
                color: '#242820',
                marginBottom: 22,
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <Clock size={14} color="#58673A" />
                Prep {guide.prepMinutes} min &middot; Cook {guide.cookMinutes} min
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <Users size={14} color="#58673A" />
                {guide.servings}
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <Globe2 size={14} color="#58673A" />
                {guide.regionLabel}
              </span>
            </div>

            {/* Primary CTA */}
            <div style={{ marginBottom: 28 }}>
              <Link
                href="/feed?scan=1"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 8,
                  height: 46,
                  padding: '0 22px',
                  borderRadius: 999,
                  background: '#58673A',
                  color: '#FFFFFF',
                  fontSize: 14.5,
                  fontWeight: 800,
                  textDecoration: 'none',
                }}
              >
                <ScanLine size={16} />
                <span>Scan your kitchen</span>
              </Link>
              <span style={{ marginLeft: 12, fontSize: 12.5, color: '#6E7367' }}>
                Match meals to what you actually have right now.
              </span>
            </div>

            {/* Ingredients */}
            <section style={{ marginBottom: 28 }}>
              <h2 style={{ margin: '0 0 12px', fontSize: 20, fontFamily: 'var(--font-serif), Georgia, serif' }}>
                Ingredients
              </h2>
              <ul style={{ margin: 0, paddingLeft: 20, display: 'flex', flexDirection: 'column', gap: 7, fontSize: 15, lineHeight: 1.5, color: '#242820' }}>
                {guide.ingredients.map((ing) => (
                  <li key={ing.item}>
                    <strong>{ing.amount}</strong> {ing.item}
                  </li>
                ))}
              </ul>
            </section>

            {/* Steps */}
            <section style={{ marginBottom: 28 }}>
              <h2 style={{ margin: '0 0 12px', fontSize: 20, fontFamily: 'var(--font-serif), Georgia, serif' }}>
                Steps
              </h2>
              <ol style={{ margin: 0, paddingLeft: 20, display: 'flex', flexDirection: 'column', gap: 11, fontSize: 15, lineHeight: 1.6, color: '#242820' }}>
                {guide.steps.map((step, i) => (
                  <li key={i}>{step}</li>
                ))}
              </ol>
            </section>

            {/* Swaps */}
            <section style={{ marginBottom: 24 }}>
              <h2 style={{ margin: '0 0 10px', fontSize: 18, fontFamily: 'var(--font-serif), Georgia, serif' }}>
                Simple swaps
              </h2>
              <ul style={{ margin: 0, paddingLeft: 20, display: 'flex', flexDirection: 'column', gap: 6, fontSize: 14.5, lineHeight: 1.55, color: '#52574C' }}>
                {guide.swaps.map((s) => (
                  <li key={s}>{s}</li>
                ))}
              </ul>
            </section>

            {/* Storage */}
            <section
              style={{
                padding: '14px 16px',
                borderRadius: 14,
                background: '#FAF7F2',
                border: '1px solid rgba(36, 40, 32, 0.08)',
              }}
            >
              <h2 style={{ margin: '0 0 4px', fontSize: 14, fontWeight: 800, color: '#242820' }}>
                Storage &amp; leftovers
              </h2>
              <p style={{ margin: 0, fontSize: 13.5, lineHeight: 1.5, color: '#52574C' }}>
                {guide.storageNote}
              </p>
            </section>
          </div>
        </article>

        {/* Related guides */}
        {related.length > 0 && (
          <section style={{ marginTop: 34 }}>
            <h2
              style={{
                margin: '0 0 14px',
                fontFamily: 'var(--font-serif), Georgia, serif',
                fontSize: 22,
              }}
            >
              Related guides
            </h2>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                gap: 12,
              }}
            >
              {related.map((r) => (
                <Link
                  key={r.slug}
                  href={`/cook/${r.slug}`}
                  style={{
                    background: '#FFFFFF',
                    border: '1px solid rgba(36, 40, 32, 0.08)',
                    borderRadius: 16,
                    padding: 15,
                    textDecoration: 'none',
                    color: '#242820',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 8,
                  }}
                >
                  <div>
                    <div style={{ fontSize: 11.5, color: '#58673A', fontWeight: 700 }}>
                      {r.prepMinutes + r.cookMinutes} min &middot; {r.mealTime}
                    </div>
                    <strong style={{ fontSize: 14.5 }}>{r.title}</strong>
                  </div>
                  <ArrowRight size={15} color="#58673A" />
                </Link>
              ))}
            </div>
          </section>
        )}
      </main>

      <SiteFooter />
    </div>
  );
}
