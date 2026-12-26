'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Clock, Dices, Flame, Smartphone, X } from 'lucide-react';
import type { MealItem } from '@/lib/types';
import { formatLocalMealCost } from '@/lib/countries';

interface RollRevealModalProps {
  meal: MealItem;
  countryId: string;
  goalLabel: string;
  pantryNames?: string[];
  onClose: () => void;
  onCookThis: (meal: MealItem) => void;
  onRollAgain: () => void;
}

// Authentic 3D isometric dice orientations (opposite sides strictly sum to 7)
const VALID_DICE_CONFIGS = [
  { top: 1, left: 2, right: 3 },
  { top: 2, left: 6, right: 3 },
  { top: 3, left: 1, right: 2 },
  { top: 4, left: 6, right: 2 },
  { top: 5, left: 1, right: 4 },
  { top: 6, left: 3, right: 5 },
  { top: 1, left: 3, right: 5 },
  { top: 2, left: 4, right: 1 },
  { top: 3, left: 5, right: 6 },
  { top: 4, left: 1, right: 5 },
  { top: 5, left: 4, right: 6 },
  { top: 6, left: 2, right: 4 },
];

function getPipsForFace(val: number): { s: number; t: number }[] {
  const c = 0.52;
  switch (val) {
    case 1:
      return [{ s: 0, t: 0 }];
    case 2:
      return [
        { s: -c, t: -c },
        { s: c, t: c },
      ];
    case 3:
      return [
        { s: -c, t: -c },
        { s: 0, t: 0 },
        { s: c, t: c },
      ];
    case 4:
      return [
        { s: -c, t: -c },
        { s: c, t: -c },
        { s: -c, t: c },
        { s: c, t: c },
      ];
    case 5:
      return [
        { s: -c, t: -c },
        { s: c, t: -c },
        { s: 0, t: 0 },
        { s: -c, t: c },
        { s: c, t: c },
      ];
    case 6:
    default:
      return [
        { s: -c, t: -c },
        { s: c, t: -c },
        { s: -c, t: 0 },
        { s: c, t: 0 },
        { s: -c, t: c },
        { s: c, t: c },
      ];
  }
}

function IsometricDiceSvg({
  config,
  size = 116,
}: {
  config: { top: number; left: number; right: number };
  size?: number;
}) {
  const topPips = getPipsForFace(config.top);
  const leftPips = getPipsForFace(config.left);
  const rightPips = getPipsForFace(config.right);

  return (
    <svg width={size} height={size} viewBox="0 0 120 120" aria-hidden="true">
      <defs>
        <linearGradient id="mamaTopFaceGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor="#F8F5EE" />
        </linearGradient>
        <linearGradient id="mamaLeftFaceGrad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#EDE6D6" />
          <stop offset="100%" stopColor="#DDD4C2" />
        </linearGradient>
        <linearGradient id="mamaRightFaceGrad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#D8CEBC" />
          <stop offset="100%" stopColor="#C2B6A2" />
        </linearGradient>
        <linearGradient id="mamaEdgeGrad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#D5CDBC" />
          <stop offset="100%" stopColor="#B3A792" />
        </linearGradient>
      </defs>

      <polygon
        points="18,38 60,58 60,108 18,84"
        fill="url(#mamaLeftFaceGrad)"
        stroke="url(#mamaEdgeGrad)"
        strokeWidth="3"
        strokeLinejoin="round"
      />
      <polygon
        points="60,58 102,38 102,84 60,108"
        fill="url(#mamaRightFaceGrad)"
        stroke="url(#mamaEdgeGrad)"
        strokeWidth="3"
        strokeLinejoin="round"
      />
      <polygon
        points="60,14 102,38 60,58 18,38"
        fill="url(#mamaTopFaceGrad)"
        stroke="url(#mamaEdgeGrad)"
        strokeWidth="3"
        strokeLinejoin="round"
      />

      {topPips.map((pip, idx) => {
        const cx = 60 + 21 * pip.s + 21 * pip.t;
        const cy = 36 - 12 * pip.s + 12 * pip.t;
        const isCenterOne = config.top === 1 && pip.s === 0 && pip.t === 0;
        return (
          <ellipse
            key={`t-${idx}`}
            cx={cx}
            cy={cy}
            rx={isCenterOne ? 8.5 : 5.6}
            ry={isCenterOne ? 4.8 : 3.2}
            fill={isCenterOne ? '#C85A32' : '#58673A'}
          />
        );
      })}

      {leftPips.map((pip, idx) => {
        const cx = 39 + 21 * pip.s;
        const cy = 73 + 10 * pip.s + 25 * pip.t;
        return (
          <ellipse
            key={`l-${idx}`}
            cx={cx}
            cy={cy}
            rx={4.4}
            ry={6.4}
            transform={`rotate(-15, ${cx}, ${cy})`}
            fill="rgba(46, 61, 43, 0.9)"
          />
        );
      })}

      {rightPips.map((pip, idx) => {
        const cx = 81 + 21 * pip.s;
        const cy = 73 - 10 * pip.s + 25 * pip.t;
        return (
          <ellipse
            key={`r-${idx}`}
            cx={cx}
            cy={cy}
            rx={4.4}
            ry={6.4}
            transform={`rotate(15, ${cx}, ${cy})`}
            fill="rgba(46, 61, 43, 0.85)"
          />
        );
      })}
    </svg>
  );
}

