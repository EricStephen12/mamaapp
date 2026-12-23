import type { Metadata } from 'next';
import { headers } from 'next/headers';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowRight, Clock, Flame, Play } from 'lucide-react';
import { SiteFooter } from '@/components/SiteFooter';
import { SiteHeader } from '@/components/SiteHeader';
import { formatLocalMealCost } from '@/lib/countries';
import { getGoalLabel } from '@/lib/server/catalog';
import {
  detectVisitorCountryFromHeaders,
  getDynamicFoodPhotoPool,
} from '@/lib/server/geo';
import {
  getIngredientHubBySlug,
  getRecipesForIngredient,
  INGREDIENT_HUBS,
} from '@/lib/server/programmaticSeo';
import { getRequestSiteOrigin } from '@/lib/server/seo';

interface IngredientPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: IngredientPageProps): Promise<Metadata> {
  const [{ slug }, reqHeaders] = await Promise.all([params, headers()]);
  const hub = getIngredientHubBySlug(slug);
  const origin = getRequestSiteOrigin(reqHeaders);
  if (!hub) return { title: 'Ingredient Not Found' };

  const title = `What to Cook With ${hub.name} — Fast 15-Minute Healthy Recipes`;
  const description = `Have ${hub.name.toLowerCase()} at home? Make 10-to-20 minute high-flavor plates (${hub.pairings
    .slice(0, 3)
    .join(', ')}). ${hub.proteinNote}. Watch cooking videos on Mama Dish.`;

