import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { SiteHeader } from '@/components/SiteHeader';
import { SiteFooter } from '@/components/SiteFooter';

export const metadata = {
  title: 'About — Mama Dish',
  description:
    'Decide what to eat for your goal in 10 seconds — your local food, whether you cook or order out.',
};

export default function AboutPage() {
  return (
    <div className="doc-shell">
      <SiteHeader active="about" />

      <main className="doc-main">
        <div className="doc-about-head">
          <img
            src="/assets/mama-mascot.svg"
            alt="Mama Dish"
            width={56}
            height={56}
            className="doc-mascot"
          />
          <p className="doc-eyebrow">Your goal &middot; Your local food &middot; Cook or order out</p>
          <h1 className="doc-h1">Decide what to eat for your goal in 10 seconds.</h1>
          <p className="doc-lead">
            Mama knows your local food, whether you cook in 15 minutes or order out. Scroll real clips, tap Pick when you can&rsquo;t decide, and snap or log your plate to keep your streak alive.
          </p>
          <div className="doc-actions">
            <Link href="/" className="doc-btn-primary" style={{ gap: 6 }}>
              <span>Open the feed</span>
              <ArrowRight size={15} />
            </Link>
            <Link href="/explore" className="doc-btn-ghost">
              Explore Recipes &amp; Meal Guides
            </Link>
          </div>
        </div>

        <hr className="doc-hr" />

        <div className="doc-list-grid">
          <div>
            <h2>Before you eat</h2>
            <p>Short food videos tuned to your goal, country, and budget — or tap Pick to decide in seconds.</p>
          </div>
          <div>
            <h2>Cook or order out</h2>
            <p>Open any dish for a 15-minute recipe or quiet Order out notes that still fit your goal.</p>
          </div>
          <div>
            <h2>After you eat</h2>
            <p>Snap your plate in 3 seconds or tap &ldquo;Ate This&rdquo; to move your daily ring and streak.</p>
          </div>
          <div>
            <h2>One account everywhere</h2>
            <p>Your account, saved dishes, and streak sync across the web and mobile app.</p>
          </div>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
