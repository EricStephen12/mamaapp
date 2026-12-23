import type { Metadata } from 'next';
import { headers } from 'next/headers';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowRight, Clock, Flame, Play } from 'lucide-react';
import { SiteFooter } from '@/components/SiteFooter';
import { SiteHeader } from '@/components/SiteHeader';
import { formatLocalMealCost } from '@/lib/countries';
import {
  estimateMealNutrition,
  findMealById,
  getGoalLabel,
  getMealsForGoal,
  slugifyMealTitle,
} from '@/lib/server/catalog';
import {
  detectVisitorCountryFromHeaders,
  getDynamicFoodPhotoPool,
} from '@/lib/server/geo';
import { DISCOVER_IDEA_PAGES, INGREDIENT_HUBS } from '@/lib/server/programmaticSeo';
import { getRequestSiteOrigin } from '@/lib/server/seo';

interface RecipePageProps {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({ params }: RecipePageProps): Promise<Metadata> {
  const [{ id }, reqHeaders, photoPool] = await Promise.all([
    params,
    headers(),
    getDynamicFoodPhotoPool(),
  ]);
  const origin = getRequestSiteOrigin(reqHeaders);
  const found = findMealById(id, photoPool);
  if (!found) return { title: 'Recipe Not Found' };

  const { goal, meal, slug } = found;
  const goalLabel = getGoalLabel(goal);
  const macros = estimateMealNutrition(meal, goal);
  const title = `${meal.title} Recipe (${meal.time} Min · ~${macros.proteinGrams}g Protein)`;
  const description = `Cook ${meal.title} in ${meal.time} minutes (~${macros.calories} kcal, ~${macros.proteinGrams}g protein). Ingredients: ${meal.ingredients
    .map((i) => i[0])
    .join(', ')}. Watch the video & get instant swaps on Mama Dish.`;

