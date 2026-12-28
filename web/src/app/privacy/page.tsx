import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteFooter } from '@/components/SiteFooter';
import { SiteHeader } from '@/components/SiteHeader';
import { getEnAlternates, getPublicContactEmail, TEAM_NAME } from '@/lib/server/siteConfig';

export const metadata: Metadata = {
  title: 'Privacy Policy',
  description: 'How Mama Dish handles your pantry data, optional account, and privacy-safe usage counts.',
  alternates: getEnAlternates('/privacy'),
};

export default function PrivacyPage() {
  const contactEmail = getPublicContactEmail();

  return (
    <div className="doc-shell" style={{ background: '#FAF7F2', color: '#242820' }}>
      <SiteHeader active="privacy" />

      <main className="doc-main" style={{ maxWidth: 740, paddingTop: 36, paddingBottom: 64 }}>
        <p className="doc-eyebrow">Updated December 27, 2026</p>
        <h1 className="doc-h1">Privacy Policy</h1>
        <p className="doc-lead">
          The {TEAM_NAME} keeps Mama Dish simple and private. You can start without an account, we do not sell your data, and we do not store your photos or personal details in our analytics.
        </p>

        <article className="doc-prose">
          <h2>What we store</h2>
          <ul>
            <li><strong>Guest kitchen data:</strong> An anonymous guest cookie lets us remember your pantry, meal calendar, and free scan count across visits without requiring signup.</li>
            <li><strong>Account (optional):</strong> Name, email, and salted bcrypt password hash if you choose to sign up.</li>
            <li><strong>Kitchen preferences:</strong> Country, currency, saved price edits, dietary choices, pantry items, and logged meals.</li>
          </ul>

          <h2>Privacy-safe usage tracking</h2>
          <p>
            To understand which pages help people find the app, we record only five anonymous aggregate events: <code>visit</code>, <code>return_visit</code>, <code>scan_started</code>, <code>pantry_saved</code> (item count only), and <code>signup</code>, paired with the page path (for example, <code>/cook/yam-and-eggs</code>). We never store photos, ingredient names, emails, or raw IP addresses in analytics.
          </p>

          <h2>Rate limiting &amp; abuse protection</h2>
          <p>
            For camera scans, we temporarily hash network addresses (SHA-256) in a 24-hour window solely to enforce abuse caps and protect our AI vision budget. Raw IP addresses are not stored in our scan quota ledger.
          </p>

          <h2>AI processing</h2>
          <p>
            When you scan a photo or ask Mama for a swap, only the photo or cooking context (never your email or password) is sent over HTTPS to our AI providers to return your result.
          </p>

          <h2>Security &amp; deleting your data</h2>
          <p>
            Traffic uses HTTPS/TLS. Sign-in sessions use <code>HttpOnly</code>, <code>SameSite=Lax</code> cookies. You can delete your account and synced data anytime on the{' '}
            <Link href="/delete-account">Account Deletion page</Link>.
          </p>

          <h2>Contact &amp; health notice</h2>
          <p>
            Mama Dish provides general cooking ideas, not medical advice. Intended for ages 13+.{' '}
            {contactEmail ? (
              <>
                For privacy requests, email <a href={`mailto:${contactEmail}`}>{contactEmail}</a>.
              </>
            ) : (
              <>
                See our <Link href="/contact">Contact page</Link> for privacy request options once our support inbox is finalized.
              </>
            )}
          </p>
        </article>
      </main>

      <SiteFooter />
    </div>
  );
}
