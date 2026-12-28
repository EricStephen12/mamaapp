import { NextRequest, NextResponse } from 'next/server';
import { BACKEND_URL } from '@/lib/server/mamaBackend';

export const dynamic = 'force-dynamic';

const ALLOWED_EVENTS = new Set([
  'visit',
  'return_visit',
  'scan_started',
  'pantry_saved',
  'signup',
]);

interface DailyBuckets {
  [dateKey: string]: {
    totals: Record<string, number>;
    bySource: Record<string, Record<string, number>>;
  };
}

declare global {
  // eslint-disable-next-line no-var
  var __mamaFunnelEvents: DailyBuckets | undefined;
  // eslint-disable-next-line no-var
  var __mamaFunnelLoaded: boolean | undefined;
}

function todayUtc(): string {
  return new Date().toISOString().slice(0, 10);
}

function getStore(): DailyBuckets {
  if (!globalThis.__mamaFunnelEvents) {
    globalThis.__mamaFunnelEvents = {};
  }
  if (process.env.NODE_ENV === 'development' && !globalThis.__mamaFunnelLoaded) {
    globalThis.__mamaFunnelLoaded = true;
    try {
      const req = eval('require') as NodeRequire;
      const fs = req('node:fs') as typeof import('node:fs');
      const path = req('node:path') as typeof import('node:path');
      const p = path.join(process.cwd(), '.next', 'cache', 'mama-funnel-events.json');
      if (fs.existsSync(p)) {
        const parsed = JSON.parse(fs.readFileSync(p, 'utf8')) as DailyBuckets;
        if (parsed && typeof parsed === 'object') {
          globalThis.__mamaFunnelEvents = { ...parsed, ...globalThis.__mamaFunnelEvents };
        }
      }
    } catch {
      // ignore
    }
  }
  return globalThis.__mamaFunnelEvents;
}

function persistStore(store: DailyBuckets) {
  if (process.env.NODE_ENV !== 'development') return;
  try {
    const req = eval('require') as NodeRequire;
    const fs = req('node:fs') as typeof import('node:fs');
    const path = req('node:path') as typeof import('node:path');
    const dir = path.join(process.cwd(), '.next', 'cache');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'mama-funnel-events.json'), JSON.stringify(store), 'utf8');
  } catch {
    // ignore
  }
}

function sanitizeSource(raw: unknown): string {
  if (typeof raw !== 'string') return '/';
  const cleaned = raw.split('?')[0].split('#')[0].trim();
  if (!cleaned.startsWith('/')) return '/';
  // Keep only safe URL path characters (no emails, query tokens, or long strings)
  if (!/^\/[a-zA-Z0-9/_-]{0,79}$/.test(cleaned)) return '/';
  return cleaned;
}

/**
 * Privacy-safe aggregate funnel event collector.
 * Strictly drops any extra fields, cookies, IPs, emails, photos, or ingredient lists.
 */
export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as {
    event?: unknown;
    source?: unknown;
    itemCount?: unknown;
  } | null;

  const event = typeof body?.event === 'string' ? body.event.trim() : '';
  if (!ALLOWED_EVENTS.has(event)) {
    return NextResponse.json({ error: 'Invalid event name' }, { status: 400 });
  }

  const source = sanitizeSource(body?.source);
  const itemCount =
    typeof body?.itemCount === 'number' && Number.isFinite(body.itemCount)
      ? Math.max(0, Math.min(200, Math.round(body.itemCount)))
      : null;

  const dateKey = todayUtc();
  const store = getStore();
  if (!store[dateKey]) {
    store[dateKey] = { totals: {}, bySource: {} };
  }
  const day = store[dateKey];
  day.totals[event] = (day.totals[event] || 0) + 1;
  if (!day.bySource[source]) day.bySource[source] = {};
  day.bySource[source][event] = (day.bySource[source][event] || 0) + 1;
  persistStore(store);

  // Best-effort non-blocking forward to backend DB aggregate table (no user ID / cookie / IP)
  if (process.env.NODE_ENV === 'production') {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1500);
    fetch(`${BACKEND_URL}/api/events`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ event, source, itemCount }),
      signal: controller.signal,
    })
      .catch(() => {})
      .finally(() => clearTimeout(timer));
  }

  return NextResponse.json({ ok: true });
}

/**
 * Aggregate counts only (requires MAMA_STATS_SECRET in production).
 */
export async function GET(req: NextRequest) {
  if (process.env.NODE_ENV === 'production') {
    const secret = (process.env.MAMA_STATS_SECRET || '').trim();
    const provided = req.headers.get('x-mama-stats-secret')?.trim() || '';
    if (!secret || provided !== secret) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
  }
  return NextResponse.json({ ok: true, days: getStore() });
}
