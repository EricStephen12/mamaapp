import 'server-only';
import { SUPPORTED_COUNTRIES } from '@/lib/countries';
import {
  pickOneRandomPlaceholder,
  pickRandomPlaceholders,
} from '@/lib/placeholders';

const ISO_TO_SUPPORTED: Record<string, string> = {
  // Direct supported countries mapped automatically below; aliases for neighboring ISO codes:
  NZ: 'AU',
  AT: 'DE',
  CH: 'DE',
  BE: 'FR',
  LU: 'FR',
  NO: 'SE',
  DK: 'SE',
  FI: 'SE',
  PL: 'DE',
  CZ: 'DE',
  GR: 'IT',
  QA: 'AE',
  KW: 'AE',
  BH: 'AE',
  OM: 'AE',
  JO: 'EG',
  LB: 'EG',
  TN: 'MA',
  DZ: 'MA',
  BD: 'IN',
  LK: 'IN',
  NP: 'IN',
  SG: 'GB',
  MY: 'GB',
  PH: 'US',
  JP: 'US',
  KR: 'US',
  CO: 'MX',
  AR: 'BR',
  CL: 'MX',
  PE: 'MX',
  BB: 'JM',
  BS: 'JM',
  ZW: 'ZA',
  ZM: 'ZA',
  BW: 'ZA',
  NA: 'ZA',
  BJ: 'NG',
  TG: 'GH',
  SL: 'GH',
  LR: 'GH',
};

const SUPPORTED_SET = new Set(SUPPORTED_COUNTRIES.map((c) => c.id));

export function normalizeCountryCode(raw?: string | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const code = raw.trim().toUpperCase();
  if (code.length !== 2 || code === 'XX' || code === 'T1') return null;
  if (SUPPORTED_SET.has(code)) return code;
  if (ISO_TO_SUPPORTED[code]) return ISO_TO_SUPPORTED[code];
  return null;
}

/**
 * Detects visitor country on first visit BEFORE sign-up/sign-in using:
 * 1. Cloudflare Workers `cf-ipcountry`
 * 2. Vercel / CloudFront / proxy geo headers
 * 3. Browser `Accept-Language` region subtag (e.g. en-US -> US, en-NG -> NG, en-GB -> GB)
 */
export function detectVisitorCountryFromHeaders(headers: Headers): string {
  const headerCandidates = [
    headers.get('cf-ipcountry'),
    headers.get('x-vercel-ip-country'),
    headers.get('cloudfront-viewer-country'),
    headers.get('x-country-code'),
  ];

  for (const candidate of headerCandidates) {
    const match = normalizeCountryCode(candidate);
    if (match) return match;
  }

  const acceptLang = headers.get('accept-language') || '';
  const localeMatches = acceptLang.matchAll(/\b[a-z]{2,3}[-_]([A-Za-z]{2})\b/g);
  for (const m of localeMatches) {
    const match = normalizeCountryCode(m[1]);
    if (match) return match;
  }

  return 'US';
}

export async function getDynamicFoodPhotoPool(): Promise<string[]> {
  return [];
}

export async function getServerRandomPlaceholders(count: number): Promise<string[]> {
  return pickRandomPlaceholders(count);
}

export async function getServerOneRandomPlaceholder(): Promise<string> {
  return pickOneRandomPlaceholder();
}
