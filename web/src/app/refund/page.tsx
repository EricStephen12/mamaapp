import type { Metadata } from 'next';
import Link from 'next/link';
import { LegalLayout, legalCalloutClass, type LegalSection } from '@/components/LegalLayout';
import {
  BRAND_NAME,
  getEnAlternates,
  getPublicContactEmail,
  TEAM_NAME,
} from '@/lib/server/siteConfig';

export const metadata: Metadata = {
  title: 'Refund & Cancellation Policy',
  description:
    'How to cancel your Mama Dish Pro subscription and request a refund for web orders billed via Paddle or mobile app store purchases.',
  alternates: getEnAlternates('/refund'),
};

const SECTIONS: LegalSection[] = [
  { id: 'merchant-of-record', title: '1. Merchant of Record' },
  { id: 'free-tier', title: '2. Free Plan Access' },
  { id: 'canceling', title: '3. Canceling Your Subscription' },
  { id: 'refund-eligibility', title: '4. 14-Day Refund Policy' },
  { id: 'how-to-request', title: '5. How to Request a Refund' },
  { id: 'mobile-stores', title: '6. Google Play & Apple Purchases' },
  { id: 'billing-issues', title: '7. Duplicate Charges & Errors' },
  { id: 'contact', title: '8. Support' },
];

export default function RefundPage() {
  const contactEmail = getPublicContactEmail();

  return (
    <LegalLayout
      active="refund"
      title="Refund & Cancellation Policy"
      effectiveDate="December 29, 2026"
      lastUpdated="December 29, 2026"
      intro={`We want billing for ${BRAND_NAME} Pro to be clear and fair. This policy explains how cancellations and refunds work for web subscriptions sold through Paddle.com and mobile store purchases.`}
      sections={SECTIONS}
    >
      <div className={legalCalloutClass}>
        <strong>In short:</strong> Cancel anytime with zero cancellation fees. Web purchases of{' '}
        <strong>{BRAND_NAME} Pro</strong> are eligible for a full refund within <strong>14 days</strong> of purchase through our Merchant of Record, <strong>Paddle.com</strong>.
      </div>

      <h2 id="merchant-of-record">1. Merchant of Record</h2>
      <p>
        All web subscriptions for {BRAND_NAME} Pro are sold and fulfilled by <strong>Paddle.com</strong>, our authorized Merchant of Record. Paddle processes your payment, collects applicable sales tax/VAT, sends your official receipt and invoice, and handles cancellations and refunds for web orders.
      </p>

      <h2 id="free-tier">2. Free Plan Access</h2>
      <p>
        {BRAND_NAME} offers a free plan (including the meal video feed, Daily Energy goal, smart shopping list, and free kitchen scans) so you can explore the app before subscribing.
      </p>

      <h2 id="canceling">3. Canceling Your Subscription</h2>
      <p>You can cancel your web subscription at any time before your next renewal date:</p>
      <ol>
        <li>Open the receipt or subscription confirmation email sent by <strong>Paddle</strong>;</li>
        <li>Click the <strong>Manage subscription</strong> link in that email (or visit <a href="https://paddle.net" target="_blank" rel="noopener noreferrer">paddle.net</a>);</li>
        <li>Select <strong>Cancel subscription</strong>.</li>
      </ol>
      <p>
        After canceling, you will not be charged again, and your {BRAND_NAME} Pro features will remain active until the end of your current paid billing period.
      </p>

      <h2 id="refund-eligibility">4. 14-Day Refund Policy</h2>
      <p>
        If you purchased {BRAND_NAME} Pro on the web and are not satisfied — or renewed by mistake — you may request a full refund within <strong>14 calendar days</strong> of the charge date.
      </p>
      <ul>
        <li>Approved refunds are returned to the original payment method used at checkout.</li>
        <li>Depending on your bank or card issuer, refunds typically appear within 5–10 business days.</li>
        <li>Once a refund is processed, {BRAND_NAME} Pro access for that billing period ends and your account returns to the free plan.</li>
      </ul>
      <p>
        Requests outside the 14-day window are reviewed case by case, including where required by applicable consumer protection laws in your country.
      </p>

      <h2 id="how-to-request">5. How to Request a Refund</h2>
      <p>To get the fastest refund for a web purchase:</p>
      <ol>
        <li>
          Visit <a href="https://paddle.net" target="_blank" rel="noopener noreferrer">paddle.net</a> (Paddle’s official buyer support portal) and enter the email address used at checkout; or
        </li>
        <li>
          Reply directly to your Paddle receipt email with your order number; or
        </li>
        <li>
          {contactEmail ? (
            <>
              Email us at <a href={`mailto:${contactEmail}`}>{contactEmail}</a> with your account email and Paddle receipt number, and the {TEAM_NAME} will assist you right away.
            </>
          ) : (
            <>
              Reach out via our <Link href="/contact">Contact page</Link> with your Paddle receipt details and we will assist you promptly.
            </>
          )}
        </li>
      </ol>

      <h2 id="mobile-stores">6. Google Play &amp; Apple Purchases</h2>
      <p>
        Subscriptions purchased inside the {BRAND_NAME} mobile app on Android or iOS are billed and managed exclusively by Google Play or the Apple App Store. We cannot directly cancel or refund store-billed orders — please manage them through your Google Play Subscriptions or Apple ID Subscriptions settings.
      </p>

      <h2 id="billing-issues">7. Duplicate Charges &amp; Errors</h2>
      <p>
        If you notice a duplicate charge, an unauthorized transaction, or failed Pro activation after payment, contact Paddle support at{' '}
        <a href="https://paddle.net" target="_blank" rel="noopener noreferrer">
          paddle.net
        </a>{' '}
        or reach out through our <Link href="/contact">Contact page</Link> before filing a bank chargeback so we can resolve it quickly.
      </p>

      <h2 id="contact">8. Support</h2>
      <p>
        For order help, receipts, and tax invoices, visit{' '}
        <a href="https://paddle.net" target="_blank" rel="noopener noreferrer">
          paddle.net
        </a>
        . For account or product questions, see our <Link href="/contact">Contact page</Link>
        {contactEmail ? (
          <>
            {' '}or email <a href={`mailto:${contactEmail}`}>{contactEmail}</a>
          </>
        ) : null}
        .
      </p>
    </LegalLayout>
  );
}
