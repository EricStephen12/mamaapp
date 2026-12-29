import type { ReactNode } from 'react';
import Link from 'next/link';
import { Globe } from 'lucide-react';
import { BRAND_NAME, TEAM_NAME } from '@/lib/server/siteConfig';
import { LegalToc } from './LegalToc';
import styles from './LegalLayout.module.css';

export interface LegalSection {
  id: string;
  title: string;
}

export type LegalDocKey = 'terms' | 'privacy' | 'refund' | 'delete' | 'contact' | 'about';

interface LegalLayoutProps {
  active: LegalDocKey;
  title: string;
  effectiveDate?: string;
  lastUpdated: string;
  regionLabel?: string;
  intro: string;
  sections: LegalSection[];
  children: ReactNode;
}

const FOOTER_LINKS: { key: LegalDocKey | 'pricing'; href: string; label: string }[] = [
  { key: 'pricing', href: '/pricing', label: 'Pricing' },
  { key: 'terms', href: '/terms', label: 'Terms of Service' },
  { key: 'privacy', href: '/privacy', label: 'Privacy Policy' },
  { key: 'refund', href: '/refund', label: 'Refund Policy' },
  { key: 'delete', href: '/delete-account', label: 'Account Deletion' },
  { key: 'contact', href: '/contact', label: 'Contact' },
  { key: 'about', href: '/about', label: 'About' },
];

export function LegalLayout({
  active,
  title,
  lastUpdated,
  regionLabel = 'Global',
  intro,
  sections,
  children,
}: LegalLayoutProps) {
  return (
    <div className={styles.page}>
      <header className={styles.topbar}>
        <div className={styles.topbarInner}>
          <Link href="/" className={styles.brandLink}>
            <img
              src="/icon-512.png"
              alt={BRAND_NAME}
              width={28}
              height={28}
              className={styles.brandIcon}
            />
            <span className={styles.brandName}>{BRAND_NAME}</span>
          </Link>
        </div>
      </header>

      <main className={styles.container}>
        <aside className={styles.sidebar} aria-label="Table of contents">
          <LegalToc sections={sections} />
        </aside>

        <article className={styles.article}>
          <header className={styles.header}>
            <span className={styles.regionPill}>
              <Globe size={12} strokeWidth={2.2} aria-hidden="true" />
              <span>{regionLabel}</span>
            </span>
            <h1 className={styles.title}>{title}</h1>
            <p className={styles.updatedLine}>Last updated: {lastUpdated}</p>
            <p className={styles.intro}>{intro}</p>
          </header>

          {sections.length > 0 && (
            <details className={styles.mobileToc}>
              <summary>Contents</summary>
              <ol className={styles.mobileTocList}>
                {sections.map((section) => (
                  <li key={section.id}>
                    <a href={`#${section.id}`}>{section.title}</a>
                  </li>
                ))}
              </ol>
            </details>
          )}

          <div className={styles.prose}>{children}</div>
        </article>
      </main>

      <footer className={styles.footer}>
        <div className={styles.footerInner}>
          <span>&copy; 2026 {TEAM_NAME}</span>
          <div className={styles.footerLinks}>
            {FOOTER_LINKS.map((item) => (
              <Link
                key={item.key}
                href={item.href}
                className={item.key === active ? styles.footerLinkActive : undefined}
              >
                {item.label}
              </Link>
            ))}
          </div>
        </div>
      </footer>
    </div>
  );
}

export const legalCalloutClass = styles.callout;
