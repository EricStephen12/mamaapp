'use client';

export type FunnelEventName =
  | 'visit'
  | 'return_visit'
  | 'scan_started'
  | 'pantry_saved'
  | 'budget_started'
  | 'meal_ate'
  | 'meal_saved'
  | 'mama_chat'
  | 'paywall_viewed'
  | 'paywall_cta_clicked'
  | 'signup';

const LAST_VISIT_KEY = 'mama_seen_before_v1';
const SESSION_VISITED_KEY = 'mama_session_visit_v1';
const ENTRY_SOURCE_KEY = 'mama_entry_source_v1';

function cleanSourcePath(raw?: string): string {
  if (!raw) return '/';
  const noQuery = raw.split('?')[0].split('#')[0].trim() || '/';
  return noQuery.slice(0, 80);
}

export function getEntrySource(): string {
  try {
    const saved = sessionStorage.getItem(ENTRY_SOURCE_KEY);
    if (saved) return cleanSourcePath(saved);
  } catch {
    // ignore
  }
  if (typeof window !== 'undefined') return cleanSourcePath(window.location.pathname);
  return '/';
}

export function recordEntrySource(path?: string): void {
  try {
    if (!sessionStorage.getItem(ENTRY_SOURCE_KEY)) {
      const target = cleanSourcePath(
        path || (typeof window !== 'undefined' ? window.location.pathname : '/')
      );
      sessionStorage.setItem(ENTRY_SOURCE_KEY, target);
    }
  } catch {
    // ignore
  }
}

/**
 * Privacy-safe first-party funnel tracker.
 * Never sends photos, ingredients, emails, names, user IDs, or personal details.
 */
export function trackFunnelEvent(
  event: FunnelEventName,
  opts?: { source?: string; itemCount?: number }
): void {
  if (typeof window === 'undefined') return;
  const source = cleanSourcePath(opts?.source || getEntrySource());
  let tz = '';
  try {
    tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
  } catch {
    // ignore
  }
  const payload: { event: FunnelEventName; source: string; itemCount?: number; tz?: string } = {
    event,
    source,
    ...(tz ? { tz: tz.slice(0, 48) } : {}),
  };
  if (typeof opts?.itemCount === 'number' && Number.isFinite(opts.itemCount)) {
    payload.itemCount = Math.max(0, Math.min(200, Math.round(opts.itemCount)));
  }

  try {
    const body = JSON.stringify(payload);
    if (navigator.sendBeacon) {
      const blob = new Blob([body], { type: 'application/json' });
      navigator.sendBeacon('/api/events', blob);
      return;
    }
    void fetch('/api/events', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
      keepalive: true,
    }).catch(() => {});
  } catch {
    // never block UX for analytics
  }
}

export function trackPageVisitOnce(sourcePath?: string): void {
  if (typeof window === 'undefined') return;
  try {
    if (sessionStorage.getItem(SESSION_VISITED_KEY) === '1') return;
    sessionStorage.setItem(SESSION_VISITED_KEY, '1');
    recordEntrySource(sourcePath);

    const seenBefore = localStorage.getItem(LAST_VISIT_KEY) === '1';
    localStorage.setItem(LAST_VISIT_KEY, '1');
    trackFunnelEvent(seenBefore ? 'return_visit' : 'visit', {
      source: sourcePath || window.location.pathname,
    });
  } catch {
    // ignore storage blocks
  }
}
