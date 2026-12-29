'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Calendar, MessageCircle, ScanLine, Sparkles, X } from 'lucide-react';
import { trackFunnelEvent } from '@/lib/analytics';
import { getCountryById } from '@/lib/countries';
import type { SessionUser } from '@/lib/types';
import { MamaMascot } from './MamaMascot';
import styles from './MamaPaywallModal.module.css';

interface MamaPaywallModalProps {
  countryId: string;
  user: SessionUser | null;
  reasonLabel?: string;
  onClose: () => void;
  onRequireAuth: () => void;
  onOpenGetApp?: () => void;
}

/**
 * 1-for-1 Web replica of mobile `src/components/common/MamaPaywallModal.tsx`:
 * - Full-bleed steaming kitchen hero banner (`paywall-hero.jpg`) fading into `#F8F5EF`
 * - Floating dark-glass Close & Sign-in/Restore buttons pinned above the banner
 * - Straddling circular Mama mascot avatar stage with olive `PRO` badge
 * - Grouped white editorial perks card with olive icon tiles & hairline dividers
 * - Clean vertical radio selector (`Monthly Pass · POPULAR` / `Yearly Pass · SAVE 17%`)
 * - Sticky bottom CTA matching mobile spacing & button geometry
 */
export function MamaPaywallModal({
  countryId,
  user,
  reasonLabel,
  onClose,
  onRequireAuth,
  onOpenGetApp,
}: MamaPaywallModalProps) {
  const [plan, setPlan] = useState<'monthly' | 'yearly'>('monthly');
  const country = getCountryById(countryId);

  const monthlyPrice = country.proMonthly.includes('/')
    ? country.proMonthly
    : `${country.proMonthly}/mo`;
  const yearlyPrice = country.proYearly.includes('/')
    ? country.proYearly
    : `${country.proYearly}/yr`;

  const ctaLabel =
    plan === 'monthly'
      ? `Unlock Mama Pro (${monthlyPrice})`
      : `Unlock Yearly (${yearlyPrice})`;

  return (
    <div className={styles.overlay} onClick={onClose} role="dialog" aria-modal="true" aria-label="Mama Dish Pro">
      <div className={styles.sheet} onClick={(e) => e.stopPropagation()}>
        {/* Floating Dark-Glass Top Bar pinned above the Editorial Hero */}
        <div className={styles.topBar}>
          <button
            type="button"
            className={styles.glassCloseBtn}
            onClick={onClose}
            aria-label="Close paywall"
          >
            <X size={20} />
          </button>

          {!user ? (
            <button
              type="button"
              className={styles.glassPillBtn}
              onClick={() => {
                onClose();
                onRequireAuth();
              }}
            >
              Sign in
            </button>
          ) : (
            <button
              type="button"
              className={styles.glassPillBtn}
              onClick={() => {
                onClose();
                onOpenGetApp?.();
              }}
            >
              Restore
            </button>
          )}
        </div>

        {/* Scrollable Editorial Body */}
        <div className={styles.scrollArea}>
          {/* Full-Bleed Kitchen Hero Banner fading into Warm Cream */}
          <div className={styles.heroBanner}>
            <img
              src="/assets/paywall-hero.jpg"
              alt="Steaming Mama Dish meal"
              className={styles.heroBannerImg}
            />
            <div className={styles.heroFade} />
          </div>

          <div className={styles.bodyPadding}>
            {/* Avatar Stage Straddling the Banner */}
            <div className={styles.heroSection}>
              <div className={styles.avatarStage}>
                <MamaMascot size={86} pose="happy" />
                <span className={styles.proBadge}>PRO</span>
              </div>

              <h2 className={styles.heroTitle}>Mama Dish Pro</h2>
              <p className={styles.heroSubtitle}>
                {reasonLabel ||
                  'Video feed stays free forever. Go Pro for unlimited scans, coaching & full history.'}
              </p>
            </div>

            {/* Clean Editorial Perks Card */}
            <div className={styles.perksCard}>
              <div className={styles.perkRow}>
                <div className={styles.perkIconWrap}>
                  <Sparkles size={19} strokeWidth={2.2} />
                </div>
                <div className={styles.perkTextWrap}>
                  <strong className={styles.perkTitle}>Goal-Based Meal Plans</strong>
                  <span className={styles.perkDesc}>
                    Clear Skin, Gym Muscle, Slim &amp; Debloat, Curves &amp; Clean Bulk plans.
                  </span>
                </div>
              </div>

              <div className={styles.perkDivider} />

              <div className={styles.perkRow}>
                <div className={styles.perkIconWrap}>
                  <ScanLine size={19} strokeWidth={2.2} />
                </div>
                <div className={styles.perkTextWrap}>
                  <strong className={styles.perkTitle}>Unlimited Plate &amp; Fridge Scans</strong>
                  <span className={styles.perkDesc}>Snap any meal or fridge with zero caps.</span>
                </div>
              </div>

              <div className={styles.perkDivider} />

              <div className={styles.perkRow}>
                <div className={styles.perkIconWrap}>
                  <MessageCircle size={19} strokeWidth={2.2} />
                </div>
                <div className={styles.perkTextWrap}>
                  <strong className={styles.perkTitle}>Full Mama Memory &amp; Coaching</strong>
                  <span className={styles.perkDesc}>
                    Ask for swaps, check goal fit, and get progress summaries anytime.
                  </span>
                </div>
              </div>

              <div className={styles.perkDivider} />

              <div className={styles.perkRow}>
                <div className={styles.perkIconWrap}>
                  <Calendar size={19} strokeWidth={2.2} />
                </div>
                <div className={styles.perkTextWrap}>
                  <strong className={styles.perkTitle}>Full 90-Day Food Calendar</strong>
                  <span className={styles.perkDesc}>
                    Look back over every month and protect your streak.
                  </span>
                </div>
              </div>
            </div>

            {/* Radio Plan Selector */}
            <div className={styles.sectionHeader}>CHOOSE YOUR PASS</div>

            <button
              type="button"
              onClick={() => setPlan('monthly')}
              className={`${styles.planOption} ${
                plan === 'monthly' ? styles.planOptionActive : ''
              }`}
            >
              <span className={styles.planRadio}>
                <span
                  className={`${styles.planRadioInner} ${
                    plan === 'monthly' ? styles.planRadioInnerActive : ''
                  }`}
                />
              </span>
              <span className={styles.planInfo}>
                <span className={styles.planTitleRow}>
                  <span className={styles.planTitle}>Monthly Pass</span>
                  <span className={styles.pillTag}>POPULAR</span>
                </span>
                <span className={styles.planSub}>Flexible, cancel anytime</span>
              </span>
              <span className={styles.planPrice}>{monthlyPrice}</span>
            </button>

            <button
              type="button"
              onClick={() => setPlan('yearly')}
              className={`${styles.planOption} ${
                plan === 'yearly' ? styles.planOptionActive : ''
              }`}
            >
              <span className={styles.planRadio}>
                <span
                  className={`${styles.planRadioInner} ${
                    plan === 'yearly' ? styles.planRadioInnerActive : ''
                  }`}
                />
              </span>
              <span className={styles.planInfo}>
                <span className={styles.planTitleRow}>
                  <span className={styles.planTitle}>Yearly Pass</span>
                  <span className={`${styles.pillTag} ${styles.pillTagHighlight}`}>
                    SAVE 58%
                  </span>
                </span>
                <span className={styles.planSub}>Best value billed annually</span>
              </span>
              <span className={styles.planPrice}>{yearlyPrice}</span>
            </button>

            <p className={styles.legalNote}>
              Auto-renews until canceled. Web orders are processed by Paddle.com; mobile orders by Google Play or App Store. Cancel anytime.
            </p>
            <div className={styles.legalLinksRow}>
              <Link href="/terms" className={styles.legalLink}>
                Terms
              </Link>
              <span className={styles.legalDot}>·</span>
              <Link href="/privacy" className={styles.legalLink}>
                Privacy
              </Link>
              <span className={styles.legalDot}>·</span>
              <Link href="/refund" className={styles.legalLink}>
                Refunds
              </Link>
            </div>
          </div>
        </div>

        {/* Sticky Bottom CTA Bar */}
        <div className={styles.bottomBar}>
          {!user ? (
            <button
              type="button"
              className={styles.ctaButton}
              onClick={() => {
                trackFunnelEvent('paywall_cta_clicked');
                onClose();
                onRequireAuth();
              }}
            >
              {ctaLabel}
            </button>
          ) : (
            <button
              type="button"
              className={styles.ctaButton}
              onClick={() => {
                trackFunnelEvent('paywall_cta_clicked');
                onClose();
                onOpenGetApp?.();
              }}
            >
              {ctaLabel}
            </button>
          )}

          <button type="button" className={styles.continueFreeBtn} onClick={onClose}>
            {user ? `Continue free · ${user.email}` : 'Continue with free plan'}
          </button>
        </div>
      </div>
    </div>
  );
}
