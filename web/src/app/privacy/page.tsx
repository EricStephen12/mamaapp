import Link from 'next/link';
import { SiteHeader } from '@/components/SiteHeader';
import { SiteFooter } from '@/components/SiteFooter';

export const metadata = {
  title: 'Privacy Policy — Mama Dish',
  description: 'How Mama Dish handles and protects your data.',
};

export default function PrivacyPage() {
  return (
    <div className="doc-shell">
      <SiteHeader active="privacy" />

      <main className="doc-main">
        <p className="doc-eyebrow">Updated November 25, 2026</p>
        <h1 className="doc-h1">Privacy Policy</h1>
        <p className="doc-lead">
          We keep Mama Dish simple and private. You can browse without an account, we never sell your data, and you can delete your account anytime.
        </p>

        <article className="doc-prose">
          <h2>What we collect</h2>
          <ul>
            <li><strong>Account (optional):</strong> Name, email, and salted bcrypt password hash if you sign up.</li>
            <li><strong>Food preferences:</strong> Your chosen goal, country, dietary rules, saved plates, and meal log history.</li>
            <li><strong>Purchases:</strong> Subscription status for Mama Dish Pro through Google Play or the App Store. We never see card numbers.</li>
          </ul>

          <h2>How we use it</h2>
          <p>
            Only to tune your food video feed, answer recipe swaps through Mama, sync your account across web and mobile, and track your Food Calendar streak. We do not sell data or run third-party ad tracking.
          </p>

          <h2>AI &amp; third-party services</h2>
          <p>
            When you ask Mama for ideas or swaps, only de-identified cooking context (goal, dish, ingredients — never your email or password) is sent over HTTPS to our backend and AI providers.
          </p>

          <h2>Security</h2>
          <p>
            All traffic uses HTTPS/TLS. Passwords are hashed one-way with bcrypt. Web sign-in sessions are stored in <code>HttpOnly</code>, <code>SameSite=Lax</code> cookies so browser scripts cannot read your token.
          </p>

          <h2>Permissions</h2>
          <p>
            The mobile app uses the local motion sensor only for optional &ldquo;Shake to Roll.&rdquo; We never access contacts, call logs, SMS, or background GPS.
          </p>

          <h2>Deleting your data</h2>
          <p>
            Remove your account and synced data immediately in the app (Profile &rarr; Account &rarr; Delete Account) or on our{' '}
            <Link href="/delete-account">Account Deletion page</Link>.
          </p>

          <h2>Health notice &amp; age</h2>
          <p>
            Mama Dish provides general cooking ideas, not medical advice. Intended for ages 13+. Contact{' '}
            <a href="mailto:support@mamadish.app">support@mamadish.app</a> for privacy requests (GDPR, UK GDPR, CCPA, NDPA).
          </p>
        </article>
      </main>

      <SiteFooter />
    </div>
  );
}
