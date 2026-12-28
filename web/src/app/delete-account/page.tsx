import type { Metadata } from 'next';
import { SiteHeader } from '@/components/SiteHeader';
import { SiteFooter } from '@/components/SiteFooter';
import { DeleteAccountForm } from '@/components/DeleteAccountForm';
import { getPublicContactEmail, TEAM_NAME } from '@/lib/server/siteConfig';

export const metadata: Metadata = {
  title: 'Delete Account',
  description: 'Permanently delete your Mama Dish account and data.',
  robots: { index: false, follow: false },
};

export default function DeleteAccountPage() {
  const contactEmail = getPublicContactEmail();

  return (
    <div className="doc-shell" style={{ background: '#FAF7F2', color: '#242820' }}>
      <SiteHeader active="delete" />

      <main className="doc-main" style={{ maxWidth: 720, paddingTop: 36, paddingBottom: 64 }}>
        <p className="doc-eyebrow">Data Control</p>
        <h1 className="doc-h1">Delete Account</h1>
        <p className="doc-lead">
          Verify your email and password below to permanently erase your account and all synced data immediately.
        </p>

        <DeleteAccountForm />

        <article className="doc-prose" style={{ marginTop: 28 }}>
          <h2>Other ways to delete</h2>
          <ul>
            <li><strong>Inside the mobile app:</strong> Profile &rarr; Account &rarr; Delete Account.</li>
            {contactEmail ? (
              <li>
                <strong>By email:</strong> Send &ldquo;Delete My Account&rdquo; from your registered address to{' '}
                <a href={`mailto:${contactEmail}?subject=Account%20Deletion%20Request`}>{contactEmail}</a>.
              </li>
            ) : (
              <li>
                <strong>Support:</strong> Contact the {TEAM_NAME} if you need help deleting your account.
              </li>
            )}
          </ul>
        </article>
      </main>

      <SiteFooter />
    </div>
  );
}
