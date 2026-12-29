import { NextRequest, NextResponse } from 'next/server';
import { WEB_AI_CONFIG } from '@/lib/server/aiConfig';
import { getRuntimeAdminKey, verifyWebAdminRequest } from '@/lib/server/adminAuth';
import { getLocalFunnelStore } from '@/lib/server/funnelStore';
import { getLocalFallbackSnapshots } from '@/lib/server/kitchenStateStore';
import { BACKEND_URL } from '@/lib/server/mamaBackend';
import { getGlobalDailyScansUsed } from '@/lib/server/scanGuard';

export const dynamic = 'force-dynamic';

export type AnalyticsRangeId = 'daily' | 'weekly' | 'monthly' | 'yearly' | 'lifetime';

export interface PeriodSummaryBucket {
  visits: number;
  newVisits: number;
  returnVisits: number;
  scans: number;
  pantriesSaved: number;
  budgetsStarted: number;
  mealsAte: number;
  mealsSaved: number;
  mamaChats: number;
  paywallViews: number;
  paywallClicks: number;
  signups: number;
}

export interface AdminAnalyticsPayload {
  ok: boolean;
  storageSource: 'postgres' | 'dev_fallback';
  backendWarning?: string;
  generatedAt: string;
  range: AnalyticsRangeId;
  timelineGranularity: 'day' | 'month';
  periodSummaries: Record<AnalyticsRangeId, PeriodSummaryBucket>;
  revenue: {
    activeProUsers: number;
    estMrrUsd: number;
    estMrrNgn: number;
    estArrUsd: number;
    proByCountry: Array<{ country: string; count: number; estMrrUsd: number }>;
    estScanCostLifetimeUsd: number;
    estChatCostLifetimeUsd: number;
    estMonthlyVariableAiUsd: number;
    rapidApiMonthlyUsd: number;
    estNetMonthlyUsd: number;
    actualRevenue?: {
      todayUsd: number;
      weekUsd: number;
      monthUsd: number;
      yearUsd: number;
      lifetimeUsd: number;
      completedPayments: number;
    };
  };
  users: {
    totalRegistered: number;
    totalGuests: number;
    totalPro: number;
    signupsToday: number;
    signups7d: number;
    signups30d: number;
    signups365d: number;
    activeToday: number;
    active7d: number;
    active30d: number;
    atFreeScanLimit: number;
    totalScansUsedAllTime: number;
  };
  quotas: {
    todayGlobalScans: number;
    dailyGlobalScanCap: number;
    dailyIpScanCap: number;
    freeScanLimit: number;
  };
  kitchen: {
    usersWithPantry: number;
    totalPantryItems: number;
    mealsCookedCount: number;
    mealsPlannedCount: number;
    savedMealsCount: number;
    mamaMemoriesCount: number;
    pushSubscribersCount: number;
    customPricesCount: number;
    cachedVideoPoolsCount: number;
  };
  topCountries: Array<{
    country: string;
    countryName: string;
    accounts: number;
    guests: number;
    proCount?: number;
    total: number;
  }>;
  goalBreakdown: Array<{ goal: string; count: number }>;
  topPantryIngredients: Array<{ name: string; count: number }>;
  topDishes: Array<{ title: string; cookedCount: number; savedCount: number }>;
  funnel: {
    totals: Record<string, number>;
    daily: Array<{ dateKey: string } & Record<string, string | number>>;
    topSources: Array<{
      source: string;
      visits: number;
      returnVisits: number;
      scans: number;
      pantrySaved: number;
      mealsAte: number;
      signups: number;
    }>;
    visitCountries?: Array<{
      country: string;
      countryName: string;
      visits: number;
      scans: number;
      signups: number;
    }>;
    visitCities?: Array<{
      city: string;
      country: string;
      visits: number;
      scans: number;
      signups: number;
    }>;
  };
}

const PRO_MONTHLY_USD_BY_COUNTRY: Record<string, number> = {
  NG: 1.23,
  US: 1.99,
  GB: 2.52,
  CA: 1.8,
  GH: 1.45,
  KE: 1.54,
  ZA: 1.92,
};

