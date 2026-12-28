import { NextRequest, NextResponse } from 'next/server';
import { verifyWebAdminRequest } from '@/lib/server/adminAuth';
import { getLocalFunnelStore, persistLocalFunnelStore } from '@/lib/server/funnelStore';
import { BACKEND_URL } from '@/lib/server/mamaBackend';

export const dynamic = 'force-dynamic';

const ALLOWED_EVENTS = new Set([
  'visit',
  'return_visit',
  'scan_started',
  'pantry_saved',
  'budget_started',
  'meal_ate',
  'meal_saved',
  'mama_chat',
  'paywall_viewed',
  'paywall_cta_clicked',
  'signup',
]);

const TZ_TO_GEO: Record<string, { country: string; city?: string }> = {
  'Africa/Lagos': { country: 'NG', city: 'Lagos' },
  'Africa/Accra': { country: 'GH', city: 'Accra' },
  'Africa/Nairobi': { country: 'KE', city: 'Nairobi' },
  'Africa/Johannesburg': { country: 'ZA', city: 'Johannesburg' },
  'Africa/Cairo': { country: 'EG', city: 'Cairo' },
  'Africa/Casablanca': { country: 'MA', city: 'Casablanca' },
  'Africa/Douala': { country: 'CM', city: 'Douala' },
  'Africa/Abidjan': { country: 'CI', city: 'Abidjan' },
  'Africa/Dakar': { country: 'SN', city: 'Dakar' },
  'Africa/Kampala': { country: 'UG', city: 'Kampala' },
  'Africa/Dar_es_Salaam': { country: 'TZ', city: 'Dar es Salaam' },
  'Africa/Kigali': { country: 'RW', city: 'Kigali' },
  'Africa/Addis_Ababa': { country: 'ET', city: 'Addis Ababa' },
  'Europe/London': { country: 'GB', city: 'London' },
  'Europe/Dublin': { country: 'IE', city: 'Dublin' },
  'Europe/Paris': { country: 'FR', city: 'Paris' },
  'Europe/Berlin': { country: 'DE', city: 'Berlin' },
  'Europe/Amsterdam': { country: 'NL', city: 'Amsterdam' },
  'Europe/Madrid': { country: 'ES', city: 'Madrid' },
  'Europe/Rome': { country: 'IT', city: 'Rome' },
  'Europe/Lisbon': { country: 'PT', city: 'Lisbon' },
  'Europe/Stockholm': { country: 'SE', city: 'Stockholm' },
  'America/New_York': { country: 'US', city: 'New York' },
  'America/Chicago': { country: 'US', city: 'Chicago' },
  'America/Denver': { country: 'US', city: 'Denver' },
  'America/Los_Angeles': { country: 'US', city: 'Los Angeles' },
  'America/Phoenix': { country: 'US', city: 'Phoenix' },
  'America/Toronto': { country: 'CA', city: 'Toronto' },
  'America/Vancouver': { country: 'CA', city: 'Vancouver' },
  'America/Jamaica': { country: 'JM', city: 'Kingston' },
  'America/Port_of_Spain': { country: 'TT', city: 'Port of Spain' },
  'America/Sao_Paulo': { country: 'BR', city: 'Sao Paulo' },
  'America/Mexico_City': { country: 'MX', city: 'Mexico City' },
  'Asia/Dubai': { country: 'AE', city: 'Dubai' },
  'Asia/Riyadh': { country: 'SA', city: 'Riyadh' },
  'Asia/Kolkata': { country: 'IN', city: 'Mumbai' },
  'Asia/Karachi': { country: 'PK', city: 'Karachi' },
  'Australia/Sydney': { country: 'AU', city: 'Sydney' },
  'Australia/Melbourne': { country: 'AU', city: 'Melbourne' },
};

function todayUtc(): string {
  return new Date().toISOString().slice(0, 10);
}

function sanitizeSource(raw: unknown): string {
  if (typeof raw !== 'string') return '/';
  const cleaned = raw.split('?')[0].split('#')[0].trim();
  if (!cleaned.startsWith('/')) return '/';
  if (!/^\/[a-zA-Z0-9/_-]{0,79}$/.test(cleaned)) return '/';
  return cleaned;
}