  return {
    metadataBase: new URL(origin),
    title,
    description,
    keywords: [
      meal.title,
      `${meal.title} recipe`,
      `easy ${meal.title}`,
      `high protein ${meal.title}`,
      `${goalLabel} recipe`,
      `${meal.time} minute dinner`,
      ...meal.ingredients.map((i) => `${i[0]} recipe`),
    ],
    alternates: { canonical: `${origin}/recipe/${slug}` },
    openGraph: {
      siteName: 'Mama Dish',
      title: `${title} — Mama Dish`,
      description,
      url: `${origin}/recipe/${slug}`,
      type: 'article',
      images: [
        {
          url: meal.poster,
          width: 1200,
          height: 630,
          alt: meal.title,
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title: `${title} — Mama Dish`,
      description,
      images: [meal.poster],
    },
  };
}

export default async function RecipeSeoPage({ params }: RecipePageProps) {
  const [{ id }, reqHeaders, photoPool] = await Promise.all([
    params,
    headers(),
    getDynamicFoodPhotoPool(),
  ]);
  const found = findMealById(id, photoPool);
  if (!found) notFound();

  const origin = getRequestSiteOrigin(reqHeaders);
  const country = detectVisitorCountryFromHeaders(reqHeaders);
  const { goal, meal, slug } = found;
  const goalLabel = getGoalLabel(goal);
  const macros = estimateMealNutrition(meal, goal);
  const localCost = formatLocalMealCost(meal.estCostUsd, country);
  const moreMeals = getMealsForGoal(goal, 'all', country, photoPool)
    .filter((m) => m.id !== meal.id)
    .slice(0, 4);

  const matchedIngredientHubs = INGREDIENT_HUBS.filter((hub) => {
    const hay = `${meal.title} ${meal.ingredients.map((i) => i[0]).join(' ')}`.toLowerCase();
    return hub.matchTerms.some((t) => hay.includes(t.toLowerCase()));
  }).slice(0, 6);

  const relatedIdeas = DISCOVER_IDEA_PAGES.filter((idea) => idea.goal === goal).slice(0, 4);

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Mama Dish', item: `${origin}/` },
          { '@type': 'ListItem', position: 2, name: 'Explore Recipes', item: `${origin}/explore` },
          { '@type': 'ListItem', position: 3, name: meal.title, item: `${origin}/recipe/${slug}` },
        ],
      },
      {
        '@type': 'Recipe',
        name: meal.title,
        description: `${meal.title} (${meal.tag}) — ready in ${meal.time} minutes (~${macros.calories} kcal, ~${macros.proteinGrams}g protein). Tuned for ${goalLabel} on Mama Dish.`,
        image: [meal.poster],
        author: {
          '@type': 'Organization',
          name: 'Mama Dish',
        },
        prepTime: 'PT5M',
        cookTime: `PT${meal.time}M`,
        totalTime: `PT${meal.time + 5}M`,
        recipeYield: '1 serving (scalable to 2 servings)',
        recipeCategory:
          meal.timeOfDay === 'morning'
            ? 'Breakfast'
            : meal.timeOfDay === 'lunch'
            ? 'Lunch'
            : 'Dinner',
        keywords: `${meal.title}, ${goalLabel}, ${meal.tag}, quick home cooking, high protein`,
        nutrition: {
          '@type': 'NutritionInformation',
          calories: `${macros.calories} calories`,
          proteinContent: `${macros.proteinGrams} g`,
          carbohydrateContent: `${macros.carbsGrams} g`,
          fatContent: `${macros.fatGrams} g`,
        },
        recipeIngredient: meal.ingredients.map(([item, qty]) => `${qty} ${item}`),
        recipeInstructions: meal.steps.map((step, idx) => ({
          '@type': 'HowToStep',
          position: idx + 1,
          text: step,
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

      <main className="doc-main" style={{ maxWidth: 800 }}>
        <article
          style={{
            background: '#FFFFFF',
            borderRadius: 26,
            border: '1px solid rgba(36, 40, 32, 0.08)',
            overflow: 'hidden',
            boxShadow: '0 16px 40px rgba(36, 40, 32, 0.06)',
          }}
        >
          <div style={{ position: 'relative', height: 295, background: '#1C2018' }}>
            <img
              src={meal.poster}
              alt={meal.title}
              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
            />
            <Link
              href={`/?goal=${encodeURIComponent(goal)}&dish=${encodeURIComponent(meal.id)}`}
              style={{
                position: 'absolute',
                right: 18,
                bottom: 18,
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                padding: '12px 18px',
                borderRadius: 999,
                background: '#58673A',
                color: '#FFFFFF',
                fontSize: 14,
                fontWeight: 800,
                textDecoration: 'none',
                boxShadow: '0 10px 26px rgba(0, 0, 0, 0.4)',
              }}
            >
              <Play size={15} fill="#FFFFFF" />
              <span>Watch Video &amp; Cook in Feed</span>
            </Link>
          </div>

          <div style={{ padding: '24px 24px 28px' }}>
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                gap: 10,
                fontSize: 12.5,
                fontWeight: 800,
                color: '#58673A',
                marginBottom: 8,
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <Flame size={14} />
                {goalLabel}
              </span>
              <span>&middot;</span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <Clock size={14} />
                {meal.time} mins
              </span>
              <span>&middot;</span>
              <span>~{macros.calories} kcal</span>
              <span>&middot;</span>
              <span>~{macros.proteinGrams}g protein</span>
              <span>&middot;</span>
              <span>Est. {localCost}</span>
            </div>

            <h1
              style={{
                fontFamily: 'var(--font-serif), Georgia, serif',
                fontSize: 32,
                lineHeight: 1.15,
                margin: '0 0 8px',
                color: '#242820',
              }}
            >
              {meal.title}
            </h1>
            <p style={{ margin: '0 0 20px', fontSize: 14.5, color: '#666B5F' }}>{meal.tag}</p>

            {meal.mamaTip && (
              <div
                style={{
                  padding: '14px 16px',
                  borderRadius: 16,
                  background: '#FAF7F2',
                  border: '1px solid rgba(88, 103, 58, 0.2)',
                  marginBottom: 22,
                  fontSize: 14,
                  lineHeight: 1.5,
                  color: '#242820',
                }}
              >
                <strong style={{ color: '#58673A' }}>Mama&apos;s Tip: </strong>
                {meal.mamaTip}
              </div>
            )}

            <h2
              style={{
                fontFamily: 'var(--font-serif), Georgia, serif',
                fontSize: 21,
                marginBottom: 12,
              }}
            >
              Ingredients
            </h2>
            <ul
              style={{
                listStyle: 'none',
                padding: 0,
                margin: '0 0 24px',
                display: 'grid',
                gap: 8,
              }}
            >
              {meal.ingredients.map(([name, amount]) => (
                <li
                  key={name}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    padding: '10px 14px',
                    borderRadius: 12,
                    background: '#FAF7F2',
                    fontSize: 14.5,
                  }}
                >
                  <strong>{name}</strong>
                  <span style={{ color: '#666B5F', fontWeight: 600 }}>{amount}</span>
                </li>
              ))}
            </ul>

            <h2
              style={{
                fontFamily: 'var(--font-serif), Georgia, serif',
                fontSize: 21,
                marginBottom: 12,
              }}
            >
              Cooking Steps
            </h2>
            <ol
              style={{
                listStyle: 'none',
                padding: 0,
                margin: '0 0 24px',
                display: 'grid',
                gap: 12,
              }}
            >
              {meal.steps.map((step, idx) => (
                <li
                  key={idx}
                  style={{
                    display: 'flex',
                    gap: 12,
                    padding: '12px 14px',
                    borderRadius: 14,
                    background: '#FAF7F2',
                    fontSize: 14.5,
                    lineHeight: 1.55,
                  }}
                >
                  <span
                    style={{
                      width: 24,
                      height: 24,
                      borderRadius: 12,
                      background: '#58673A',
                      color: '#FFFFFF',
                      fontSize: 12.5,
                      fontWeight: 800,
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                      marginTop: 1,
                    }}
                  >
                    {idx + 1}
                  </span>
                  <span>{step}</span>
                </li>
              ))}
            </ol>

            {matchedIngredientHubs.length > 0 && (
              <div style={{ marginBottom: 22 }}>
                <span style={{ display: 'block', fontSize: 11.5, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.6px', color: '#666B5F', marginBottom: 8 }}>
                  More Recipes With These Staples
                </span>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7 }}>
                  {matchedIngredientHubs.map((hub) => (
                    <Link
                      key={hub.slug}
                      href={`/ingredients/${hub.slug}`}
                      style={{
                        padding: '6px 12px',
                        borderRadius: 999,
                        background: 'rgba(88, 103, 58, 0.1)',
                        color: '#58673A',
                        fontSize: 12.5,
                        fontWeight: 700,
                        textDecoration: 'none',
                      }}
                    >
                      {hub.name} Recipes
                    </Link>
                  ))}
                </div>
              </div>
            )}

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
              <Link
                href={`/?goal=${encodeURIComponent(goal)}&dish=${encodeURIComponent(meal.id)}`}
                className="doc-btn-primary"
                style={{ gap: 6 }}
              >
                <span>Open Interactive Video &amp; Ask Mama for Swaps</span>
                <ArrowRight size={15} />
              </Link>
              <Link href="/explore" className="doc-btn-ghost">
                Explore More Recipes
              </Link>
            </div>
          </div>
        </article>

        {moreMeals.length > 0 && (
          <section style={{ marginTop: 32 }}>
            <h2
              style={{
                fontFamily: 'var(--font-serif), Georgia, serif',
                fontSize: 22,
                marginBottom: 14,
              }}
            >
              More {goalLabel} Plates
            </h2>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))',
                gap: 12,
              }}
            >
              {moreMeals.map((m) => (
                <Link
                  key={m.id}
                  href={`/recipe/${slugifyMealTitle(m.title)}`}
                  style={{
                    padding: 14,
                    borderRadius: 16,
                    background: '#FFFFFF',
                    border: '1px solid rgba(36, 40, 32, 0.08)',
                    textDecoration: 'none',
                    color: '#242820',
                  }}
                >
                  <span style={{ display: 'block', fontSize: 11.5, fontWeight: 700, color: '#58673A' }}>
                    {m.time} min &middot; {m.tag}
                  </span>
                  <strong style={{ fontFamily: 'var(--font-serif), Georgia, serif', fontSize: 17 }}>
                    {m.title}
                  </strong>
                </Link>
              ))}
            </div>
          </section>
        )}

        {relatedIdeas.length > 0 && (
          <section style={{ marginTop: 28 }}>
            <h3 style={{ fontSize: 12.5, textTransform: 'uppercase', letterSpacing: '0.7px', color: '#666B5F' }}>
              Related {goalLabel} Guides
            </h3>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
              {relatedIdeas.map((idea) => (
                <Link
                  key={idea.slug}
                  href={`/ideas/${idea.slug}`}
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
                  {idea.title.split('—')[0].split('(')[0].trim()}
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