function parseRange(rawRange?: string | null): AnalyticsRangeId {
  const r = (rawRange || '').trim().toLowerCase();
  if (r === 'daily' || r === 'weekly' || r === 'monthly' || r === 'yearly' || r === 'lifetime') {
    return r;
  }
  return 'monthly';
}

function utcDateKeyOffset(daysAgo: number): string {
  const now = new Date();
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - daysAgo));
  return d.toISOString().slice(0, 10);
}

function buildRecentUtcDateKeys(days: number): string[] {
  const keys: string[] = [];
  for (let i = days - 1; i >= 0; i--) keys.push(utcDateKeyOffset(i));
  return keys;
}

function buildRecentUtcMonthKeys(months: number): string[] {
  const keys: string[] = [];
  const now = new Date();
  for (let i = months - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    keys.push(d.toISOString().slice(0, 7));
  }
  return keys;
}

function countryDisplayName(code: string): string {
  try {
    const dn = new Intl.DisplayNames(['en'], { type: 'region' });
    return dn.of(code.toUpperCase()) || code.toUpperCase();
  } catch {
    return code.toUpperCase();
  }
}

function emptyPeriodSummary(): PeriodSummaryBucket {
  return {
    visits: 0,
    newVisits: 0,
    returnVisits: 0,
    scans: 0,
    pantriesSaved: 0,
    budgetsStarted: 0,
    mealsAte: 0,
    mealsSaved: 0,
    mamaChats: 0,
    paywallViews: 0,
    paywallClicks: 0,
    signups: 0,
  };
}

function addEventToBucket(b: PeriodSummaryBucket, event: string, n: number) {
  if (event === 'visit') {
    b.newVisits += n;
    b.visits += n;
  } else if (event === 'return_visit') {
    b.returnVisits += n;
    b.visits += n;
  } else if (event === 'scan_started') b.scans += n;
  else if (event === 'pantry_saved') b.pantriesSaved += n;
  else if (event === 'budget_started') b.budgetsStarted += n;
  else if (event === 'meal_ate') b.mealsAte += n;
  else if (event === 'meal_saved') b.mealsSaved += n;
  else if (event === 'mama_chat') b.mamaChats += n;
  else if (event === 'paywall_viewed') b.paywallViews += n;
  else if (event === 'paywall_cta_clicked') b.paywallClicks += n;
  else if (event === 'signup') b.signups += n;
}

