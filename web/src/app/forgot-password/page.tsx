'use client';

import { FormEvent, useState } from 'react';
import Link from 'next/link';

export default function ForgotPasswordPage() {
  const [step, setStep] = useState<'request' | 'reset'>('request');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [status, setStatus] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function requestCode(e: FormEvent) {
    e.preventDefault();
    setStatus(null);
    setBusy(true);
    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim() }),
      });
      const json = (await res.json().catch(() => ({}))) as { message?: string };
      setStatus({
        kind: 'ok',
        text: json.message || 'If that email exists, a 6-digit reset code has been sent.',
      });
      setStep('reset');
    } catch {
      setStatus({ kind: 'err', text: 'Could not send reset code. Please try again.' });
    } finally {
      setBusy(false);
    }
  }

  async function submitReset(e: FormEvent) {
    e.preventDefault();
    setStatus(null);
    setBusy(true);
    try {
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: email.trim(),
          code: code.trim(),
          newPassword,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { message?: string; error?: string };
      if (!res.ok) {
        setStatus({ kind: 'err', text: json.error || 'Invalid code or password.' });
      } else {
        setStatus({
          kind: 'ok',
          text: json.message || 'Password updated! You can now sign in.',
        });
      }
    } catch {
      setStatus({ kind: 'err', text: 'Could not update password. Please try again.' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth-page">
      <div className="auth-card">
        <div className="auth-head">
          <div className="auth-mascot">
            <img src="/assets/mama-mascot.svg" alt="Mama mascot" />
          </div>
          <div>
            <h1 className="auth-title">Reset password</h1>
            <p className="auth-sub">
              {step === 'request'
                ? 'We will email you a 6-digit recovery code.'
                : 'Enter the code from your email and pick a new password.'}
            </p>
          </div>
        </div>

        {status && (
          <div
            className={status.kind === 'ok' ? 'status-ok' : 'auth-error'}
            style={{ marginBottom: 12 }}
          >
            {status.text}
          </div>
        )}

        {step === 'request' ? (
          <form className="auth-form" onSubmit={requestCode}>
            <div className="auth-field">
              <label htmlFor="fp-email">Email</label>
              <input
                id="fp-email"
                type="email"
                required
                autoComplete="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            <button type="submit" className="auth-submit" disabled={busy}>
              {busy ? 'Sending code...' : 'Send reset code'}
            </button>
          </form>
        ) : (
          <form className="auth-form" onSubmit={submitReset}>
            <div className="auth-field">
              <label htmlFor="fp-code">6-digit code</label>
              <input
                id="fp-code"
                type="text"
                inputMode="numeric"
                required
                placeholder="123456"
                value={code}
                onChange={(e) => setCode(e.target.value)}
              />
            </div>
            <div className="auth-field">
              <label htmlFor="fp-pass">New password</label>
              <input
                id="fp-pass"
                type="password"
                required
                minLength={6}
                placeholder="At least 6 characters"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
              />
            </div>
            <button type="submit" className="auth-submit" disabled={busy}>
              {busy ? 'Updating...' : 'Update password'}
            </button>
          </form>
        )}

        <div className="auth-footer-links">
          <Link href="/signin">Back to Sign in</Link>
        </div>
      </div>
    </main>
  );
}
