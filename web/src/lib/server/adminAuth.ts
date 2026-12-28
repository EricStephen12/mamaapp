import 'server-only';
import { cookies } from 'next/headers';
import { NextRequest } from 'next/server';
import { getSessionToken } from './mamaBackend';
import { extractClientIp, hashClientIp } from './scanGuard';

export const ADMIN_SESSION_COOKIE = 'mama_admin_session';
const ADMIN_SESSION_TTL_MS = 14 * 24 * 60 * 60 * 1000; // 14 days
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILED_ATTEMPTS = 8;

interface LoginAttemptBucket {
  failures: number;
  windowStart: number;
}

declare global {
  // eslint-disable-next-line no-var
  var __mamaAdminLoginAttempts: Map<string, LoginAttemptBucket> | undefined;
}

function getAttemptStore(): Map<string, LoginAttemptBucket> {
  if (!globalThis.__mamaAdminLoginAttempts) {
    globalThis.__mamaAdminLoginAttempts = new Map<string, LoginAttemptBucket>();
  }
  return globalThis.__mamaAdminLoginAttempts;
}

function cleanEnv(val?: string): string {
  return (val || '').trim().replace(/^['"]|['"]$/g, '').trim();
}

export function getRuntimeAdminKey(): string {
  return cleanEnv(process.env.MAMA_ADMIN_KEY) || cleanEnv(process.env.MAMA_STATS_SECRET);
}

export function isAdminAuthConfigured(): boolean {
  return getRuntimeAdminKey().length >= 8;
}

export function constantTimeEqual(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const bytesA = enc.encode(a);
  const bytesB = enc.encode(b);
  if (bytesA.length !== bytesB.length || bytesA.length === 0) return false;
  let diff = 0;
  for (let i = 0; i < bytesA.length; i++) {
    diff |= bytesA[i] ^ bytesB[i];
  }
  return diff === 0;
}

async function hmacHex(secret: string, payload: string): Promise<string> {
  const enc = new TextEncoder();
  const cryptoKey = await globalThis.crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await globalThis.crypto.subtle.sign('HMAC', cryptoKey, enc.encode(payload));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function createSignedAdminCookieValue(): Promise<string | null> {
  const secret = getRuntimeAdminKey();
  if (secret.length < 8) return null;
  const exp = Date.now() + ADMIN_SESSION_TTL_MS;
  const payload = `admin:${exp}`;
  const sig = await hmacHex(secret, payload);
  return `${exp}.${sig}`;
}

export async function verifySignedAdminCookieValue(raw?: string | null): Promise<boolean> {
  if (!raw) return false;
  const secret = getRuntimeAdminKey();
  if (secret.length < 8) return false;
  const [expStr, sig] = raw.split('.');
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || exp <= Date.now() || !sig || sig.length !== 64) {
    return false;
  }
  const expected = await hmacHex(secret, `admin:${exp}`);
  return constantTimeEqual(sig, expected);
}

export function getAdminCookieOptions() {
  return {
    httpOnly: true,
    sameSite: 'strict' as const,
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: Math.floor(ADMIN_SESSION_TTL_MS / 1000),
  };
}

export async function checkAdminBruteForce(
  req: NextRequest
): Promise<
  | { allowed: true; ipHash: string }
  | { allowed: false; retryAfterSec: number; ipHash: string }
> {
  const ipHash = await hashClientIp(extractClientIp(req));
  const store = getAttemptStore();
  const cur = store.get(ipHash);
  const now = Date.now();
  if (!cur || now - cur.windowStart >= LOGIN_WINDOW_MS) {
    return { allowed: true, ipHash };
  }
  if (cur.failures >= MAX_FAILED_ATTEMPTS) {
    const retryAfterSec = Math.max(
      10,
      Math.ceil((LOGIN_WINDOW_MS - (now - cur.windowStart)) / 1000)
    );
    return { allowed: false, retryAfterSec, ipHash };
  }
  return { allowed: true, ipHash };
}

export function recordAdminLoginFailure(ipHash: string): void {
  const store = getAttemptStore();
  const now = Date.now();
  const cur = store.get(ipHash);
  if (!cur || now - cur.windowStart >= LOGIN_WINDOW_MS) {
    store.set(ipHash, { failures: 1, windowStart: now });
  } else {
    cur.failures += 1;
  }
}

export function clearAdminLoginFailures(ipHash: string): void {
  getAttemptStore().delete(ipHash);
}

/**
 * Strictly fail-closed everywhere (including localhost):
 * ONLY an authenticated admin holding the valid MAMA_ADMIN_KEY session cookie can access /admin.
 */
export async function getServerAdminSessionStatus(): Promise<{
  authorized: boolean;
  configured: boolean;
  sessionToken: string | null;
}> {
  const configured = isAdminAuthConfigured();
  const [cookieStore, sessionToken] = await Promise.all([cookies(), getSessionToken()]);

  if (!configured) {
    return { authorized: false, configured: false, sessionToken };
  }

  const rawCookie = cookieStore.get(ADMIN_SESSION_COOKIE)?.value;
  if (await verifySignedAdminCookieValue(rawCookie)) {
    return { authorized: true, configured: true, sessionToken };
  }

  return { authorized: false, configured: true, sessionToken };
}

export async function verifyWebAdminRequest(req: NextRequest): Promise<{
  authorized: boolean;
  configured: boolean;
  sessionToken: string | null;
}> {
  const expectedKey = getRuntimeAdminKey();
  const headerKey = cleanEnv(
    req.headers.get('x-mama-admin-key') || req.headers.get('x-mama-stats-secret') || ''
  );
  if (expectedKey.length >= 8 && headerKey && constantTimeEqual(headerKey, expectedKey)) {
    const sessionToken = await getSessionToken();
    return { authorized: true, configured: true, sessionToken };
  }
  return getServerAdminSessionStatus();
}
