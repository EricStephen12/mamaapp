import type { Metadata } from 'next';
import Link from 'next/link';
import { LegalLayout, legalCalloutClass, type LegalSection } from '@/components/LegalLayout';
import {
  BRAND_NAME,
  getCanonicalSiteUrl,
  getEnAlternates,
  getPublicContactEmail,
  TEAM_NAME,
} from '@/lib/server/siteConfig';

export const metadata: Metadata = {
  title: 'Terms of Service',
  description:
    'Terms of Service governing use of Mama Dish, including accounts, subscriptions billed through Paddle, content rights, and acceptable use.',
  alternates: getEnAlternates('/terms'),
};

const SECTIONS: LegalSection[] = [
  { id: 'acceptance', title: '1. Acceptance of Terms' },
  { id: 'eligibility', title: '2. Eligibility' },
  { id: 'accounts', title: '3. Accounts and Security' },
  { id: 'subscriptions', title: '4. Plans, Billing, and Renewals' },
  { id: 'refunds', title: '5. Cancellations and Refunds' },
  { id: 'acceptable-use', title: '6. Acceptable Use' },
  { id: 'third-party-media', title: '7. Third-Party Videos and Links' },
  { id: 'ai-disclaimer', title: '8. AI Output and Food Safety' },
  { id: 'intellectual-property', title: '9. Intellectual Property' },
  { id: 'termination', title: '10. Suspension and Termination' },
  { id: 'disclaimers', title: '11. Disclaimers and Liability' },
  { id: 'changes', title: '12. Changes to These Terms' },
  { id: 'contact', title: '13. Contact Information' },
];

