import 'server-only';
import type { NextRequest } from 'next/server';

const IP_WINDOW_MS = 24 * 60 * 60 * 1000; // 24-hour rolling abuse window per IP
const BURST_WINDOW_MS = 60 * 1000; // 1-minute burst window
const MAX_BURST_PER_MIN = 6; // stops rapid spam against OpenRouter

interface QuotaEntry {
  count: number;
  windowStart: number;
  updatedAt: number;
}

interface GlobalDailyEntry {
  dateKey: string;
  count: number;
  updatedAt: number;
}

interface ScanGuardState {
  ipDaily: Record<string, QuotaEntry>;
  globalDaily: GlobalDailyEntry | null;
  burstIp: Record<string, QuotaEntry>;
  inflight: Record<string, number>;
}

declare global {
  // eslint-disable-next-line no-var
  var __mamaScanGuardState: ScanGuardState | undefined;
  // eslint-disable-next-line no-var
  var __mamaScanGuardLoadedFromDisk: boolean | undefined;
}

function utcDateKey(now = Date.now()): string {
  return new Date(now).toISOString().slice(0, 10);
}

function getGuardState(): ScanGuardState {
  if (!globalThis.__mamaScanGuardState) {
    globalThis.__mamaScanGuardState = {
      ipDaily: {},
      globalDaily: null,
      burstIp: {},
      inflight: {},
    };
  }
  const state = globalThis.__mamaScanGuardState;
  // Defensive init across Next.js dev hot-reloads when globalThis shape evolves
  if (!state.ipDaily || typeof state.ipDaily !== 'object') state.ipDaily = {};
  if (!state.burstIp || typeof state.burstIp !== 'object') state.burstIp = {};
  if (!state.inflight || typeof state.inflight !== 'object') state.inflight = {};
  if (state.globalDaily === undefined) state.globalDaily = null;

  if (process.env.NODE_ENV === 'development' && !globalThis.__mamaScanGuardLoadedFromDisk) {
    globalThis.__mamaScanGuardLoadedFromDisk = true;
    try {
      const req = eval('require') as NodeRequire;
      const fs = req('node:fs') as typeof import('node:fs');
      const path = req('node:path') as typeof import('node:path');
      const filePath = path.join(process.cwd(), '.next', 'cache', 'mama-scan-quota.json');
      if (fs.existsSync(filePath)) {
        const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8')) as Partial<ScanGuardState>;
        if (parsed && parsed.ipDaily && typeof parsed.ipDaily === 'object') {
          state.ipDaily = { ...parsed.ipDaily, ...state.ipDaily };
        }
        if (parsed?.globalDaily && typeof parsed.globalDaily.dateKey === 'string') {
          state.globalDaily = parsed.globalDaily;
        }
      }
    } catch {
      // ignore disk errors on edge/workerd
    }
  }

  return state;
}

function persistGuardState(state: ScanGuardState) {
  if (process.env.NODE_ENV !== 'development') return;
  try {
    const req = eval('require') as NodeRequire;
    const fs = req('node:fs') as typeof import('node:fs');
    const path = req('node:path') as typeof import('node:path');
    const dir = path.join(process.cwd(), '.next', 'cache');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(
      path.join(dir, 'mama-scan-quota.json'),
      JSON.stringify({
        ipDaily: state.ipDaily,
        globalDaily: state.globalDaily,
      }),
      'utf8'
    );
  } catch {
    // ignore disk errors
  }
}

function normalizeIp(ip: string): string {
  const clean = ip.trim();
  if (!clean || clean === '::1' || clean === '::ffff:127.0.0.1' || clean === 'localhost') {
    return '127.0.0.1';
  }
  if (clean.startsWith('::ffff:')) return clean.slice(7).slice(0, 64);
  return clean.slice(0, 64);
}