  return {
    metadataBase: new URL(origin),
    title,
    description,
    keywords: [
      `what to cook with ${hub.name.toLowerCase()}`,
      `quick ${hub.name.toLowerCase()} dinner ideas`,
      `healthy ${hub.name.toLowerCase()} recipes`,
      `15 minute ${hub.name.toLowerCase()} meals`,
      ...hub.pairings.map((p) => p.toLowerCase()),
    ],
    alternates: { canonical: `${origin}/ingredients/${hub.slug}` },
    openGraph: {
      siteName: 'Mama Dish',
      title: `${title} — Mama Dish`,
      description,
      url: `${origin}/ingredients/${hub.slug}`,
      type: 'article',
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

export default async function IngredientDetailPage({ params }: IngredientPageProps) {
  const [{ slug }, reqHeaders, photoPool] = await Promise.all([
    params,
    headers(),
    getDynamicFoodPhotoPool(),
  ]);
  const hub = getIngredientHubBySlug(slug);
  if (!hub) notFound();

  const origin = getRequestSiteOrigin(reqHeaders);
  const country = detectVisitorCountryFromHeaders(reqHeaders);
  const recipes = getRecipesForIngredient(hub, photoPool);
  const goalLabel = getGoalLabel(hub.defaultGoal);
  const feedHref = `/?goal=${encodeURIComponent(hub.defaultGoal)}&q=${encodeURIComponent(
    hub.matchTerms[0]
  )}`;
  const otherIngredients = INGREDIENT_HUBS.filter((i) => i.slug !== hub.slug).slice(0, 14);

  const faqs = [
    {
      q: `What can I make fast with ${hub.name.toLowerCase()} tonight?`,
      a: `Top 15-minute combinations include ${hub.pairings.join(', ')}. Tap any recipe card below or open the live Mama Dish video feed to watch and cook immediately.`,
    },
    {
      q: `Why is ${hub.name.toLowerCase()} great for ${goalLabel}?`,
      a: `${hub.proteinNote}. Mama’s kitchen tip: ${hub.budgetTip}`,
    },
  ];

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Mama Dish', item: `${origin}/` },
          { '@type': 'ListItem', position: 2, name: 'Ingredients', item: `${origin}/ingredients` },
          { '@type': 'ListItem', position: 3, name: hub.name, item: `${origin}/ingredients/${hub.slug}` },
        ],
      },
      {
        '@type': 'ItemList',
        name: `Quick Recipes With ${hub.name}`,
        itemListElement: recipes.map((r, idx) => ({
          '@type': 'ListItem',
          position: idx + 1,
          name: r.meal.title,
          url: `${origin}/recipe/${r.slug}`,
        })),
      },
      {
        '@type': 'FAQPage',
        mainEntity: faqs.map((f) => ({
          '@type': 'Question',
          name: f.q,
          acceptedAnswer: { '@type': 'Answer', text: f.a },
        })),
      },
    ],
  };

  return (
    <div className="doc-shell">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <SiteHeader active="explore" />

      <main className="doc-main" style={{ maxWidth: 900 }}>
        <div className="doc-about-head">
          <p className="doc-eyebrow">Cook With What You Have &middot; {hub.proteinNote}</p>
          <h1 className="doc-h1">Fast, high-flavor meals with {hub.name}</h1>
          <p className="doc-lead">{hub.budgetTip}</p>
          <div className="doc-actions">
            <Link href={feedHref} className="doc-btn-primary" style={{ gap: 7 }}>
              <Play size={14} fill="#FFFFFF" />
              <span>Watch {hub.name} Video Feed</span>
            </Link>
            <Link href="/ingredients" className="doc-btn-ghost">
              All 36 Ingredients
            </Link>
          </div>
        </div>

        <div
          style={{
            marginTop: 20,
            padding: 18,
            borderRadius: 20,
            background: '#FFFFFF',
            border: '1px solid rgba(36, 40, 32, 0.08)',
          }}
        >
          <strong style={{ display: 'block', fontSize: 12.5, textTransform: 'uppercase', letterSpacing: '0.6px', color: '#58673A', marginBottom: 10 }}>
            Best 15-Minute Kitchen Pairings
          </strong>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {hub.pairings.map((pair) => (
              <span
                key={pair}
                style={{
                  padding: '7px 13px',
                  borderRadius: 999,
                  background: '#FAF7F2',
                  border: '1px solid rgba(36, 40, 32, 0.09)',
                  fontSize: 13,
                  fontWeight: 700,
                  color: '#242820',
                }}
              >
                {pair}
              </span>
            ))}
          </div>
        </div>

        <hr className="doc-hr" />

        <h2
          style={{
            fontFamily: 'var(--font-serif), Georgia, serif',
            fontSize: 24,
            marginBottom: 16,
          }}
        >
          Recipes Using {hub.name}
        </h2>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(248px, 1fr))',
            gap: 14,
            marginBottom: 36,
          }}
        >
          {recipes.map(({ goalLabel: rGoalLabel, meal, slug: rSlug }) => (
            <Link
              key={meal.id}
              href={`/recipe/${rSlug}`}
              style={{
                display: 'flex',
                flexDirection: 'column',
                borderRadius: 18,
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
              <div style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 5 }}>
                <span style={{ fontSize: 11.5, fontWeight: 700, color: '#58673A' }}>
                  <Flame size={12} style={{ verticalAlign: 'text-bottom', marginRight: 3 }} />
                  {rGoalLabel} &middot;{' '}
                  <Clock size={12} style={{ verticalAlign: 'text-bottom', marginRight: 3 }} />
                  {meal.time} min &middot; {formatLocalMealCost(meal.estCostUsd, country)}
                </span>
                <strong style={{ fontFamily: 'var(--font-serif), Georgia, serif', fontSize: 18 }}>
                  {meal.title}
                </strong>
                <span style={{ fontSize: 12.5, color: '#666B5F' }}>
                  {meal.ingredients.slice(0, 3).map((i) => i[0]).join(', ')}
                </span>
              </div>
            </Link>
          ))}
        </div>

        <section style={{ marginBottom: 32 }}>
          <h2 style={{ fontFamily: 'var(--font-serif), Georgia, serif', fontSize: 22, marginBottom: 12 }}>
            {hub.name} Cooking FAQ
          </h2>
          <div style={{ display: 'grid', gap: 12 }}>
            {faqs.map((f) => (
              <div
                key={f.q}
                style={{
                  padding: 16,
                  borderRadius: 18,
                  background: '#FFFFFF',
                  border: '1px solid rgba(36, 40, 32, 0.08)',
                }}
              >
                <strong style={{ display: 'block', fontSize: 15, marginBottom: 5 }}>{f.q}</strong>
                <p style={{ margin: 0, fontSize: 14, lineHeight: 1.55, color: '#666B5F' }}>{f.a}</p>
              </div>
            ))}
          </div>
        </section>

        <section>
          <h3 style={{ fontSize: 12.5, textTransform: 'uppercase', letterSpacing: '0.7px', color: '#666B5F' }}>
            More Kitchen Staples
          </h3>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7, marginTop: 10 }}>
            {otherIngredients.map((item) => (
              <Link
                key={item.slug}
                href={`/ingredients/${item.slug}`}
                style={{
                  padding: '7px 13px',
                  borderRadius: 999,
                  background: '#FFFFFF',
                  border: '1px solid rgba(36, 40, 32, 0.1)',
                  fontSize: 12.5,
                  fontWeight: 700,
                  color: '#242820',
                  textDecoration: 'none',
                }}
              >
                {item.name}
              </Link>
            ))}
            <Link
              href="/ingredients"
              style={{
                padding: '7px 13px',
                borderRadius: 999,
                background: 'rgba(88, 103, 58, 0.1)',
                fontSize: 12.5,
                fontWeight: 800,
                color: '#58673A',
                textDecoration: 'none',
              }}
            >
              See all 36 &rarr;
            </Link>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
