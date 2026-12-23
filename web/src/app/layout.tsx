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

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || 'https://mamadish.app'),
  title: 'Mama Dish — Breakfast, Lunch, Dinner decided in ten seconds.',
  description:
    'One real meal from what is already in your kitchen and budget. Scroll food videos tuned to your goal, get recipes, ask Mama for swaps, and track your streak.',
  manifest: '/manifest.webmanifest',
  icons: { icon: '/favicon.svg', apple: '/favicon.svg' },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'Mama Dish',
  },
  openGraph: {
    title: 'Mama Dish — Breakfast, Lunch, Dinner decided in ten seconds.',
    description:
      'Scroll food videos tuned to your goal, get recipes, swap ingredients with Mama, and share plates with friends.',
    type: 'website',
    images: ['/assets/photos/hero-jollof-chicken.jpg'],
  },
  twitter: {
    card: 'summary_large_image',
  },
};

export const viewport: Viewport = {
  themeColor: '#0F120D',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`${newsreader.variable} ${plusJakarta.variable}`}>
      <body>{children}</body>
    </html>
  );
}
