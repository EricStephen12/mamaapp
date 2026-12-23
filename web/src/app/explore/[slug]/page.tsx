import type { Metadata } from 'next';
import { headers } from 'next/headers';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowRight, Check, Clock } from 'lucide-react';
import { SiteFooter } from '@/components/SiteFooter';
import { SiteHeader } from '@/components/SiteHeader';
import { getGoalLabel, getMealsForGoal, slugifyMealTitle } from '@/lib/server/catalog';
import {
  detectVisitorCountryFromHeaders,
  getDynamicFoodPhotoPool,
} from '@/lib/server/geo';
import { getRequestSiteOrigin, getSeoTopicBySlug, SEO_TOPICS } from '@/lib/server/seo';

interface TopicPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: TopicPageProps): Promise<Metadata> {
  const [{ slug }, reqHeaders] = await Promise.all([params, headers()]);
  const topic = getSeoTopicBySlug(slug);
  const origin = getRequestSiteOrigin(reqHeaders);
  if (!topic) return { title: 'Meal Guide Not Found' };

  return {
    metadataBase: new URL(origin),
    title: topic.title,
    description: topic.description,
    keywords: topic.keywords,
    alternates: { canonical: `${origin}/explore/${topic.slug}` },
    openGraph: {
      siteName: 'Mama Dish',
      title: `${topic.title} — Mama Dish`,
      description: topic.description,
      url: `${origin}/explore/${topic.slug}`,
      type: 'article',
      images: [
        {
          url: `${origin}/og-banner.png`,
          width: 1200,
          height: 630,
          alt: topic.title,
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title: `${topic.title} — Mama Dish`,
      description: topic.description,
      images: [`${origin}/og-banner.png`],
    },
  };
}

export default async function ExploreTopicPage({ params }: TopicPageProps) {
  const [{ slug }, reqHeaders, photoPool] = await Promise.all([
    params,
    headers(),
    getDynamicFoodPhotoPool(),
  ]);
  const topic = getSeoTopicBySlug(slug);
  if (!topic) notFound();

  const origin = getRequestSiteOrigin(reqHeaders);
  const country = detectVisitorCountryFromHeaders(reqHeaders);
  const sampleMeals = getMealsForGoal(topic.goal, 'all', country, photoPool).slice(0, 8);
  const goalLabel = getGoalLabel(topic.goal);
  const relatedTopics = SEO_TOPICS.filter((t) => t.slug !== topic.slug).slice(0, 4);

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'FAQPage',
        mainEntity: topic.faqs.map((f) => ({
          '@type': 'Question',
          name: f.q,
          acceptedAnswer: {
            '@type': 'Answer',
            text: f.a,
          },
        })),
      },
      {
        '@type': 'ItemList',
        name: topic.title,
        itemListElement: sampleMeals.map((m, idx) => ({
          '@type': 'ListItem',
          position: idx + 1,
          name: m.title,
          url: `${origin}/recipe/${slugifyMealTitle(m.title)}`,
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

      <main className="doc-main" style={{ maxWidth: 880 }}>
        <div className="doc-about-head">
          <p className="doc-eyebrow">{topic.eyebrow}</p>
          <h1 className="doc-h1">{topic.h1}</h1>
          <p className="doc-lead">{topic.description}</p>
          <div className="doc-actions">
            <Link
              href={`/?goal=${encodeURIComponent(topic.goal)}`}
              className="doc-btn-primary"
              style={{ gap: 6 }}
            >
              <span>Open {goalLabel} Video Feed</span>
              <ArrowRight size={15} />
            </Link>
            <Link href="/explore" className="doc-btn-ghost">
              All Meal Guides
            </Link>
          </div>
        </div>

        <div
          style={{
            marginTop: 24,
            padding: 20,
            borderRadius: 22,
            background: '#FFFFFF',
            border: '1px solid rgba(36, 40, 32, 0.08)',
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
          }}
        >
          {topic.highlights.map((h) => (
            <div
              key={h}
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
              <span>{h}</span>
            </div>
          ))}
        </div>

        <hr className="doc-hr" />

        <h2
          style={{
            fontFamily: 'var(--font-serif), Georgia, serif',
            fontSize: 24,
            marginBottom: 16,
            color: '#242820',
          }}
        >
          {goalLabel} Plates You Can Make Tonight
        </h2>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))',
            gap: 14,
            marginBottom: 36,
          }}
        >
          {sampleMeals.map((meal) => (
            <Link
              key={meal.id}
              href={`/recipe/${slugifyMealTitle(meal.title)}`}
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
              <div style={{ height: 145, background: '#ECE8DF', overflow: 'hidden' }}>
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
                  {meal.time} min &middot; {meal.tag}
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

        {topic.faqs.length > 0 && (
          <section style={{ marginBottom: 36 }}>
            <h2
              style={{
                fontFamily: 'var(--font-serif), Georgia, serif',
                fontSize: 22,
                marginBottom: 14,
                color: '#242820',
              }}
            >
              Frequently Asked Questions
            </h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {topic.faqs.map((faq) => (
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

        <section>
          <h3 style={{ fontSize: 13, textTransform: 'uppercase', letterSpacing: '0.7px', color: '#666B5F' }}>
            More Meal Guides
          </h3>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
            {relatedTopics.map((rt) => (
              <Link
                key={rt.slug}
                href={`/explore/${rt.slug}`}
                style={{
                  padding: '8px 14px',
                  borderRadius: 999,
                  background: '#FFFFFF',
                  border: '1px solid rgba(36, 40, 32, 0.1)',
                  fontSize: 13,
                  fontWeight: 700,
                  color: '#242820',
                  textDecoration: 'none',
                }}
              >
                {rt.title.split('—')[0].trim()}
              </Link>
            ))}
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
