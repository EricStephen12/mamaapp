import type { Metadata } from 'next';
import Link from 'next/link';
import { Check } from 'lucide-react';
import {
  BRAND_NAME,
  getEnAlternates,
  TEAM_NAME,
} from '@/lib/server/siteConfig';
import styles from './pricing.module.css';

export const metadata: Metadata = {
  title: 'Pricing',
  description:
    'Simple pricing for Mama Dish. Start free, or upgrade to Mama Dish Pro for unlimited kitchen scans, goal-based meal plans, Ask Mama coaching, and 90-day calendar history.',
  alternates: getEnAlternates('/pricing'),
};

const FREE_FEATURES = [
  'Meal video feed matched to your kitchen',
  'Daily Energy balanced meal goal',
  'Smart local-currency shopping list',
  'Editable ingredient market prices',
  'Starter kitchen & fridge scans (2 free)',
];

const PRO_FEATURES = [
  'Unlimited fridge, pantry & plate scans',
  'All goal-based meal plans (Gym Muscle, Curves & Hips, Slim & Debloat, Clear Skin, Clean Bulk)',
  'Full Ask Mama coaching, swaps & memory',
  'Full 90-day food calendar & streak history',
  'Syncs across web & mobile app',
];

export default function PricingPage() {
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

          <Link href="/" className={styles.backLink}>
            Open app
          </Link>
        </div>
      </header>

      <main className={styles.main}>
        <section className={styles.hero}>
          <h1 className={styles.title}>Simple pricing</h1>
          <p className={styles.subtitle}>Start free. Upgrade anytime.</p>
        </section>

        <section className={styles.grid} aria-label="Subscription plans">
          {/* Free */}
          <div className={styles.card}>
            <h2 className={styles.planName}>Free</h2>
            <p className={styles.planDesc}>Everyday cooking ideas from what you already have.</p>
            <div className={styles.priceRow}>
              <span className={styles.price}>$0</span>
              <span className={styles.period}>forever</span>
            </div>
            <p className={styles.billingNote}>No credit card required</p>
            <Link href="/" className={styles.ctaSecondary}>
              Start free
            </Link>
            <ul className={styles.featureList}>
              {FREE_FEATURES.map((item) => (
                <li key={item} className={styles.featureItem}>
                  <Check size={16} strokeWidth={2.5} className={styles.check} />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Pro Monthly */}
          <div className={styles.card}>
            <h2 className={styles.planName}>{BRAND_NAME} Pro Monthly</h2>
            <p className={styles.planDesc}>Flexible monthly access. Cancel anytime.</p>
            <div className={styles.priceRow}>
              <span className={styles.price}>$1.99</span>
              <span className={styles.period}>/ month</span>
            </div>
            <p className={styles.billingNote}>Billed monthly · auto-renews until canceled</p>
            <Link href="/?upgrade=monthly" className={styles.ctaSecondary}>
              Get Monthly
            </Link>
            <ul className={styles.featureList}>
              {PRO_FEATURES.map((item) => (
                <li key={item} className={styles.featureItem}>
                  <Check size={16} strokeWidth={2.5} className={styles.check} />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Pro Yearly */}
          <div className={`${styles.card} ${styles.cardFeatured}`}>
            <span className={styles.badge}>Save 58%</span>
            <h2 className={styles.planName}>{BRAND_NAME} Pro Yearly</h2>
            <p className={styles.planDesc}>Best value for daily meal planning all year.</p>
            <div className={styles.priceRow}>
              <span className={styles.price}>$9.99</span>
              <span className={styles.period}>/ year</span>
            </div>
            <p className={styles.billingNote}>About $0.83/month · billed annually</p>
            <Link href="/?upgrade=yearly" className={styles.cta}>
              Get Yearly
            </Link>
            <ul className={styles.featureList}>
              {PRO_FEATURES.map((item) => (
                <li key={item} className={styles.featureItem}>
                  <Check size={16} strokeWidth={2.5} className={styles.check} />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <p className={styles.metaNote}>
          Billed by Paddle.com · Auto-renews · <Link href="/refund">14-day refunds</Link> ·{' '}
          <Link href="/terms">Terms</Link> · <Link href="/privacy">Privacy</Link>
        </p>
      </main>

      <footer className={styles.footer}>
        <div className={styles.footerInner}>
          <span>&copy; 2026 {TEAM_NAME}</span>
          <div className={styles.footerLinks}>
            <Link href="/pricing">Pricing</Link>
            <Link href="/terms">Terms of Service</Link>
            <Link href="/privacy">Privacy Policy</Link>
            <Link href="/refund">Refund Policy</Link>
            <Link href="/delete-account">Account Deletion</Link>
            <Link href="/contact">Contact</Link>
            <Link href="/about">About</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
