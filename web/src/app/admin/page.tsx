import type { Metadata } from 'next';
import { AdminAnalyticsDashboard } from '@/components/AdminAnalyticsDashboard';
import { getServerAdminSessionStatus } from '@/lib/server/adminAuth';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Founder Analytics',
  description: 'Private Mama Dish founder analytics dashboard.',
  robots: {
    index: false,
    follow: false,
    nocache: true,
    googleBot: {
      index: false,
      follow: false,
      noimageindex: true,
    },
  },
};

export default async function AdminPage() {
  const status = await getServerAdminSessionStatus();

  return (
    <AdminAnalyticsDashboard
      initialAuthorized={status.authorized}
      initialConfigured={status.configured}
    />
  );
}
