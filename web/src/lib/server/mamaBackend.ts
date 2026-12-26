import 'server-only';
import { cookies, headers } from 'next/headers';
import type { SessionUser } from '@/lib/types';

/**
 * SERVER-ONLY backend proxy helpers.
 * Backend URL, auth JWT tokens, guest cookies, and Mama system prompts never reach browser JS.
 */
export const BACKEND_URL = (
  process.env.MAMA_BACKEND_URL || 'https://mama-backend-0k9s.onrender.com'
).replace(/\/$/, '');

export const SESSION_COOKIE = 'mama_session';
export const USER_COOKIE = 'mama_user';
export const GUEST_COOKIE = 'mama_guest_id';

const GUEST_ID_REGEX = /^guest_[a-z0-9_-]{12,64}$/i;

export function isValidGuestId(raw: unknown): raw is string {
  return typeof raw === 'string' && GUEST_ID_REGEX.test(raw.trim());
}

export function mintServerGuestId(): string {
  const bytes = new Uint8Array(16);
  globalThis.crypto.getRandomValues(bytes);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `guest_${hex}`;
}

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

export function getGuestCookieOptions() {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 60 * 60 * 24 * 365, // 365 days
  };
}

export async function getSessionToken(): Promise<string | null> {
  const store = await cookies();
  return store.get(SESSION_COOKIE)?.value || null;
}

export async function getGuestId(): Promise<string | null> {
  const store = await cookies();
  const fromCookie = store.get(GUEST_COOKIE)?.value;
  if (isValidGuestId(fromCookie)) return fromCookie.trim();

  const hdrs = await headers();
  const fromHeader = hdrs.get('x-mama-guest-id');
  if (isValidGuestId(fromHeader)) return fromHeader.trim();

  return null;
}

export async function getOrMintGuestId(): Promise<{ guestId: string; minted: boolean }> {
  const existing = await getGuestId();
  if (existing) return { guestId: existing, minted: false };
  return { guestId: mintServerGuestId(), minted: true };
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

export async function getActorContext(countryHint?: string): Promise<{
  token: string | null;
  user: SessionUser | null;
  guestId: string;
  mintedGuest: boolean;
  isGuest: boolean;
  headers: Record<string, string>;
}> {
  const [token, user, guest] = await Promise.all([
    getSessionToken(),
    getSessionUser(),
    getOrMintGuestId(),
  ]);

  const outHeaders: Record<string, string> = {
    'X-Mama-Guest-Id': guest.guestId,
  };
  if (token) {
    outHeaders.Authorization = `Bearer ${token}`;
  }
  if (countryHint) {
    outHeaders['X-Mama-Country'] = countryHint;
  }

  return {
    token,
    user,
    guestId: guest.guestId,
    mintedGuest: guest.minted,
    isGuest: !token || !user,
    headers: outHeaders,
  };
}
