import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';

interface SiteHeaderProps {
  active?: 'explore' | 'about' | 'privacy' | 'terms' | 'delete';
}

export function SiteHeader({ active }: SiteHeaderProps) {
  return (
    <header className="min-header">
      <div className="min-header-inner">
        <Link href="/" className="min-back-link" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <ArrowLeft size={15} />
          <span>Feed</span>
        </Link>

        <nav className="min-nav" aria-label="Info pages">
          <Link href="/explore" className={active === 'explore' ? 'min-nav-active' : ''}>
            Explore
          </Link>
          <Link href="/ideas">Trending Ideas</Link>
          <Link href="/ingredients">Ingredients</Link>
          <Link href="/cuisines">Countries</Link>
          <Link href="/about" className={active === 'about' ? 'min-nav-active' : ''}>
            About
          </Link>
        </nav>
      </div>
    </header>
  );
}
