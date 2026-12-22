'use client';

import { FormEvent, useState } from 'react';

export function DeleteAccountForm() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [status, setStatus] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setStatus(null);
    if (!email.trim() || !password) {
      setStatus({ kind: 'err', text: 'Email and password are required.' });
      return;
    }

    setBusy(true);
    try {
      const res = await fetch('/api/auth/delete-account', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), password }),
      });
      const json = (await res.json().catch(() => ({}))) as { message?: string; error?: string };
      if (!res.ok) {
        setStatus({
          kind: 'err',
          text: json.error || 'Could not delete account. Please check your credentials.',
        });
      } else {
        setStatus({
          kind: 'ok',
          text: json.message || 'Your Mama Dish account and data have been permanently deleted.',
        });
        setEmail('');
        setPassword('');
      }
    } catch {
      setStatus({ kind: 'err', text: 'Could not reach the server. Please try again.' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="delete-form-box" onSubmit={handleSubmit}>
      {status && (
        <div
          className={status.kind === 'ok' ? 'status-ok' : 'auth-error'}
          role="alert"
        >
          {status.text}
        </div>
      )}

      <div className="auth-field">
        <label htmlFor="del-email">Mama Dish Account Email</label>
        <input
          id="del-email"
          type="email"
          required
          autoComplete="email"
          placeholder="you@example.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
      </div>

      <div className="auth-field">
        <label htmlFor="del-password">Account Password</label>
        <input
          id="del-password"
          type="password"
          required
          autoComplete="current-password"
          placeholder="Enter your password to confirm"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </div>

      <p style={{ fontSize: 13, color: 'var(--ink-muted)', margin: 0 }}>
        This action is immediate and irreversible. All saved recipes, pantry items, and preferences tied to this account will be permanently erased.
      </p>

      <button type="submit" className="btn-danger" disabled={busy}>
        {busy ? 'Deleting account...' : 'Permanently Delete My Account & Data'}
      </button>
    </form>
  );
}
