'use client';

import { useEffect, useState } from 'react';
import { Download, Plus, Share, X } from 'lucide-react';
import { registerMamaServiceWorker } from '@/lib/webNotifications';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

const INSTALLED_STORAGE_KEY = 'mama_pwa_installed_v1';

function checkIsStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  if (nav.standalone === true) return true;
  if (window.matchMedia?.('(display-mode: standalone)').matches) return true;
  if (window.matchMedia?.('(display-mode: fullscreen)').matches) return true;
  if (typeof document !== 'undefined' && document.referrer.includes('android-app://')) {
    return true;
  }
  return false;
}

export function PwaInstallChip({ variant = 'floating' }: { variant?: 'floating' | 'inline' }) {
  const [platform, setPlatform] = useState<'android' | 'ios' | 'desktop' | null>(null);
  const [installed, setInstalled] = useState(true); // start hidden until hydrated so SSR never flickers
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [guideOpen, setGuideOpen] = useState(false);

  useEffect(() => {
    void registerMamaServiceWorker();

    if (checkIsStandalone()) {
      try {
        localStorage.setItem(INSTALLED_STORAGE_KEY, '1');
      } catch {}
      setInstalled(true);
      return;
    }

    try {
      if (localStorage.getItem(INSTALLED_STORAGE_KEY) === '1') {
        setInstalled(true);
        return;
      }
    } catch {}

    const ua = window.navigator.userAgent || '';
    const isIOS =
      /iPad|iPhone|iPod/.test(ua) ||
      (window.navigator.platform === 'MacIntel' && window.navigator.maxTouchPoints > 1);
    const isAndroid = /Android/i.test(ua);

    if (isIOS) {
      setPlatform('ios');
      setInstalled(false);
    } else if (isAndroid) {
      setPlatform('android');
      setInstalled(false);
    } else {
      setPlatform('desktop');
      // On desktop, only reveal once beforeinstallprompt actually fires
      setInstalled(true);
    }

    function onBeforeInstallPrompt(e: Event) {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
      try {
        if (localStorage.getItem(INSTALLED_STORAGE_KEY) !== '1' && !checkIsStandalone()) {
          setInstalled(false);
        }
      } catch {
        setInstalled(false);
      }
    }

    function onAppInstalled() {
      try {
        localStorage.setItem(INSTALLED_STORAGE_KEY, '1');
      } catch {}
      setDeferredPrompt(null);
      setGuideOpen(false);
      setInstalled(true);
    }

    const media = window.matchMedia?.('(display-mode: standalone)');
    function onDisplayModeChange(ev: MediaQueryListEvent) {
      if (ev.matches) onAppInstalled();
    }

    window.addEventListener('beforeinstallprompt', onBeforeInstallPrompt);
    window.addEventListener('appinstalled', onAppInstalled);
    media?.addEventListener?.('change', onDisplayModeChange);

    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt);
      window.removeEventListener('appinstalled', onAppInstalled);
      media?.removeEventListener?.('change', onDisplayModeChange);
    };
  }, []);

  if (installed || !platform) return null;

  const isIOS = platform === 'ios';
  const label = isIOS ? 'Add to Home Screen' : 'Install';

  async function handlePress() {
    if (!isIOS && deferredPrompt) {
      try {
        await deferredPrompt.prompt();
        const choice = await deferredPrompt.userChoice;
        if (choice.outcome === 'accepted') {
          try {
            localStorage.setItem(INSTALLED_STORAGE_KEY, '1');
          } catch {}
          setDeferredPrompt(null);
          setInstalled(true);
          return;
        }
      } catch {
        // Fallback to mini instruction popover
      }
    }
    setGuideOpen((v) => !v);
  }

  function markCompleted() {
    try {
      localStorage.setItem(INSTALLED_STORAGE_KEY, '1');
    } catch {}
    setGuideOpen(false);
    setInstalled(true);
  }

  if (variant === 'inline') {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: '0 14px 12px' }}>
        <button
          type="button"
          onClick={() => void handlePress()}
          aria-label={label}
          style={{
            width: '100%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 11,
            padding: '11px 14px',
            borderRadius: 14,
            border: '1px solid rgba(88, 103, 58, 0.24)',
            background: 'rgba(88, 103, 58, 0.08)',
            color: '#242820',
            fontSize: 13.5,
            fontWeight: 700,
            cursor: 'pointer',
            textAlign: 'left',
          }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 11 }}>
            <span
              style={{
                width: 34,
                height: 34,
                borderRadius: 17,
                background: '#58673A',
                color: '#FFFFFF',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              {isIOS ? <Plus size={16} strokeWidth={2.5} /> : <Download size={15} strokeWidth={2.4} />}
            </span>
            <span>{label}</span>
          </span>
          <span style={{ fontSize: 11.5, fontWeight: 700, color: '#58673A' }}>
            {isIOS ? 'iPhone' : 'Quick'}
          </span>
        </button>

        {guideOpen && (
          <div
            style={{
              padding: 12,
              borderRadius: 14,
              background: '#FFFFFF',
              color: '#242820',
              border: '1px solid rgba(36, 40, 32, 0.12)',
              boxShadow: '0 6px 18px rgba(0, 0, 0, 0.06)',
            }}
          >
            {isIOS ? (
              <div style={{ fontSize: 12, lineHeight: 1.45, color: '#52574C', marginBottom: 10 }}>
                <div>
                  1. Tap Safari&apos;s <Share size={12} style={{ verticalAlign: 'text-bottom' }} />{' '}
                  <strong>Share</strong> button
                </div>
                <div>
                  2. Tap <strong>Add to Home Screen</strong>
                </div>
              </div>
            ) : (
              <div style={{ fontSize: 12, lineHeight: 1.45, color: '#52574C', marginBottom: 10 }}>
                Tap your browser menu <strong>(&#8942;)</strong> and choose{' '}
                <strong>Install app</strong> or <strong>Add to Home screen</strong>.
              </div>
            )}
            <button
              type="button"
              onClick={markCompleted}
              style={{
                width: '100%',
                height: 32,
                borderRadius: 16,
                border: 'none',
                background: '#58673A',
                color: '#FFFFFF',
                fontSize: 12,
                fontWeight: 800,
                cursor: 'pointer',
              }}
            >
              Done, hide this button
            </button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      style={{
        position: 'relative',
        display: 'inline-flex',
        alignItems: 'center',
      }}
    >
      <button
        type="button"
        onClick={() => void handlePress()}
        aria-label={label}
        style={{
          height: 28,
          padding: '0 10px',
          borderRadius: 999,
          border: '1px solid rgba(217, 229, 195, 0.34)',
          background: 'rgba(18, 22, 15, 0.72)',
          backdropFilter: 'blur(12px)',
          WebkitBackdropFilter: 'blur(12px)',
          color: '#F8F5EF',
          fontSize: 11,
          fontWeight: 800,
          letterSpacing: '0.1px',
          display: 'inline-flex',
          alignItems: 'center',
          gap: 5,
          cursor: 'pointer',
          whiteSpace: 'nowrap',
          boxShadow: '0 6px 16px rgba(0, 0, 0, 0.28)',
        }}
      >
        {isIOS ? (
          <Plus size={12} color="#D9E5C3" strokeWidth={2.6} />
        ) : (
          <Download size={11.5} color="#D9E5C3" strokeWidth={2.5} />
        )}
        <span>{label}</span>
      </button>

      {guideOpen && (
        <div
          style={{
            position: 'absolute',
            top: 34,
            right: 0,
            width: 248,
            padding: 13,
            borderRadius: 18,
            background: '#FAF7F2',
            color: '#242820',
            border: '1px solid rgba(36, 40, 32, 0.12)',
            boxShadow: '0 18px 42px rgba(0, 0, 0, 0.45)',
            zIndex: 80,
          }}
          onClick={(e) => e.stopPropagation()}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
              marginBottom: 8,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <img
                src="/apple-touch-icon.png"
                alt="Mama Dish"
                width={26}
                height={26}
                style={{ borderRadius: 7 }}
              />
              <strong style={{ fontSize: 12.5 }}>
                {isIOS ? 'Add to Home Screen' : 'Install Mama Dish'}
              </strong>
            </div>
            <button
              type="button"
              aria-label="Close"
              onClick={() => setGuideOpen(false)}
              style={{
                width: 22,
                height: 22,
                borderRadius: 11,
                border: 'none',
                background: 'rgba(36, 40, 32, 0.08)',
                color: '#242820',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
              }}
            >
              <X size={12} />
            </button>
          </div>

          {isIOS ? (
            <div style={{ fontSize: 12, lineHeight: 1.45, color: '#52574C', marginBottom: 10 }}>
              <div>
                1. Tap Safari&apos;s <Share size={12} style={{ verticalAlign: 'text-bottom' }} />{' '}
                <strong>Share</strong> button
              </div>
              <div>
                2. Tap <strong>Add to Home Screen</strong>
              </div>
            </div>
          ) : (
            <div style={{ fontSize: 12, lineHeight: 1.45, color: '#52574C', marginBottom: 10 }}>
              Tap your browser menu <strong>(&#8942;)</strong> and choose{' '}
              <strong>Install app</strong> or <strong>Add to Home screen</strong>.
            </div>
          )}

          <button
            type="button"
            onClick={markCompleted}
            style={{
              width: '100%',
              height: 32,
              borderRadius: 16,
              border: 'none',
              background: '#58673A',
              color: '#FFFFFF',
              fontSize: 12,
              fontWeight: 800,
              cursor: 'pointer',
            }}
          >
            Done, hide this button
          </button>
        </div>
      )}
    </div>
  );
}
