'use client';

import { FormEvent, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, ChevronDown, Lock, MapPin, X } from 'lucide-react';
import { getCountryById, SUPPORTED_COUNTRIES } from '@/lib/countries';
import {
  isProOnlyGoal,
  type GoalId,
  type GoalOption,
  type KitchenPassPrefs,
  type SessionUser,
} from '@/lib/types';
import { MamaMascot } from './MamaMascot';

export type AuthOverlayStep = 'signin' | 'signup' | 'forgot' | 'onboarding';

const GOAL_ROWS: { id: GoalId; title: string; note: string }[] = [
  { id: 'balanced', title: 'Daily energy', note: 'Steady meals with zero crash · Free' },
  { id: 'clear_skin', title: 'Clear skin', note: 'Omega-rich fish, greens, low grease' },
  { id: 'reduce_weight', title: 'Slim & debloat', note: 'Light, filling, high-satiety plates' },
  { id: 'muscle_gym', title: 'Build muscle', note: 'High protein recovery meals' },
  { id: 'curves_glutes', title: 'Curves & hips', note: 'Protein paired with slow carbs' },
  { id: 'add_weight', title: 'Clean bulk', note: 'Dense real-food calories' },
];

const LOVE_ITEMS = [
  'Eggs',
  'Chicken',
  'Fish',
  'Rice',
  'Plantain',
  'Oats',
  'Beans',
  'Greens',
  'Sweet Potato',
  'Avocado',
];

const SKIP_ITEMS = [
  { id: 'dairy_free', label: 'Dairy' },
  { id: 'halal', label: 'Non-halal' },
  { id: 'no_pork', label: 'Pork' },
  { id: 'vegetarian', label: 'Meat' },
  { id: 'gluten_free', label: 'Gluten' },
  { id: 'low_spice', label: 'Heavy pepper' },
];

interface AuthOnboardingModalProps {
  initialStep: AuthOverlayStep;
  goals: GoalOption[];
  activeGoal: GoalId;
  prefs: KitchenPassPrefs;
  onClose: () => void;
  onAuthenticated: (user: SessionUser, isNewUser: boolean) => void;
  onSelectGoal: (goalId: GoalId) => void;
  onRequestProGoal?: (goalLabel: string) => void;
  onCompleteTuning?: (payload: {
    goal: GoalId;
    countryId: string;
    favoriteStaples: string[];
    dietaryRestrictions: string[];
  }) => void;
}

