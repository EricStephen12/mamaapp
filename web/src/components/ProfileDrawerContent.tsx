'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Crown, LogIn, LogOut, PlayCircle, RotateCcw, Search, X } from 'lucide-react';
import { getCountryById, SUPPORTED_COUNTRIES } from '@/lib/countries';
import type { GoalId, GoalOption, KitchenPassPrefs, SessionUser } from '@/lib/types';

interface ProfileDrawerContentProps {
  user: SessionUser | null;
  goal: GoalId;
  goals: GoalOption[];
  todayPct: number;
  streak: number;
  prefs: KitchenPassPrefs;
  onUpdatePrefs: (patch: Partial<KitchenPassPrefs>) => void;
  onSelectGoal: (g: GoalId) => void;
  onOpenAuth: (step: 'signin' | 'signup') => void;
  onSignOut: () => void;
  onOpenPaywall: () => void;
  onReplayTour: () => void;
  onClose: () => void;
}

const DIET_CHIPS = [
  { id: 'none', label: 'Everything' },
  { id: 'halal', label: 'Halal' },
  { id: 'vegetarian', label: 'Vegetarian' },
  { id: 'vegan', label: 'Vegan' },
  { id: 'gluten_free', label: 'Gluten-Free' },
  { id: 'dairy_free', label: 'Dairy-Free' },
];

