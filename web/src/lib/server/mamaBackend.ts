import 'server-only';
import { cookies } from 'next/headers';
import type { SessionUser } from '@/lib/types';

/**
 * SERVER-ONLY backend proxy helpers.
 * Backend URL, auth JWT tokens, and Mama system prompts never reach browser JS.
 */
export const BACKEND_URL = (
  process.env.MAMA_BACKEND_URL || 'https://mama-backend-0k9s.onrender.com'
).replace(/\/$/, '');

export const SESSION_COOKIE = 'mama_session';
export const USER_COOKIE = 'mama_user';

export const ALLOWED_VIDEO_HOSTS = [
  '.tiktokcdn.com',
  '.tiktokcdn-us.com',
  '.tiktokcdn-eu.com',
  '.tiktokcdn-in.com',
  '.tiktokcdn-ap.com',
  '.tiktokcdn-row.com',
  '.tiktokv.com',
  '.ibytedtos.com',
  '.byteoversea.com',
  '.byteicdn.com',
  '.bytecdn.cn',
  '.muscdn.com',
  '.akamaized.net',
  '.tikwm.com',
];

export function isAllowedVideoUrl(raw: string): URL | null {
  try {
    const normalized = raw.startsWith('http://')
      ? `https://${raw.slice('http://'.length)}`
      : raw;
    const parsed = new URL(normalized);
    if (parsed.protocol !== 'https:') return null;
    const host = parsed.hostname.toLowerCase();
    return ALLOWED_VIDEO_HOSTS.some(
      (suffix) => host.endsWith(suffix) || host === suffix.slice(1)
    )
      ? parsed
      : null;
  } catch {
    return null;
  }
}

export function getCookieOptions() {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 60 * 60 * 24 * 30, // 30 days
  };
}

export async function getSessionToken(): Promise<string | null> {
  const store = await cookies();
  return store.get(SESSION_COOKIE)?.value || null;
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  const rawUser = store.get(USER_COOKIE)?.value;
  if (!token || !rawUser) return null;
  try {
    const parsed = JSON.parse(rawUser) as Partial<SessionUser>;
    if (parsed && typeof parsed.email === 'string' && typeof parsed.name === 'string') {
      return {
        id: typeof parsed.id === 'string' ? parsed.id : '',
        email: parsed.email,
        name: parsed.name,
      };
    }
    return null;
  } catch {
    return null;
  }
}