export function AuthOnboardingModal({
  initialStep,
  activeGoal,
  prefs,
  onClose,
  onAuthenticated,
  onSelectGoal,
  onRequestProGoal,
  onCompleteTuning,
}: AuthOnboardingModalProps) {
  const [step, setStep] = useState<AuthOverlayStep>(initialStep);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [resetSent, setResetSent] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  // 1-for-1 Mobile `MakeItYours` 2-step tuning state
  const [tuneStep, setTuneStep] = useState<1 | 2>(1);
  const [selectedGoal, setSelectedGoal] = useState<GoalId>(
    prefs.isPro ? activeGoal || 'balanced' : 'balanced'
  );
  const [selectedCountryId, setSelectedCountryId] = useState<string>(prefs.country || 'US');
  const [showCountryPicker, setShowCountryPicker] = useState(false);
  const [countrySearch, setCountrySearch] = useState('');
  const [selectedStaples, setSelectedStaples] = useState<string[]>(
    prefs.favoriteStaples && prefs.favoriteStaples.length > 0
      ? prefs.favoriteStaples
      : ['Eggs', 'Chicken', 'Fish']
  );
  const [selectedDiets, setSelectedDiets] = useState<string[]>(
    (prefs.dietaryRestrictions || []).filter((d) => d !== 'none')
  );

  const selectedCountry = getCountryById(selectedCountryId);
  const filteredCountries = SUPPORTED_COUNTRIES.filter(
    (c) =>
      c.name.toLowerCase().includes(countrySearch.trim().toLowerCase()) ||
      c.currencyCode.toLowerCase().includes(countrySearch.trim().toLowerCase())
  );

  function finishTuning(overrideGoal?: GoalId) {
    const finalGoal = overrideGoal || selectedGoal;
    const staples = selectedStaples.length > 0 ? selectedStaples : ['Eggs', 'Chicken', 'Fish'];
    const diets = selectedDiets.length > 0 ? selectedDiets : ['none'];
    if (onCompleteTuning) {
      onCompleteTuning({
        goal: finalGoal,
        countryId: selectedCountry.id,
        favoriteStaples: staples,
        dietaryRestrictions: diets,
      });
    } else {
      onSelectGoal(finalGoal);
    }
    onClose();
  }

  function toggleStaple(item: string) {
    setSelectedStaples((prev) =>
      prev.includes(item) ? prev.filter((x) => x !== item) : [...prev, item]
    );
  }

  function toggleDiet(id: string) {
    setSelectedDiets((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  async function handleAuthSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setNotice('');

    if (!email.trim() || !password) {
      setError('Please enter your email and password.');
      return;
    }
    if (step === 'signup' && password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    setBusy(true);
    try {
      const isSignup = step === 'signup';
      const res = await fetch(isSignup ? '/api/auth/signup' : '/api/auth/signin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          isSignup
            ? { name: name.trim(), email: email.trim(), password }
            : { email: email.trim(), password }
        ),
      });
      const json = (await res.json().catch(() => ({}))) as {
        user?: SessionUser;
        error?: string;
      };

      if (!res.ok || !json.user) {
        setError(json.error || 'Could not authenticate. Please try again.');
        setBusy(false);
        return;
      }

      onAuthenticated(json.user, isSignup);
      if (isSignup) {
        setBusy(false);
        setTuneStep(1);
        setStep('onboarding');
      } else {
        onClose();
      }
    } catch {
      setError('Could not reach the server. Please try again.');
      setBusy(false);
    }
  }

  async function handleForgotSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setNotice('');
    setBusy(true);
    try {
      if (!resetSent) {
        const res = await fetch('/api/auth/forgot-password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: email.trim() }),
        });
        const json = (await res.json().catch(() => ({}))) as { message?: string };
        setNotice(json.message || 'If that email exists, a 6-digit code has been sent.');
        setResetSent(true);
      } else {
        const res = await fetch('/api/auth/reset-password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: email.trim(),
            code: resetCode.trim(),
            newPassword,
          }),
        });
        const json = (await res.json().catch(() => ({}))) as {
          message?: string;
          error?: string;
        };
        if (!res.ok) {
          setError(json.error || 'Invalid code or password.');
        } else {
          setNotice(json.message || 'Password updated! Sign in with your new password.');
          setResetSent(false);
          setStep('signin');
          setPassword('');
        }
      }
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 95,
        background: 'rgba(10, 12, 9, 0.68)',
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
          maxWidth: step === 'onboarding' ? 450 : 430,
          maxHeight: '90dvh',
          overflowY: 'auto',
          background: '#F8F5EF',
          color: '#242820',
          borderRadius: 28,
          padding: step === 'onboarding' ? '18px 20px 22px' : '22px 22px 24px',
          boxShadow: '0 28px 70px rgba(0, 0, 0, 0.45)',
          position: 'relative',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {step === 'onboarding' ? (
          <div>
            {/* 1-for-1 Mobile `MakeItYours` Warm Editorial Top Bar */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 10,
                marginBottom: 12,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                {tuneStep === 2 ? (
                  <button
                    type="button"
                    aria-label="Back"
                    onClick={() => setTuneStep(1)}
                    style={{
                      width: 34,
                      height: 34,
                      borderRadius: 17,
                      background: '#FFFFFF',
                      border: '1px solid rgba(36, 40, 32, 0.09)',
                      color: '#242820',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      cursor: 'pointer',
                    }}
                  >
                    <ArrowLeft size={16} />
                  </button>
                ) : (
                  <span
                    style={{
                      fontFamily: 'var(--font-serif), Georgia, serif',
                      fontSize: 23,
                      fontWeight: 700,
                      letterSpacing: '-0.6px',
                      color: '#242820',
                    }}
                  >
                    mama
                  </span>
                )}

                <button
                  type="button"
                  onClick={() => setShowCountryPicker((v) => !v)}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5,
                    background: '#FFFFFF',
                    padding: '6px 11px',
                    borderRadius: 16,
                    border: '1px solid rgba(36, 40, 32, 0.09)',
                    color: '#242820',
                    fontSize: 12.5,
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  <MapPin size={12.5} color="#58673A" />
                  <span>{selectedCountry.name}</span>
                  <ChevronDown size={12} color="#666B5F" />
                </button>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <button
                  type="button"
                  onClick={() => finishTuning()}
                  style={{
                    border: 'none',
                    background: 'none',
                    color: '#666B5F',
                    fontSize: 13.5,
                    fontWeight: 700,
                    cursor: 'pointer',
                    padding: '4px 6px',
                  }}
                >
                  Skip
                </button>
                <button
                  type="button"
                  aria-label="Close"
                  onClick={onClose}
                  style={{
                    width: 30,
                    height: 30,
                    borderRadius: 15,
                    border: 'none',
                    background: 'rgba(36, 40, 32, 0.07)',
                    color: '#242820',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                  }}
                >
                  <X size={15} />
                </button>
              </div>
            </div>

            {/* Hairline Progress Indicator (50% -> 100%) */}
            <div
              style={{
                height: 3,
                borderRadius: 2,
                background: 'rgba(36, 40, 32, 0.08)',
                overflow: 'hidden',
                marginBottom: 14,
              }}
            >
              <div
                style={{
                  height: '100%',
                  width: tuneStep === 1 ? '50%' : '100%',
                  background: '#58673A',
                  borderRadius: 2,
                  transition: 'width 0.25s ease',
                }}
              />
            </div>

            {/* Searchable Country Drawer matching mobile */}
            {showCountryPicker && (
              <div
                style={{
                  background: '#FFFFFF',
                  border: '1px solid rgba(36, 40, 32, 0.09)',
                  borderRadius: 18,
                  padding: 12,
                  marginBottom: 14,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 9,
                }}
              >
                <input
                  type="text"
                  value={countrySearch}
                  onChange={(e) => setCountrySearch(e.target.value)}
                  placeholder="Find your country..."
                  style={{
                    width: '100%',
                    height: 38,
                    borderRadius: 11,
                    border: '1px solid rgba(36, 40, 32, 0.12)',
                    background: '#F8F5EF',
                    color: '#242820',
                    padding: '0 12px',
                    fontSize: 13.5,
                    outline: 'none',
                  }}
                />
                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: 6,
                    maxHeight: 150,
                    overflowY: 'auto',
                  }}
                >
                  {filteredCountries.map((c) => {
                    const active = c.id === selectedCountryId;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => {
                          setSelectedCountryId(c.id);
                          setShowCountryPicker(false);
                          setCountrySearch('');
                        }}
                        style={{
                          padding: '6px 11px',
                          borderRadius: 14,
                          border: active
                            ? '1px solid #58673A'
                            : '1px solid rgba(36, 40, 32, 0.09)',
                          background: active ? '#58673A' : '#F8F5EF',
                          color: active ? '#FFFFFF' : '#242820',
                          fontSize: 12.5,
                          fontWeight: 600,
                          cursor: 'pointer',
                        }}
                      >
                        {c.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Editorial Greeting with Live Mama Anchor */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 14,
                marginBottom: 16,
              }}
            >
              <div style={{ flex: 1 }}>
                <h2
                  style={{
                    margin: '0 0 5px',
                    fontFamily: 'var(--font-serif), Georgia, serif',
                    fontSize: 27,
                    lineHeight: 1.12,
                    fontWeight: 700,
                    color: '#242820',
                  }}
                >
                  {tuneStep === 1 ? 'What are we eating for?' : 'Any foods to keep or skip?'}
                </h2>
                <p style={{ margin: 0, fontSize: 13.5, color: '#666B5F' }}>
                  {tuneStep === 1
                    ? 'Pick one — cook or order out for your goal in 10s.'
                    : 'Optional. Keeps every pick spot-on.'}
                </p>
              </div>
              <div
                style={{
                  width: 60,
                  height: 60,
                  borderRadius: 30,
                  background: '#EFEAE0',
                  border: '1px solid rgba(36, 40, 32, 0.08)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <MamaMascot size={50} pose={tuneStep === 1 ? 'idle' : 'happy'} />
              </div>
            </div>

            {tuneStep === 1 ? (
              /* Step 1: Tactile Printed-Menu Paper Card */
              <div
                style={{
                  background: '#FFFFFF',
                  border: '1px solid rgba(36, 40, 32, 0.08)',
                  borderRadius: 22,
                  overflow: 'hidden',
                }}
              >
                {GOAL_ROWS.map((row, idx) => {
                  const locked = !prefs.isPro && isProOnlyGoal(row.id);
                  const selected = !locked && row.id === selectedGoal;
                  return (
                    <button
                      key={row.id}
                      type="button"
                      onClick={() => {
                        if (locked) {
                          finishTuning('balanced');
                          onRequestProGoal?.(row.title);
                          return;
                        }
                        setSelectedGoal(row.id);
                        setTuneStep(2);
                      }}
                      style={{
                        width: '100%',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 12,
                        padding: '13px 16px',
                        border: 'none',
                        borderBottom:
                          idx === GOAL_ROWS.length - 1
                            ? 'none'
                            : '1px solid rgba(36, 40, 32, 0.07)',
                        background: selected ? 'rgba(88, 103, 58, 0.06)' : 'transparent',
                        textAlign: 'left',
                        cursor: 'pointer',
                        color: '#242820',
                      }}
                    >
                      <span>
                        <strong
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 7,
                            fontFamily: 'var(--font-serif), Georgia, serif',
                            fontSize: 18.5,
                            color: selected ? '#58673A' : '#242820',
                          }}
                        >
                          <span>{row.title}</span>
                          {locked && (
                            <span
                              style={{
                                fontFamily: 'var(--font-sans), sans-serif',
                                fontSize: 10,
                                fontWeight: 800,
                                letterSpacing: '0.5px',
                                padding: '2px 6px',
                                borderRadius: 999,
                                background: 'rgba(88, 103, 58, 0.12)',
                                color: '#58673A',
                              }}
                            >
                              PRO
                            </span>
                          )}
                        </strong>
                        <span style={{ display: 'block', fontSize: 12.5, color: '#666B5F' }}>
                          {row.note}
                        </span>
                      </span>
                      <span
                        style={{
                          width: 30,
                          height: 30,
                          borderRadius: 15,
                          background: selected ? '#58673A' : 'rgba(88, 103, 58, 0.12)',
                          color: selected ? '#FFFFFF' : '#58673A',
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0,
                        }}
                      >
                        {locked ? (
                          <Lock size={13.5} />
                        ) : selected ? (
                          <Check size={15} />
                        ) : (
                          <ArrowRight size={15} />
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : (
              /* Step 2: Keep around & Skip completely matching mobile `MakeItYours` */
              <div>
                <div
                  style={{
                    background: '#FFFFFF',
                    border: '1px solid rgba(36, 40, 32, 0.08)',
                    borderRadius: 22,
                    padding: 16,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 14,
                  }}
                >
                  <div>
                    <strong
                      style={{
                        display: 'block',
                        fontSize: 13.5,
                        fontWeight: 800,
                        color: '#242820',
                        marginBottom: 10,
                      }}
                    >
                      Keep around
                    </strong>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7 }}>
                      {LOVE_ITEMS.map((item) => {
                        const active = selectedStaples.includes(item);
                        return (
                          <button
                            key={item}
                            type="button"
                            onClick={() => toggleStaple(item)}
                            style={{
                              padding: '8px 13px',
                              borderRadius: 16,
                              border: active
                                ? '1px solid #58673A'
                                : '1px solid rgba(36, 40, 32, 0.1)',
                              background: active ? '#58673A' : '#F8F5EF',
                              color: active ? '#FFFFFF' : '#242820',
                              fontSize: 13,
                              fontWeight: 700,
                              cursor: 'pointer',
                            }}
                          >
                            {item}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div style={{ height: 1, background: 'rgba(36, 40, 32, 0.08)' }} />

                  <div>
                    <strong
                      style={{
                        display: 'block',
                        fontSize: 13.5,
                        fontWeight: 800,
                        color: '#242820',
                        marginBottom: 10,
                      }}
                    >
                      Skip completely
                    </strong>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7 }}>
                      {SKIP_ITEMS.map((d) => {
                        const active = selectedDiets.includes(d.id);
                        return (
                          <button
                            key={d.id}
                            type="button"
                            onClick={() => toggleDiet(d.id)}
                            style={{
                              padding: '8px 13px',
                              borderRadius: 16,
                              border: active
                                ? '1px solid #A94732'
                                : '1px solid rgba(36, 40, 32, 0.1)',
                              background: active ? '#A94732' : '#F8F5EF',
                              color: active ? '#FFFFFF' : '#242820',
                              fontSize: 13,
                              fontWeight: 700,
                              cursor: 'pointer',
                            }}
                          >
                            {d.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => finishTuning()}
                  style={{
                    width: '100%',
                    height: 50,
                    marginTop: 14,
                    borderRadius: 25,
                    border: 'none',
                    background: '#58673A',
                    color: '#FFFFFF',
                    fontSize: 15.5,
                    fontWeight: 800,
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 8,
                    cursor: 'pointer',
                    boxShadow: '0 10px 24px rgba(88, 103, 58, 0.28)',
                  }}
                >
                  <span>Watch my feed</span>
                  <ArrowRight size={17} />
                </button>
              </div>
            )}
          </div>
        ) : (
          <div>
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
              <X size={17} />
            </button>

            <div className="auth-head" style={{ paddingRight: 36 }}>
              <div className="auth-mascot">
                <MamaMascot size={54} pose={busy ? 'thinking' : 'idle'} />
              </div>
              <div>
                <h2 className="auth-title" style={{ fontSize: 25 }}>
                  {step === 'signup'
                    ? 'Join Mama Dish'
                    : step === 'forgot'
                    ? 'Reset password'
                    : 'Welcome back'}
                </h2>
                <p className="auth-sub">
                  {step === 'signup'
                    ? 'Same account as your Mama Dish mobile app.'
                    : step === 'forgot'
                    ? 'Enter your email to get a 6-digit reset code.'
                    : 'Sign in with your Mama Dish account.'}
                </p>
              </div>
            </div>

            {step !== 'forgot' && (
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr',
                  gap: 6,
                  padding: 4,
                  borderRadius: 14,
                  background: 'rgba(36, 40, 32, 0.06)',
                  marginBottom: 14,
                }}
              >
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setNotice('');
                    setStep('signup');
                  }}
                  style={{
                    height: 36,
                    borderRadius: 10,
                    border: 'none',
                    background: step === 'signup' ? '#FFFFFF' : 'transparent',
                    color: '#242820',
                    fontSize: 13.5,
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  Sign up
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setNotice('');
                    setStep('signin');
                  }}
                  style={{
                    height: 36,
                    borderRadius: 10,
                    border: 'none',
                    background: step === 'signin' ? '#FFFFFF' : 'transparent',
                    color: '#242820',
                    fontSize: 13.5,
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  Sign in
                </button>
              </div>
            )}

            {notice && (
              <div className="status-ok" style={{ marginBottom: 12 }}>
                {notice}
              </div>
            )}
            {error && (
              <div className="auth-error" style={{ marginBottom: 12 }}>
                {error}
              </div>
            )}

            {step === 'forgot' ? (
              <form className="auth-form" onSubmit={handleForgotSubmit}>
                <div className="auth-field">
                  <label htmlFor="modal-fp-email">Email</label>
                  <input
                    id="modal-fp-email"
                    type="email"
                    required
                    placeholder="you@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </div>
                {resetSent && (
                  <>
                    <div className="auth-field">
                      <label htmlFor="modal-fp-code">6-digit code</label>
                      <input
                        id="modal-fp-code"
                        type="text"
                        inputMode="numeric"
                        required
                        placeholder="123456"
                        value={resetCode}
                        onChange={(e) => setResetCode(e.target.value)}
                      />
                    </div>
                    <div className="auth-field">
                      <label htmlFor="modal-fp-new">New password</label>
                      <input
                        id="modal-fp-new"
                        type="password"
                        required
                        minLength={6}
                        placeholder="At least 6 characters"
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                      />
                    </div>
                  </>
                )}
                <button type="submit" className="auth-submit" disabled={busy}>
                  {busy
                    ? 'Working...'
                    : resetSent
                    ? 'Set new password'
                    : 'Send reset code'}
                </button>
                <div className="auth-foot">
                  <button
                    type="button"
                    onClick={() => {
                      setError('');
                      setNotice('');
                      setResetSent(false);
                      setStep('signin');
                    }}
                    style={{
                      border: 'none',
                      background: 'none',
                      color: '#58673A',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    Back to Sign in
                  </button>
                </div>
              </form>
            ) : (
              <form className="auth-form" onSubmit={handleAuthSubmit}>
                {step === 'signup' && (
                  <div className="auth-field">
                    <label htmlFor="modal-name">Your name</label>
                    <input
                      id="modal-name"
                      type="text"
                      placeholder="Ada"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                    />
                  </div>
                )}

                <div className="auth-field">
                  <label htmlFor="modal-email">Email</label>
                  <input
                    id="modal-email"
                    type="email"
                    autoComplete="email"
                    required
                    placeholder="you@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </div>

                <div className="auth-field">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <label htmlFor="modal-pw">Password</label>
                    {step === 'signin' && (
                      <button
                        type="button"
                        onClick={() => {
                          setError('');
                          setNotice('');
                          setStep('forgot');
                        }}
                        style={{
                          border: 'none',
                          background: 'none',
                          color: '#58673A',
                          fontSize: 12,
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        Forgot?
                      </button>
                    )}
                  </div>
                  <input
                    id="modal-pw"
                    type="password"
                    autoComplete={step === 'signup' ? 'new-password' : 'current-password'}
                    required
                    placeholder={step === 'signup' ? 'At least 6 characters' : 'Your password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                </div>

                <button type="submit" className="auth-submit" disabled={busy}>
                  {busy
                    ? step === 'signup'
                      ? 'Creating account...'
                      : 'Signing in...'
                    : step === 'signup'
                    ? 'Create account'
                    : 'Sign in'}
                </button>
              </form>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
