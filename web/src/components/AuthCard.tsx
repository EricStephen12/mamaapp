'use client';

import { useState, FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight } from 'lucide-react';
import { trackFunnelEvent } from '@/lib/analytics';

interface AuthCardProps {
  mode: 'signin' | 'signup';
}

export function AuthCard({ mode }: AuthCardProps) {
  const router = useRouter();
  const isSignup = mode === 'signup';
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    if (!email.trim() || !password) {
      setError('Please enter your email and password.');
      return;
    }
    if (isSignup && password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch(isSignup ? '/api/auth/signup' : '/api/auth/signin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          isSignup ? { name: name.trim(), email: email.trim(), password } : { email: email.trim(), password }
        ),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error || 'Something went wrong. Please try again.');
        setLoading(false);
        return;
      }
      if (isSignup) {
        trackFunnelEvent('signup');
      }
      router.push('/feed');
      router.refresh();
    } catch {
      setError('Could not reach the server. Please try again.');
      setLoading(false);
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
            <h1 className="auth-title">{isSignup ? 'Join Mama Dish' : 'Welcome back'}</h1>
            <p className="auth-sub">
              {isSignup
                ? 'Save your meals, track streaks, and step straight into the feed.'
                : 'Sign in to open your food feed and saved plates.'}
            </p>
          </div>
        </div>

        <form className="auth-form" onSubmit={handleSubmit}>
          {isSignup && (
            <div className="auth-field">
              <label htmlFor="auth-name">First name</label>
              <input
                id="auth-name"
                type="text"
                autoComplete="given-name"
                placeholder="e.g. Tunde"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
          )}

          <div className="auth-field">
            <label htmlFor="auth-email">Email</label>
            <input
              id="auth-email"
              type="email"
              autoComplete="email"
              required
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          <div className="auth-field">
            <label htmlFor="auth-password">Password</label>
            <input
              id="auth-password"
              type="password"
              autoComplete={isSignup ? 'new-password' : 'current-password'}
              required
              minLength={6}
              placeholder={isSignup ? 'At least 6 characters' : 'Your password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>

          {error && <div className="auth-error">{error}</div>}

          <button type="submit" className="auth-submit" disabled={loading}>
            {loading
              ? isSignup
                ? 'Creating account...'
                : 'Signing in...'
              : isSignup
              ? 'Sign up & open feed'
              : 'Sign in'}
          </button>
        </form>

        <div className="auth-footer-links">
          {!isSignup && (
            <Link href="/forgot-password" style={{ fontWeight: 600 }}>
              Forgot password?
            </Link>
          )}
          <span>
            {isSignup ? 'Already have an account? ' : 'New to Mama Dish? '}
            <Link href={isSignup ? '/signin' : '/signup'}>
              {isSignup ? 'Sign in' : 'Sign up'}
            </Link>
          </span>
          <Link href="/" style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 5 }}>
            <span>Continue watching feed</span>
            <ArrowRight size={14} />
          </Link>
          <Link href="/about" style={{ color: '#666B5F', fontWeight: 600 }}>
            About Mama Dish
          </Link>
        </div>
      </div>
    </main>
  );
}
