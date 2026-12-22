'use client';

import { useEffect, useId, useState } from 'react';
import styles from './MamaMascot.module.css';

export type MamaWebPose = 'idle' | 'thinking' | 'happy';

interface MamaMascotProps {
  size?: number;
  pose?: MamaWebPose;
  className?: string;
}

export function MamaMascot({ size = 44, pose = 'idle', className }: MamaMascotProps) {
  const uid = useId().replace(/:/g, '');
  const bodyGradId = `mcBody-${uid}`;
  const goldGradId = `mcGold-${uid}`;

  const [blink, setBlink] = useState(false);
  const [squish, setSquish] = useState(false);

  // Organic random blinking just like mobile MamaCharacter.tsx
  useEffect(() => {
    let t1: ReturnType<typeof setTimeout> | null = null;
    let t2: ReturnType<typeof setTimeout> | null = null;

    const schedule = () => {
      t1 = setTimeout(() => {
        setBlink(true);
        t2 = setTimeout(() => {
          setBlink(false);
          schedule();
        }, 135);
      }, 2400 + Math.floor(Math.random() * 2600));
    };

    schedule();
    return () => {
      if (t1) clearTimeout(t1);
      if (t2) clearTimeout(t2);
    };
  }, []);

  const bodyClass = squish
    ? styles.bodySquish
    : pose === 'thinking'
    ? styles.bodyThinking
    : pose === 'happy'
    ? styles.bodyHappy
    : styles.bodyIdle;

  const isHappy = pose === 'happy';
  const isThinking = pose === 'thinking';

  return (
    <span
      className={`${styles.root} ${styles.interactive} ${className || ''}`}
      style={{ width: size, height: size }}
      onClick={() => {
        setSquish(false);
        requestAnimationFrame(() => setSquish(true));
        setTimeout(() => setSquish(false), 360);
      }}
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 260 260"
        fill="none"
        className={styles.svg}
        aria-hidden="true"
      >
        <defs>
          <radialGradient id={bodyGradId} cx="38%" cy="28%" r="72%">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="68%" stopColor="#F7F2E7" />
            <stop offset="100%" stopColor="#DDD5C5" />
          </radialGradient>
          <linearGradient id={goldGradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FFE699" />
            <stop offset="55%" stopColor="#F2BD4B" />
            <stop offset="100%" stopColor="#D99426" />
          </linearGradient>
        </defs>

        <ellipse
          cx="130"
          cy="224"
          rx="58"
          ry="10"
          fill="#242820"
          className={styles.shadow}
        />

        <g className={bodyClass}>
          {/* Stubby ceramic arms */}
          <g className={isHappy ? styles.armCheerLeft : styles.armLeft}>
            <ellipse
              cx="44"
              cy="152"
              rx="15"
              ry="10"
              fill={`url(#${bodyGradId})`}
              stroke="#D4CCB9"
              strokeWidth="2.5"
            />
          </g>
          <g className={isHappy ? styles.armCheerRight : styles.armRight}>
            <ellipse
              cx="216"
              cy="152"
              rx="15"
              ry="10"
              fill={`url(#${bodyGradId})`}
              stroke="#D4CCB9"
              strokeWidth="2.5"
            />
          </g>

          {/* Golden M Steam Hair */}
          <g className={isThinking ? styles.steamFast : styles.steam}>
            <g transform="translate(130, 82)">
              <path
                d="M -32 10 L -32 -12 C -32 -29 -13 -31 -7 -14 L 0 4 L 7 -14 C 13 -31 32 -29 32 -12 L 32 10"
                fill="none"
                stroke={`url(#${goldGradId})`}
                strokeWidth="14"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M -32 10 L -32 -12 C -32 -29 -13 -31 -7 -14 L 0 4 L 7 -14 C 13 -31 32 -29 32 -12 L 32 10"
                fill="none"
                stroke="#FFF6D6"
                strokeWidth="4"
                strokeOpacity="0.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </g>
          </g>

          {/* Golden Base Foot */}
          <rect x="102" y="201" width="56" height="12" rx="6" fill={`url(#${goldGradId})`} />

          {/* Chubby Ceramic Bowl Body */}
          <path
            d="M 52 118 L 208 118 C 208 176 176 204 130 204 C 84 204 52 176 52 118 Z"
            fill={`url(#${bodyGradId})`}
            stroke="#D4CCB9"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          <ellipse cx="130" cy="118" rx="78" ry="12" fill="#EDE5D4" stroke="#D4CCB9" strokeWidth="2" />
          <ellipse cx="130" cy="117" rx="66" ry="7" fill="#58673A" fillOpacity="0.72" />

          {/* Expressive Face */}
          <g transform="translate(130, 156)">
            <ellipse cx="-42" cy="8" rx="11" ry="6.5" fill="#F29B7E" fillOpacity="0.55" />
            <ellipse cx="42" cy="8" rx="11" ry="6.5" fill="#F29B7E" fillOpacity="0.55" />

            {blink || isHappy ? (
              <>
                <path d="M -35 -4 Q -26 -14 -17 -4" fill="none" stroke="#1E2219" strokeWidth="4.6" strokeLinecap="round" />
                <path d="M 17 -4 Q 26 -14 35 -4" fill="none" stroke="#1E2219" strokeWidth="4.6" strokeLinecap="round" />
              </>
            ) : (
              <>
                <ellipse cx="-26" cy="-5" rx="9" ry="10.5" fill="#1E2219" />
                <circle cx="-29" cy="-9" r="3" fill="#FFFFFF" />
                <circle cx="-23" cy="-1" r="1.4" fill="#FFFFFF" fillOpacity="0.8" />
                <ellipse cx="26" cy="-5" rx="9" ry="10.5" fill="#1E2219" />
                <circle cx="23" cy="-9" r="3" fill="#FFFFFF" />
                <circle cx="29" cy="-1" r="1.4" fill="#FFFFFF" fillOpacity="0.8" />
              </>
            )}

            {isThinking ? (
              <path d="M -10 14 Q 0 11 10 14" fill="none" stroke="#1E2219" strokeWidth="4.2" strokeLinecap="round" />
            ) : isHappy ? (
              <path d="M -18 9 Q 0 30 18 9 Z" fill="#E06C56" stroke="#1E2219" strokeWidth="3.6" strokeLinejoin="round" />
            ) : (
              <path d="M -16 11 Q 0 26 16 11" fill="none" stroke="#1E2219" strokeWidth="4.6" strokeLinecap="round" />
            )}
          </g>
        </g>
      </svg>
    </span>
  );
}
