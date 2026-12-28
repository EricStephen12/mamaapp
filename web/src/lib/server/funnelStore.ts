import 'server-only';

export interface DailyFunnelBuckets {
  [dateKey: string]: {
    totals: Record<string, number>;
    bySource: Record<string, Record<string, number>>;
    byCountry?: Record<string, Record<string, number>>;
    byCity?: Record<string, Record<string, number>>;
  };
}

declare global {
  // eslint-disable-next-line no-var
  var __mamaFunnelEvents: DailyFunnelBuckets | undefined;
  // eslint-disable-next-line no-var
  var __mamaFunnelLoaded: boolean | undefined;
}

export function getLocalFunnelStore(): DailyFunnelBuckets {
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
        const parsed = JSON.parse(fs.readFileSync(p, 'utf8')) as DailyFunnelBuckets;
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

export function persistLocalFunnelStore(store: DailyFunnelBuckets): void {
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
