import { SiteHeader } from '@/components/SiteHeader';
import { SiteFooter } from '@/components/SiteFooter';
import { DeleteAccountForm } from '@/components/DeleteAccountForm';

export const metadata = {
  title: 'Delete Account — Mama Dish',
  description: 'Permanently delete your Mama Dish account and data.',
};

export default function DeleteAccountPage() {
  return (
    <div className="doc-shell">
      <SiteHeader active="delete" />

      <main className="doc-main">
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
            <li>
              <strong>By email:</strong> Send &ldquo;Delete My Account&rdquo; from your registered address to{' '}
              <a href="mailto:support@mamadish.app?subject=Account%20Deletion%20Request">support@mamadish.app</a>.
            </li>
          </ul>
        </article>
      </main>

      <SiteFooter />
    </div>
  );
}
