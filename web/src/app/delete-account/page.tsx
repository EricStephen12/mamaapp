import type { Metadata } from 'next';
import Link from 'next/link';
import { LegalLayout, type LegalSection } from '@/components/LegalLayout';
import { DeleteAccountForm } from '@/components/DeleteAccountForm';
import { getPublicContactEmail, TEAM_NAME } from '@/lib/server/siteConfig';

export const metadata: Metadata = {
  title: 'Delete Account',
  description: 'Permanently delete your Mama Dish account and synced kitchen data.',
  robots: { index: false, follow: false },
};

const SECTIONS: LegalSection[] = [
  { id: 'delete-online', title: '1. Delete Your Account Online' },
  { id: 'what-is-removed', title: '2. What Gets Deleted' },
  { id: 'subscriptions', title: '3. Active Subscriptions' },
  { id: 'other-ways', title: '4. Other Ways to Request Deletion' },
];

export default function DeleteAccountPage() {
  const contactEmail = getPublicContactEmail();

  return (
    <LegalLayout
      active="delete"
      title="Account Deletion"
      effectiveDate="December 29, 2026"
      lastUpdated="December 29, 2026"
      intro="Verify your email and password below to permanently erase your Mama Dish account and all synced kitchen data immediately. This action cannot be undone."
      sections={SECTIONS}
    >
      <h2 id="delete-online">1. Delete Your Account Online</h2>
      <div style={{ margin: '12px 0 28px' }}>
        <DeleteAccountForm />
      </div>

      <h2 id="what-is-removed">2. What Gets Deleted</h2>
      <ul>
        <li>Your account profile, email address, and encrypted password hash;</li>
        <li>Your synced pantry items, saved meals, meal calendar, and custom price edits;</li>
        <li>Your culinary preferences, wellness goals, and Mama memory history.</li>
      </ul>
      <p>
        Billing records required for tax and accounting compliance are retained separately by our Merchant of Record (<strong>Paddle.com</strong>) or the mobile app store where you subscribed.
      </p>

      <h2 id="subscriptions">3. Active Subscriptions</h2>
      <p>
        Deleting your account does not automatically cancel an active recurring subscription billed through a third party. Please cancel your subscription first via your Paddle receipt email /{' '}
        <a href="https://paddle.net" target="_blank" rel="noopener noreferrer">
          paddle.net
        </a>{' '}
        (for web orders), or inside Google Play / Apple Subscriptions (for mobile app orders). See our{' '}
        <Link href="/refund">Refund &amp; Cancellation Policy</Link> for details.
      </p>

      <h2 id="other-ways">4. Other Ways to Request Deletion</h2>
      <ul>
        <li>
          <strong>Inside the mobile app:</strong> Profile &rarr; Account &rarr; Delete Account.
        </li>
        {contactEmail ? (
          <li>
            <strong>By email:</strong> Send &ldquo;Delete My Account&rdquo; from your registered email address to{' '}
            <a href={`mailto:${contactEmail}?subject=Account%20Deletion%20Request`}>{contactEmail}</a>.
          </li>
        ) : (
          <li>
            <strong>Support:</strong> Visit our <Link href="/contact">Contact page</Link> if you need assistance from the {TEAM_NAME} with an account deletion request.
          </li>
        )}
      </ul>
    </LegalLayout>
  );
}
