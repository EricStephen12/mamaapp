import type { Metadata, Viewport } from 'next';
import { Newsreader, Plus_Jakarta_Sans } from 'next/font/google';
import './globals.css';

const newsreader = Newsreader({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  style: ['normal', 'italic'],
  variable: '--font-serif',
  display: 'swap',
});

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-sans',
  display: 'swap',
});

const DEFAULT_SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://mamadish.app';

export const metadata: Metadata = {
  metadataBase: new URL(DEFAULT_SITE_URL),
  applicationName: 'Mama Dish',
  title: {
    default: 'Mama Dish — Food Video Feed, AI Fridge Scanner & Budget Meal Planner',
    template: '%s | Mama Dish',
  },
  description:
    'Breakfast, Lunch, Dinner decided in ten seconds. Swipe food TikTok-style cooking videos tuned to your goal & budget, scan your fridge or plate with AI, get 1-screen recipes, and track your daily streak.',
  keywords: [
    'Mama Dish',
    'what to eat tonight',
    'what should I cook for dinner',
    'food TikTok app',
    'food video recipe app',
    'meal planner app',
    'weekly budget meal planner',
    'AI fridge scanner recipes',
    'cook with what I have',
    'AI food plate scanner',
    'high protein meal ideas',
    'gym muscle meals',
    'weight loss meal planner',
    'slim and debloat recipes',
    'curves and glutes meal plan',
    'clear skin diet meals',
    '15 minute dinner ideas',
    'one pan recipes',
    'cheap student meals',
    'Nigerian meal planner',
    'African and Caribbean recipes',
  ],
  authors: [{ name: 'Mama Dish' }],
  creator: 'Mama Dish',
  publisher: 'Mama Dish',
  category: 'Food & Drink',
  manifest: '/manifest.webmanifest',
  icons: {
    icon: [
      { url: '/favicon-32x32.png', sizes: '32x32', type: 'image/png' },
      { url: '/favicon.png', sizes: '48x48', type: 'image/png' },
      { url: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
    shortcut: ['/favicon.png'],
    apple: [
      { url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' },
    ],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'Mama Dish',
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-video-preview': -1,
      'max-image-preview': 'large',
      'max-snippet': -1,
    },
  },
  openGraph: {
    siteName: 'Mama Dish',
    title: 'Mama Dish — Breakfast, Lunch, Dinner decided in ten seconds.',
    description:
      'Swipe goal-tuned food videos, scan your fridge or plate with AI, get instant recipes in your local budget, and track your streak.',
    type: 'website',
    locale: 'en_US',
    images: [
      {
        url: '/og-banner.png',
        width: 1200,
        height: 630,
        alt: 'Mama Dish — Breakfast, Lunch, Dinner decided in ten seconds.',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Mama Dish — Breakfast, Lunch, Dinner decided in ten seconds.',
    description:
      'Swipe food videos tuned to your goal & budget, scan your fridge with AI, and cook in minutes.',
    images: ['/og-banner.png'],
  },
  alternates: {
    canonical: '/',
  },
};

export const viewport: Viewport = {
  themeColor: '#0F120D',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

const ROOT_JSON_LD = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'WebSite',
      name: 'Mama Dish',
      alternateName: ['Mama Kitchen', 'Mama Dish App', 'Mama Food Feed'],
      url: DEFAULT_SITE_URL,
      description:
        'Breakfast, Lunch, Dinner decided in ten seconds. Goal-tuned food video feed, AI fridge & plate scanner, budget meal planner, and cooking assistant.',
      potentialAction: {
        '@type': 'SearchAction',
        target: `${DEFAULT_SITE_URL}/explore?q={search_term_string}`,
        'query-input': 'required name=search_term_string',
      },
    },
    {
      '@type': 'SoftwareApplication',
      name: 'Mama Dish',
      applicationCategory: 'FoodEstablishmentReservation, HealthApplication, LifestyleApplication',
      operatingSystem: 'Web, Android, iOS',
      offers: {
        '@type': 'Offer',
        price: '0',
        priceCurrency: 'USD',
      },
      installUrl: 'https://play.google.com/store/apps/details?id=com.mamakitchen.app',
      featureList: [
        'Goal-tuned vertical food video feed (Gym Muscle, Curves & Hips, Slim & Debloat, Clear Skin, Clean Bulk, Daily Energy)',
        'AI Fridge & Plate Camera Scanner',
        'Localized weekly food budget tracker across 34 countries',
        'Ask Mama live ingredient swap assistant',
        '1-tap Pick For Me meal decider dice',
      ],
    },
  ],
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`${newsreader.variable} ${plusJakarta.variable}`}>
      <head>
        <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png" />
        <link rel="apple-touch-icon-precomposed" sizes="180x180" href="/apple-touch-icon-precomposed.png" />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(ROOT_JSON_LD) }}
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