function cleanIso2(raw?: string | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const c = raw.trim().toUpperCase();
  if (/^[A-Z]{2}$/.test(c) && c !== 'XX' && c !== 'T1') return c;
  return null;
}

function cleanCity(raw?: string | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  let decoded = raw.trim();
  try {
    if (decoded.includes('%')) decoded = decodeURIComponent(decoded);
  } catch {
    // ignore
  }
  const clean = decoded.replace(/[^\p{L}\p{N}\s.'-]/gu, '').trim();
  if (clean.length < 2) return null;
  return clean.slice(0, 48);
}

/**
 * Extracts coarse, privacy-safe visitor Country + City from Cloudflare Workers (`cf` / headers)
 * with browser timezone / Accept-Language fallback on localhost. Zero raw IPs stored.
 */
function extractVisitorGeo(
  req: NextRequest,
  tzHint?: unknown
): { country: string | null; city: string | null } {
  const cfSym = Symbol.for('__cloudflare-context__');
  const globalCf = (
    globalThis as unknown as Record<symbol, { cf?: { country?: string; city?: string; region?: string } } | undefined>
  )[cfSym]?.cf;
  const reqCf = (
    req as unknown as { cf?: { country?: string; city?: string; region?: string } }
  ).cf;
  const cf = reqCf || globalCf;

  const h = req.headers;
  let country =
    cleanIso2(cf?.country) ||
    cleanIso2(h.get('cf-ipcountry')) ||
    cleanIso2(h.get('x-vercel-ip-country')) ||
    cleanIso2(h.get('cloudfront-viewer-country')) ||
    cleanIso2(h.get('x-country-code'));

  let city =
    cleanCity(cf?.city) ||
    cleanCity(h.get('cf-ipcity')) ||
    cleanCity(h.get('x-vercel-ip-city')) ||
    cleanCity(cf?.region) ||
    cleanCity(h.get('cf-region'));

  if (!country && typeof tzHint === 'string' && TZ_TO_GEO[tzHint.trim()]) {
    const mapped = TZ_TO_GEO[tzHint.trim()];
    country = mapped.country;
    if (!city && mapped.city) city = mapped.city;
  }

  if (!country) {
    const acceptLang = h.get('accept-language') || '';
    const m = acceptLang.match(/\b[a-z]{2,3}[-_]([A-Za-z]{2})\b/);
    if (m?.[1]) country = cleanIso2(m[1]);
  }

  return { country, city };
}

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as {
    event?: unknown;
    source?: unknown;
    itemCount?: unknown;
    tz?: unknown;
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
  const { country, city } = extractVisitorGeo(req, body?.tz);

  const dateKey = todayUtc();
  const store = getLocalFunnelStore();
  if (!store[dateKey]) {
    store[dateKey] = { totals: {}, bySource: {}, byCountry: {}, byCity: {} };
  }
  const day = store[dateKey];
  if (!day.byCountry) day.byCountry = {};
  if (!day.byCity) day.byCity = {};

  day.totals[event] = (day.totals[event] || 0) + 1;
  if (!day.bySource[source]) day.bySource[source] = {};
  day.bySource[source][event] = (day.bySource[source][event] || 0) + 1;

  if (country) {
    if (!day.byCountry[country]) day.byCountry[country] = {};
    day.byCountry[country][event] = (day.byCountry[country][event] || 0) + 1;
  }
  if (city && country) {
    const cityKey = `${city}::${country}`;
    if (!day.byCity[cityKey]) day.byCity[cityKey] = {};
    day.byCity[cityKey][event] = (day.byCity[cityKey][event] || 0) + 1;
  }

  persistLocalFunnelStore(store);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4500);
  try {
    await fetch(`${BACKEND_URL}/api/events`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ event, source, itemCount, country, city }),
      signal: controller.signal,
      cache: 'no-store',
    });
  } catch {
    // non-fatal: local/edge bucket still recorded the event
  } finally {
    clearTimeout(timer);
  }

  return NextResponse.json({ ok: true });
}

export async function GET(req: NextRequest) {
  const admin = await verifyWebAdminRequest(req);
  if (!admin.authorized) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }
  return NextResponse.json({ ok: true, days: getLocalFunnelStore() });
}
