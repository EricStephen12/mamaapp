'use client';

import { useEffect } from 'react';
import { MamaMascot } from '@/components/MamaMascot';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('[Mama Web Error Boundary]', error);
  }, [error]);

  return (
    <div
      style={{
        minHeight: '100dvh',
        background: '#121510',
        color: '#F8F5EF',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 20,
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: 380,
          background: '#FAF7F2',
          color: '#242820',
          borderRadius: 28,
          padding: '26px 22px',
          textAlign: 'center',
          boxShadow: '0 24px 60px rgba(0,0,0,0.5)',
        }}
      >
        <div style={{ marginBottom: 10 }}>
          <MamaMascot size={76} pose="thinking" />
        </div>
        <h2
          style={{
            margin: '0 0 6px',
            fontFamily: 'var(--font-serif), Georgia, serif',
            fontSize: 24,
          }}
        >
          Mama dropped a spoon
        </h2>
        <p style={{ margin: '0 0 18px', fontSize: 13.5, color: '#666B5F', lineHeight: 1.5 }}>
          Something hiccupped on screen. Tap below to jump right back into your food feed.
        </p>
        <button
          type="button"
          onClick={() => reset()}
          style={{
            width: '100%',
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
          Back to Feed
        </button>
      </div>
    </div>
  );
}
