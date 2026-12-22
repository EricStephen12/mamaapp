'use client';

import { FormEvent, useState } from 'react';
import { ArrowRight, X } from 'lucide-react';
import type { GoalId, GoalOption, SessionUser } from '@/lib/types';
import { MamaMascot } from './MamaMascot';

export type AuthOverlayStep = 'signin' | 'signup' | 'forgot' | 'onboarding';

interface AuthOnboardingModalProps {
  initialStep: AuthOverlayStep;
  goals: GoalOption[];
  activeGoal: GoalId;
  onClose: () => void;
  onAuthenticated: (user: SessionUser, isNewUser: boolean) => void;
  onSelectGoal: (goalId: GoalId) => void;
}

export function AuthOnboardingModal({
  initialStep,
  goals,
  activeGoal,
  onClose,
  onAuthenticated,
  onSelectGoal,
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
        padding: 18,
      }}
      onClick={onClose}
    >
      <div
        style={{
          width: '100%',
          maxWidth: 430,
          maxHeight: '90dvh',
          overflowY: 'auto',
          background: '#F8F5EF',
          color: '#242820',
          borderRadius: 28,
          padding: '22px 22px 24px',
          boxShadow: '0 28px 70px rgba(0, 0, 0, 0.45)',
          position: 'relative',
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
          <X size={17} />
        </button>

        {step === 'onboarding' ? (
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16, paddingRight: 36 }}>
              <div className="auth-mascot">
                <MamaMascot size={54} pose="happy" />
              </div>
              <div>
                <h2 className="auth-title" style={{ fontSize: 26 }}>What are we eating for?</h2>
                <p className="auth-sub">Tap one — your video feed tunes straight in.</p>
              </div>
            </div>

            <div
              style={{
                background: '#FFFFFF',
                border: '1px solid rgba(36, 40, 32, 0.08)',
                borderRadius: 22,
                padding: '4px 16px',
              }}
            >
              {goals.map((g, idx) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => {
                    onSelectGoal(g.id);
                    onClose();
                  }}
                  style={{
                    width: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                    padding: '14px 0',
                    border: 'none',
                    borderBottom: idx === goals.length - 1 ? 'none' : '1px solid rgba(36, 40, 32, 0.08)',
                    background: 'none',
                    textAlign: 'left',
                    cursor: 'pointer',
                    color: '#242820',
                  }}
                >
                  <span>
                    <strong
                      style={{
                        display: 'block',
                        fontFamily: 'var(--font-serif), Georgia, serif',
                        fontSize: 18,
                        color: g.id === activeGoal ? '#58673A' : '#242820',
                      }}
                    >
                      {g.label}
                    </strong>
                    <span style={{ display: 'block', fontSize: 12.5, color: '#666B5F' }}>
                      {g.note}
                    </span>
                  </span>
                  <span
                    style={{
                      width: 28,
                      height: 28,
                      borderRadius: 14,
                      background: 'rgba(88, 103, 58, 0.12)',
                      color: '#58673A',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    <ArrowRight size={14} />
                  </span>
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={onClose}
              style={{
                width: '100%',
                marginTop: 12,
                background: 'none',
                border: 'none',
                color: '#666B5F',
                fontSize: 13.5,
                fontWeight: 700,
                cursor: 'pointer',
                padding: '6px 0',
              }}
            >
              Skip for now
            </button>
          </div>
        ) : (
          <div>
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
                  {busy ? 'Please wait...' : resetSent ? 'Update password' : 'Send reset code'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setStep('signin');
                    setError('');
                    setResetSent(false);
                  }}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: '#58673A',
                    fontWeight: 700,
                    fontSize: 13.5,
                    cursor: 'pointer',
                    marginTop: 4,
                  }}
                >
                  Back to Sign in
                </button>
              </form>
            ) : (
              <form className="auth-form" onSubmit={handleAuthSubmit}>
                {step === 'signup' && (
                  <div className="auth-field">
                    <label htmlFor="modal-name">First name</label>
                    <input
                      id="modal-name"
                      type="text"
                      autoComplete="given-name"
                      placeholder="e.g. Tunde"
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
                    required
                    autoComplete="email"
                    placeholder="you@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </div>

                <div className="auth-field">
                  <label htmlFor="modal-password">Password</label>
                  <input
                    id="modal-password"
                    type="password"
                    required
                    minLength={6}
                    autoComplete={step === 'signup' ? 'new-password' : 'current-password'}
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

                {step === 'signin' && (
                  <button
                    type="button"
                    onClick={() => {
                      setStep('forgot');
                      setError('');
                      setNotice('');
                    }}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: '#58673A',
                      fontWeight: 700,
                      fontSize: 13,
                      cursor: 'pointer',
                      marginTop: 2,
                    }}
                  >
                    Forgot password?
                  </button>
                )}
              </form>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
