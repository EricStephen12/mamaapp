import type { Metadata } from 'next';
import { headers } from 'next/headers';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowRight, Check, Clock, Play } from 'lucide-react';
import { SiteFooter } from '@/components/SiteFooter';
import { SiteHeader } from '@/components/SiteHeader';
import { formatLocalMealCost } from '@/lib/countries';
import { getGoalLabel, slugifyMealTitle } from '@/lib/server/catalog';
import {
  detectVisitorCountryFromHeaders,
  getDynamicFoodPhotoPool,
} from '@/lib/server/geo';
import {
  DISCOVER_IDEA_PAGES,
  getDiscoverIdeaBySlug,
  getMealsForDiscoverIdea,
  INGREDIENT_HUBS,
} from '@/lib/server/programmaticSeo';
import { getRequestSiteOrigin } from '@/lib/server/seo';

interface IdeaPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: IdeaPageProps): Promise<Metadata> {
  const [{ slug }, reqHeaders] = await Promise.all([params, headers()]);
  const idea = getDiscoverIdeaBySlug(slug);
  const origin = getRequestSiteOrigin(reqHeaders);
  if (!idea) return { title: 'Meal Idea Not Found' };

  return {
    metadataBase: new URL(origin),
    title: idea.title,
    description: idea.description,
    keywords: idea.keywords,
    alternates: { canonical: `${origin}/ideas/${idea.slug}` },
    openGraph: {
      siteName: 'Mama Dish',
      title: `${idea.title} — Mama Dish`,
      description: idea.description,
      url: `${origin}/ideas/${idea.slug}`,
      type: 'article',
      images: [{ url: `${origin}/og-banner.png`, width: 1200, height: 630, alt: idea.title }],
    },
    twitter: {
      card: 'summary_large_image',
      title: `${idea.title} — Mama Dish`,
      description: idea.description,
      images: [`${origin}/og-banner.png`],
    },
  };
}

