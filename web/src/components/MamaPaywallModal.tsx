'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Check, Smartphone, UserPlus, X } from 'lucide-react';
import { getCountryById } from '@/lib/countries';
import type { SessionUser } from '@/lib/types';
import { MamaMascot } from './MamaMascot';

interface MamaPaywallModalProps {
  countryId: string;
  user: SessionUser | null;
  reasonLabel?: string;
  onClose: () => void;
  onRequireAuth: () => void;
}

export function MamaPaywallModal({
  countryId,
  user,
  reasonLabel,
  onClose,
  onRequireAuth,
}: MamaPaywallModalProps) {
  const [plan, setPlan] = useState<'yearly' | 'monthly'>('yearly');
  const country = getCountryById(countryId);

  const features = [
    'Unlimited Plate & Fridge AI Camera Scans',
    'Unlimited Ask Mama swaps & live coaching',
    'Full 90-day Food Calendar & streak history',
    'Synced across Mama Dish Web & Mobile App',
  ];

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 97,
        background: 'rgba(8, 10, 7, 0.78)',
        backdropFilter: 'blur(9px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
      }}
      onClick={onClose}
    >
      <div
        style={{
          width: '100%',
          maxWidth: 420,
          maxHeight: '90dvh',
          overflowY: 'auto',
          background: '#F8F5EF',
          color: '#242820',
          borderRadius: 28,
          padding: '22px 22px 20px',
          position: 'relative',
          boxShadow: '0 30px 70px rgba(0, 0, 0, 0.55)',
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
            width: 32,
            height: 32,
            borderRadius: 16,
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

        {reasonLabel && (
          <div
            style={{
              background: 'rgba(88, 103, 58, 0.12)',
              border: '1px solid rgba(88, 103, 58, 0.25)',
              color: '#58673A',
              borderRadius: 14,
              padding: '9px 12px',
              fontSize: 12.5,
              fontWeight: 700,
              marginBottom: 14,
              marginRight: 32,
            }}
          >
            {reasonLabel}
          </div>
        )}

        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 14 }}>
          <MamaMascot size={58} pose="happy" />
          <div>
            <span
              style={{
                fontSize: 11,
                fontWeight: 800,
                textTransform: 'uppercase',
                letterSpacing: '0.7px',
                color: '#58673A',
              }}
            >
              Mama Dish Pro
            </span>
            <h2
              style={{
                margin: '2px 0 0',
                fontFamily: 'var(--font-serif), Georgia, serif',
                fontSize: 26,
                lineHeight: 1.1,
              }}
            >
              Stay consistent every day.
            </h2>
          </div>
        </div>

        <div
          style={{
            background: '#FFFFFF',
            border: '1px solid rgba(36, 40, 32, 0.08)',
            borderRadius: 18,
            padding: '12px 14px',
            display: 'flex',
            flexDirection: 'column',
            gap: 9,
            marginBottom: 14,
          }}
        >
          {features.map((f) => (
            <div
              key={f}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 9,
                fontSize: 13.5,
                fontWeight: 600,
              }}
            >
              <span
                style={{
                  width: 20,
                  height: 20,
                  borderRadius: 10,
                  background: 'rgba(88, 103, 58, 0.14)',
                  color: '#58673A',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <Check size={12} />
              </span>
              <span>{f}</span>
            </div>
          ))}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 14 }}>
          <button
            type="button"
            onClick={() => setPlan('yearly')}
            style={{
              padding: '12px 10px',
              borderRadius: 16,
              border: plan === 'yearly' ? '2px solid #58673A' : '1px solid rgba(36,40,32,0.14)',
              background: plan === 'yearly' ? 'rgba(88,103,58,0.08)' : '#FFFFFF',
              textAlign: 'left',
              cursor: 'pointer',
              color: '#242820',
            }}
          >
            <div
              style={{
                fontSize: 10.5,
                fontWeight: 800,
                color: '#58673A',
                textTransform: 'uppercase',
              }}
            >
              Best Value
            </div>
            <strong style={{ display: 'block', fontSize: 16, marginTop: 2 }}>
              {country.proYearly}
            </strong>
            <span style={{ fontSize: 11.5, color: '#666B5F' }}>Billed yearly</span>
          </button>

          <button
            type="button"
            onClick={() => setPlan('monthly')}
            style={{
              padding: '12px 10px',
              borderRadius: 16,
              border: plan === 'monthly' ? '2px solid #58673A' : '1px solid rgba(36,40,32,0.14)',
              background: plan === 'monthly' ? 'rgba(88,103,58,0.08)' : '#FFFFFF',
              textAlign: 'left',
              cursor: 'pointer',
              color: '#242820',
            }}
          >
            <div
              style={{
                fontSize: 10.5,
                fontWeight: 800,
                color: '#666B5F',
                textTransform: 'uppercase',
              }}
            >
              Flexible
            </div>
            <strong style={{ display: 'block', fontSize: 16, marginTop: 2 }}>
              {country.proMonthly}
            </strong>
            <span style={{ fontSize: 11.5, color: '#666B5F' }}>Cancel anytime</span>
          </button>
        </div>

        {!user ? (
          <>
            <button
              type="button"
              onClick={() => {
                onClose();
                onRequireAuth();
              }}
              style={{
                width: '100%',
                height: 48,
                borderRadius: 24,
                border: 'none',
                background: '#58673A',
                color: '#FFFFFF',
                fontSize: 14.5,
                fontWeight: 800,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
                cursor: 'pointer',
                marginBottom: 8,
                boxShadow: '0 8px 20px rgba(88, 103, 58, 0.25)',
              }}
            >
              <UserPlus size={17} />
              <span>Sign up to Upgrade to Pro</span>
            </button>

            <a
              href="https://play.google.com/store/apps/details?id=com.mamakitchen.app"
              target="_blank"
              rel="noopener noreferrer"
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 7,
                height: 40,
                borderRadius: 20,
                border: '1px solid rgba(88,103,58,0.28)',
                background: 'transparent',
                color: '#58673A',
                textDecoration: 'none',
                fontSize: 13,
                fontWeight: 700,
                marginBottom: 10,
              }}
            >
              <Smartphone size={15} />
              <span>Or subscribe in Mama Dish App</span>
            </a>
          </>
        ) : (
          <a
            href="https://play.google.com/store/apps/details?id=com.mamakitchen.app"
            target="_blank"
            rel="noopener noreferrer"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              height: 48,
              borderRadius: 24,
              background: '#58673A',
              color: '#FFFFFF',
              textDecoration: 'none',
              fontSize: 14.5,
              fontWeight: 800,
              marginBottom: 10,
              boxShadow: '0 8px 20px rgba(88, 103, 58, 0.25)',
            }}
          >
            <Smartphone size={17} />
            <span>Subscribe with {user.email} in App</span>
          </a>
        )}

        <div style={{ textAlign: 'center', fontSize: 11.5, color: '#666B5F' }}>
          <Link href="/terms" style={{ color: '#58673A', fontWeight: 700 }}>
            Terms
          </Link>
          {' · '}
          <Link href="/privacy" style={{ color: '#58673A', fontWeight: 700 }}>
            Privacy
          </Link>
        </div>
      </div>
    </div>
  );
}