function buildLocalFallbackAnalytics(
  range: AnalyticsRangeId,
  backendWarning?: string
): AdminAnalyticsPayload {
  const todayKey = utcDateKeyOffset(0);
  const weekMinKey = utcDateKeyOffset(6);
  const monthMinKey = utcDateKeyOffset(29);
  const yearMinKey = utcDateKeyOffset(364);
  const activeMinKey =
    range === 'daily'
      ? todayKey
      : range === 'weekly'
      ? weekMinKey
      : range === 'monthly'
      ? monthMinKey
      : range === 'yearly'
      ? yearMinKey
      : '2020-01-01';

  const snaps = getLocalFallbackSnapshots();
  const funnelStore = getLocalFunnelStore();

  let totalRegistered = 0;
  let totalGuests = 0;
  let totalPro = 0;
  let atFreeScanLimit = 0;
  let totalScansUsedAllTime = 0;
  let usersWithPantry = 0;
  let totalPantryItems = 0;
  let mealsCookedCount = 0;
  let mealsPlannedCount = 0;
  let savedMealsCount = 0;
  let mamaMemoriesCount = 0;
  let customPricesCount = 0;

  const countryMap = new Map<
    string,
    { country: string; countryName: string; accounts: number; guests: number; proCount: number; total: number }
  >();
  const proCountryMap = new Map<string, number>();
  const goalMap = new Map<string, number>();
  const ingMap = new Map<string, number>();
  const dishMap = new Map<string, { title: string; cookedCount: number; savedCount: number }>();

  for (const s of snaps) {
    if (s.actor.isGuest) totalGuests += 1;
    else totalRegistered += 1;
    const cCode = (s.actor.country || 'US').toUpperCase();
    if (s.actor.isPro) {
      totalPro += 1;
      proCountryMap.set(cCode, (proCountryMap.get(cCode) || 0) + 1);
    }
    const used = s.actor.scansUsed || 0;
    totalScansUsedAllTime += used;
    if (!s.actor.isPro && used >= WEB_AI_CONFIG.freeGuestScanLimit) {
      atFreeScanLimit += 1;
    }

    const cEntry = countryMap.get(cCode) || {
      country: cCode,
      countryName: s.actor.countryName || cCode,
      accounts: 0,
      guests: 0,
      proCount: 0,
      total: 0,
    };
    if (s.actor.isGuest) cEntry.guests += 1;
    else cEntry.accounts += 1;
    if (s.actor.isPro) cEntry.proCount += 1;
    cEntry.total += 1;
    countryMap.set(cCode, cEntry);

    const gKey = s.actor.bodyGoal || 'balanced';
    goalMap.set(gKey, (goalMap.get(gKey) || 0) + 1);

    if (s.pantry.length > 0) {
      usersWithPantry += 1;
      totalPantryItems += s.pantry.length;
      for (const item of s.pantry) {
        const clean = item.name.trim().toLowerCase();
        if (clean) ingMap.set(clean, (ingMap.get(clean) || 0) + 1);
      }
    }

    for (const cal of s.calendar) {
      if (cal.status === 'planned') mealsPlannedCount += 1;
      else {
        mealsCookedCount += 1;
        const k = cal.dishTitle.toLowerCase();
        const cur = dishMap.get(k) || { title: cal.dishTitle, cookedCount: 0, savedCount: 0 };
        cur.cookedCount += 1;
        dishMap.set(k, cur);
      }
    }

    savedMealsCount += s.savedMeals.length;
    for (const sm of s.savedMeals) {
      const k = sm.title.toLowerCase();
      const cur = dishMap.get(k) || { title: sm.title, cookedCount: 0, savedCount: 0 };
      cur.savedCount += 1;
      dishMap.set(k, cur);
    }

    mamaMemoriesCount += s.memories.length;
    customPricesCount += (s.itemPrices || []).length;
  }

  const periodSummaries: Record<AnalyticsRangeId, PeriodSummaryBucket> = {
    daily: emptyPeriodSummary(),
    weekly: emptyPeriodSummary(),
    monthly: emptyPeriodSummary(),
    yearly: emptyPeriodSummary(),
    lifetime: emptyPeriodSummary(),
  };

  const groupByMonth = range === 'yearly' || range === 'lifetime';
  const timelineKeys =
    range === 'daily'
      ? [todayKey]
      : range === 'weekly'
      ? buildRecentUtcDateKeys(7)
      : range === 'monthly'
      ? buildRecentUtcDateKeys(30)
      : buildRecentUtcMonthKeys(12);

  const timelineMap = new Map<string, Record<string, number>>();
  for (const k of timelineKeys) timelineMap.set(k, {});

  const totals: Record<string, number> = {};
  const sourceAgg = new Map<
    string,
    {
      source: string;
      visits: number;
      returnVisits: number;
      scans: number;
      pantrySaved: number;
      mealsAte: number;
      signups: number;
    }
  >();
  const visitCountryAgg = new Map<
    string,
    { country: string; countryName: string; visits: number; scans: number; signups: number }
  >();
  const visitCityAgg = new Map<
    string,
    { city: string; country: string; visits: number; scans: number; signups: number }
  >();

  for (const [dk, day] of Object.entries(funnelStore)) {
    for (const [ev, cnt] of Object.entries(day.totals || {})) {
      addEventToBucket(periodSummaries.lifetime, ev, cnt);
      if (dk >= yearMinKey) addEventToBucket(periodSummaries.yearly, ev, cnt);
      if (dk >= monthMinKey) addEventToBucket(periodSummaries.monthly, ev, cnt);
      if (dk >= weekMinKey) addEventToBucket(periodSummaries.weekly, ev, cnt);
      if (dk === todayKey) addEventToBucket(periodSummaries.daily, ev, cnt);

      if (dk >= activeMinKey) {
        totals[ev] = (totals[ev] || 0) + cnt;
        const bucketKey = groupByMonth ? dk.slice(0, 7) : dk;
        const bucket = timelineMap.get(bucketKey) || {};
        bucket[ev] = (bucket[ev] || 0) + cnt;
        timelineMap.set(bucketKey, bucket);
      }
    }

    if (dk >= activeMinKey) {
      for (const [src, evMap] of Object.entries(day.bySource || {})) {
        const cur = sourceAgg.get(src) || {
          source: src,
          visits: 0,
          returnVisits: 0,
          scans: 0,
          pantrySaved: 0,
          mealsAte: 0,
          signups: 0,
        };
        cur.visits += evMap.visit || 0;
        cur.returnVisits += evMap.return_visit || 0;
        cur.scans += evMap.scan_started || 0;
        cur.pantrySaved += evMap.pantry_saved || 0;
        cur.mealsAte += evMap.meal_ate || 0;
        cur.signups += evMap.signup || 0;
        sourceAgg.set(src, cur);
      }

      for (const [code, evMap] of Object.entries(day.byCountry || {})) {
        const up = code.toUpperCase();
        const cur = visitCountryAgg.get(up) || {
          country: up,
          countryName: countryDisplayName(up),
          visits: 0,
          scans: 0,
          signups: 0,
        };
        cur.visits += (evMap.visit || 0) + (evMap.return_visit || 0);
        cur.scans += evMap.scan_started || 0;
        cur.signups += evMap.signup || 0;
        visitCountryAgg.set(up, cur);
      }

      for (const [cityKey, evMap] of Object.entries(day.byCity || {})) {
        const [city, country] = cityKey.split('::');
        if (!city) continue;
        const cur = visitCityAgg.get(cityKey) || {
          city,
          country: country || '',
          visits: 0,
          scans: 0,
          signups: 0,
        };
        cur.visits += (evMap.visit || 0) + (evMap.return_visit || 0);
        cur.scans += evMap.scan_started || 0;
        cur.signups += evMap.signup || 0;
        visitCityAgg.set(cityKey, cur);
      }
    }
  }

  let estMrrUsd = 0;
  const proByCountry = Array.from(proCountryMap.entries()).map(([country, count]) => {
    const unit = PRO_MONTHLY_USD_BY_COUNTRY[country] ?? 1.99;
    const mrr = Number((count * unit).toFixed(2));
    estMrrUsd += mrr;
    return { country, count, estMrrUsd: mrr };
  });
  estMrrUsd = Number(estMrrUsd.toFixed(2));
  const estMonthlyVariableAiUsd = Number(
    (periodSummaries.monthly.scans * 0.01 + periodSummaries.monthly.mamaChats * 0.0006).toFixed(2)
  );

  const orderedTimelineKeys = Array.from(timelineMap.keys()).sort();

  return {
    ok: true,
    storageSource: 'dev_fallback',
    ...(backendWarning ? { backendWarning } : {}),
    generatedAt: new Date().toISOString(),
    range,
    timelineGranularity: groupByMonth ? 'month' : 'day',
    periodSummaries,
    revenue: {
      activeProUsers: totalPro,
      estMrrUsd,
      estMrrNgn: Math.round(estMrrUsd * 1550),
      estArrUsd: Number((estMrrUsd * 12).toFixed(2)),
      proByCountry,
      estScanCostLifetimeUsd: Number((totalScansUsedAllTime * 0.01).toFixed(2)),
      estChatCostLifetimeUsd: Number((periodSummaries.lifetime.mamaChats * 0.0006).toFixed(2)),
      estMonthlyVariableAiUsd,
      rapidApiMonthlyUsd: 10,
      estNetMonthlyUsd: Number((estMrrUsd - 10 - estMonthlyVariableAiUsd).toFixed(2)),
    },
    users: {
      totalRegistered,
      totalGuests,
      totalPro,
      signupsToday: periodSummaries.daily.signups,
      signups7d: periodSummaries.weekly.signups,
      signups30d: periodSummaries.monthly.signups,
      signups365d: periodSummaries.yearly.signups,
      activeToday: snaps.length,
      active7d: snaps.length,
      active30d: snaps.length,
      atFreeScanLimit,
      totalScansUsedAllTime,
    },
    quotas: {
      todayGlobalScans: getGlobalDailyScansUsed(),
      dailyGlobalScanCap: WEB_AI_CONFIG.dailyGlobalScanCap,
      dailyIpScanCap: WEB_AI_CONFIG.dailyIpScanCap,
      freeScanLimit: WEB_AI_CONFIG.freeGuestScanLimit,
    },
    kitchen: {
      usersWithPantry,
      totalPantryItems,
      mealsCookedCount,
      mealsPlannedCount,
      savedMealsCount,
      mamaMemoriesCount,
      pushSubscribersCount: 0,
      customPricesCount,
      cachedVideoPoolsCount: 0,
    },
    topCountries: Array.from(countryMap.values()).sort((a, b) => b.total - a.total),
    goalBreakdown: Array.from(goalMap.entries())
      .map(([goal, count]) => ({ goal, count }))
      .sort((a, b) => b.count - a.count),
    topPantryIngredients: Array.from(ingMap.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 12),
    topDishes: Array.from(dishMap.values())
      .sort((a, b) => b.cookedCount * 2 + b.savedCount - (a.cookedCount * 2 + a.savedCount))
      .slice(0, 10),
    funnel: {
      totals,
      daily: orderedTimelineKeys.map((dk) => ({
        dateKey: dk,
        ...(timelineMap.get(dk) || {}),
      })),
      topSources: Array.from(sourceAgg.values())
        .sort(
          (a, b) =>
            b.visits + b.returnVisits + b.scans * 2 - (a.visits + a.returnVisits + a.scans * 2)
        )
        .slice(0, 15),
      visitCountries: Array.from(visitCountryAgg.values())
        .sort((a, b) => b.visits + b.scans - (a.visits + a.scans))
        .slice(0, 15),
      visitCities: Array.from(visitCityAgg.values())
        .sort((a, b) => b.visits + b.scans - (a.visits + a.scans))
        .slice(0, 15),
    },
  };
}

