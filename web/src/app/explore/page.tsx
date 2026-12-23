import type { Metadata } from 'next';
import { headers } from 'next/headers';
import Link from 'next/link';
import { ArrowRight, Clock, Flame, Globe, ScanLine, Utensils } from 'lucide-react';
import { SiteFooter } from '@/components/SiteFooter';
import { SiteHeader } from '@/components/SiteHeader';
import { getAllCatalogMeals } from '@/lib/server/catalog';
import { getDynamicFoodPhotoPool } from '@/lib/server/geo';
import {
  DISCOVER_IDEA_PAGES,
  getAllCountrySeoHubs,
  INGREDIENT_HUBS,
} from '@/lib/server/programmaticSeo';
import { getRequestSiteOrigin, SEO_TOPICS } from '@/lib/server/seo';

export async function generateMetadata(): Promise<Metadata> {
  const reqHeaders = await headers();
  const origin = getRequestSiteOrigin(reqHeaders);
  const title = 'Explore Viral Food Videos, 15-Minute Recipes, Pantry Finder & Meal Planners';
  const description =
    'Discover 240+ goal-tuned meal guides, viral TikTok recipes, fridge ingredient finders, high-protein gym dinners, clear skin meals, and 34-country budget meal planners on Mama Dish.';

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
  const dedupedRecipes = allRecipes.filter(
    (entry, idx, arr) => arr.findIndex((x) => x.slug === entry.slug) === idx
  );
  const countryHubs = getAllCountrySeoHubs();

  const itemListSchema = {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: 'Mama Dish Meal Guides, Trending Ideas & Quick Recipes',
    itemListElement: [
      ...SEO_TOPICS.map((t, idx) => ({
        '@type': 'ListItem',
        position: idx + 1,
        name: t.title,
        url: `${origin}/explore/${t.slug}`,
      })),
      ...dedupedRecipes.slice(0, 24).map((r, idx) => ({
        '@type': 'ListItem',
        position: SEO_TOPICS.length + idx + 1,
        name: r.meal.title,
        url: `${origin}/recipe/${r.slug}`,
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

      <main className="doc-main" style={{ maxWidth: 960 }}>
        <div className="doc-about-head">
          <p className="doc-eyebrow">Recipes &middot; Viral Food &middot; Meal Planner &middot; AI Fridge Scanner</p>
          <h1 className="doc-h1">What are we cooking tonight?</h1>
          <p className="doc-lead">
            Explore 80+ fast home recipes, 60+ trending food &amp; macro searches, 36 pantry ingredient hubs, and local-currency meal planners across 34 countries.
          </p>
          <div className="doc-actions">
            <Link href="/" className="doc-btn-primary" style={{ gap: 6 }}>
              <span>Watch Live Food Feed</span>
              <ArrowRight size={15} />
            </Link>
            <Link href="/ideas" className="doc-btn-ghost">
              Trending Searches
            </Link>
            <Link href="/ingredients" className="doc-btn-ghost">
              By Ingredient
            </Link>
            <Link href="/cuisines" className="doc-btn-ghost">
              By Country
            </Link>
          </div>
        </div>

        <hr className="doc-hr" />

        {/* 1. TRENDING TIKTOK-STYLE SEARCH PILLS */}
        <section aria-labelledby="trending-heading" style={{ marginBottom: 38 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
            <h2
              id="trending-heading"
              style={{
                fontFamily: 'var(--font-serif), Georgia, serif',
                fontSize: 23,
                margin: 0,
                color: '#242820',
              }}
            >
              Trending Food &amp; Diet Searches
            </h2>
            <Link
              href="/ideas"
              style={{ fontSize: 13, fontWeight: 800, color: '#58673A', textDecoration: 'none' }}
            >
              View all {DISCOVER_IDEA_PAGES.length} &rarr;
            </Link>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {DISCOVER_IDEA_PAGES.slice(0, 26).map((idea) => (
              <Link
                key={idea.slug}
                href={`/ideas/${idea.slug}`}
                style={{
                  padding: '8px 13px',
                  borderRadius: 999,
                  background: '#FFFFFF',
                  border: '1px solid rgba(36, 40, 32, 0.1)',
                  fontSize: 13,
                  fontWeight: 700,
                  color: '#242820',
                  textDecoration: 'none',
                }}
              >
                {idea.title.split('—')[0].split('(')[0].trim()}
              </Link>
            ))}
          </div>
        </section>

        {/* 2. COOK BY INGREDIENT */}
        <section aria-labelledby="ing-heading" style={{ marginBottom: 38 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
            <h2
              id="ing-heading"
              style={{
                fontFamily: 'var(--font-serif), Georgia, serif',
                fontSize: 23,
                margin: 0,
                color: '#242820',
              }}
            >
              Cook With What’s in Your Fridge
            </h2>
            <Link
              href="/ingredients"
              style={{ fontSize: 13, fontWeight: 800, color: '#58673A', textDecoration: 'none' }}
            >
              All {INGREDIENT_HUBS.length} ingredients &rarr;
            </Link>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7 }}>
            {INGREDIENT_HUBS.map((ing) => (
              <Link
                key={ing.slug}
                href={`/ingredients/${ing.slug}`}
                style={{
                  padding: '7px 13px',
                  borderRadius: 999,
                  background: 'rgba(88, 103, 58, 0.1)',
                  fontSize: 12.5,
                  fontWeight: 700,
                  color: '#58673A',
                  textDecoration: 'none',
                }}
              >
                {ing.name}
              </Link>
            ))}
          </div>
        </section>

        {/* 3. CORE GOAL & TOOL GUIDES */}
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
            Core Meal Planners &amp; Body Goals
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

        {/* 4. ALL VIRAL & REGIONAL RECIPES */}
        <section aria-labelledby="recipes-heading" style={{ marginBottom: 42 }}>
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
              Fast Home-Cooked Recipes ({dedupedRecipes.length})
            </h2>
            <span style={{ fontSize: 13, color: '#666B5F', fontWeight: 600 }}>
              <ScanLine size={14} style={{ verticalAlign: 'text-bottom', marginRight: 5 }} />
              Every recipe opens with video &amp; step timers
            </span>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(248px, 1fr))',
              gap: 14,
            }}
          >
            {dedupedRecipes.map(({ goalLabel, meal, slug }) => (
              <Link
                key={slug}
                href={`/recipe/${slug}`}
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
                <div style={{ height: 148, background: '#ECE8DF', overflow: 'hidden' }}>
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

        {/* 5. LOCAL MEAL PLANNERS BY COUNTRY */}
        <section aria-labelledby="countries-heading">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
            <h2
              id="countries-heading"
              style={{
                fontFamily: 'var(--font-serif), Georgia, serif',
                fontSize: 22,
                margin: 0,
                color: '#242820',
              }}
            >
              <Globe size={18} style={{ verticalAlign: 'text-bottom', marginRight: 7, color: '#58673A' }} />
              Local Meal Planners by Country &amp; Currency
            </h2>
            <Link
              href="/cuisines"
              style={{ fontSize: 13, fontWeight: 800, color: '#58673A', textDecoration: 'none' }}
            >
              All 34 countries &rarr;
            </Link>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7 }}>
            {countryHubs.map((h) => (
              <Link
                key={h.country.id}
                href={`/cuisines/${h.slug}`}
                style={{
                  padding: '6px 12px',
                  borderRadius: 999,
                  background: '#FFFFFF',
                  border: '1px solid rgba(36, 40, 32, 0.09)',
                  fontSize: 12.5,
                  fontWeight: 700,
                  color: '#242820',
                  textDecoration: 'none',
                }}
              >
                {h.country.name} ({h.country.currencySymbol})
              </Link>
            ))}
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
