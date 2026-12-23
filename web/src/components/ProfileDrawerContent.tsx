'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  Check,
  ChevronRight,
  Droplets,
  Dumbbell,
  Flame,
  Hand,
  Leaf,
  LogIn,
  LogOut,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Trash2,
  Utensils,
  X,
} from 'lucide-react';
import { getCountryById, SUPPORTED_COUNTRIES } from '@/lib/countries';
import type { GoalId, GoalOption, KitchenPassPrefs, SessionUser } from '@/lib/types';
import { MamaMascot } from './MamaMascot';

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
  onReplayWelcome: () => void;
  onClose: () => void;
}

const DIET_CHIPS = [
  { id: 'none', label: 'Everything' },
  { id: 'vegetarian', label: 'Vegetarian' },
  { id: 'vegan', label: 'Vegan' },
  { id: 'halal', label: 'Halal' },
  { id: 'gluten_free', label: 'Gluten-Free' },
  { id: 'dairy_free', label: 'Dairy-Free' },
];

function GoalIcon({ id, active }: { id: GoalId; active: boolean }) {
  const color = active ? '#FFFFFF' : '#58673A';
  if (id === 'muscle_gym') return <Dumbbell size={15} color={color} />;
  if (id === 'curves_glutes') return <Sparkles size={15} color={color} />;
  if (id === 'reduce_weight') return <Leaf size={15} color={color} />;
  if (id === 'clear_skin') return <Droplets size={15} color={color} />;
  if (id === 'add_weight') return <Utensils size={15} color={color} />;
  return <Activity size={15} color={color} />;
}

