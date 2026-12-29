import Link from 'next/link';
import { ScanLine } from 'lucide-react';
import { BRAND_NAME } from '@/lib/server/siteConfig';

interface SiteHeaderProps {
  active?: 'home' | 'explore' | 'ingredients' | 'meal-time' | 'budget' | 'cuisines' | 'cook' | 'about' | 'contact' | 'privacy' | 'terms' | 'refund' | 'delete';
}

export function SiteHeader({ active }: SiteHeaderProps) {
  return (
    <header className="min-header">
      <div className="min-header-inner">
        <Link
          href="/"
          className="min-back-link"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 8,
            textDecoration: 'none',
            color: '#242820',
          }}
        >
          <img
            src="/assets/mama-mascot.svg"
            alt={`${BRAND_NAME} logo`}
            width={28}
            height={28}
            style={{ borderRadius: 14, background: '#58673A', padding: 2 }}
          />
          <span
            style={{
              fontFamily: 'var(--font-serif), Georgia, serif',
              fontSize: 20,
              fontWeight: 700,
              letterSpacing: '-0.02em',
            }}
          >
            {BRAND_NAME}
          </span>
        </Link>

        <nav className="min-nav" aria-label="Main navigation">
          <Link href="/ingredients" className={active === 'ingredients' ? 'min-nav-active' : ''}>
            Ingredients
          </Link>
          <Link href="/meal-time" className={active === 'meal-time' ? 'min-nav-active' : ''}>
            Meal time
          </Link>
          <Link href="/budget" className={active === 'budget' ? 'min-nav-active' : ''}>
            Budget
          </Link>
          <Link href="/cuisines" className={active === 'cuisines' ? 'min-nav-active' : ''}>
            Cuisines
          </Link>
          <Link href="/about" className={active === 'about' ? 'min-nav-active' : ''}>
            About
          </Link>
          <Link
            href="/feed?scan=1"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5,
              padding: '7px 13px',
              borderRadius: 999,
              background: '#58673A',
              color: '#FFFFFF',
              fontWeight: 700,
              fontSize: 13,
              textDecoration: 'none',
              whiteSpace: 'nowrap',
            }}
          >
            <ScanLine size={13} />
            <span>Scan</span>
          </Link>
        </nav>
      </div>
    </header>
  );
}
