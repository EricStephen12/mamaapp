import type { Metadata } from 'next';
import { headers } from 'next/headers';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Clock, Play } from 'lucide-react';
import { SiteFooter } from '@/components/SiteFooter';
import { SiteHeader } from '@/components/SiteHeader';
import { formatCurrencyAmount, formatLocalMealCost } from '@/lib/countries';
import { getMealsForGoal, slugifyMealTitle } from '@/lib/server/catalog';
import { getDynamicFoodPhotoPool } from '@/lib/server/geo';
import {
  getAllCountrySeoHubs,
  getCountrySeoHubBySlug,
} from '@/lib/server/programmaticSeo';
import { getRequestSiteOrigin } from '@/lib/server/seo';

interface CountryPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: CountryPageProps): Promise<Metadata> {
  const [{ slug }, reqHeaders] = await Promise.all([params, headers()]);
  const hub = getCountrySeoHubBySlug(slug);
  const origin = getRequestSiteOrigin(reqHeaders);
  if (!hub) return { title: 'Country Meal Planner Not Found' };

  const c = hub.country;
  const title = `${c.name} Meal Planner, 15-Minute Recipes & Smart Order Guide (${c.currencySymbol} ${c.currencyCode})`;
  const description = `Decide breakfast, lunch, and dinner in ${c.name} in 10 seconds. Cook 15-minute local & viral dishes for ~${hub.homeMealAvgCost}/plate or use Mama Smart Order guides when ordering on ${hub.deliveryApp}.`;

  return {
    metadataBase: new URL(origin),
    title,
    description,
    keywords: [
      `${c.name} meal planner`,
      `budget recipes ${c.name}`,
      `what to cook for dinner in ${c.name}`,
      `cheap healthy meals ${c.name} ${c.currencyCode}`,
      `high protein meals ${c.name}`,
    ],
    alternates: { canonical: `${origin}/cuisines/${hub.slug}` },
    openGraph: {
      siteName: 'Mama Dish',
      title: `${title} — Mama Dish`,
      description,
      url: `${origin}/cuisines/${hub.slug}`,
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

export default async function CountryCuisineDetailPage({ params }: CountryPageProps) {
  const [{ slug }, reqHeaders, photoPool] = await Promise.all([
    params,
    headers(),
    getDynamicFoodPhotoPool(),
  ]);
  const hub = getCountrySeoHubBySlug(slug);
  if (!hub) notFound();

  const origin = getRequestSiteOrigin(reqHeaders);
  const c = hub.country;
  const meals = [
    ...getMealsForGoal('balanced', 'all', c.id, photoPool).slice(0, 5),
    ...getMealsForGoal('muscle_gym', 'all', c.id, photoPool).slice(0, 4),
  ];
  const dedupedMeals = meals.filter(
    (m, i, arr) => arr.findIndex((x) => x.title === m.title) === i
  );
  const weeklyFmt = formatCurrencyAmount(c.defaultWeeklyBudget, c.id);
  const otherCountries = getAllCountrySeoHubs()
    .filter((x) => x.country.id !== c.id)
    .slice(0, 12);

  const faqs = [
    {
      q: `How does Mama Dish work in ${c.name}?`,
      a: `When you open Mama Dish in ${c.name}, your feed automatically serves familiar regional & trending dishes using staples sold in ${c.name} markets (${hub.localStaples
        .slice(0, 5)
        .join(', ')}) and prices every recipe in ${c.currencyCode} (${c.currencySymbol}).`,
    },
    {
      q: `Can I use Mama Dish whether I cook at home or order on ${hub.deliveryApp} in ${c.name}?`,
      a: `Yes! Cook 15-minute home plates averaging ~${hub.homeMealAvgCost}, or flip any dish to "Order / Eat Out" for Mama's Smart Order tweaks and 3-second Plate Snap when ordering on ${hub.deliveryApp} — keeping your ${c.name} goal and ${weeklyFmt} weekly budget on track.`,
    },
  ];

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Mama Dish', item: `${origin}/` },
          { '@type': 'ListItem', position: 2, name: 'Countries & Cuisines', item: `${origin}/cuisines` },
          { '@type': 'ListItem', position: 3, name: c.name, item: `${origin}/cuisines/${hub.slug}` },
        ],
      },
      {
        '@type': 'ItemList',
        name: `Popular Home-Cooked Plates in ${c.name}`,
        itemListElement: dedupedMeals.map((m, idx) => ({
          '@type': 'ListItem',
          position: idx + 1,
          name: m.title,
          url: `${origin}/recipe/${slugifyMealTitle(m.title)}`,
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
          <p className="doc-eyebrow">
            {c.name} &middot; Priced in {c.currencySymbol} {c.currencyCode} &middot; Weekly Target {weeklyFmt}
          </p>
          <h1 className="doc-h1">
            Eat better in {c.name} — cook in 15 mins or order smart.
          </h1>
          <p className="doc-lead">
            Swipe 15-minute cooking videos (~{hub.homeMealAvgCost}/plate) built around real {c.name} grocery staples, or use Mama&apos;s Smart Order guide &amp; 3-second Plate Snap when ordering on {hub.deliveryApp}.
          </p>
          <div className="doc-actions">
            <Link
              href={`/?country=${encodeURIComponent(c.id)}`}
              className="doc-btn-primary"
              style={{ gap: 7 }}
            >
              <Play size={14} fill="#FFFFFF" />
              <span>Open {c.name} Video Feed ({c.currencySymbol})</span>
            </Link>
            <Link href="/cuisines" className="doc-btn-ghost">
              All 34 Countries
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
            Popular {c.name} Kitchen Staples
          </strong>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {hub.localStaples.map((st) => (
              <span
                key={st}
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
                {st}
              </span>
            ))}
          </div>
        </div>

        <hr className="doc-hr" />

        <h2 style={{ fontFamily: 'var(--font-serif), Georgia, serif', fontSize: 24, marginBottom: 16 }}>
          Popular Plates &amp; Local {c.currencyCode} Costs in {c.name}
        </h2>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(248px, 1fr))',
            gap: 14,
            marginBottom: 36,
          }}
        >
          {dedupedMeals.map((meal) => {
            const rSlug = slugifyMealTitle(meal.title);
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
                    {meal.time} min &middot; {formatLocalMealCost(meal.estCostUsd, c.id)}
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

        <section style={{ marginBottom: 32 }}>
          <h2 style={{ fontFamily: 'var(--font-serif), Georgia, serif', fontSize: 22, marginBottom: 12 }}>
            {c.name} Meal Planning FAQ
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
            Other Regional Meal Planners
          </h3>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7, marginTop: 10 }}>
            {otherCountries.map((oc) => (
              <Link
                key={oc.country.id}
                href={`/cuisines/${oc.slug}`}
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
                {oc.country.name} ({oc.country.currencySymbol})
              </Link>
            ))}
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
