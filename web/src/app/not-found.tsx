import Link from 'next/link';
import { ArrowRight, ScanLine } from 'lucide-react';
import { SiteFooter } from '@/components/SiteFooter';
import { SiteHeader } from '@/components/SiteHeader';

export const metadata = {
  title: 'Page Not Found',
  robots: { index: false, follow: true },
};

export default function NotFound() {
  return (
    <div className="doc-shell">
      <SiteHeader />

      <main className="doc-main" style={{ textAlign: 'center', paddingTop: 64, paddingBottom: 80 }}>
        <p className="doc-eyebrow">404 &middot; Not Found</p>
        <h1 className="doc-h1" style={{ maxWidth: 540, margin: '0 auto 14px' }}>
          We couldn&rsquo;t find that page.
        </h1>
        <p className="doc-lead" style={{ maxWidth: 460, margin: '0 auto 28px' }}>
          The link may have moved or been retired. You can scan what&rsquo;s in your kitchen or browse our cooking guides below.
        </p>

        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 12,
          }}
        >
          <Link href="/feed?scan=1" className="doc-btn-primary" style={{ gap: 7 }}>
            <ScanLine size={16} />
            <span>Scan your kitchen</span>
          </Link>
          <Link href="/cook" className="doc-btn-ghost" style={{ gap: 6 }}>
            <span>Browse 20 cooking guides</span>
            <ArrowRight size={15} />
          </Link>
          <Link href="/" className="doc-btn-ghost">
            Go home
          </Link>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