export async function GET(req: NextRequest) {
  const admin = await verifyWebAdminRequest(req);
  if (!admin.authorized) {
    return NextResponse.json(
      {
        ok: false,
        configured: admin.configured,
        error: admin.configured
          ? 'Enter your MAMA_ADMIN_KEY password to unlock Founder Analytics.'
          : 'MAMA_ADMIN_KEY is not configured yet.',
      },
      { status: admin.configured ? 401 : 503 }
    );
  }

  const range = parseRange(req.nextUrl.searchParams.get('range'));
  const adminKey = getRuntimeAdminKey();
  const headers: Record<string, string> = {};
  if (adminKey.length >= 8) {
    headers['X-Mama-Admin-Key'] = adminKey;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 14000);
  try {
    const upstream = await fetch(
      `${BACKEND_URL}/api/admin/analytics?range=${range}`,
      {
        headers,
        signal: controller.signal,
        cache: 'no-store',
      }
    );
    if (upstream.ok) {
      const data = (await upstream.json()) as AdminAnalyticsPayload;
      const edgeGlobalToday = getGlobalDailyScansUsed();
      if (data?.quotas && edgeGlobalToday > data.quotas.todayGlobalScans) {
        data.quotas.todayGlobalScans = edgeGlobalToday;
      }
      return NextResponse.json(data);
    }

    const errJson = (await upstream.json().catch(() => ({}))) as { error?: string };
    const warning =
      upstream.status === 503
        ? errJson.error ||
          'Add the same MAMA_ADMIN_KEY to Render Environment to pull live Neon Postgres database totals.'
        : upstream.status === 403
        ? 'MAMA_ADMIN_KEY on Render does not match Cloudflare — set the exact same password on both.'
        : `Backend returned HTTP ${upstream.status} — showing edge/local metrics meanwhile.`;
    return NextResponse.json(buildLocalFallbackAnalytics(range, warning));
  } catch {
    return NextResponse.json(
      buildLocalFallbackAnalytics(
        range,
        'Render backend is waking up or unreachable — showing edge/local metrics right now. Hit Refresh in a few seconds.'
      )
    );
  } finally {
    clearTimeout(timer);
  }
}
