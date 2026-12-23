import type { Metadata } from 'next';
import { headers } from 'next/headers';
import Link from 'next/link';
import { ArrowRight, Clock, Flame, ScanLine, Utensils } from 'lucide-react';
import { SiteFooter } from '@/components/SiteFooter';
import { SiteHeader } from '@/components/SiteHeader';
import { getAllCatalogMeals } from '@/lib/server/catalog';
import { getDynamicFoodPhotoPool } from '@/lib/server/geo';
import { getRequestSiteOrigin, SEO_TOPICS } from '@/lib/server/seo';

export async function generateMetadata(): Promise<Metadata> {
  const reqHeaders = await headers();
  const origin = getRequestSiteOrigin(reqHeaders);
  const title = 'Explore Quick Recipes, Meal Planners & Goal-Tuned Food Videos';
  const description =
    'Browse 15-minute recipes, high-protein gym meals, budget dinner ideas, AI fridge scanner guides, clear skin meals, and cultural home cooking on Mama Dish.';

  return {
    metadataBase: new URL(origin),
    title,
    description,
    alternates: { canonical: `${origin}/explore` },
    openGraph: {
      siteName: 'Mama Dish',
      title: `${title} — Mama Dish`,
      description,
      url: `${origin}/explore`,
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

export default async function ExploreHubPage() {
  const [reqHeaders, photoPool] = await Promise.all([
    headers(),
    getDynamicFoodPhotoPool(),
  ]);
  const origin = getRequestSiteOrigin(reqHeaders);
  const allRecipes = getAllCatalogMeals(photoPool);

  const itemListSchema = {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: 'Mama Dish Meal Guides & Quick Recipes',
    itemListElement: [
      ...SEO_TOPICS.map((t, idx) => ({
        '@type': 'ListItem',
        position: idx + 1,
        name: t.title,
        url: `${origin}/explore/${t.slug}`,
      })),
      ...allRecipes.slice(0, 18).map((r, idx) => ({
        '@type': 'ListItem',
        position: SEO_TOPICS.length + idx + 1,
        name: r.meal.title,
        url: `${origin}/recipe/${r.meal.id}`,
      })),
    ],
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
          <p className="doc-eyebrow">Recipes &middot; Meal Planner &middot; AI Kitchen Tools</p>
          <h1 className="doc-h1">What are we cooking tonight?</h1>
          <p className="doc-lead">
            Explore goal-tuned meal guides, 15-minute one-pan recipes, weekly budget dinner plans, and AI fridge-to-recipe tools — or jump straight into the live video feed.
          </p>
          <div className="doc-actions">
            <Link href="/" className="doc-btn-primary" style={{ gap: 6 }}>
              <span>Watch Live Food Feed</span>
              <ArrowRight size={15} />
            </Link>
            <a
              href="https://play.google.com/store/apps/details?id=com.mamakitchen.app"
              target="_blank"
              rel="noopener noreferrer"
              className="doc-btn-ghost"
            >
              Get Mobile App
            </a>
          </div>
        </div>

        <hr className="doc-hr" />

        <section aria-labelledby="guides-heading" style={{ marginBottom: 42 }}>
          <h2
            id="guides-heading"
            style={{
              fontFamily: 'var(--font-serif), Georgia, serif',
              fontSize: 24,
              marginBottom: 16,
              color: '#242820',
            }}
          >
            Popular Meal Guides &amp; Goals
          </h2>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(270px, 1fr))',
              gap: 14,
            }}
          >
            {SEO_TOPICS.map((topic) => (
              <Link
                key={topic.slug}
                href={`/explore/${topic.slug}`}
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
                      display: 'block',
                      fontSize: 11,
                      fontWeight: 800,
                      letterSpacing: '0.6px',
                      textTransform: 'uppercase',
                      color: '#58673A',
                      marginBottom: 6,
                    }}
                  >
                    {topic.eyebrow}
                  </span>
                  <strong
                    style={{
                      display: 'block',
                      fontFamily: 'var(--font-serif), Georgia, serif',
                      fontSize: 19,
                      lineHeight: 1.25,
                      marginBottom: 6,
                    }}
                  >
                    {topic.title.split('—')[0].trim()}
                  </strong>
                  <p style={{ margin: 0, fontSize: 13.5, lineHeight: 1.5, color: '#666B5F' }}>
                    {topic.description}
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
                  <span>Explore guide</span>
                  <ArrowRight size={14} />
                </span>
              </Link>
            ))}
          </div>
        </section>

        <section aria-labelledby="recipes-heading">
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 10,
              marginBottom: 16,
            }}
          >
            <h2
              id="recipes-heading"
              style={{
                fontFamily: 'var(--font-serif), Georgia, serif',
                fontSize: 24,
                margin: 0,
                color: '#242820',
              }}
            >
              Fast Home-Cooked Recipes
            </h2>
            <span style={{ fontSize: 13, color: '#666B5F', fontWeight: 600 }}>
              <ScanLine size={14} style={{ verticalAlign: 'text-bottom', marginRight: 5 }} />
              Every recipe opens with video &amp; step timers
            </span>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(250px, 1fr))',
              gap: 14,
            }}
          >
            {allRecipes.map(({ goal, goalLabel, meal }) => (
              <Link
                key={`${goal}-${meal.id}`}
                href={`/recipe/${meal.id}`}
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  borderRadius: 20,
                  overflow: 'hidden',
                  background: '#FFFFFF',
                  border: '1px solid rgba(36, 40, 32, 0.08)',
                  textDecoration: 'none',
                  color: '#242820',
                }}
              >
                <div style={{ height: 150, background: '#ECE8DF', overflow: 'hidden' }}>
                  <img
                    src={meal.poster}
                    alt={meal.title}
                    loading="lazy"
                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                  />
                </div>
                <div style={{ padding: 15, display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                      fontSize: 11.5,
                      fontWeight: 700,
                      color: '#58673A',
                    }}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                      <Flame size={12} />
                      {goalLabel}
                    </span>
                    <span>&middot;</span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                      <Clock size={12} />
                      {meal.time} min
                    </span>
                  </div>
                  <strong
                    style={{
                      fontFamily: 'var(--font-serif), Georgia, serif',
                      fontSize: 18,
                      lineHeight: 1.25,
                    }}
                  >
                    {meal.title}
                  </strong>
                  <span style={{ fontSize: 12.5, color: '#666B5F' }}>
                    <Utensils size={12} style={{ verticalAlign: 'text-bottom', marginRight: 4 }} />
                    {meal.ingredients.slice(0, 3).map((i) => i[0]).join(', ')}
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