/**
 * Request iOS 13+ DeviceMotion permission inside a user tap handler if required.
 */
export async function requestMotionPermissionOnGesture(): Promise<void> {
  try {
    const dm = (globalThis as unknown as {
      DeviceMotionEvent?: { requestPermission?: () => Promise<string> };
    }).DeviceMotionEvent;
    if (dm && typeof dm.requestPermission === 'function') {
      await dm.requestPermission();
    }
  } catch {
    // Non-fatal if browser denies motion sensors
  }
}

export function RollRevealModal({
  meal,
  countryId,
  goalLabel,
  pantryNames = [],
  onClose,
  onCookThis,
  onRollAgain,
}: RollRevealModalProps) {
  const [rolling, setRolling] = useState(true);
  const [rejecting, setRejecting] = useState(false);
  const [cycle, setCycle] = useState(0);
  const [diceConfig, setDiceConfig] = useState(VALID_DICE_CONFIGS[0]);

  const rollingRef = useRef(rolling);
  rollingRef.current = rolling;
  const rejectingRef = useRef(rejecting);
  rejectingRef.current = rejecting;

  // Cycle isometric dice faces during the 780ms double-tumble animation
  useEffect(() => {
    if (!rolling) return;
    let ticks = 0;
    const faceInterval = setInterval(() => {
      ticks += 1;
      setDiceConfig(
        VALID_DICE_CONFIGS[Math.floor(Math.random() * VALID_DICE_CONFIGS.length)]
      );
      if (ticks >= 4) clearInterval(faceInterval);
    }, 160);

    const doneTimer = setTimeout(() => {
      clearInterval(faceInterval);
      setRolling(false);
    }, 820);

    return () => {
      clearInterval(faceInterval);
      clearTimeout(doneTimer);
    };
  }, [cycle, meal.id, rolling]);

  const triggerShakeReject = useCallback(() => {
    if (rollingRef.current || rejectingRef.current) return;
    setRejecting(true);
    try {
      navigator.vibrate?.([18, 30, 24]);
    } catch {
      // Haptics optional
    }
    setTimeout(() => {
      setRejecting(false);
      setRolling(true);
      setCycle((c) => c + 1);
      onRollAgain();
    }, 240);
  }, [onRollAgain]);

  // Physical phone shake-to-reject (3 rapid horizontal reversals within 650ms, matching mobile useShake.ts)
  useEffect(() => {
    let prevX = 0;
    let prevY = 0;
    let prevZ = 0;
    let hasPrev = false;
    let lastDirX = 0;
    let lastDirY = 0;
    let reversalCount = 0;
    let firstReversalAt = 0;
    let lastTriggeredAt = 0;

    function onDeviceMotion(e: DeviceMotionEvent) {
      const acc = e.accelerationIncludingGravity || e.acceleration;
      if (!acc || acc.x === null || acc.y === null || acc.z === null) return;
      const x = acc.x;
      const y = acc.y;
      const z = acc.z;

      if (!hasPrev) {
        prevX = x;
        prevY = y;
        prevZ = z;
        hasPrev = true;
        return;
      }

      const now = Date.now();
      const dx = x - prevX;
      const dy = y - prevY;
      const dz = z - prevZ;
      prevX = x;
      prevY = y;
      prevZ = z;

      if (firstReversalAt > 0 && now - firstReversalAt > 650) {
        reversalCount = 0;
        firstReversalAt = 0;
      }

      const totalJerk = Math.abs(dx) + Math.abs(dy) + Math.abs(dz);
      if (totalJerk < 11.5) return;

      const curDirX = dx > 3.2 ? 1 : dx < -3.2 ? -1 : 0;
      const curDirY = dy > 3.2 ? 1 : dy < -3.2 ? -1 : 0;

      let reversed = false;
      if (curDirX !== 0 && lastDirX !== 0 && curDirX !== lastDirX) {
        reversed = true;
        lastDirX = curDirX;
      } else if (curDirX !== 0) {
        lastDirX = curDirX;
      }

      if (curDirY !== 0 && lastDirY !== 0 && curDirY !== lastDirY) {
        reversed = true;
        lastDirY = curDirY;
      } else if (curDirY !== 0) {
        lastDirY = curDirY;
      }

      if (reversed) {
        if (reversalCount === 0) firstReversalAt = now;
        reversalCount += 1;
        if (reversalCount >= 3 && now - lastTriggeredAt > 950) {
          lastTriggeredAt = now;
          reversalCount = 0;
          firstReversalAt = 0;
          triggerShakeReject();
        }
      }
    }

    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'r' || e.key === 'R' || e.key === ' ') {
        const tag = (e.target as HTMLElement | null)?.tagName?.toLowerCase();
        if (tag === 'input' || tag === 'textarea') return;
        e.preventDefault();
        triggerShakeReject();
      }
    }

    window.addEventListener('devicemotion', onDeviceMotion);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('devicemotion', onDeviceMotion);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [triggerShakeReject]);

  const matchedPantry = useMemo(() => {
    if (!pantryNames.length) return [];
    const dishBlob = `${meal.title} ${meal.ingredients.map((i) => i[0]).join(' ')}`.toLowerCase();
    return pantryNames.filter((name) => {
      const clean = name.trim().toLowerCase();
      return clean.length >= 3 && dishBlob.includes(clean);
    });
  }, [meal, pantryNames]);

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 93,
        background: 'rgba(10, 12, 9, 0.84)',
        backdropFilter: 'blur(10px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 18,
      }}
      onClick={onClose}
    >
      <style>{`
        @keyframes mamaIsoDiceJump {
          0% { transform: translateY(0) rotateZ(0deg) scale(1, 1); }
          38% { transform: translateY(-48px) rotateZ(360deg) scale(0.93, 1.09); }
          74% { transform: translateY(0) rotateZ(720deg) scale(1.14, 0.86); }
          100% { transform: translateY(0) rotateZ(720deg) scale(1, 1); }
        }
        @keyframes mamaIsoShadow {
          0%, 100% { transform: scale(1); opacity: 0.42; }
          38% { transform: scale(0.48); opacity: 0.16; }
          74% { transform: scale(1.2); opacity: 0.52; }
        }
        @keyframes mamaCardReveal {
          0% { opacity: 0; transform: translateY(18px) scale(0.94); }
          100% { opacity: 1; transform: translateY(0) scale(1); }
        }
        @keyframes mamaRejectShake {
          0% { transform: translateX(0) rotate(0deg); }
          20% { transform: translateX(-14px) rotate(-2.5deg); }
          45% { transform: translateX(14px) rotate(2.5deg); }
          70% { transform: translateX(-10px) rotate(-1.5deg); }
          100% { transform: translateX(0) rotate(0deg); opacity: 0.4; }
        }
      `}</style>

      {rolling ? (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 16,
          }}
          onClick={(e) => e.stopPropagation()}
        >
          <div
            style={{
              position: 'relative',
              width: 140,
              height: 144,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <div
              style={{
                animation: 'mamaIsoDiceJump 0.78s cubic-bezier(0.22, 1, 0.36, 1) forwards',
              }}
            >
              <IsometricDiceSvg config={diceConfig} size={118} />
            </div>
            <span
              style={{
                position: 'absolute',
                bottom: 4,
                width: 96,
                height: 22,
                borderRadius: '50%',
                background: 'rgba(0, 0, 0, 0.55)',
                animation: 'mamaIsoShadow 0.78s cubic-bezier(0.22, 1, 0.36, 1) forwards',
              }}
            />
          </div>
          <span
            style={{
              fontSize: 12.5,
              fontWeight: 700,
              letterSpacing: '0.5px',
              color: '#F8F5EF',
            }}
          >
            Deciding for you...
          </span>
        </div>
      ) : (
        <div
          style={{
            width: '100%',
            maxWidth: 372,
            background: '#FAF7F2',
            border: '1px solid rgba(36, 40, 32, 0.12)',
            borderRadius: 26,
            overflow: 'hidden',
            color: '#242820',
            boxShadow: '0 28px 68px rgba(0, 0, 0, 0.58)',
            animation: rejecting
              ? 'mamaRejectShake 0.24s ease-in-out forwards'
              : 'mamaCardReveal 0.26s cubic-bezier(0.22, 1, 0.36, 1) forwards',
          }}
          onClick={(e) => e.stopPropagation()}
        >
          <div style={{ position: 'relative', height: 224, background: '#161A13' }}>
            <img
              src={meal.poster}
              alt={meal.title}
              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
            />
            <div
              style={{
                position: 'absolute',
                inset: 0,
                background:
                  'linear-gradient(180deg, rgba(10,12,9,0.42) 0%, transparent 48%, rgba(10,12,9,0.72) 100%)',
              }}
            />
            <span
              style={{
                position: 'absolute',
                top: 14,
                left: 14,
                padding: '5px 11px',
                borderRadius: 999,
                background: 'rgba(20, 24, 18, 0.76)',
                backdropFilter: 'blur(8px)',
                color: '#F8F5EF',
                fontSize: 11.5,
                fontWeight: 700,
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
                width: 34,
                height: 34,
                borderRadius: 17,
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

          <div style={{ padding: '18px 18px 18px' }}>
            <h2
              style={{
                margin: '0 0 6px',
                fontFamily: 'var(--font-serif), Georgia, serif',
                fontSize: 24,
                lineHeight: 1.15,
                color: '#242820',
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
                color: '#58673A',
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

            {matchedPantry.length > 0 ? (
              <p
                style={{
                  margin: '0 0 14px',
                  fontSize: 13,
                  color: '#46522E',
                  fontWeight: 600,
                  lineHeight: 1.45,
                }}
              >
                Uses from your pantry: {matchedPantry.slice(0, 4).join(', ')}
              </p>
            ) : (
              <p
                style={{
                  margin: '0 0 14px',
                  fontSize: 13,
                  color: '#63685D',
                  lineHeight: 1.45,
                }}
              >
                Ingredients: {meal.ingredients.map((i) => i[0]).join(', ')}
              </p>
            )}

            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                onClick={triggerShakeReject}
                style={{
                  height: 46,
                  padding: '0 14px',
                  borderRadius: 23,
                  border: '1px solid rgba(36, 40, 32, 0.16)',
                  background: '#FFFFFF',
                  color: '#242820',
                  fontSize: 13,
                  fontWeight: 700,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  cursor: 'pointer',
                }}
              >
                <Dices size={16} color="#58673A" />
                <span>Reject &amp; Roll</span>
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

            <div
              style={{
                marginTop: 11,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 5,
                fontSize: 11.5,
                color: '#757A6E',
              }}
            >
              <Smartphone size={12} />
              <span>Shake your phone (or press Space) to reject and roll again</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
