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
  title: 'Privacy Policy',
  description:
    'How Mama Dish collects, uses, protects, and deletes personal data, kitchen photos, billing details, and cookies.',
  alternates: getEnAlternates('/privacy'),
};

const SECTIONS: LegalSection[] = [
  { id: 'overview', title: '1. Overview' },
  { id: 'information-collected', title: '2. Information We Collect' },
  { id: 'how-we-use', title: '3. How We Use Information' },
  { id: 'third-parties', title: '4. Service Providers and Sharing' },
  { id: 'cookies', title: '5. Cookies and Local Storage' },
  { id: 'retention-security', title: '6. Retention and Security' },
  { id: 'your-rights', title: '7. Your Privacy Rights' },
  { id: 'children', title: '8. Children’s Privacy' },
  { id: 'international', title: '9. International Transfers' },
  { id: 'updates', title: '10. Changes to This Policy' },
  { id: 'contact', title: '11. Contact Us' },
];

export default function PrivacyPage() {
  const contactEmail = getPublicContactEmail();

  return (
    <LegalLayout
      active="privacy"
      title="Privacy Policy"
      effectiveDate="December 29, 2026"
      lastUpdated="December 29, 2026"
      intro={`This Privacy Policy explains how ${BRAND_NAME}, operated by the ${TEAM_NAME} (“we”, “us”, or “our”), collects, uses, and safeguards information when you use our website and mobile application.`}
      sections={SECTIONS}
    >
      <div className={legalCalloutClass}>
        <strong>In short:</strong> We do <strong>not</strong> sell your personal data, we do{' '}
        <strong>not</strong> run third-party advertising trackers, and we do <strong>not</strong> store raw card numbers — all web payment details are handled securely by <strong>Paddle.com</strong>.
      </div>

      <h2 id="overview">1. Overview</h2>
      <p>
        We collect only the information needed to operate {BRAND_NAME}, personalize meal ideas to your pantry and preferences, enforce fair-use scan quotas, and manage optional Pro subscriptions. You can browse and start using {BRAND_NAME} without creating an account.
      </p>

      <h2 id="information-collected">2. Information We Collect</h2>
      <h3>A. Information you provide</h3>
      <ul>
        <li>
          <strong>Account information (optional):</strong> Your name, email address, and an encrypted password hash when you register.
        </li>
        <li>
          <strong>Kitchen and preference data:</strong> Pantry items, quantities, dietary preferences, wellness goals, saved meals, meal calendar entries, budget settings, and custom ingredient price edits.
        </li>
        <li>
          <strong>Photos and prompts:</strong> Images of food, fridges, or groceries and text questions you submit to our AI scanner or chat assistant.
        </li>
      </ul>

      <h3>B. Payment and subscription data</h3>
      <p>
        For web purchases of {BRAND_NAME} Pro, payments are processed directly by <strong>Paddle.com</strong> as our Merchant of Record. We receive subscription status, plan identifiers, transaction dates, currency, and billing email so we can unlock your account — we never receive or store your full card number or CVV. Mobile store subscriptions are processed by Google Play or Apple.
      </p>

      <h3>C. Automatically collected technical data</h3>
      <ul>
        <li>
          <strong>Session and guest identifiers:</strong> Essential cookies that keep you signed in or preserve your guest pantry and free scan count across visits.
        </li>
        <li>
          <strong>Coarse location:</strong> Country and city inferred from request network metadata to show relevant dishes, local currency, and aggregate geographic usage stats. We do not store precise GPS coordinates or raw IP addresses in analytics.
        </li>
        <li>
          <strong>Abuse-prevention hashes:</strong> A temporary, one-way hashed network identifier kept in a rolling 24-hour window solely to prevent automated abuse and protect scan capacity.
        </li>
        <li>
          <strong>Aggregate product events:</strong> High-level interaction counts (such as page visits, return visits, scan starts, pantry saves, and signups) paired with the page path. Photos, emails, and ingredient lists are never attached to analytics events.
        </li>
      </ul>

      <h2 id="how-we-use">3. How We Use Information</h2>
      <ul>
        <li>To deliver meal recommendations, cooking video results, shopping lists, and meal planning features;</li>
        <li>To analyze photos you submit and return detected ingredient lists;</li>
        <li>To sync your pantry, saved dishes, and Pro status across your devices;</li>
        <li>To process subscriptions, send essential receipts/service notices, and handle billing inquiries;</li>
        <li>To enforce rate limits, prevent fraud or abuse, and improve site performance and reliability.</li>
      </ul>

      <h2 id="third-parties">4. Service Providers and Sharing</h2>
      <p>We do not sell or rent personal information. We share limited data only with trusted infrastructure partners necessary to run the Service:</p>
      <ul>
        <li>
          <strong>Payments:</strong> Paddle.com (web Merchant of Record), Google Play, and Apple App Store (mobile purchases).
        </li>
        <li>
          <strong>AI processing:</strong> Cloud AI providers that receive only the photo or cooking prompt you submit (never your email or password) to generate ingredient scans and meal suggestions.
        </li>
        <li>
          <strong>Hosting, edge delivery, and databases:</strong> Cloud hosting and PostgreSQL database providers that securely store account and synced kitchen records.
        </li>
        <li>
          <strong>Legal compliance:</strong> We may disclose information if required by law, court order, or to protect the safety and rights of users and {BRAND_NAME}.
        </li>
      </ul>

      <h2 id="cookies">5. Cookies and Local Storage</h2>
      <p>We use essential cookies and browser local storage to:</p>
      <ul>
        <li>Keep you signed in securely and maintain your guest pantry session;</li>
        <li>Remember your country, currency, meal preferences, and dismissed tips on your device;</li>
        <li>Protect admin and API routes from unauthorized access.</li>
      </ul>
      <p>We do not use third-party cross-site advertising cookies. Clearing browser storage removes local guest data stored on your device.</p>

      <h2 id="retention-security">6. Retention and Security</h2>
      <p>
        All traffic is encrypted in transit using HTTPS/TLS, passwords are stored using one-way hashing, and session cookies are protected against script access. Photos sent for ingredient scanning are forwarded to generate your scan result and are not added to our analytics or public galleries.
      </p>
      <p>
        We retain account data for as long as your account remains active. Billing records required for tax or accounting obligations are retained by our Merchant of Record (Paddle) as required by applicable law.
      </p>

      <h2 id="your-rights">7. Your Privacy Rights</h2>
      <p>
        Depending on where you live (including under the GDPR, UK GDPR, CCPA/CPRA, and Nigeria Data Protection Act), you may have the right to:
      </p>
      <ul>
        <li>Access, correct, or export the personal data we hold about you;</li>
        <li>Delete your account and synced kitchen data permanently via our <Link href="/delete-account">Account Deletion page</Link>;</li>
        <li>Withdraw consent or object to certain processing where applicable;</li>
        <li>Lodge a complaint with your local data protection authority.</li>
      </ul>

      <h2 id="children">8. Children’s Privacy</h2>
      <p>
        The Service is not directed to children under 13. If we learn that we have collected personal information from a child under 13 without required consent, we will promptly delete it.
      </p>

      <h2 id="international">9. International Transfers</h2>
      <p>
        {BRAND_NAME} serves users globally. Your information may be processed in countries other than your own by our hosting, database, AI, and payment providers under standard contractual and security safeguards.
      </p>

      <h2 id="updates">10. Changes to This Policy</h2>
      <p>
        We may update this Privacy Policy periodically as the Service evolves. We will update the “Last updated” date above whenever changes are published.
      </p>

      <h2 id="contact">11. Contact Us</h2>
      <p>
        For privacy questions or data requests,{' '}
        {contactEmail ? (
          <>
            email us at <a href={`mailto:${contactEmail}`}>{contactEmail}</a>.
          </>
        ) : (
          <>
            please visit our <Link href="/contact">Contact page</Link>.
          </>
        )}
      </p>
    </LegalLayout>
  );
}
