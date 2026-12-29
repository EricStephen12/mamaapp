import type { Metadata } from 'next';
import Link from 'next/link';
import { LegalLayout, type LegalSection } from '@/components/LegalLayout';
import {
  BRAND_NAME,
  getEnAlternates,
  getPublicContactEmail,
  TEAM_NAME,
} from '@/lib/server/siteConfig';

export const metadata: Metadata = {
  title: 'Contact & Support',
  description:
    'Contact the Mama Dish team for product support, billing and refund help via Paddle, recipe corrections, or privacy requests.',
  alternates: getEnAlternates('/contact'),
};

const SECTIONS: LegalSection[] = [
  { id: 'support', title: '1. Product & Account Support' },
  { id: 'billing', title: '2. Billing & Refunds (Paddle)' },
  { id: 'deletion', title: '3. Account & Data Deletion' },
  { id: 'legal-links', title: '4. Legal Documents' },
];

export default function ContactPage() {
  const contactEmail = getPublicContactEmail();

  return (
    <LegalLayout
      active="contact"
      title="Contact & Support"
      effectiveDate="December 29, 2026"
      lastUpdated="December 29, 2026"
      intro="Need help with your account, a web subscription, ingredient pricing, or a privacy request? Choose the right channel below for the fastest response."
      sections={SECTIONS}
    >
      <h2 id="support">1. Product &amp; Account Support</h2>
      {contactEmail ? (
        <p>
          Email the {TEAM_NAME} at <a href={`mailto:${contactEmail}`}>{contactEmail}</a> for product help, account questions, content corrections, or privacy inquiries.
        </p>
      ) : (
        <p>
          Our direct support inbox is being connected. Please use the self-service links below for billing, refunds, and account deletion while our public email is being finalized.
        </p>
      )}

      <h2 id="billing">2. Billing &amp; Refunds (Paddle)</h2>
      <p>
        Web orders for {BRAND_NAME} Pro are handled by our Merchant of Record,{' '}
        <strong>Paddle.com</strong>. To download an invoice, update your payment method, cancel a subscription, or request a refund, visit{' '}
        <a href="https://paddle.net" target="_blank" rel="noopener noreferrer">
          paddle.net
        </a>{' '}
        or read our <Link href="/refund">Refund &amp; Cancellation Policy</Link>.
      </p>

      <h2 id="deletion">3. Account &amp; Data Deletion</h2>
      <p>
        You can permanently erase your account and all synced kitchen data anytime using the{' '}
        <Link href="/delete-account">Account Deletion page</Link>.
      </p>

      <h2 id="legal-links">4. Legal Documents</h2>
      <ul>
        <li>
          <Link href="/terms">Terms of Service</Link>
        </li>
        <li>
          <Link href="/privacy">Privacy Policy</Link>
        </li>
        <li>
          <Link href="/refund">Refund &amp; Cancellation Policy</Link>
        </li>
      </ul>
    </LegalLayout>
  );
}