/**
 * Extracts client IP strictly from edge-controlled headers so users cannot spoof their IP.
 * - Cloudflare Workers overwrites `cf-connecting-ip`.
 * - `x-real-ip` is only trusted when `TRUST_PROXY_IP_HEADERS === 'true'`.
 * - `x-forwarded-for` is ignored by default; if `TRUST_X_FORWARDED_FOR === 'true'`, uses ONLY the rightmost hop.
 */
export function extractClientIp(req: NextRequest): string {
  const cfIp = req.headers.get('cf-connecting-ip')?.trim();
  if (cfIp) return normalizeIp(cfIp);

  if (process.env.TRUST_PROXY_IP_HEADERS === 'true') {
    const realIp = req.headers.get('x-real-ip')?.trim();
    if (realIp) return normalizeIp(realIp);
  }

  if (process.env.TRUST_X_FORWARDED_FOR === 'true') {
    const forwarded = req.headers.get('x-forwarded-for');
    if (forwarded) {
      const parts = forwarded
        .split(',')
        .map((p) => p.trim())
        .filter(Boolean);
      const trustedHop = parts[parts.length - 1];
      if (trustedHop) return normalizeIp(trustedHop);
    }
  }

  return '127.0.0.1';
}

export async function hashClientIp(rawIp: string): Promise<string> {
  const salt = (process.env.SCAN_QUOTA_SALT || 'mama-dish-scan-quota-v1').trim();
  const data = new TextEncoder().encode(`${salt}:${normalizeIp(rawIp)}`);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

function pruneExpired(map: Record<string, QuotaEntry>, windowMs: number, now: number) {
  for (const [k, v] of Object.entries(map)) {
    if (!v || now - v.windowStart > windowMs) {
      delete map[k];
    }
  }
}

export function getIpDailyScansUsed(ipHash: string): number {
  const state = getGuardState();
  const now = Date.now();
  const entry = state.ipDaily[ipHash];
  if (!entry || now - entry.windowStart > IP_WINDOW_MS) {
    if (entry) {
      delete state.ipDaily[ipHash];
      persistGuardState(state);
    }
    return 0;
  }
  return Math.max(0, entry.count || 0);
}

export function getGlobalDailyScansUsed(now = Date.now()): number {
  const state = getGuardState();
  const today = utcDateKey(now);
  if (!state.globalDaily || state.globalDaily.dateKey !== today) {
    return 0;
  }
  return Math.max(0, state.globalDaily.count || 0);
}

export function recordIpAndGlobalScan(ipHash: string, now = Date.now()): {
  ipScansUsed: number;
  globalScansUsed: number;
} {
  const state = getGuardState();
  pruneExpired(state.ipDaily, IP_WINDOW_MS, now);

  const existing = state.ipDaily[ipHash];
  const nextIp: QuotaEntry =
    existing && now - existing.windowStart <= IP_WINDOW_MS
      ? {
          count: (existing.count || 0) + 1,
          windowStart: existing.windowStart,
          updatedAt: now,
        }
      : {
          count: 1,
          windowStart: now,
          updatedAt: now,
        };
  state.ipDaily[ipHash] = nextIp;

  const today = utcDateKey(now);
  const nextGlobal: GlobalDailyEntry =
    state.globalDaily && state.globalDaily.dateKey === today
      ? {
          dateKey: today,
          count: (state.globalDaily.count || 0) + 1,
          updatedAt: now,
        }
      : {
          dateKey: today,
          count: 1,
          updatedAt: now,
        };
  state.globalDaily = nextGlobal;

  persistGuardState(state);
  return {
    ipScansUsed: nextIp.count,
    globalScansUsed: nextGlobal.count,
  };
}

export function syncCapFloors(opts: {
  ipHash: string;
  ipFloor?: number;
  globalFloor?: number;
}): void {
  const state = getGuardState();
  const now = Date.now();
  let changed = false;

  if (typeof opts.ipFloor === 'number' && Number.isFinite(opts.ipFloor)) {
    const cur = getIpDailyScansUsed(opts.ipHash);
    if (opts.ipFloor > cur) {
      state.ipDaily[opts.ipHash] = {
        count: Math.floor(opts.ipFloor),
        windowStart: state.ipDaily[opts.ipHash]?.windowStart || now,
        updatedAt: now,
      };
      changed = true;
    }
  }

  if (typeof opts.globalFloor === 'number' && Number.isFinite(opts.globalFloor)) {
    const today = utcDateKey(now);
    const cur = getGlobalDailyScansUsed(now);
    if (opts.globalFloor > cur) {
      state.globalDaily = {
        dateKey: today,
        count: Math.floor(opts.globalFloor),
        updatedAt: now,
      };
      changed = true;
    }
  }

  if (changed) persistGuardState(state);
}

export function checkAndHitScanBurst(ipHash: string): {
  allowed: boolean;
  retryAfterSec: number;
} {
  const state = getGuardState();
  const now = Date.now();
  pruneExpired(state.burstIp, BURST_WINDOW_MS, now);
  const entry = state.burstIp[ipHash];
  if (!entry || now - entry.windowStart > BURST_WINDOW_MS) {
    state.burstIp[ipHash] = { count: 1, windowStart: now, updatedAt: now };
    return { allowed: true, retryAfterSec: 0 };
  }
  if (entry.count >= MAX_BURST_PER_MIN) {
    const retryAfterSec = Math.max(
      1,
      Math.ceil((BURST_WINDOW_MS - (now - entry.windowStart)) / 1000)
    );
    return { allowed: false, retryAfterSec };
  }
  entry.count += 1;
  entry.updatedAt = now;
  return { allowed: true, retryAfterSec: 0 };
}

export function tryAcquireScanSlot(lockKey: string): boolean {
  const state = getGuardState();
  const active = state.inflight[lockKey] || 0;
  if (active >= 1) return false;
  state.inflight[lockKey] = active + 1;
  return true;
}

export function releaseScanSlot(lockKey: string): void {
  const state = getGuardState();
  const active = state.inflight[lockKey] || 0;
  if (active <= 1) {
    delete state.inflight[lockKey];
  } else {
    state.inflight[lockKey] = active - 1;
  }
}

export type ScanBlockReason =
  | null
  | 'DAILY_CAP_REACHED'
  | 'IP_DAILY_CAP_REACHED'
  | 'SCAN_LIMIT_REACHED';

export function evaluateScanQuota(opts: {
  isPro: boolean;
  actorScansUsed: number;
  ipScansUsed: number;
  globalScansUsed: number;
  freeGuestLimit: number;
  dailyIpCap: number;
  dailyGlobalCap: number;
}): {
  allowed: boolean;
  blockReason: ScanBlockReason;
  actorScansUsed: number;
  scansRemaining: number;
  limitReached: boolean;
  ipCapReached: boolean;
  globalCapReached: boolean;
} {
  const actorScansUsed = Math.max(0, Math.floor(opts.actorScansUsed || 0));
  const ipScansUsed = Math.max(0, Math.floor(opts.ipScansUsed || 0));
  const globalScansUsed = Math.max(0, Math.floor(opts.globalScansUsed || 0));

  const globalCapReached = globalScansUsed >= opts.dailyGlobalCap;
  const ipCapReached = ipScansUsed >= opts.dailyIpCap;
  const limitReached = !opts.isPro && actorScansUsed >= opts.freeGuestLimit;
  const scansRemaining = opts.isPro ? 999 : Math.max(0, opts.freeGuestLimit - actorScansUsed);

  let blockReason: ScanBlockReason = null;
  if (globalCapReached) {
    blockReason = 'DAILY_CAP_REACHED';
  } else if (ipCapReached) {
    blockReason = 'IP_DAILY_CAP_REACHED';
  } else if (limitReached) {
    blockReason = 'SCAN_LIMIT_REACHED';
  }

  return {
    allowed: blockReason === null,
    blockReason,
    actorScansUsed,
    scansRemaining,
    limitReached,
    ipCapReached,
    globalCapReached,
  };
}
