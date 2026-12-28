'use client';

import { useCallback, useEffect, useState } from 'react';

export type WebTourStepId = 'swipe' | 'goal' | 'scan' | 'ate' | 'recipe';

interface FeedTourOverlayProps {
  step: WebTourStepId;
  onNext: () => void;
  onSkip: () => void;
}

const STEP_COPY: Record<
  WebTourStepId,
  {
    index: number;
    title: string;
    body: string;
    hint: string;
    selectors: string[];
  }
> = {
  swipe: {
    index: 1,
    title: 'Scroll for more dishes',
    body: 'Swipe up or press ↑ / ↓ keys to scroll food videos — hold any video for 2x speed.',
    hint: 'Scroll or press ↓ now',
    selectors: ['[data-tour="video-card"]'],
  },
  goal: {
    index: 2,
    title: 'Goals & Food Calendar',
    body: 'Daily Energy is free — unlock Clear Skin, Gym Muscle, or Slim plans on Pro, and track your Food Calendar.',
    hint: 'Tap Goal or Calendar',
    selectors: [
      '[data-tour="goal-desktop"]',
      '[data-tour="goal-tablet"]',
      '[data-tour="goal-mobile"]',
    ],
  },
  scan: {
    index: 3,
    title: 'Scan your plate or fridge',
    body: 'Snap or upload any meal to check goal fit, or scan ingredients you already have.',
    hint: 'Tap Scan',
    selectors: ['[data-tour="scan-btn"]'],
  },
  ate: {
    index: 4,
    title: 'Tap Ate when you eat it',
    body: 'One tap adds the meal to your calendar, updates your pantry, and teaches Mama.',
    hint: 'Tap Ate',
    selectors: ['[data-tour="ate-btn"]'],
  },
  recipe: {
    index: 5,
    title: 'Open the recipe',
    body: 'Scale 1x/2x portions, run step timers, swap items with Mama, and log “Ate This”.',
    hint: 'Tap the dish card',
    selectors: ['[data-tour="recipe-capsule"]'],
  },
};

type HandDir = 'up' | 'down' | 'left' | 'right';

interface AnchorLayout {
  spotlight: { left: number; top: number; width: number; height: number; radius: number } | null;
  hand: { left: number; top: number; dir: HandDir };
  card: { left: number; top: number };
}

function PointingHand({ dir }: { dir: HandDir }) {
  const rot = dir === 'right' ? 90 : dir === 'down' ? 180 : dir === 'left' ? -90 : 0;
  return (
    <span
      style={{
        width: 44,
        height: 44,
        borderRadius: 22,
        background: '#58673A',
        border: '2px solid #D9E5C3',
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        boxShadow: '0 10px 26px rgba(0,0,0,0.55)',
        transform: `rotate(${rot}deg)`,
        flexShrink: 0,
      }}
    >
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M12 2.5C10.9 2.5 10 3.4 10 4.5V11.2L8.7 10.6C7.6 10.1 6.3 10.6 5.8 11.7C5.4 12.6 5.7 13.7 6.4 14.3L10.4 18.7C11.4 19.8 12.8 20.5 14.3 20.5H15.8C18.3 20.5 20.3 18.5 20.3 16V11.4C20.3 10.3 19.4 9.4 18.3 9.4C17.9 9.4 17.5 9.5 17.2 9.7C16.9 8.8 16.1 8.2 15.1 8.2C14.7 8.2 14.3 8.3 14 8.5V4.5C14 3.4 13.1 2.5 12 2.5Z"
          fill="#FFFCF7"
          stroke="#1B2017"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );
}

function findVisibleTarget(selectors: string[]): DOMRect | null {
  for (const sel of selectors) {
    const nodes = document.querySelectorAll(sel);
    for (let i = 0; i < nodes.length; i++) {
      const el = nodes[i] as HTMLElement;
      const style = window.getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden') continue;
      const rect = el.getBoundingClientRect();
      if (rect.width > 4 && rect.height > 4) {
        return rect;
      }
    }
  }
  return null;
}

function clamp(val: number, min: number, max: number) {
  return Math.max(min, Math.min(max, val));
}

