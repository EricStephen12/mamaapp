import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteFooter } from '@/components/SiteFooter';
import { SiteHeader } from '@/components/SiteHeader';
import { getEnAlternates, getPublicContactEmail, TEAM_NAME } from '@/lib/server/siteConfig';

export const metadata: Metadata = {
  title: 'Terms of Use',
  description: 'Simple terms for using Mama Dish.',
  alternates: getEnAlternates('/terms'),
};

export default function TermsPage() {
  const contactEmail = getPublicContactEmail();

  return (
    <div className="doc-shell" style={{ background: '#FAF7F2', color: '#242820' }}>
      <SiteHeader active="terms" />

      <main className="doc-main" style={{ maxWidth: 740, paddingTop: 36, paddingBottom: 64 }}>
        <p className="doc-eyebrow">Updated December 27, 2026</p>
        <h1 className="doc-h1">Terms of Use</h1>
        <p className="doc-lead">
          By using Mama Dish, operated by the {TEAM_NAME}, you agree to these simple, fair terms.
        </p>

        <article className="doc-prose">
          <h2>General cooking information</h2>
          <p>
            Recipes, estimated prices, and AI suggestions are provided for convenience and general cooking guidance only. Always double-check allergens, food temperatures, and local food safety standards yourself.
          </p>
          <h2>Draft guides</h2>
          <p>
            Public cooking guides marked &ldquo;Draft guide&rdquo; are still under review by the {TEAM_NAME}. Measurements, cooking times, and outcomes may vary by stove, cookware, and ingredient size.
          </p>
          <h2>Fair use &amp; scan limits</h2>
          <p>
            Free guest scans are limited to prevent abuse and manage AI costs. Automated scraping, spamming scan endpoints, or bypassing limits is not permitted.
          </p>
          <h2>Contact</h2>
          <p>
            {contactEmail ? (
              <>
                Questions? Email <a href={`mailto:${contactEmail}`}>{contactEmail}</a>.
              </>
            ) : (
              <>
                Visit our <Link href="/contact">Contact page</Link> for support details.
              </>
            )}
          </p>
        </article>
      </main>

      <SiteFooter />
    </div>
  );
}
