import Link from 'next/link';
import { getPublicContactEmail, TEAM_NAME } from '@/lib/server/siteConfig';

export function SiteFooter() {
  const contactEmail = getPublicContactEmail();

  return (
    <footer className="min-footer">
      <div className="min-footer-inner">
        <span>&copy; 2026 {TEAM_NAME}</span>
        <div className="min-footer-links">
          <Link href="/">Home</Link>
          <Link href="/feed">Open app</Link>
          <Link href="/ingredients">Ingredients</Link>
          <Link href="/meal-time">Meal time</Link>
          <Link href="/budget">Budget</Link>
          <Link href="/cuisines">Cuisines</Link>
          <Link href="/cook">20 Guides</Link>
          <Link href="/about">About</Link>
          <Link href="/contact">Contact</Link>
          <Link href="/privacy">Privacy</Link>
          <Link href="/terms">Terms</Link>
          {contactEmail && <a href={`mailto:${contactEmail}`}>{contactEmail}</a>}
        </div>
      </div>
    </footer>
  );
}
