import { NextResponse } from 'next/server';
import { normalizeCountryCode } from '@/lib/server/geo';

export const dynamic = 'force-dynamic';

/**
 * Current-location country from the visitor's IP.
 * Production: edge geo headers (Cloudflare / Vercel / CloudFront).
 * Local dev (no geo headers): look up the machine's public IP, which is the developer's own location.
 */
export async function GET(request: Request) {
  const h = request.headers;
  const fromHeader = [
    h.get('cf-ipcountry'),
    h.get('x-vercel-ip-country'),
    h.get('cloudfront-viewer-country'),
    h.get('x-country-code'),
  ]
    .map((c) => normalizeCountryCode(c))
    .find(Boolean);

  if (fromHeader) {
    return NextResponse.json({ country: fromHeader, source: 'ip' });
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2500);
  try {
    const res = await fetch('https://ipwho.is/?fields=success,country_code', {
      signal: controller.signal,
      cache: 'no-store',
    });
    const json = (await res.json()) as { success?: boolean; country_code?: string };
    const code = json.success ? normalizeCountryCode(json.country_code) : null;
    if (code) return NextResponse.json({ country: code, source: 'ip' });
  } catch {
    // fall through
  } finally {
    clearTimeout(timer);
  }
  return NextResponse.json({ country: null, source: 'none' });
}
