import Link from 'next/link';
import { SiteHeader } from '@/components/SiteHeader';
import { SiteFooter } from '@/components/SiteFooter';

export const metadata = {
  title: 'Terms of Service — Mama Dish',
  description: 'Terms governing your use of Mama Dish.',
};

export default function TermsPage() {
  return (
    <div className="doc-shell">
      <SiteHeader active="terms" />

      <main className="doc-main">
        <p className="doc-eyebrow">Effective November 25, 2026</p>
        <h1 className="doc-h1">Terms of Service</h1>
        <p className="doc-lead">
          By using Mama Dish on web or mobile, you agree to these terms and our{' '}
          <Link href="/privacy">Privacy Policy</Link>.
        </p>

        <article className="doc-prose">
          <h2>Not medical advice</h2>
          <p>
            Mama Dish suggests everyday meals, cost estimates, and general wellness goals. It is not medical or clinical nutrition advice. Always check real food labels for allergens and follow safe cooking guidelines.
          </p>

          <h2>Accounts</h2>
          <p>
            You can browse as a guest or create an account to sync across web and mobile. Keep your password secure. You may permanently delete your account anytime in-app or on our{' '}
            <Link href="/delete-account">Account Deletion page</Link>.
          </p>

          <h2>Subscriptions</h2>
          <p>
            Optional <em>Mama Dish Pro</em> plans are billed through Google Play or the App Store and auto-renew unless canceled at least 24 hours before renewal. Deleting your Mama Dish account does not cancel an active store subscription—cancel it in your store settings.
          </p>

          <h2>Fair use</h2>
          <p>
            Do not abuse, scrape, overload, or bypass rate limits on Mama Dish services. Mama Dish is provided &ldquo;as is&rdquo; to the fullest extent permitted by law.
          </p>

          <h2>Contact</h2>
          <p>
            Questions? Email <a href="mailto:support@mamadish.app">support@mamadish.app</a>.
          </p>
        </article>
      </main>

      <SiteFooter />
    </div>
  );
}
