import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteFooter } from '@/components/SiteFooter';
import { SiteHeader } from '@/components/SiteHeader';
import {
  getEnAlternates,
  getPublicContactEmail,
  TEAM_NAME,
} from '@/lib/server/siteConfig';

export const metadata: Metadata = {
  title: 'Contact Mama Dish',
  description:
    'How to reach the Mama Dish team for support, feedback, corrections, and privacy requests.',
  alternates: getEnAlternates('/contact'),
};

export default function ContactPage() {
  const contactEmail = getPublicContactEmail();

  return (
    <div className="doc-shell" style={{ background: '#FAF7F2', color: '#242820' }}>
      <SiteHeader active="contact" />

      <main className="doc-main" style={{ maxWidth: 720, paddingTop: 36, paddingBottom: 64 }}>
        <p className="doc-eyebrow">Support &amp; feedback</p>
        <h1 className="doc-h1">Contact the {TEAM_NAME}</h1>
        <p className="doc-lead">
          Questions about the app, ingredient prices, a draft recipe correction, or privacy requests? Here is how to reach us.
        </p>

        <article className="doc-prose">
          <h2>Email support</h2>
          {contactEmail ? (
            <p>
              Write to us at <a href={`mailto:${contactEmail}`}>{contactEmail}</a> for general support, recipe corrections, or privacy requests.
            </p>
          ) : (
            <p>
              Our public support email is being finalized and will be listed here once live. During early testing, please send feedback directly to the {TEAM_NAME} member who shared the preview link with you.
            </p>
          )}

          <h2>Account &amp; data deletion</h2>
          <p>
            If you created an account and want your synced data removed, you can use the{' '}
            <Link href="/delete-account">Account Deletion page</Link> anytime.
          </p>

          <h2>Corrections &amp; media rights</h2>
          <p>
            Every cooking guide on Mama Dish is clearly labeled while in draft. If you spot an unclear measurement or cooking step, let us know and we will update it.
          </p>
        </article>
      </main>

      <SiteFooter />
    </div>
  );
}
