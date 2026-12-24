'use client';

import { useState } from 'react';
import { Check, Copy, Download, Share, Smartphone, X } from 'lucide-react';

interface GetAppModalProps {
  onClose: () => void;
  onNotifyToast?: (msg: string) => void;
}

const LIVE_PLAY_STORE_URL = process.env.NEXT_PUBLIC_PLAY_STORE_URL?.trim() || '';

export function GetAppModal({ onClose, onNotifyToast }: GetAppModalProps) {
  const [copied, setCopied] = useState(false);

  const isIOS =
    typeof navigator !== 'undefined' &&
    (/iPad|iPhone|iPod/.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));
  const isAndroid = typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent);

  function copyLink() {
    if (typeof window === 'undefined') return;
    navigator.clipboard
      ?.writeText(window.location.origin)
      .then(() => {
        setCopied(true);
        onNotifyToast?.('Mama Dish link copied!');
        setTimeout(() => setCopied(false), 2000);
      })
      .catch(() => {});
  }

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 98,
        background: 'rgba(10, 12, 9, 0.72)',
        backdropFilter: 'blur(8px)',
        WebkitBackdropFilter: 'blur(8px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 18,
      }}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Get Mama Dish App"
    >
      <div
        style={{
          width: '100%',
          maxWidth: 400,
          background: '#F8F5EF',
          color: '#242820',
          borderRadius: 28,
          padding: '22px 22px 20px',
          position: 'relative',
          boxShadow: '0 28px 70px rgba(0, 0, 0, 0.5)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          aria-label="Close"
          onClick={onClose}
          style={{
            position: 'absolute',
            top: 16,
            right: 16,
            width: 34,
            height: 34,
            borderRadius: 17,
            border: 'none',
            background: 'rgba(36, 40, 32, 0.08)',
            color: '#242820',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
          }}
        >
          <X size={16} />
        </button>

        <div style={{ display: 'flex', alignItems: 'center', gap: 13, marginBottom: 16, paddingRight: 32 }}>
          <img
            src="/apple-touch-icon.png"
            alt="Mama Dish"
            width={56}
            height={56}
            style={{
              borderRadius: 14,
              boxShadow: '0 6px 16px rgba(36, 40, 32, 0.16)',
              flexShrink: 0,
            }}
          />
          <div>
            <h2
              style={{
                margin: 0,
                fontFamily: 'var(--font-serif), Georgia, serif',
                fontSize: 25,
                lineHeight: 1.1,
              }}
            >
              Get Mama Dish
            </h2>
            <p style={{ margin: '4px 0 0', fontSize: 13, color: '#666B5F' }}>
              Runs full-screen on your phone with your Mama logo.
            </p>
          </div>
        </div>

        {/* Instant Install Card (Works Right Now — Never 404s!) */}
        <div
          style={{
            background: '#FFFFFF',
            border: '1px solid rgba(36, 40, 32, 0.08)',
            borderRadius: 18,
            padding: 15,
            marginBottom: 12,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
            {isIOS ? (
              <Share size={16} color="#58673A" />
            ) : (
              <Download size={16} color="#58673A" />
            )}
            <strong style={{ fontSize: 14 }}>
              {isIOS
                ? 'Add to iPhone Home Screen'
                : isAndroid
                ? 'Install on Android Phone'
                : 'Install on Your Phone'}
            </strong>
          </div>

          {isIOS ? (
            <div style={{ fontSize: 13, lineHeight: 1.5, color: '#52574C' }}>
              1. Tap Safari&apos;s <strong>Share</strong> button at the bottom.
              <br />
              2. Scroll down and tap <strong>Add to Home Screen</strong>.
            </div>
          ) : isAndroid ? (
            <div style={{ fontSize: 13, lineHeight: 1.5, color: '#52574C' }}>
              Tap Chrome&apos;s menu <strong>(&#8942;)</strong> and select{' '}
              <strong>Install app</strong> or <strong>Add to Home screen</strong> for instant full-screen access.
            </div>
          ) : (
            <div style={{ fontSize: 13, lineHeight: 1.5, color: '#52574C' }}>
              Open Mama Dish on your phone browser and tap <strong>Install</strong> (Android) or{' '}
              <strong>Add to Home Screen</strong> (iPhone).
            </div>
          )}
        </div>

        {/* Google Play / App Store Status (No Broken 404 Redirect!) */}
        {LIVE_PLAY_STORE_URL ? (
          <a
            href={LIVE_PLAY_STORE_URL}
            target="_blank"
            rel="noopener noreferrer"
            style={{
              width: '100%',
              height: 46,
              borderRadius: 23,
              background: '#58673A',
              color: '#FFFFFF',
              textDecoration: 'none',
              fontSize: 14.5,
              fontWeight: 800,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              marginBottom: 8,
            }}
          >
            <Smartphone size={17} />
            <span>Open on Google Play</span>
          </a>
        ) : (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              padding: '11px 14px',
              borderRadius: 14,
              background: 'rgba(88, 103, 58, 0.09)',
              border: '1px solid rgba(88, 103, 58, 0.2)',
              fontSize: 12.5,
              lineHeight: 1.4,
              color: '#434C32',
              marginBottom: 12,
            }}
          >
            <Smartphone size={16} color="#58673A" style={{ flexShrink: 0 }} />
            <span>
              <strong>Google Play &amp; App Store</strong> public release is coming soon. Install the app above today — same account &amp; sync!
            </span>
          </div>
        )}

        <button
          type="button"
          onClick={copyLink}
          style={{
            width: '100%',
            height: 42,
            borderRadius: 21,
            border: '1px solid rgba(36, 40, 32, 0.14)',
            background: '#FFFFFF',
            color: '#242820',
            fontSize: 13.5,
            fontWeight: 700,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 7,
            cursor: 'pointer',
          }}
        >
          {copied ? <Check size={15} color="#58673A" /> : <Copy size={15} />}
          <span>{copied ? 'Link copied!' : 'Copy link to open on phone'}</span>
        </button>
      </div>
    </div>
  );
}