export function ProfileDrawerContent({
  user,
  goal,
  goals,
  todayPct,
  streak,
  prefs,
  onUpdatePrefs,
  onSelectGoal,
  onOpenAuth,
  onSignOut,
  onOpenPaywall,
  onReplayTour,
  onClose,
}: ProfileDrawerContentProps) {
  const [tab, setTab] = useState<'account' | 'budget' | 'taste'>('account');
  const [countryQuery, setCountryQuery] = useState('');
  const [customAllergy, setCustomAllergy] = useState('');

  const country = getCountryById(prefs.country);
  const goalLabel = goals.find((g) => g.id === goal)?.label ?? 'Daily Energy';
  const filteredCountries = SUPPORTED_COUNTRIES.filter(
    (c) =>
      c.name.toLowerCase().includes(countryQuery.trim().toLowerCase()) ||
      c.currencyCode.toLowerCase().includes(countryQuery.trim().toLowerCase())
  );

  function toggleDiet(id: string) {
    if (id === 'none') {
      onUpdatePrefs({ dietaryRestrictions: ['none'] });
      return;
    }
    const base = (prefs.dietaryRestrictions || []).filter((d) => d !== 'none');
    const next = base.includes(id) ? base.filter((d) => d !== id) : [...base, id];
    onUpdatePrefs({ dietaryRestrictions: next.length ? next : ['none'] });
  }

  function addCustomAllergy() {
    const clean = customAllergy.trim();
    if (!clean) return;
    const base = (prefs.dietaryRestrictions || []).filter((d) => d !== 'none');
    if (!base.some((x) => x.toLowerCase() === clean.toLowerCase())) {
      onUpdatePrefs({ dietaryRestrictions: [...base, clean] });
    }
    setCustomAllergy('');
  }

  const chipStyle = (active: boolean) => ({
    padding: '7px 11px',
    borderRadius: 12,
    border: active ? '1px solid rgba(217,229,195,0.5)' : '1px solid rgba(255,252,247,0.12)',
    background: active ? '#58673A' : 'rgba(255,252,247,0.06)',
    color: '#F8F5EF',
    fontSize: 12,
    fontWeight: 700,
    cursor: 'pointer' as const,
  });

  return (
    <>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <h2 style={{ margin: 0, fontFamily: 'var(--font-serif), Georgia, serif', fontSize: 23, color: '#FFFCF7' }}>
              Profile
            </h2>
            {streak > 0 && (
              <span
                style={{
                  padding: '3px 9px',
                  borderRadius: 10,
                  background: 'rgba(88,103,58,0.45)',
                  color: '#D9E5C3',
                  fontSize: 11,
                  fontWeight: 800,
                }}
              >
                {streak}d streak
              </span>
            )}
          </div>
          <p style={{ margin: '2px 0 0', fontSize: 12, color: 'rgba(248,245,239,0.62)' }}>
            {goalLabel} · {todayPct}% today · {country.name}
          </p>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          style={{
            width: 32,
            height: 32,
            borderRadius: 16,
            border: '1px solid rgba(255,252,247,0.12)',
            background: 'rgba(255,252,247,0.1)',
            color: '#F8F5EF',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
          }}
        >
          <X size={16} />
        </button>
      </div>

      {/* 3 Tabs: Profile · Budget · Taste */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(3, 1fr)',
          gap: 5,
          padding: 4,
          borderRadius: 13,
          background: 'rgba(255,252,247,0.06)',
        }}
      >
        {(
          [
            ['account', 'Profile'],
            ['budget', 'Budget'],
            ['taste', 'Taste'],
          ] as const
        ).map(([id, lbl]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            style={{
              height: 32,
              borderRadius: 9,
              border: 'none',
              background: tab === id ? '#58673A' : 'transparent',
              color: '#FFFFFF',
              fontSize: 12.5,
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            {lbl}
          </button>
        ))}
      </div>

      <div
        style={{
          flex: 1,
          overflowY: 'auto',
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
          paddingRight: 2,
        }}
      >
        {tab === 'account' && (
          <>
            <div
              style={{
                background: 'rgba(255,252,247,0.06)',
                border: '1px solid rgba(255,252,247,0.1)',
                borderRadius: 16,
                padding: 14,
              }}
            >
              {user ? (
                <>
                  <strong style={{ display: 'block', fontSize: 16 }}>{user.name}</strong>
                  <span style={{ fontSize: 12.5, color: 'rgba(248,245,239,0.62)' }}>{user.email}</span>
                  <div style={{ marginTop: 12 }}>
                    <button
                      type="button"
                      onClick={onSignOut}
                      style={{
                        height: 36,
                        padding: '0 14px',
                        borderRadius: 18,
                        border: '1px solid rgba(255,252,247,0.16)',
                        background: 'rgba(255,252,247,0.08)',
                        color: '#F8F5EF',
                        fontSize: 12.5,
                        fontWeight: 700,
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 6,
                        cursor: 'pointer',
                      }}
                    >
                      <LogOut size={14} />
                      <span>Sign out</span>
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <strong style={{ display: 'block', fontSize: 15 }}>Browsing as Guest</strong>
                  <p style={{ margin: '4px 0 12px', fontSize: 12.5, color: 'rgba(248,245,239,0.65)', lineHeight: 1.45 }}>
                    Sign in to sync your saved dishes, country, and taste rules with the Mama Dish mobile app.
                  </p>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button
                      type="button"
                      onClick={() => onOpenAuth('signup')}
                      style={{
                        flex: 1,
                        height: 38,
                        borderRadius: 19,
                        border: 'none',
                        background: '#58673A',
                        color: '#FFFFFF',
                        fontSize: 13,
                        fontWeight: 800,
                        cursor: 'pointer',
                      }}
                    >
                      Sign up
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenAuth('signin')}
                      style={{
                        height: 38,
                        padding: '0 15px',
                        borderRadius: 19,
                        border: '1px solid rgba(255,252,247,0.18)',
                        background: 'transparent',
                        color: '#F8F5EF',
                        fontSize: 13,
                        fontWeight: 700,
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 6,
                        cursor: 'pointer',
                      }}
                    >
                      <LogIn size={14} />
                      <span>Sign in</span>
                    </button>
                  </div>
                </>
              )}
            </div>

            <div
              style={{
                background: 'rgba(88,103,58,0.22)',
                border: '1px solid rgba(217,229,195,0.24)',
                borderRadius: 16,
                padding: 14,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                <Crown size={16} color="#D9E5C3" />
                <strong style={{ fontSize: 14.5 }}>
                  {prefs.isPro ? 'Mama Dish Pro Active' : 'Mama Dish Pro'}
                </strong>
              </div>
              <p style={{ margin: '0 0 10px', fontSize: 12.5, color: 'rgba(248,245,239,0.72)' }}>
                {prefs.isPro
                  ? 'Unlimited plate scans, unlimited Mama chats, and full 90-day calendar unlocked.'
                  : 'Unlock unlimited plate & fridge scans, unlimited Mama swaps, and full calendar history.'}
              </p>
              {!prefs.isPro && (
                <button
                  type="button"
                  onClick={onOpenPaywall}
                  style={{
                    height: 36,
                    padding: '0 15px',
                    borderRadius: 18,
                    border: 'none',
                    background: '#58673A',
                    color: '#FFFFFF',
                    fontSize: 12.5,
                    fontWeight: 800,
                    cursor: 'pointer',
                  }}
                >
                  Upgrade ({country.proMonthly})
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={onReplayTour}
              style={{
                height: 42,
                padding: '0 14px',
                borderRadius: 14,
                border: '1px solid rgba(255,252,247,0.12)',
                background: 'rgba(255,252,247,0.06)',
                color: '#F8F5EF',
                fontSize: 13,
                fontWeight: 700,
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                cursor: 'pointer',
              }}
            >
              <PlayCircle size={16} color="#D9E5C3" />
              <span>Replay Feed Tour</span>
            </button>

            <div style={{ fontSize: 12, color: 'rgba(248,245,239,0.48)', paddingTop: 4 }}>
              <Link href="/about" style={{ color: '#D9E5C3', textDecoration: 'none' }}>About</Link>
              {' · '}
              <Link href="/privacy" style={{ color: '#D9E5C3', textDecoration: 'none' }}>Privacy</Link>
              {' · '}
              <Link href="/terms" style={{ color: '#D9E5C3', textDecoration: 'none' }}>Terms</Link>
              {' · '}
              <Link href="/delete-account" style={{ color: '#F87171', textDecoration: 'none' }}>Delete Account</Link>
            </div>
          </>
        )}

        {tab === 'budget' && (
          <>
            <div
              style={{
                background: 'rgba(255,252,247,0.06)',
                border: '1px solid rgba(255,252,247,0.1)',
                borderRadius: 16,
                padding: 14,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'rgba(248,245,239,0.62)', marginBottom: 6 }}>
                <span>Weekly food budget</span>
                <span>Currency: {country.currencyCode} ({country.currencySymbol}) · auto-set</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <strong style={{ fontSize: 18, color: '#D9E5C3' }}>{country.currencySymbol}</strong>
                <input
                  type="number"
                  min={1}
                  value={prefs.weeklyBudget}
                  onChange={(e) =>
                    onUpdatePrefs({ weeklyBudget: Math.max(1, Number(e.target.value) || 0) })
                  }
                  style={{
                    flex: 1,
                    height: 40,
                    borderRadius: 12,
                    border: '1px solid rgba(255,252,247,0.16)',
                    background: 'rgba(255,252,247,0.06)',
                    color: '#F8F5EF',
                    padding: '0 12px',
                    fontSize: 15,
                    fontWeight: 700,
                    outline: 'none',
                  }}
                />
              </div>
            </div>

            <div style={{ position: 'relative' }}>
              <Search
                size={14}
                style={{ position: 'absolute', left: 12, top: 13, color: 'rgba(248,245,239,0.48)' }}
              />
              <input
                type="text"
                value={countryQuery}
                onChange={(e) => setCountryQuery(e.target.value)}
                placeholder="Search 30+ countries..."
                style={{
                  width: '100%',
                  height: 38,
                  borderRadius: 12,
                  border: '1px solid rgba(255,252,247,0.14)',
                  background: 'rgba(255,252,247,0.06)',
                  color: '#F8F5EF',
                  padding: '0 12px 0 34px',
                  fontSize: 13,
                  outline: 'none',
                }}
              />
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
              {filteredCountries.map((c) => {
                const active = c.id === prefs.country;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() =>
                      onUpdatePrefs({
                        country: c.id,
                        currencyCode: c.currencyCode,
                        currencySymbol: c.currencySymbol,
                        weeklyBudget: c.defaultWeeklyBudget,
                      })
                    }
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      padding: '9px 12px',
                      borderRadius: 12,
                      border: active
                        ? '1px solid rgba(217,229,195,0.48)'
                        : '1px solid rgba(255,252,247,0.08)',
                      background: active ? 'rgba(88,103,58,0.38)' : 'rgba(255,252,247,0.04)',
                      color: '#F8F5EF',
                      fontSize: 13,
                      fontWeight: active ? 800 : 600,
                      cursor: 'pointer',
                    }}
                  >
                    <span>{c.name}</span>
                    <span style={{ fontSize: 12, color: '#D9E5C3' }}>
                      {c.currencyCode} ({c.currencySymbol})
                    </span>
                  </button>
                );
              })}
            </div>
          </>
        )}

        {tab === 'taste' && (
          <>
            <div>
              <div style={{ fontSize: 11, fontWeight: 800, textTransform: 'uppercase', color: 'rgba(248,245,239,0.52)', marginBottom: 6 }}>
                Goal
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {goals.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => onSelectGoal(g.id)}
                    style={chipStyle(g.id === goal)}
                  >
                    {g.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div style={{ fontSize: 11, fontWeight: 800, textTransform: 'uppercase', color: 'rgba(248,245,239,0.52)', marginBottom: 6 }}>
                Dietary &amp; Allergies
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
                {DIET_CHIPS.map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => toggleDiet(d.id)}
                    style={chipStyle((prefs.dietaryRestrictions || ['none']).includes(d.id))}
                  >
                    {d.label}
                  </button>
                ))}
                {(prefs.dietaryRestrictions || [])
                  .filter((x) => !DIET_CHIPS.some((d) => d.id === x))
                  .map((custom) => (
                    <button
                      key={custom}
                      type="button"
                      onClick={() => toggleDiet(custom)}
                      style={chipStyle(true)}
                    >
                      No {custom} &times;
                    </button>
                  ))}
              </div>

              <div style={{ display: 'flex', gap: 6 }}>
                <input
                  type="text"
                  value={customAllergy}
                  onChange={(e) => setCustomAllergy(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addCustomAllergy();
                    }
                  }}
                  placeholder="Add allergy or dislike (e.g. peanuts)..."
                  style={{
                    flex: 1,
                    height: 36,
                    borderRadius: 11,
                    border: '1px solid rgba(255,252,247,0.14)',
                    background: 'rgba(255,252,247,0.06)',
                    color: '#F8F5EF',
                    padding: '0 11px',
                    fontSize: 12.5,
                    outline: 'none',
                  }}
                />
                <button
                  type="button"
                  onClick={addCustomAllergy}
                  style={{
                    height: 36,
                    padding: '0 13px',
                    borderRadius: 11,
                    border: 'none',
                    background: '#58673A',
                    color: '#FFFFFF',
                    fontSize: 12,
                    fontWeight: 800,
                    cursor: 'pointer',
                  }}
                >
                  Add
                </button>
              </div>
            </div>

            <div>
              <div style={{ fontSize: 11, fontWeight: 800, textTransform: 'uppercase', color: 'rgba(248,245,239,0.52)', marginBottom: 6 }}>
                Kitchen Gear &amp; Time
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 6 }}>
                {(
                  [
                    ['one_pan', '1 Pan'],
                    ['air_fryer', 'Air Fryer'],
                    ['full_kitchen', 'Full Kitchen'],
                  ] as const
                ).map(([id, lbl]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onUpdatePrefs({ cookingGear: id })}
                    style={chipStyle(prefs.cookingGear === id)}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {(
                  [
                    [15, '< 15 min'],
                    [25, '20–30 min'],
                    [45, 'No Rush'],
                  ] as const
                ).map(([mins, lbl]) => (
                  <button
                    key={mins}
                    type="button"
                    onClick={() => onUpdatePrefs({ timeLimitMinutes: mins })}
                    style={chipStyle(prefs.timeLimitMinutes === mins)}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>

            {prefs.neverShowDishes.length > 0 && (
              <div>
                <div style={{ fontSize: 11, fontWeight: 800, textTransform: 'uppercase', color: 'rgba(248,245,239,0.52)', marginBottom: 6 }}>
                  Hidden Dishes ({prefs.neverShowDishes.length})
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                  {prefs.neverShowDishes.map((dish) => (
                    <div
                      key={dish}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        padding: '8px 10px',
                        borderRadius: 11,
                        background: 'rgba(255,252,247,0.05)',
                        fontSize: 12.5,
                      }}
                    >
                      <span>{dish}</span>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdatePrefs({
                            neverShowDishes: prefs.neverShowDishes.filter((d) => d !== dish),
                          })
                        }
                        style={{
                          border: 'none',
                          background: 'transparent',
                          color: '#D9E5C3',
                          fontSize: 11.5,
                          fontWeight: 700,
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4,
                          cursor: 'pointer',
                        }}
                      >
                        <RotateCcw size={12} />
                        <span>Restore</span>
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </>
  );
}
