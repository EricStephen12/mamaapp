'use client';

import { useEffect, useState } from 'react';
import { Clock, Dices, Flame, X } from 'lucide-react';
import type { MealItem } from '@/lib/types';
import { formatLocalMealCost } from '@/lib/countries';

interface RollRevealModalProps {
  meal: MealItem;
  countryId: string;
  goalLabel: string;
  onClose: () => void;
  onCookThis: (meal: MealItem) => void;
  onRollAgain: () => void;
}

export function RollRevealModal({
  meal,
  countryId,
  goalLabel,
  onClose,
  onCookThis,
  onRollAgain,
}: RollRevealModalProps) {
  const [rolling, setRolling] = useState(true);
  const [cycle, setCycle] = useState(0);

  useEffect(() => {
    const t = setTimeout(() => setRolling(false), 920);
    return () => clearTimeout(t);
  }, [cycle, meal.id]);

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 93,
        background: 'rgba(8, 10, 7, 0.8)',
        backdropFilter: 'blur(10px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 18,
      }}
      onClick={onClose}
    >
      <style>{`
        @keyframes mamaCubeTumble {
          0% { transform: rotateX(0deg) rotateY(0deg) rotateZ(0deg) scale(0.86); }
          35% { transform: rotateX(200deg) rotateY(140deg) rotateZ(50deg) scale(1.08); }
          70% { transform: rotateX(340deg) rotateY(290deg) rotateZ(15deg) scale(0.96); }
          100% { transform: rotateX(360deg) rotateY(360deg) rotateZ(0deg) scale(1); }
        }
        @keyframes mamaCardSpring {
          0% { opacity: 0; transform: translateY(22px) scale(0.9) rotate(-1.5deg); }
          100% { opacity: 1; transform: translateY(0) scale(1) rotate(-1.2deg); }
        }
      `}</style>

      {rolling ? (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 20,
            perspective: 700,
          }}
          onClick={(e) => e.stopPropagation()}
        >
          <div
            style={{
              width: 88,
              height: 88,
              borderRadius: 22,
              background: 'linear-gradient(145deg, #FFFCF5, #E4DBC9)',
              border: '2px solid #C8923B',
              boxShadow: '0 22px 50px rgba(0,0,0,0.55), 0 0 42px rgba(200,146,59,0.36)',
              display: 'grid',
              gridTemplateColumns: 'repeat(3, 1fr)',
              gridTemplateRows: 'repeat(3, 1fr)',
              padding: 16,
              placeItems: 'center',
              animation: 'mamaCubeTumble 0.9s cubic-bezier(0.22, 1, 0.36, 1) infinite',
            }}
          >
            <span style={{ width: 11, height: 11, borderRadius: 6, background: '#242820' }} />
            <span />
            <span style={{ width: 11, height: 11, borderRadius: 6, background: '#242820' }} />
            <span />
            <span style={{ width: 12, height: 12, borderRadius: 6, background: '#58673A' }} />
            <span />
            <span style={{ width: 11, height: 11, borderRadius: 6, background: '#242820' }} />
            <span />
            <span style={{ width: 11, height: 11, borderRadius: 6, background: '#242820' }} />
          </div>
          <span
            style={{
              fontSize: 13,
              fontWeight: 800,
              letterSpacing: '0.6px',
              color: '#D9E5C3',
              textTransform: 'uppercase',
            }}
          >
            Picking for {goalLabel}...
          </span>
        </div>
      ) : (
        <div
          style={{
            width: '100%',
            maxWidth: 368,
            background: '#161B13',
            border: '1px solid rgba(255, 252, 247, 0.18)',
            borderRadius: 28,
            overflow: 'hidden',
            color: '#F8F5EF',
            boxShadow: '0 30px 70px rgba(0, 0, 0, 0.65)',
            animation: 'mamaCardSpring 0.28s cubic-bezier(0.22, 1, 0.36, 1) forwards',
          }}
          onClick={(e) => e.stopPropagation()}
        >
          <div style={{ position: 'relative', height: 240, background: '#0E110C' }}>
            <img
              src={meal.poster}
              alt={meal.title}
              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
            />
            {meal.video && (
              <video
                src={meal.video}
                poster={meal.poster}
                autoPlay
                loop
                muted
                playsInline
                style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }}
              />
            )}
            <div
              style={{
                position: 'absolute',
                inset: 0,
                background: 'linear-gradient(180deg, rgba(0,0,0,0.35) 0%, transparent 45%, rgba(16,20,14,0.95) 100%)',
              }}
            />
            <span
              style={{
                position: 'absolute',
                top: 14,
                left: 14,
                padding: '5px 11px',
                borderRadius: 14,
                background: 'rgba(88, 103, 58, 0.9)',
                color: '#FFFCF7',
                fontSize: 11,
                fontWeight: 800,
              }}
            >
              Mama&rsquo;s Pick · {goalLabel}
            </span>
            <button
              type="button"
              aria-label="Close"
              onClick={onClose}
              style={{
                position: 'absolute',
                top: 12,
                right: 12,
                width: 32,
                height: 32,
                borderRadius: 16,
                border: 'none',
                background: 'rgba(15, 18, 13, 0.68)',
                color: '#FFFFFF',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
              }}
            >
              <X size={16} />
            </button>
          </div>

          <div style={{ padding: '16px 18px 20px' }}>
            <h2
              style={{
                margin: '0 0 6px',
                fontFamily: 'var(--font-serif), Georgia, serif',
                fontSize: 24,
                lineHeight: 1.15,
              }}
            >
              {meal.title}
            </h2>

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                fontSize: 12.5,
                color: '#D9E5C3',
                fontWeight: 700,
                marginBottom: 10,
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <Clock size={13} />
                {meal.time} min
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <Flame size={13} />
                {formatLocalMealCost(meal.estCostUsd, countryId)} est.
              </span>
            </div>

            <p style={{ margin: '0 0 16px', fontSize: 13, color: 'rgba(248,245,239,0.72)' }}>
              Uses: {meal.ingredients.map((i) => i[0]).join(', ')}
            </p>

            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                onClick={() => {
                  setRolling(true);
                  setCycle((c) => c + 1);
                  onRollAgain();
                }}
                style={{
                  height: 46,
                  padding: '0 15px',
                  borderRadius: 23,
                  border: '1px solid rgba(255,252,247,0.18)',
                  background: 'rgba(255,252,247,0.08)',
                  color: '#F8F5EF',
                  fontSize: 13,
                  fontWeight: 700,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  cursor: 'pointer',
                }}
              >
                <Dices size={16} />
                <span>Again</span>
              </button>

              <button
                type="button"
                onClick={() => onCookThis(meal)}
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
                Open Recipe
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