export function FeedTourOverlay({ step, onNext, onSkip }: FeedTourOverlayProps) {
  const copy = STEP_COPY[step];
  const [layout, setLayout] = useState<AnchorLayout | null>(null);

  const measure = useCallback(() => {
    if (typeof window === 'undefined') return;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const cardW = Math.min(328, vw - 28);
    const cardH = 148;
    const handSize = 44;

    const rect = findVisibleTarget(STEP_COPY[step].selectors);
    if (!rect) {
      setLayout({
        spotlight: null,
        hand: { left: vw / 2 - 22, top: vh * 0.48, dir: 'up' },
        card: { left: (vw - cardW) / 2, top: 68 },
      });
      return;
    }

    if (step === 'swipe') {
      const centerX = rect.left + rect.width / 2;
      const handLeft = clamp(centerX - handSize / 2, 16, vw - handSize - 16);
      const handTop = clamp(rect.top + rect.height * 0.5, 160, vh - 150);
      const cardLeft = clamp(centerX - cardW / 2, 14, vw - cardW - 14);
      const cardTop = clamp(rect.top + 18, 56, Math.max(56, handTop - cardH - 22));
      setLayout({
        spotlight: null,
        hand: { left: handLeft, top: handTop, dir: 'up' },
        card: { left: cardLeft, top: cardTop },
      });
      return;
    }

    const pad = 6;
    const spotlight = {
      left: rect.left - pad,
      top: rect.top - pad,
      width: rect.width + pad * 2,
      height: rect.height + pad * 2,
      radius: step === 'recipe' ? 22 : Math.min(28, (rect.height + pad * 2) / 2),
    };

    // Decide which side of the target button has the clearest space for the pointing hand & card
    let handLeft = rect.left + rect.width / 2 - handSize / 2;
    let handTop = rect.bottom + 10;
    let dir: HandDir = 'up';
    let cardLeft = clamp(rect.left + rect.width / 2 - cardW / 2, 14, vw - cardW - 14);
    let cardTop = 68;

    if (step === 'scan' || step === 'ate') {
      // Action rail sits on the right of the video (both mobile & desktop) -> hand sits LEFT of button pointing RIGHT
      dir = 'right';
      handLeft = Math.max(12, rect.left - handSize - 12);
      handTop = clamp(rect.top + rect.height / 2 - handSize / 2, 14, vh - handSize - 14);

      // Put instruction card comfortably to the left (desktop) or above (narrow mobile) so it never covers the hand
      if (handLeft > cardW + 28) {
        cardLeft = clamp(handLeft - cardW - 16, 14, vw - cardW - 14);
        cardTop = clamp(handTop - 36, 20, vh - cardH - 20);
      } else {
        cardLeft = clamp(vw / 2 - cardW / 2, 14, vw - cardW - 14);
        cardTop = handTop > cardH + 80 ? clamp(handTop - cardH - 20, 56, vh - cardH - 20) : 64;
      }
    } else if (step === 'recipe') {
      // Dish capsule sits near the bottom of the video -> hand sits ABOVE capsule pointing DOWN
      dir = 'down';
      handLeft = clamp(rect.left + rect.width * 0.42 - handSize / 2, 16, vw - handSize - 16);
      handTop = Math.max(60, rect.top - handSize - 12);
      cardLeft = clamp(rect.left + rect.width / 2 - cardW / 2, 14, vw - cardW - 14);
      cardTop = clamp(handTop - cardH - 16, 56, Math.max(56, handTop - cardH - 12));
    } else if (step === 'goal') {
      // Desktop/Tablet sidebar sits on far left -> hand sits RIGHT of sidebar pointing LEFT
      // Mobile Goal pill sits top-left -> hand sits BELOW pill pointing UP
      if (vw >= 768 && rect.right < vw * 0.45) {
        dir = 'left';
        handLeft = rect.right + 12;
        handTop = clamp(rect.top + Math.min(rect.height / 2, 48) - handSize / 2, 16, vh - handSize - 16);
        cardLeft = clamp(handLeft + handSize + 14, 14, vw - cardW - 14);
        cardTop = clamp(handTop - 24, 20, vh - cardH - 20);
      } else {
        dir = 'up';
        handLeft = clamp(rect.left + rect.width / 2 - handSize / 2, 14, vw - handSize - 14);
        handTop = rect.bottom + 10;
        cardLeft = clamp(rect.left, 14, vw - cardW - 14);
        cardTop = clamp(handTop + handSize + 10, 64, vh - cardH - 20);
      }
    }

    setLayout({
      spotlight,
      hand: { left: handLeft, top: handTop, dir },
      card: { left: cardLeft, top: cardTop },
    });
  }, [step]);

  useEffect(() => {
    const raf = requestAnimationFrame(measure);
    const t = setTimeout(measure, 140);
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(t);
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
    };
  }, [measure]);

  if (!layout) return null;

  const nudgeAnim =
    step === 'swipe'
      ? 'mamaTourSwipeY 1.25s ease-in-out infinite'
      : layout.hand.dir === 'right' || layout.hand.dir === 'left'
      ? 'mamaTourNudgeX 0.85s ease-in-out infinite'
      : 'mamaTourNudgeY 0.85s ease-in-out infinite';

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 85,
        pointerEvents: 'none',
      }}
    >
      <style>{`
        @keyframes mamaTourSwipeY {
          0% { transform: translateY(18px); opacity: 0.85; }
          65% { transform: translateY(-42px); opacity: 1; }
          100% { transform: translateY(18px); opacity: 0.85; }
        }
        @keyframes mamaTourNudgeX {
          0%, 100% { transform: translateX(0); }
          50% { transform: translateX(8px); }
        }
        @keyframes mamaTourNudgeY {
          0%, 100% { transform: translateY(0); }
          50% { transform: translateY(-8px); }
        }
        @keyframes mamaSpotPulse {
          0%, 100% { box-shadow: 0 0 0 2px #D9E5C3, 0 0 22px rgba(217, 229, 195, 0.45); }
          50% { box-shadow: 0 0 0 3.5px #D9E5C3, 0 0 32px rgba(217, 229, 195, 0.75); }
        }
      `}</style>

      {/* Glowing Spotlight Ring around the exact target control */}
      {layout.spotlight && (
        <div
          style={{
            position: 'fixed',
            left: layout.spotlight.left,
            top: layout.spotlight.top,
            width: layout.spotlight.width,
            height: layout.spotlight.height,
            borderRadius: layout.spotlight.radius,
            animation: 'mamaSpotPulse 1.4s ease-in-out infinite',
            pointerEvents: 'none',
            transition: 'all 0.2s cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        />
      )}

      {/* Vector Hand anchored directly next to the target button */}
      <div
        style={{
          position: 'fixed',
          left: layout.hand.left,
          top: layout.hand.top,
          animation: nudgeAnim,
          pointerEvents: 'none',
          transition: 'left 0.2s ease, top 0.2s ease',
        }}
      >
        <PointingHand dir={layout.hand.dir} />
      </div>

      {/* Compact Instruction Card positioned cleanly beside the hand without collision */}
      <div
        style={{
          position: 'fixed',
          left: layout.card.left,
          top: layout.card.top,
          width: 'min(328px, calc(100vw - 28px))',
          background: 'rgba(16, 20, 14, 0.95)',
          border: '1px solid rgba(217, 229, 195, 0.38)',
          borderRadius: 20,
          padding: '13px 15px',
          color: '#F8F5EF',
          backdropFilter: 'blur(14px)',
          boxShadow: '0 18px 44px rgba(0, 0, 0, 0.55)',
          pointerEvents: 'auto',
          transition: 'left 0.2s ease, top 0.2s ease',
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: 4,
          }}
        >
          <span
            style={{
              fontSize: 10.5,
              fontWeight: 800,
              letterSpacing: '0.6px',
              textTransform: 'uppercase',
              color: '#D9E5C3',
            }}
          >
            Quick Tour · {copy.index}/5
          </span>
          <button
            type="button"
            onClick={onSkip}
            style={{
              border: 'none',
              background: 'none',
              color: 'rgba(248,245,239,0.58)',
              fontSize: 12,
              fontWeight: 700,
              cursor: 'pointer',
              padding: 0,
            }}
          >
            Skip
          </button>
        </div>

        <strong style={{ display: 'block', fontSize: 15, marginBottom: 3 }}>
          {copy.title}
        </strong>
        <p style={{ margin: '0 0 10px', fontSize: 12.5, lineHeight: 1.45, color: 'rgba(248,245,239,0.76)' }}>
          {copy.body}
        </p>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ fontSize: 11.5, fontWeight: 700, color: '#D9E5C3' }}>
            {copy.hint}
          </span>
          <button
            type="button"
            onClick={onNext}
            style={{
              height: 30,
              padding: '0 13px',
              borderRadius: 15,
              border: 'none',
              background: '#58673A',
              color: '#FFFFFF',
              fontSize: 12,
              fontWeight: 800,
              cursor: 'pointer',
            }}
          >
            {copy.index === 5 ? 'Finish' : 'Next'}
          </button>
        </div>
      </div>
    </div>
  );
}
