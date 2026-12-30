'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Calendar, Check, MessageCircle, ScanLine, Sparkles, X } from 'lucide-react';
import { trackFunnelEvent } from '@/lib/analytics';
import { getCountryById } from '@/lib/countries';
import { loadPaddle, PADDLE_CONFIG, setPaddleEventCallback } from '@/lib/paddleConfig';
import type { SessionUser } from '@/lib/types';
import { MamaMascot } from './MamaMascot';
import styles from './MamaPaywallModal.module.css';

interface MamaPaywallModalProps {
  countryId: string;
  user: SessionUser | null;
  reasonLabel?: string;
  initialPlan?: 'monthly' | 'yearly';
  onClose: () => void;
  onRequireAuth: () => void;
  onCheckoutCompleted?: () => void;
  onOpenGetApp?: () => void;
}

/**
 * Mama Dish Pro paywall.
 * - When NEXT_PUBLIC_CHECKOUT_ENABLED !== 'true' (Safe Early Access while Paddle reviews),
 *   never launches a failing checkout overlay; captures real paid intent cleanly instead.
 * - When enabled, opens Paddle Billing v2 overlay checkout directly.
 */
export function MamaPaywallModal({
  countryId,
  user,
  reasonLabel,
  initialPlan = 'monthly',
  onClose,
  onRequireAuth,
  onCheckoutCompleted,
}: MamaPaywallModalProps) {
  const checkoutEnabled = PADDLE_CONFIG.checkoutEnabled;
  const [plan, setPlan] = useState<'monthly' | 'yearly'>(initialPlan);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [checkoutDone, setCheckoutDone] = useState(false);
  const [waitlisted, setWaitlisted] = useState(false);
  const country = getCountryById(countryId);

  const monthlyPrice = country.proMonthly.includes('/')
    ? country.proMonthly
    : `${country.proMonthly}/mo`;
  const yearlyPrice = country.proYearly.includes('/')
    ? country.proYearly
    : `${country.proYearly}/yr`;

  const ctaLabel = !checkoutEnabled
    ? waitlisted
      ? "You're on the list!"
      : user
      ? 'Notify me when Pro opens'
      : 'Join early access (Free)'
    : busy
    ? 'Opening secure checkout...'
    : checkoutDone
    ? 'Activating Mama Pro...'
    : plan === 'monthly'
    ? `Unlock Mama Pro (${monthlyPrice})`
    : `Unlock Yearly (${yearlyPrice})`;

  useEffect(() => {
    if (!checkoutEnabled) return;
    setPaddleEventCallback((ev) => {
      if (ev?.name === 'checkout.completed') {
        setCheckoutDone(true);
        setBusy(false);
        setErrorMsg(null);
        onCheckoutCompleted?.();
      } else if (ev?.name === 'checkout.closed') {
        setBusy(false);
      } else if (ev?.name === 'checkout.error') {
        setBusy(false);
        setErrorMsg('Checkout could not start yet. Please try again in a moment.');
      }
    });
    return () => {
      setPaddleEventCallback(null);
    };
  }, [checkoutEnabled, onCheckoutCompleted]);

  async function handleCheckout() {
    trackFunnelEvent('paywall_cta_clicked');

    if (!checkoutEnabled) {
      if (!user) {
        onClose();
        onRequireAuth();
        return;
      }
      setWaitlisted(true);
      try {
        localStorage.setItem('mama_pro_waitlist', JSON.stringify({ email: user.email, plan, at: Date.now() }));
      } catch {}
      return;
    }

    if (!user) {
      onClose();
      onRequireAuth();
      return;
    }

    setBusy(true);
    setErrorMsg(null);
    try {
      const paddle = await loadPaddle();
      const priceId = plan === 'yearly' ? PADDLE_CONFIG.prices.yearly : PADDLE_CONFIG.prices.monthly;
      paddle.Checkout.open({
        items: [{ priceId, quantity: 1 }],
        customer: user.email ? { email: user.email } : undefined,
        customData: {
          ...(user.id ? { userId: user.id } : {}),
          ...(user.email ? { email: user.email } : {}),
          plan,
        },
        settings: {
          displayMode: 'overlay',
          theme: 'light',
          successUrl: `${window.location.origin}/?upgraded=1`,
        },
      });
    } catch (err) {
      setBusy(false);
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Could not open checkout. Please try again.'
      );
    }
  }

  return (
    <div className={styles.overlay} onClick={onClose} role="dialog" aria-modal="true" aria-label="Mama Dish Pro">
      <div className={styles.sheet} onClick={(e) => e.stopPropagation()}>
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
                if (checkoutEnabled) onCheckoutCompleted?.();
                onClose();
              }}
            >
              {checkoutEnabled ? 'Restore' : 'Done'}
            </button>
          )}
        </div>

        <div className={styles.scrollArea}>
          <div className={styles.heroBanner}>
            <img
              src="/assets/paywall-hero.jpg"
              alt="Steaming Mama Dish meal"
              className={styles.heroBannerImg}
            />
            <div className={styles.heroFade} />
          </div>

          <div className={styles.bodyPadding}>
            <div className={styles.heroSection}>
              <div className={styles.avatarStage}>
                <MamaMascot size={86} pose="happy" />
                <span className={styles.proBadge}>PRO</span>
              </div>

              <h2 className={styles.heroTitle}>Mama Dish Pro</h2>
              <p className={styles.heroSubtitle}>
                {!checkoutEnabled
                  ? 'Pro subscriptions are opening soon. Sign up free to lock in early access.'
                  : reasonLabel ||
                    'Video feed stays free forever. Go Pro for unlimited scans, coaching & full history.'}
              </p>
            </div>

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

            <div className={styles.sectionHeader}>
              {checkoutEnabled ? 'CHOOSE YOUR PASS' : 'PLANNED PRICING'}
            </div>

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

            {waitlisted && user && (
              <p
                role="status"
                style={{
                  margin: '10px 0 4px',
                  padding: '10px 12px',
                  borderRadius: 10,
                  background: '#EFF5E7',
                  border: '1px solid #C6D8AE',
                  color: '#3D4B26',
                  fontSize: 12.5,
                  fontWeight: 600,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                }}
              >
                <Check size={14} strokeWidth={2.5} />
                <span>Saved! We&apos;ll notify {user.email} as soon as Pro opens.</span>
              </p>
            )}

            {errorMsg && (
              <p
                role="alert"
                style={{
                  margin: '10px 0 4px',
                  padding: '9px 12px',
                  borderRadius: 10,
                  background: '#FEF2F2',
                  border: '1px solid #FECACA',
                  color: '#B91C1C',
                  fontSize: 12.5,
                  fontWeight: 600,
                }}
              >
                {errorMsg}
              </p>
            )}

            <p className={styles.legalNote}>
              {checkoutEnabled
                ? 'Auto-renews until canceled. Web orders are processed by Paddle.com; mobile orders by Google Play or App Store. Cancel anytime.'
                : 'No card charged today. Web billing launches via Paddle.com once approved.'}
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

        <div className={styles.bottomBar}>
          <button
            type="button"
            className={styles.ctaButton}
            disabled={checkoutEnabled ? busy || checkoutDone : waitlisted}
            onClick={() => void handleCheckout()}
            style={
              (checkoutEnabled && (busy || checkoutDone)) || waitlisted
                ? { opacity: 0.78, cursor: waitlisted ? 'default' : 'wait' }
                : undefined
            }
          >
            {ctaLabel}
          </button>

          <button type="button" className={styles.continueFreeBtn} onClick={onClose}>
            {user ? `Continue free · ${user.email}` : 'Continue with free plan'}
          </button>
        </div>
      </div>
    </div>
  );
}