export default async function DiscoverIdeaDetailPage({ params }: IdeaPageProps) {
  const [{ slug }, reqHeaders, photoPool] = await Promise.all([
    params,
    headers(),
    getDynamicFoodPhotoPool(),
  ]);
  const idea = getDiscoverIdeaBySlug(slug);
  if (!idea) notFound();

  const origin = getRequestSiteOrigin(reqHeaders);
  const visitorCountry = idea.countryHint || detectVisitorCountryFromHeaders(reqHeaders);
  const meals = getMealsForDiscoverIdea(idea, visitorCountry, photoPool);
  const goalLabel = getGoalLabel(idea.goal);

  const feedQs = new URLSearchParams({ goal: idea.goal });
  if (idea.period !== 'all') feedQs.set('period', idea.period);
  if (idea.filterTerm) feedQs.set('q', idea.filterTerm);
  if (idea.countryHint) feedQs.set('country', idea.countryHint);
  const feedHref = `/?${feedQs.toString()}`;

  const relatedIdeas = DISCOVER_IDEA_PAGES.filter(
    (p) => p.slug !== idea.slug && (p.goal === idea.goal || p.period === idea.period)
  ).slice(0, 6);

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Mama Dish', item: `${origin}/` },
          { '@type': 'ListItem', position: 2, name: 'Discover Ideas', item: `${origin}/ideas` },
          { '@type': 'ListItem', position: 3, name: idea.title, item: `${origin}/ideas/${idea.slug}` },
        ],
      },
      {
        '@type': 'ItemList',
        name: idea.title,
        itemListElement: meals.map((m, idx) => ({
          '@type': 'ListItem',
          position: idx + 1,
          name: m.title,
          url: `${origin}/recipe/${slugifyMealTitle(m.title)}`,
        })),
      },
      ...(idea.faqs.length
        ? [
            {
              '@type': 'FAQPage',
              mainEntity: idea.faqs.map((f) => ({
                '@type': 'Question',
                name: f.q,
                acceptedAnswer: { '@type': 'Answer', text: f.a },
              })),
            },
          ]
        : []),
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
          <p className="doc-eyebrow">{idea.eyebrow}</p>
          <h1 className="doc-h1">{idea.h1}</h1>
          <p className="doc-lead">{idea.description}</p>
          <div className="doc-actions">
            <Link href={feedHref} className="doc-btn-primary" style={{ gap: 7 }}>
              <Play size={14} fill="#FFFFFF" />
              <span>Watch Live {goalLabel} Video Feed</span>
            </Link>
            <Link href="/ideas" className="doc-btn-ghost">
              All Trending Ideas
            </Link>
          </div>
        </div>

        <div
          style={{
            marginTop: 22,
            padding: 20,
            borderRadius: 22,
            background: '#FFFFFF',
            border: '1px solid rgba(36, 40, 32, 0.08)',
            display: 'grid',
            gap: 10,
          }}
        >
          {idea.bullets.map((b) => (
            <div
              key={b}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                fontSize: 14.5,
                fontWeight: 600,
                color: '#242820',
              }}
            >
              <span
                style={{
                  width: 22,
                  height: 22,
                  borderRadius: 11,
                  background: 'rgba(88, 103, 58, 0.14)',
                  color: '#58673A',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <Check size={13} />
              </span>
              <span>{b}</span>
            </div>
          ))}
        </div>

        <hr className="doc-hr" />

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
            style={{
              fontFamily: 'var(--font-serif), Georgia, serif',
              fontSize: 24,
              margin: 0,
              color: '#242820',
            }}
          >
            Top {goalLabel} Plates to Cook Now
          </h2>
          <Link
            href={feedHref}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5,
              fontSize: 13.5,
              fontWeight: 800,
              color: '#58673A',
              textDecoration: 'none',
            }}
          >
            <span>Swipe all in video feed</span>
            <ArrowRight size={14} />
          </Link>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(248px, 1fr))',
            gap: 14,
            marginBottom: 36,
          }}
        >
          {meals.map((meal) => {
            const rSlug = slugifyMealTitle(meal.title);
            const cost = formatLocalMealCost(meal.estCostUsd, visitorCountry);
            return (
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
                    <Clock size={12} style={{ verticalAlign: 'text-bottom', marginRight: 4 }} />
                    {meal.time} min &middot; {cost}
                  </span>
                  <strong style={{ fontFamily: 'var(--font-serif), Georgia, serif', fontSize: 18 }}>
                    {meal.title}
                  </strong>
                  <span style={{ fontSize: 12.5, color: '#666B5F' }}>
                    {meal.ingredients.slice(0, 3).map((i) => i[0]).join(', ')}
                  </span>
                </div>
              </Link>
            );
          })}
        </div>

        {idea.faqs.length > 0 && (
          <section style={{ marginBottom: 34 }}>
            <h2
              style={{
                fontFamily: 'var(--font-serif), Georgia, serif',
                fontSize: 22,
                marginBottom: 12,
              }}
            >
              Quick Answers
            </h2>
            <div style={{ display: 'grid', gap: 12 }}>
              {idea.faqs.map((faq) => (
                <div
                  key={faq.q}
                  style={{
                    padding: 16,
                    borderRadius: 18,
                    background: '#FFFFFF',
                    border: '1px solid rgba(36, 40, 32, 0.08)',
                  }}
                >
                  <strong style={{ display: 'block', fontSize: 15, marginBottom: 5 }}>
                    {faq.q}
                  </strong>
                  <p style={{ margin: 0, fontSize: 14, lineHeight: 1.55, color: '#666B5F' }}>
                    {faq.a}
                  </p>
                </div>
              ))}
            </div>
          </section>
        )}

        <section style={{ marginBottom: 26 }}>
          <h3 style={{ fontSize: 12.5, textTransform: 'uppercase', letterSpacing: '0.7px', color: '#666B5F' }}>
            Related Searches
          </h3>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
            {relatedIdeas.map((ri) => (
              <Link
                key={ri.slug}
                href={`/ideas/${ri.slug}`}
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
                {ri.title.split('—')[0].split('(')[0].trim()}
              </Link>
            ))}
          </div>
        </section>

        <section>
          <h3 style={{ fontSize: 12.5, textTransform: 'uppercase', letterSpacing: '0.7px', color: '#666B5F' }}>
            Browse by Ingredient
          </h3>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7, marginTop: 10 }}>
            {INGREDIENT_HUBS.slice(0, 12).map((ing) => (
              <Link
                key={ing.slug}
                href={`/ingredients/${ing.slug}`}
                style={{
                  padding: '6px 12px',
                  borderRadius: 999,
                  background: 'rgba(88, 103, 58, 0.09)',
                  fontSize: 12.5,
                  fontWeight: 700,
                  color: '#58673A',
                  textDecoration: 'none',
                }}
              >
                {ing.name} Recipes
              </Link>
            ))}
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
