import type { Metadata, Viewport } from 'next';
import { Newsreader, Plus_Jakarta_Sans } from 'next/font/google';
import {
  BRAND_NAME,
  BRAND_SOCIAL_IMAGE,
  BRAND_TAGLINE,
  getCanonicalSiteUrl,
  getPublicContactEmail,
  TEAM_NAME,
} from '@/lib/server/siteConfig';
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

const SITE_URL = getCanonicalSiteUrl();
const CONTACT_EMAIL = getPublicContactEmail();

const verification: Metadata['verification'] = {};
if (process.env.GOOGLE_SITE_VERIFICATION?.trim()) {
  verification.google = process.env.GOOGLE_SITE_VERIFICATION.trim();
}
if (process.env.BING_SITE_VERIFICATION?.trim()) {
  verification.other = {
    'msvalidate.01': process.env.BING_SITE_VERIFICATION.trim(),
  };
}

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  applicationName: BRAND_NAME,
  title: {
    default: 'Mama Dish — Scan What You Have, See What You Can Cook',
    template: '%s | Mama Dish',
  },
  description:
    'Scan your kitchen ingredients, get practical meal ideas from what you already own, log what you eat, and plan the next three days. Works worldwide.',
  authors: [{ name: TEAM_NAME }],
  creator: TEAM_NAME,
  publisher: BRAND_NAME,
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
    apple: [{ url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: BRAND_NAME,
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
    siteName: BRAND_NAME,
    title: `Mama Dish — ${BRAND_TAGLINE}`,
    description:
      'Scan your kitchen ingredients, see what you can cook with what you already have, and let Mama handle your meal plan.',
    type: 'website',
    locale: 'en_US',
    url: `${SITE_URL}/`,
    images: [
      {
        url: BRAND_SOCIAL_IMAGE,
        width: 1200,
        height: 630,
        alt: 'Mama Dish — Scan what you have, see what you can cook',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: `Mama Dish — ${BRAND_TAGLINE}`,
    description:
      'Scan your kitchen ingredients, see what you can cook right now, and plan the next three days.',
    images: [BRAND_SOCIAL_IMAGE],
  },
  alternates: {
    canonical: `${SITE_URL}/`,
    languages: {
      en: `${SITE_URL}/`,
      'x-default': `${SITE_URL}/`,
    },
  },
  ...(Object.keys(verification).length > 0 ? { verification } : {}),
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
      '@type': 'Organization',
      '@id': `${SITE_URL}/#organization`,
      name: BRAND_NAME,
      url: SITE_URL,
      logo: `${SITE_URL}/icon-512.png`,
      description: BRAND_TAGLINE,
      ...(CONTACT_EMAIL
        ? {
            contactPoint: {
              '@type': 'ContactPoint',
              email: CONTACT_EMAIL,
              contactType: 'customer support',
            },
          }
        : {}),
    },
    {
      '@type': 'WebSite',
      '@id': `${SITE_URL}/#website`,
      name: BRAND_NAME,
      url: SITE_URL,
      description: BRAND_TAGLINE,
      inLanguage: 'en',
      publisher: { '@id': `${SITE_URL}/#organization` },
    },
    {
      '@type': 'SoftwareApplication',
      '@id': `${SITE_URL}/#app`,
      name: BRAND_NAME,
      url: SITE_URL,
      applicationCategory: 'LifestyleApplication',
      operatingSystem: 'Web, Android, iOS',
      description:
        'Scan kitchen ingredients, see practical meal ideas from what you have, track your pantry, and plan meals across the next three days.',
      offers: {
        '@type': 'Offer',
        price: '0',
        priceCurrency: 'USD',
      },
      publisher: { '@id': `${SITE_URL}/#organization` },
      featureList: [
        'Kitchen ingredient camera scan and editable pantry',
        'Meals matched to your pantry, location, and time of day',
        'Budget meal mode with shopping list and editable local item prices',
        'Three-day meal suggestions from your pantry',
        'One-tap meal logging with pantry updates and undo',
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
        <link
          rel="apple-touch-icon-precomposed"
          sizes="180x180"
          href="/apple-touch-icon-precomposed.png"
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(ROOT_JSON_LD) }}
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
