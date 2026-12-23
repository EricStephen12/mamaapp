import Link from 'next/link';

export function SiteFooter() {
  return (
    <footer className="min-footer">
      <div className="min-footer-inner">
        <span>&copy; 2026 Mama Dish</span>
        <div className="min-footer-links">
          <Link href="/">Feed</Link>
          <Link href="/explore">Explore Recipes</Link>
          <Link href="/about">About</Link>
          <Link href="/privacy">Privacy</Link>
          <Link href="/terms">Terms</Link>
          <Link href="/delete-account">Delete Account</Link>
          <a href="mailto:support@mamadish.app">support@mamadish.app</a>
        </div>
      </div>
    </footer>
  );
}
