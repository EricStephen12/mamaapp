'use client';

import { useEffect, useState } from 'react';
import { Share2 } from 'lucide-react';
import { MamaMascot } from './MamaMascot';

interface CelebrationModalProps {
  dishTitle: string;
  goalLabel: string;
  beforePct: number;
  afterPct: number;
  streak: number;
  onClose: () => void;
  onShareWin: (msg: string) => void;
}

export function CelebrationModal({
  dishTitle,
  goalLabel,
  beforePct,
  afterPct,
  streak,
  onClose,
  onShareWin,
}: CelebrationModalProps) {
  const [fillPct, setFillPct] = useState(beforePct);

  useEffect(() => {
    const t = setTimeout(() => setFillPct(afterPct), 140);
    return () => clearTimeout(t);
  }, [afterPct]);

  const badge =
    afterPct >= 100
      ? streak >= 2
        ? `${streak}-DAY STREAK · TARGET HIT`
        : 'DAILY TARGET HIT'
      : streak >= 2
      ? `${streak}-DAY STREAK`
      : 'PLATE LOGGED';

  const headline =
    afterPct >= 100
      ? 'Goal locked in today'
      : afterPct >= 60
      ? 'Nice — almost there'
      : 'Logged for today';

  const quote =
    afterPct >= 100
      ? `You showed up for your ${goalLabel.toLowerCase()} today.`
      : `${afterPct}% toward ${goalLabel.toLowerCase()} today — keep that rhythm.`;

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 96,
        background: 'rgba(8, 10, 7, 0.76)',
        backdropFilter: 'blur(8px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 18,
      }}
      onClick={onClose}
    >
      <div
        style={{
          width: '100%',
          maxWidth: 380,
          background: '#F8F5EF',
          color: '#242820',
          borderRadius: 28,
          padding: '24px 22px 22px',
          textAlign: 'center',
          boxShadow: '0 28px 70px rgba(0, 0, 0, 0.5)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <span
          style={{
            display: 'inline-block',
            padding: '5px 12px',
            borderRadius: 999,
            background: 'rgba(88, 103, 58, 0.14)',
            color: '#58673A',
            fontSize: 11,
            fontWeight: 800,
            letterSpacing: '0.6px',
            marginBottom: 12,
          }}
        >
          {badge}
        </span>

        <div style={{ margin: '4px auto 10px' }}>
          <MamaMascot size={96} pose="happy" />
        </div>

        <h2
          style={{
            margin: '0 0 6px',
            fontFamily: 'var(--font-serif), Georgia, serif',
            fontSize: 27,
            lineHeight: 1.12,
          }}
        >
          {headline}
        </h2>

        <p style={{ margin: '0 0 16px', fontSize: 14, color: '#666B5F' }}>
          &ldquo;{quote}&rdquo;
        </p>

        <div
          style={{
            background: '#FFFFFF',
            border: '1px solid rgba(36, 40, 32, 0.08)',
            borderRadius: 18,
            padding: '12px 14px',
            marginBottom: 18,
            textAlign: 'left',
          }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              fontSize: 12.5,
              fontWeight: 800,
              marginBottom: 8,
            }}
          >
            <span>{dishTitle}</span>
            <span style={{ color: '#58673A' }}>{afterPct}%</span>
          </div>
          <div
            style={{
              height: 9,
              borderRadius: 6,
              background: 'rgba(88, 103, 58, 0.14)',
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                height: '100%',
                width: `${fillPct}%`,
                background: '#58673A',
                borderRadius: 6,
                transition: 'width 0.65s cubic-bezier(0.22, 1, 0.36, 1)',
              }}
            />
          </div>
        </div>

        <div style={{ display: 'flex', gap: 8 }}>
          <button
            type="button"
            onClick={() =>
              onShareWin(
                `Just logged ${dishTitle} on Mama Dish (${afterPct}% toward ${goalLabel} today${
                  streak >= 2 ? ` · ${streak}-day streak` : ''
                }).`
              )
            }
            style={{
              height: 46,
              padding: '0 16px',
              borderRadius: 23,
              border: '1px solid rgba(88, 103, 58, 0.3)',
              background: '#FFFFFF',
              color: '#58673A',
              fontSize: 13.5,
              fontWeight: 700,
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              cursor: 'pointer',
            }}
          >
            <Share2 size={15} />
            <span>Share</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            style={{
              flex: 1,
              height: 46,
              borderRadius: 23,
              border: 'none',
              background: '#58673A',
              color: '#FFFFFF',
              fontSize: 14.5,
              fontWeight: 800,
              cursor: 'pointer',
            }}
          >
            Keep Going
          </button>
        </div>
      </div>
    </div>
  );
}
