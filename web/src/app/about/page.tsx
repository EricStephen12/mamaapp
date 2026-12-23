import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { SiteHeader } from '@/components/SiteHeader';
import { SiteFooter } from '@/components/SiteFooter';

export const metadata = {
  title: 'About — Mama Dish',
  description: 'Breakfast, Lunch, Dinner decided in ten seconds.',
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
          <p className="doc-eyebrow">Good food &middot; Your taste &middot; Your budget</p>
          <h1 className="doc-h1">Breakfast, Lunch, Dinner decided in ten seconds.</h1>
          <p className="doc-lead">
            Mama Dish is a food video feed built around your goal. Scroll real clips, open the recipe on one screen, ask Mama for a swap when something is missing, and log what you ate to keep your streak alive.
          </p>
          <div className="doc-actions">
            <Link href="/" className="doc-btn-primary" style={{ gap: 6 }}>
              <span>Open the feed</span>
              <ArrowRight size={15} />
            </Link>
            <Link href="/explore" className="doc-btn-ghost">
              Explore Recipes &amp; Meal Guides
            </Link>
            <a
              href="https://play.google.com/store/apps/details?id=com.mamakitchen.app"
              target="_blank"
              rel="noopener noreferrer"
              className="doc-btn-ghost"
            >
              Google Play Beta
            </a>
          </div>
        </div>

        <hr className="doc-hr" />

        <div className="doc-list-grid">
          <div>
            <h2>Goal-tuned feed</h2>
            <p>Clear Skin, Slim &amp; Debloat, Gym Muscle, Curves &amp; Hips, Clean Bulk, or Daily Energy.</p>
          </div>
          <div>
            <h2>Ask Mama</h2>
            <p>Missing an ingredient? Ask inside any dish for a swap that fits your plan.</p>
          </div>
          <div>
            <h2>Calendar &amp; streaks</h2>
            <p>Tap &ldquo;Ate This&rdquo; on any plate to track your day and weekly streak.</p>
          </div>
          <div>
            <h2>One account everywhere</h2>
            <p>Your account syncs across the web feed and the Mama Dish mobile app.</p>
          </div>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