/**
 * Warm Editorial Cream Kitchen Pass Modal (#FAF7F2) —
 * 1-for-1 visual & structural match of mobile KitchenPassModal.tsx.
 */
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
  onReplayWelcome,
  onClose,
}: ProfileDrawerContentProps) {
  const [tab, setTab] = useState<'account' | 'budget' | 'taste'>('account');
  const [countryQuery, setCountryQuery] = useState('');
  const [customDietInput, setCustomDietInput] = useState('');

  // Local draft state committed cleanly on Save (or live synced)
  const [draftGoal, setDraftGoal] = useState<GoalId>(goal);
  const [draftPrefs, setDraftPrefs] = useState<KitchenPassPrefs>(prefs);

  const country = getCountryById(draftPrefs.country);
  const goalObj = goals.find((g) => g.id === draftGoal) || goals[0];
  const displayName = user
    ? user.name?.trim() || user.email?.split('@')[0] || "Mama's Child"
    : 'Guest';

  const filteredCountries = SUPPORTED_COUNTRIES.filter(
    (c) =>
      c.name.toLowerCase().includes(countryQuery.trim().toLowerCase()) ||
      c.currencyCode.toLowerCase().includes(countryQuery.trim().toLowerCase())
  );

  function toggleDiet(id: string) {
    if (id === 'none') {
      setDraftPrefs((p) => ({ ...p, dietaryRestrictions: ['none'] }));
      return;
    }
    setDraftPrefs((p) => {
      const base = (p.dietaryRestrictions || []).filter((d) => d !== 'none');
      const next = base.includes(id) ? base.filter((d) => d !== id) : [...base, id];
      return { ...p, dietaryRestrictions: next.length ? next : ['none'] };
    });
  }

  function addCustomExclusion() {
    const clean = customDietInput.trim();
    if (!clean) return;
    toggleDiet(clean);
    setCustomDietInput('');
  }

  function handleSaveAll() {
    onUpdatePrefs(draftPrefs);
    if (draftGoal !== goal) {
      onSelectGoal(draftGoal);
    }
    onClose();
  }

  const groupCard: React.CSSProperties = {
    background: '#FFFFFF',
    borderRadius: 20,
    border: '1px solid rgba(36, 40, 32, 0.07)',
    padding: 16,
    boxShadow: '0 4px 14px rgba(36, 40, 32, 0.03)',
  };

  const cardLabel: React.CSSProperties = {
    fontSize: 11,
    fontWeight: 800,
    letterSpacing: '0.7px',
    color: '#7A7F73',
    textTransform: 'uppercase',
    marginBottom: 10,
    display: 'block',
  };

  const pillStyle = (active: boolean): React.CSSProperties => ({
    height: 38,
    padding: '0 13px',
    borderRadius: 12,
    border: active ? '1px solid #58673A' : '1px solid rgba(36, 40, 32, 0.1)',
    background: active ? '#58673A' : '#FAF7F2',
    color: active ? '#FFFFFF' : '#242820',
    fontSize: 13,
    fontWeight: 700,
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    cursor: 'pointer',
    transition: 'all 0.15s ease',
  });

  const listRowStyle: React.CSSProperties = {
    width: '100%',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: '13px 16px',
    background: 'none',
    border: 'none',
    color: '#242820',
    fontSize: 14.5,
    fontWeight: 600,
    cursor: 'pointer',
    textAlign: 'left',
  };

  const iconCircleStyle: React.CSSProperties = {
    width: 32,
    height: 32,
    borderRadius: 16,
    background: 'rgba(88, 103, 58, 0.1)',
    color: '#58673A',
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 91,
        background: 'rgba(18, 20, 16, 0.54)',
        backdropFilter: 'blur(6px)',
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
          maxWidth: 460,
          maxHeight: '88dvh',
          background: '#FAF7F2',
          color: '#242820',
          borderRadius: 28,
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          boxShadow: '0 28px 70px rgba(0, 0, 0, 0.45)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drag Handle */}
        <div style={{ display: 'flex', justifyContent: 'center', paddingTop: 10, paddingBottom: 2 }}>
          <span
            style={{
              width: 38,
              height: 4,
              borderRadius: 2,
              background: 'rgba(36, 40, 32, 0.16)',
            }}
          />
        </div>

        {/* Clean Sheet Header matching mobile */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '8px 22px 12px',
          }}
        >
          <h2
            style={{
              margin: 0,
              fontFamily: 'var(--font-serif), Georgia, serif',
              fontSize: 24,
              fontWeight: 700,
              color: '#242820',
            }}
          >
            {tab === 'account' ? 'Profile' : tab === 'budget' ? 'Budget' : 'Taste'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            style={{
              width: 34,
              height: 34,
              borderRadius: 17,
              border: 'none',
              background: 'rgba(36, 40, 32, 0.06)',
              color: '#666B5F',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
            }}
          >
            <X size={18} />
          </button>
        </div>

        {/* Calm 3-Tab Segmented Control (Account · Budget · Taste) */}
        <div style={{ padding: '0 22px 14px' }}>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(3, 1fr)',
              gap: 4,
              padding: 4,
              borderRadius: 14,
              background: '#ECE8DF',
            }}
          >
            {(
              [
                ['account', 'Account'],
                ['budget', 'Budget'],
                ['taste', 'Taste'],
              ] as const
            ).map(([id, label]) => {
              const isActive = tab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setTab(id)}
                  style={{
                    height: 34,
                    borderRadius: 10,
                    border: 'none',
                    background: isActive ? '#FFFFFF' : 'transparent',
                    color: isActive ? '#242820' : '#666B5F',
                    fontSize: 13,
                    fontWeight: isActive ? 800 : 600,
                    boxShadow: isActive ? '0 2px 6px rgba(36, 40, 32, 0.08)' : 'none',
                    cursor: 'pointer',
                  }}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Scrollable Content */}
        <div
          style={{
            flex: 1,
            overflowY: 'auto',
            padding: '0 22px 18px',
            display: 'flex',
            flexDirection: 'column',
            gap: 14,
          }}
        >
          {/* ===================== TAB 1: ACCOUNT ===================== */}
          {tab === 'account' && (
            <>
              {/* Clean Identity Card */}
              <div style={groupCard}>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
                    <div
                      style={{
                        width: 48,
                        height: 48,
                        borderRadius: 24,
                        background: '#58673A',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                      }}
                    >
                      <MamaMascot size={42} pose="idle" />
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <strong
                        style={{
                          display: 'block',
                          fontSize: 16.5,
                          color: '#242820',
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                      >
                        {displayName}
                      </strong>
                      <span
                        style={{
                          display: 'block',
                          fontSize: 12.5,
                          color: '#666B5F',
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                      >
                        {user?.email || (draftPrefs.isPro ? 'Mama Pro' : 'Free plan')}
                      </span>
                    </div>
                  </div>

                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 5,
                      padding: '6px 11px',
                      borderRadius: 999,
                      background: 'rgba(88, 103, 58, 0.12)',
                      color: '#58673A',
                      fontSize: 12,
                      fontWeight: 800,
                      flexShrink: 0,
                    }}
                  >
                    <Flame size={13} />
                    {streak}d streak
                  </span>
                </div>

                <div
                  style={{
                    marginTop: 12,
                    paddingTop: 11,
                    borderTop: '1px solid rgba(36, 40, 32, 0.07)',
                    fontSize: 12.5,
                    fontWeight: 600,
                    color: '#666B5F',
                  }}
                >
                  {goalObj?.shortLabel || goalObj?.label}
                  {'  ·  '}
                  {todayPct}% today
                  {'  ·  '}
                  {country.name}
                </div>
              </div>

              {/* Crisp Plan Card */}
              <div
                style={{
                  ...groupCard,
                  background: draftPrefs.isPro ? '#58673A' : '#FFFFFF',
                  color: draftPrefs.isPro ? '#FFFFFF' : '#242820',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                }}
              >
                <div>
                  <strong style={{ display: 'block', fontSize: 15.5 }}>
                    {draftPrefs.isPro ? 'Mama Pro Active' : 'Upgrade to Pro'}
                  </strong>
                  <span
                    style={{
                      fontSize: 12.5,
                      color: draftPrefs.isPro ? 'rgba(255,255,255,0.82)' : '#666B5F',
                    }}
                  >
                    {draftPrefs.isPro
                      ? 'Unlimited plate scans & Mama coaching'
                      : `Unlimited plate scans · ${country.proMonthly}`}
                  </span>
                </div>
                {!draftPrefs.isPro && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenPaywall();
                    }}
                    style={{
                      height: 36,
                      padding: '0 16px',
                      borderRadius: 18,
                      border: 'none',
                      background: '#58673A',
                      color: '#FFFFFF',
                      fontSize: 13,
                      fontWeight: 800,
                      cursor: 'pointer',
                      flexShrink: 0,
                    }}
                  >
                    Upgrade
                  </button>
                )}
              </div>

              {/* Grouped iOS-style Controls & Account List Card */}
              <div
                style={{
                  background: '#FFFFFF',
                  borderRadius: 20,
                  border: '1px solid rgba(36, 40, 32, 0.07)',
                  overflow: 'hidden',
                }}
              >
                <button type="button" style={listRowStyle} onClick={onReplayTour}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 11 }}>
                    <span style={iconCircleStyle}>
                      <Hand size={16} />
                    </span>
                    <span>Replay Feed Tour</span>
                  </span>
                  <ChevronRight size={17} color="#9A9E93" />
                </button>

                <div style={{ height: 1, background: 'rgba(36, 40, 32, 0.07)', marginLeft: 59 }} />

                <button
                  type="button"
                  style={listRowStyle}
                  onClick={() => {
                    onClose();
                    onReplayWelcome();
                  }}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 11 }}>
                    <span style={iconCircleStyle}>
                      <RefreshCw size={15} />
                    </span>
                    <span>Replay Welcome Setup</span>
                  </span>
                  <ChevronRight size={17} color="#9A9E93" />
                </button>

                <div style={{ height: 1, background: 'rgba(36, 40, 32, 0.07)', marginLeft: 59 }} />

                {!user ? (
                  <button
                    type="button"
                    style={listRowStyle}
                    onClick={() => {
                      onClose();
                      onOpenAuth('signin');
                    }}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 11 }}>
                      <span style={iconCircleStyle}>
                        <LogIn size={16} />
                      </span>
                      <span style={{ color: '#58673A', fontWeight: 700 }}>Sign In / Create Account</span>
                    </span>
                    <ChevronRight size={17} color="#9A9E93" />
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      style={listRowStyle}
                      onClick={() => {
                        onClose();
                        onSignOut();
                      }}
                    >
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 11 }}>
                        <span style={{ ...iconCircleStyle, color: '#666B5F', background: 'rgba(36,40,32,0.06)' }}>
                          <LogOut size={16} />
                        </span>
                        <span>Log Out</span>
                      </span>
                      <ChevronRight size={17} color="#9A9E93" />
                    </button>

                    <div style={{ height: 1, background: 'rgba(36, 40, 32, 0.07)', marginLeft: 59 }} />

                    <Link
                      href="/delete-account"
                      style={{ ...listRowStyle, textDecoration: 'none' }}
                    >
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 11 }}>
                        <span
                          style={{
                            ...iconCircleStyle,
                            background: 'rgba(201, 59, 43, 0.1)',
                            color: '#C93B2B',
                          }}
                        >
                          <Trash2 size={15} />
                        </span>
                        <span style={{ color: '#C93B2B' }}>Delete Account</span>
                      </span>
                      <ChevronRight size={17} color="#9A9E93" />
                    </Link>
                  </>
                )}
              </div>
            </>
          )}

          {/* ===================== TAB 2: BUDGET ===================== */}
          {tab === 'budget' && (
            <>
              <div style={groupCard}>
                <span style={cardLabel}>WEEKLY BUDGET</span>
                <div style={{ marginBottom: 12 }}>
                  <strong
                    style={{
                      fontFamily: 'var(--font-serif), Georgia, serif',
                      fontSize: 30,
                      color: '#242820',
                    }}
                  >
                    {country.currencySymbol}
                    {Number(draftPrefs.weeklyBudget || country.defaultWeeklyBudget).toLocaleString()}
                  </strong>
                  <span style={{ fontSize: 13, color: '#666B5F', marginLeft: 6 }}>
                    per week
                  </span>
                </div>

                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    height: 46,
                    padding: '0 14px',
                    borderRadius: 14,
                    background: '#FAF7F2',
                    border: '1px solid rgba(36, 40, 32, 0.12)',
                  }}
                >
                  <strong style={{ fontSize: 16, color: '#58673A' }}>
                    {country.currencySymbol}
                  </strong>
                  <input
                    type="number"
                    min={1}
                    value={draftPrefs.weeklyBudget}
                    onChange={(e) =>
                      setDraftPrefs((p) => ({
                        ...p,
                        weeklyBudget: Math.max(1, Number(e.target.value) || 0),
                      }))
                    }
                    style={{
                      flex: 1,
                      border: 'none',
                      background: 'transparent',
                      color: '#242820',
                      fontSize: 16,
                      fontWeight: 700,
                      outline: 'none',
                    }}
                  />
                  <span style={{ fontSize: 12.5, color: '#666B5F', fontWeight: 600 }}>
                    / week
                  </span>
                </div>
              </div>

              <div style={groupCard}>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginBottom: 10,
                  }}
                >
                  <span style={{ ...cardLabel, marginBottom: 0 }}>COUNTRY</span>
                  <span style={{ fontSize: 12, fontWeight: 700, color: '#58673A' }}>
                    {country.currencySymbol} {country.currencyCode} auto-set
                  </span>
                </div>

                <input
                  type="text"
                  value={countryQuery}
                  onChange={(e) => setCountryQuery(e.target.value)}
                  placeholder="Search country..."
                  style={{
                    width: '100%',
                    height: 40,
                    borderRadius: 12,
                    border: '1px solid rgba(36, 40, 32, 0.12)',
                    background: '#FAF7F2',
                    color: '#242820',
                    padding: '0 13px',
                    fontSize: 13.5,
                    outline: 'none',
                    marginBottom: 12,
                  }}
                />

                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: 7,
                    maxHeight: 210,
                    overflowY: 'auto',
                  }}
                >
                  {filteredCountries.map((c) => {
                    const active = c.id === draftPrefs.country;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() =>
                          setDraftPrefs((p) => ({
                            ...p,
                            country: c.id,
                            currencyCode: c.currencyCode,
                            currencySymbol: c.currencySymbol,
                            weeklyBudget: c.defaultWeeklyBudget,
                          }))
                        }
                        style={pillStyle(active)}
                      >
                        {c.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          {/* ===================== TAB 3: TASTE ===================== */}
          {tab === 'taste' && (
            <>
              {/* 2-Column Goal Grid matching mobile */}
              <div style={groupCard}>
                <span style={cardLabel}>GOAL</span>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                  {goals.map((g) => {
                    const active = draftGoal === g.id;
                    return (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => setDraftGoal(g.id)}
                        style={{
                          ...pillStyle(active),
                          height: 42,
                          justifyContent: 'flex-start',
                          padding: '0 12px',
                        }}
                      >
                        <GoalIcon id={g.id} active={active} />
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {g.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Time, Gear & Vibe in ONE Calm Grouped Card */}
              <div style={groupCard}>
                <span style={cardLabel}>COOK TIME</span>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 7 }}>
                  {(
                    [
                      [15, '< 15m'],
                      [25, '20–30m'],
                      [45, 'No Rush'],
                    ] as const
                  ).map(([mins, lbl]) => (
                    <button
                      key={mins}
                      type="button"
                      onClick={() => setDraftPrefs((p) => ({ ...p, timeLimitMinutes: mins }))}
                      style={pillStyle(draftPrefs.timeLimitMinutes === mins)}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>

                <div style={{ height: 1, background: 'rgba(36, 40, 32, 0.07)', margin: '14px 0' }} />

                <span style={cardLabel}>KITCHEN GEAR</span>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 7 }}>
                  {(
                    [
                      ['one_pan', '1 Pan'],
                      ['air_fryer', 'Air Fryer'],
                      ['full_kitchen', 'Full'],
                    ] as const
                  ).map(([id, lbl]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setDraftPrefs((p) => ({ ...p, cookingGear: id }))}
                      style={pillStyle(draftPrefs.cookingGear === id)}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>

                <div style={{ height: 1, background: 'rgba(36, 40, 32, 0.07)', margin: '14px 0' }} />

                <span style={cardLabel}>VIBE</span>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 7 }}>
                  {(
                    [
                      ['african_caribbean', 'Afro-Carib'],
                      ['weeknight_comfort', 'Comfort'],
                      ['global', 'Surprise'],
                    ] as const
                  ).map(([id, lbl]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setDraftPrefs((p) => ({ ...p, cuisineAnchor: id }))}
                      style={pillStyle(draftPrefs.cuisineAnchor === id)}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>

              {/* Diet & Exclusions Card */}
              <div style={groupCard}>
                <span style={cardLabel}>DIET &amp; EXCLUSIONS</span>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7, marginBottom: 10 }}>
                  {DIET_CHIPS.map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => toggleDiet(d.id)}
                      style={pillStyle((draftPrefs.dietaryRestrictions || ['none']).includes(d.id))}
                    >
                      {d.label}
                    </button>
                  ))}
                  {(draftPrefs.dietaryRestrictions || [])
                    .filter((x) => !DIET_CHIPS.some((d) => d.id === x))
                    .map((custom) => (
                      <button
                        key={custom}
                        type="button"
                        onClick={() => toggleDiet(custom)}
                        style={pillStyle(true)}
                      >
                        <span>{custom}</span>
                        <X size={13} />
                      </button>
                    ))}
                </div>

                <div style={{ display: 'flex', gap: 7 }}>
                  <input
                    type="text"
                    value={customDietInput}
                    onChange={(e) => setCustomDietInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addCustomExclusion();
                      }
                    }}
                    placeholder="Avoid ingredient (e.g. peanuts)"
                    style={{
                      flex: 1,
                      height: 40,
                      borderRadius: 12,
                      border: '1px solid rgba(36, 40, 32, 0.12)',
                      background: '#FAF7F2',
                      color: '#242820',
                      padding: '0 12px',
                      fontSize: 13,
                      outline: 'none',
                    }}
                  />
                  {customDietInput.trim().length > 0 && (
                    <button
                      type="button"
                      onClick={addCustomExclusion}
                      style={{
                        height: 40,
                        padding: '0 15px',
                        borderRadius: 12,
                        border: 'none',
                        background: '#58673A',
                        color: '#FFFFFF',
                        fontSize: 13,
                        fontWeight: 800,
                        cursor: 'pointer',
                      }}
                    >
                      Add
                    </button>
                  )}
                </div>

                {draftPrefs.neverShowDishes.length > 0 && (
                  <div style={{ marginTop: 12, display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    {draftPrefs.neverShowDishes.map((dish) => (
                      <button
                        key={dish}
                        type="button"
                        onClick={() =>
                          setDraftPrefs((p) => ({
                            ...p,
                            neverShowDishes: p.neverShowDishes.filter((d) => d !== dish),
                          }))
                        }
                        style={{
                          padding: '6px 11px',
                          borderRadius: 10,
                          border: '1px solid rgba(36,40,32,0.1)',
                          background: '#FAF7F2',
                          color: '#242820',
                          fontSize: 12,
                          fontWeight: 600,
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 6,
                          cursor: 'pointer',
                        }}
                      >
                        <span>{dish}</span>
                        <RotateCcw size={12} color="#58673A" />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        {/* Sticky Save CTA matching mobile */}
        <div
          style={{
            padding: '12px 22px 18px',
            borderTop: '1px solid rgba(36, 40, 32, 0.08)',
            background: '#FAF7F2',
          }}
        >
          <button
            type="button"
            onClick={handleSaveAll}
            style={{
              width: '100%',
              height: 48,
              borderRadius: 24,
              border: 'none',
              background: '#58673A',
              color: '#FFFFFF',
              fontSize: 15,
              fontWeight: 800,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 7,
              cursor: 'pointer',
              boxShadow: '0 8px 20px rgba(88, 103, 58, 0.25)',
            }}
          >
            <span>Save</span>
            <Check size={17} />
          </button>
        </div>
      </div>
    </div>
  );
}
