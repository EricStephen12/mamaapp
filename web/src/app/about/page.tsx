import type { Metadata } from 'next';
import Link from 'next/link';
import { ScanLine } from 'lucide-react';
import { SiteFooter } from '@/components/SiteFooter';
import { SiteHeader } from '@/components/SiteHeader';
import { BRAND_TAGLINE, getEnAlternates, TEAM_NAME } from '@/lib/server/siteConfig';

export const metadata: Metadata = {
  title: 'About Mama Dish',
  description:
    'Learn who is behind Mama Dish and how our kitchen companion helps households worldwide decide what to cook using what they already have.',
  alternates: getEnAlternates('/about'),
};

export default function AboutPage() {
  return (
    <div className="doc-shell" style={{ background: '#FAF7F2', color: '#242820' }}>
      <SiteHeader active="about" />

      <main className="doc-main" style={{ maxWidth: 760, paddingTop: 36, paddingBottom: 64 }}>
        <div className="doc-about-head">
          <img
            src="/assets/mama-mascot.svg"
            alt="Mama Dish logo"
            width={56}
            height={56}
            className="doc-mascot"
          />
          <p className="doc-eyebrow">Built by the {TEAM_NAME}</p>
          <h1 className="doc-h1">{BRAND_TAGLINE}</h1>
          <p className="doc-lead">
            Mama Dish is built by the {TEAM_NAME} for everyday kitchens around the world. Our goal is practical: cut down daily food decision fatigue by starting with the ingredients you already own, supporting local budgets and currencies, and keeping planning simple.
          </p>
          <div className="doc-actions">
            <Link href="/feed?scan=1" className="doc-btn-primary" style={{ gap: 7 }}>
              <ScanLine size={16} />
              <span>Scan your kitchen</span>
            </Link>
            <Link href="/contact" className="doc-btn-ghost">
              Contact us
            </Link>
          </div>
        </div>

        <hr className="doc-hr" />

        <div className="doc-list-grid">
          <div>
            <h2>Start with what you have</h2>
            <p>Scan or enter your ingredients, edit quantities anytime, and keep one shared pantry across the app.</p>
          </div>
          <div>
            <h2>Global, not one-country</h2>
            <p>Supports local currencies and everyday food pairings from West African, Caribbean, Asian, European, Middle Eastern, and Americas kitchens.</p>
          </div>
          <div>
            <h2>Draft guides &amp; transparency</h2>
            <p>Our 20 public cooking guides are currently marked as drafts awaiting kitchen review by the {TEAM_NAME}. We do not publish fake ratings or invented reviews.</p>
          </div>
          <div>
            <h2>General food information</h2>
            <p>Mama Dish provides everyday cooking suggestions and pantry organization, not medical or nutritional diagnosis.</p>
          </div>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