export default function TermsPage() {
  const contactEmail = getPublicContactEmail();
  const siteUrl = getCanonicalSiteUrl();

  return (
    <LegalLayout
      active="terms"
      title="Terms of Service"
      effectiveDate="December 29, 2026"
      lastUpdated="December 29, 2026"
      intro={`These Terms of Service (“Terms”) form a binding agreement between you and ${BRAND_NAME}, operated by the ${TEAM_NAME} (“we”, “us”, or “our”), governing your access to and use of ${siteUrl}, our mobile applications, and related services (collectively, the “Service”).`}
      sections={SECTIONS}
    >
      <div className={legalCalloutClass}>
        <strong>In short:</strong> You can browse and start using {BRAND_NAME} for free. Optional{' '}
        <strong>{BRAND_NAME} Pro</strong> web subscriptions are sold and billed by our Merchant of Record,{' '}
        <strong>Paddle.com</strong>, renew automatically until canceled, and are covered by our{' '}
        <Link href="/refund">Refund Policy</Link>. Recipes and AI suggestions are general guidance only — always verify allergens and food safety yourself.
      </div>

      <h2 id="acceptance">1. Acceptance of Terms</h2>
      <p>
        By accessing or using the Service, creating an account, scanning ingredients, or purchasing a subscription, you confirm that you have read, understood, and agree to be bound by these Terms and our <Link href="/privacy">Privacy Policy</Link>. If you do not agree to these Terms, do not use the Service.
      </p>

      <h2 id="eligibility">2. Eligibility</h2>
      <p>
        You must be at least 13 years old to use the Service (or the minimum age required by law in your country). To purchase a paid subscription, you must be at least 18 years old or have the permission of a parent or legal guardian.
      </p>

      <h2 id="accounts">3. Accounts and Security</h2>
      <ul>
        <li>
          <strong>Guest access:</strong> You may use core features without registering. Guest preferences, pantry lists, and free scan usage are associated with your browser or device session.
        </li>
        <li>
          <strong>Registered accounts:</strong> Signing up lets you sync your kitchen pantry, saved dishes, meal calendar, and subscription status across devices. You agree to provide accurate account information and keep your password confidential.
        </li>
        <li>
          <strong>Account responsibility:</strong> You are responsible for all activity under your account. Notify us immediately if you suspect unauthorized access.
        </li>
      </ul>

      <h2 id="subscriptions">4. Plans, Billing, and Renewals</h2>
      <p>
        {BRAND_NAME} offers both a free tier and an optional paid subscription, <strong>{BRAND_NAME} Pro</strong>.
      </p>
      <table>
        <thead>
          <tr>
            <th>Plan</th>
            <th>Base Price (USD)</th>
            <th>Billing Cycle</th>
            <th>Included Features</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td><strong>Free</strong></td>
            <td>$0</td>
            <td>Ongoing</td>
            <td>Video meal feed, Daily Energy goal, smart shopping list, and limited kitchen scans.</td>
          </tr>
          <tr>
            <td><strong>Pro Monthly</strong></td>
            <td>$1.99 / month</td>
            <td>Monthly, auto-renewing</td>
            <td>Unlimited kitchen scans, all body &amp; wellness goals, full Ask Mama coaching, and 90-day calendar history.</td>
          </tr>
          <tr>
            <td><strong>Pro Yearly</strong></td>
            <td>$9.99 / year</td>
            <td>Annual, auto-renewing</td>
            <td>All {BRAND_NAME} Pro features billed once per year.</td>
          </tr>
        </tbody>
      </table>
      <ul>
        <li>
          <strong>Merchant of Record (Web):</strong> Our web order process is conducted by our online reseller <strong>Paddle.com</strong>. Paddle is the Merchant of Record for all web orders, handles payment processing, receipts, invoicing, sales tax/VAT calculation, and customer billing inquiries.
        </li>
        <li>
          <strong>Mobile App Stores:</strong> Subscriptions purchased inside our Android or iOS app are billed through Google Play or the Apple App Store and are subject to their respective store terms.
        </li>
        <li>
          <strong>Automatic renewal:</strong> Paid subscriptions automatically renew at the end of each billing cycle unless you cancel before the renewal date. Prices may vary by country due to local currency conversion and applicable taxes.
        </li>
        <li>
          <strong>Price changes:</strong> If we change subscription pricing in the future, we will provide advance notice before the new price takes effect on your next renewal cycle.
        </li>
      </ul>

      <h2 id="refunds">5. Cancellations and Refunds</h2>
      <p>
        You may cancel your subscription at any time to stop future renewals. When you cancel, your {BRAND_NAME} Pro access continues until the end of your current paid billing period. Refunds and cancellation instructions are described in our <Link href="/refund">Refund &amp; Cancellation Policy</Link>.
      </p>

      <h2 id="acceptable-use">6. Acceptable Use</h2>
      <p>You agree not to:</p>
      <ul>
        <li>Violate any applicable law or third-party rights while using the Service;</li>
        <li>Scrape, crawl, reverse engineer, or extract data from the Service in an automated manner;</li>
        <li>Circumvent or attempt to bypass free scan limits, authentication, paywalls, or rate limits;</li>
        <li>Upload unlawful, harmful, abusive, or non-food content intended to disrupt our AI systems;</li>
        <li>Interfere with the security, stability, or availability of the Service or its underlying infrastructure.</li>
      </ul>

      <h2 id="third-party-media">7. Third-Party Videos and Links</h2>
      <p>
        The Service surfaces cooking videos and creator references sourced from third-party platforms such as TikTok. All third-party videos, thumbnails, trademarks, and creator handles remain the property of their respective owners and creators. We link directly to original creators and do not claim ownership of third-party video content. Your interactions with external links or platforms are governed by their own terms and privacy policies.
      </p>

      <h2 id="ai-disclaimer">8. AI Output and Food Safety</h2>
      <p>
        {BRAND_NAME} uses artificial intelligence to identify ingredients, estimate market prices, suggest meal ideas, and answer cooking questions. AI-generated outputs and draft cooking guides may contain inaccuracies and are provided solely for informational convenience.
      </p>
      <ul>
        <li>
          <strong>Not medical advice:</strong> {BRAND_NAME} does not provide medical, nutritional, or clinical advice. Consult a qualified professional for dietary restrictions, allergies, or health conditions.
        </li>
        <li>
          <strong>Allergens &amp; safe cooking:</strong> Always inspect physical ingredients for allergens, spoilage, and expiration dates, and cook meat, poultry, fish, and eggs to safe internal temperatures.
        </li>
        <li>
          <strong>Price estimates:</strong> Ingredient and meal prices are estimates that vary by store, season, and region unless manually updated by you.
        </li>
      </ul>

      <h2 id="intellectual-property">9. Intellectual Property</h2>
      <p>
        The {BRAND_NAME} name, logo, software, interface design, original written content, and branding are owned by the {TEAM_NAME} and protected by applicable intellectual property laws. Except for the limited right to use the Service under these Terms, no license or rights are transferred to you.
      </p>

      <h2 id="termination">10. Suspension and Termination</h2>
      <p>
        We may suspend or terminate your access if you materially violate these Terms, abuse our infrastructure, or engage in fraudulent billing activity. You may stop using the Service and permanently delete your account and synced data at any time through our <Link href="/delete-account">Account Deletion page</Link>.
      </p>

      <h2 id="disclaimers">11. Disclaimers and Liability</h2>
      <p>
        To the maximum extent permitted by law, the Service is provided “as is” and “as available” without warranties of any kind, whether express or implied, including merchantability, fitness for a particular purpose, or uninterrupted availability.
      </p>
      <p>
        To the maximum extent permitted by law, the {TEAM_NAME} will not be liable for any indirect, incidental, special, consequential, or punitive damages, or for loss of profits, data, or goodwill arising from your use of the Service. Our total aggregate liability for any claim relating to the Service will not exceed the amount you paid to us for the Service during the twelve (12) months preceding the claim (or USD $10 if you have not paid).
      </p>

      <h2 id="changes">12. Changes to These Terms</h2>
      <p>
        We may update these Terms from time to time to reflect changes in our features, pricing, or legal requirements. When we make updates, we will revise the “Last updated” date at the top of this page. Continued use of the Service after changes take effect constitutes acceptance of the revised Terms.
      </p>

      <h2 id="contact">13. Contact Information</h2>
      <p>
        If you have questions about these Terms, please{' '}
        {contactEmail ? (
          <>
            email us at <a href={`mailto:${contactEmail}`}>{contactEmail}</a>.
          </>
        ) : (
          <>
            visit our <Link href="/contact">Contact page</Link>.
          </>
        )}{' '}
        For web order receipts, tax invoices, or billing support, you may also contact Paddle buyer support at{' '}
        <a href="https://paddle.net" target="_blank" rel="noopener noreferrer">
          paddle.net
        </a>
        .
      </p>
    </LegalLayout>
  );
}
