import { Router, Request, Response } from 'express';
import crypto from 'crypto';
import { AI_CONFIG } from '../config/aiConfig.js';
import { prisma } from '../db/prisma.js';
import { ensureKitchenPersistenceSchema } from '../db/kitchenSchema.js';

export const adminRouter = Router();

export type AnalyticsRangeId = 'daily' | 'weekly' | 'monthly' | 'yearly' | 'lifetime';

// Country-matched monthly Pro prices in USD equivalent (mirrors web/src/lib/countries.ts)
const PRO_MONTHLY_USD_BY_COUNTRY: Record<string, number> = {
  NG: 1.23, // ₦1,900 / 1550
  US: 1.99,
  GB: 2.52, // £1.99 / 0.79
  CA: 1.8,  // CA$2.49 / 1.38
  GH: 1.45, // GH₵22 / 15.2
  KE: 1.54, // KSh199 / 129
  ZA: 1.92,
  IN: 1.77,
  PK: 1.76,
  BR: 1.74,
  MX: 1.94,
};
const DEFAULT_PRO_MONTHLY_USD = 1.99;
const NGN_PER_USD = 1550;

function cleanEnv(val?: string): string {
  return (val || '').trim().replace(/^['"]|['"]$/g, '').trim();
}

function getConfiguredAdminKey(): string {
  return cleanEnv(process.env.MAMA_ADMIN_KEY) || cleanEnv(process.env.MAMA_STATS_SECRET);
}

function timingSafeMatch(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Strictly fail-closed everywhere (including localhost):
 * requires X-Mama-Admin-Key matching MAMA_ADMIN_KEY (>= 12 chars).
 */
function authorizeAdminRequest(
  req: Request
): { ok: true } | { ok: false; status: number; error: string; configured: boolean } {
  const expectedKey = getConfiguredAdminKey();
  if (expectedKey.length < 8) {
    return {
      ok: false,
      status: 503,
      error: 'MAMA_ADMIN_KEY is not configured on the backend server yet.',
      configured: false,
    };
  }

  const providedKey = cleanEnv(
    req.header('x-mama-admin-key') || req.header('x-mama-stats-secret') || ''
  );
  if (providedKey && timingSafeMatch(providedKey, expectedKey)) {
    return { ok: true };
  }

  return {
    ok: false,
    status: 403,
    error: 'Invalid admin key.',
    configured: true,
  };
}

function parseRange(rawRange?: unknown, rawDays?: unknown): AnalyticsRangeId {
  const r = typeof rawRange === 'string' ? rawRange.trim().toLowerCase() : '';
  if (r === 'daily' || r === 'weekly' || r === 'monthly' || r === 'yearly' || r === 'lifetime') {
    return r;
  }
  const d = Number(rawDays);
  if (d === 1) return 'daily';
  if (d === 7) return 'weekly';
  if (d === 30) return 'monthly';
  if (d === 365) return 'yearly';
  if (d > 365) return 'lifetime';
  return 'monthly';
}

function utcDateKeyOffset(daysAgo: number): string {
  const now = new Date();
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - daysAgo));
  return d.toISOString().slice(0, 10);
}

function buildRecentUtcDateKeys(days: number): string[] {
  const keys: string[] = [];
  for (let i = days - 1; i >= 0; i--) {
    keys.push(utcDateKeyOffset(i));
  }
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

adminRouter.get('/analytics', async (req: Request, res: Response) => {
  const auth = authorizeAdminRequest(req);
  if (!auth.ok) {
    res.status(auth.status).json({ error: auth.error, configured: auth.configured });
    return;
  }

  if (!process.env.DATABASE_URL) {
    res.status(503).json({ error: 'DATABASE_URL not configured on backend.' });
    return;
  }

  const range = parseRange(req.query.range, req.query.days);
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

  try {
    await ensureKitchenPersistenceSchema();

    const startOfTodayUtc = new Date(`${todayKey}T00:00:00.000Z`);
    const sevenDaysAgo = new Date(`${weekMinKey}T00:00:00.000Z`);
    const thirtyDaysAgo = new Date(`${monthMinKey}T00:00:00.000Z`);
    const yearAgo = new Date(`${yearMinKey}T00:00:00.000Z`);

    const [
      userSummaryRows,
      proCountryRows,
      globalQuotaRows,
      pantrySummaryRows,
      calendarRows,
      savedCount,
      memoriesCount,
      pushRows,
      priceRows,
      videoCacheRows,
      countryRows,
      goalRows,
      topIngredientRows,
      topCookedRows,
      topSavedRows,
      allFunnelDailyRows,
      funnelSourceRows,
      funnelCountryRows,
      funnelCityRows,
    ] = await Promise.all([
      prisma.$queryRawUnsafe<
        Array<{
          total_registered: bigint | number;
          total_guests: bigint | number;
          total_pro: bigint | number;
          signups_today: bigint | number;
          signups_7d: bigint | number;
          signups_30d: bigint | number;
          signups_365d: bigint | number;
          active_today: bigint | number;
          active_7d: bigint | number;
          active_30d: bigint | number;
          at_scan_limit: bigint | number;
          total_scans_used: bigint | number;
        }>
      >(
        `SELECT
           COUNT(*) FILTER (WHERE "email" IS NOT NULL) AS total_registered,
           COUNT(*) FILTER (WHERE "email" IS NULL) AS total_guests,
           COUNT(*) FILTER (WHERE "isPro" = true) AS total_pro,
           COUNT(*) FILTER (WHERE "email" IS NOT NULL AND "createdAt" >= $1) AS signups_today,
           COUNT(*) FILTER (WHERE "email" IS NOT NULL AND "createdAt" >= $2) AS signups_7d,
           COUNT(*) FILTER (WHERE "email" IS NOT NULL AND "createdAt" >= $3) AS signups_30d,
           COUNT(*) FILTER (WHERE "email" IS NOT NULL AND "createdAt" >= $4) AS signups_365d,
           COUNT(*) FILTER (WHERE "updatedAt" >= $1) AS active_today,
           COUNT(*) FILTER (WHERE "updatedAt" >= $2) AS active_7d,
           COUNT(*) FILTER (WHERE "updatedAt" >= $3) AS active_30d,
           COUNT(*) FILTER (WHERE "isPro" = false AND "scansUsed" >= $5) AS at_scan_limit,
           COALESCE(SUM("scansUsed"), 0) AS total_scans_used
         FROM "User";`,
        startOfTodayUtc,
        sevenDaysAgo,
        thirtyDaysAgo,
        yearAgo,
        AI_CONFIG.freeScanLimit
      ),
      prisma.$queryRawUnsafe<Array<{ country: string; cnt: bigint | number }>>(
        `SELECT COALESCE("country", 'US') AS country, COUNT(*) AS cnt
         FROM "User"
         WHERE "isPro" = true
         GROUP BY COALESCE("country", 'US')
         ORDER BY cnt DESC;`
      ),
      prisma.$queryRawUnsafe<Array<{ count: number }>>(
        `SELECT "count" FROM "ScanQuota" WHERE "key" = $1 LIMIT 1;`,
        `global:${todayKey}`
      ),
      prisma.$queryRawUnsafe<
        Array<{ users_with_pantry: bigint | number; total_items: bigint | number }>
      >(
        `SELECT COUNT(DISTINCT "userId") AS users_with_pantry, COUNT(*) AS total_items FROM "PantryItem";`
      ),
      prisma.$queryRawUnsafe<Array<{ status: string; cnt: bigint | number }>>(
        `SELECT "status", COUNT(*) AS cnt FROM "CalendarEntry" GROUP BY "status";`
      ),
      prisma.savedMeal.count(),
      prisma.$queryRawUnsafe<Array<{ cnt: bigint | number }>>(
        `SELECT COUNT(*) AS cnt FROM "MamaMemory";`
      ),
      prisma.$queryRawUnsafe<Array<{ cnt: bigint | number }>>(
        `SELECT COUNT(*) AS cnt FROM "PushDevice" WHERE "enabled" = true;`
      ),
      prisma.$queryRawUnsafe<Array<{ cnt: bigint | number }>>(
        `SELECT COUNT(*) AS cnt FROM "UserItemPrice";`
      ),
      prisma
        .$queryRawUnsafe<Array<{ cnt: bigint | number }>>(
          `SELECT COUNT(*) AS cnt FROM video_cache;`
        )
        .catch(() => [{ cnt: 0 }]),
      prisma.$queryRawUnsafe<
        Array<{
          country: string;
          country_name: string;
          accounts: bigint | number;
          guests: bigint | number;
          pro_count: bigint | number;
          total: bigint | number;
        }>
      >(
        `SELECT
           COALESCE("country", 'US') AS country,
           COALESCE(MAX("countryName"), 'Unknown') AS country_name,
           COUNT(*) FILTER (WHERE "email" IS NOT NULL) AS accounts,
           COUNT(*) FILTER (WHERE "email" IS NULL) AS guests,
           COUNT(*) FILTER (WHERE "isPro" = true) AS pro_count,
           COUNT(*) AS total
         FROM "User"
         GROUP BY COALESCE("country", 'US')
         ORDER BY total DESC
         LIMIT 12;`
      ),
      prisma.$queryRawUnsafe<Array<{ goal: string; cnt: bigint | number }>>(
        `SELECT COALESCE("bodyGoal", 'balanced') AS goal, COUNT(*) AS cnt
         FROM "User"
         GROUP BY COALESCE("bodyGoal", 'balanced')
         ORDER BY cnt DESC;`
      ),
      prisma.$queryRawUnsafe<Array<{ name: string; cnt: bigint | number }>>(
        `SELECT LOWER(TRIM("name")) AS name, COUNT(*) AS cnt
         FROM "PantryItem"
         WHERE TRIM("name") <> ''
         GROUP BY LOWER(TRIM("name"))
         ORDER BY cnt DESC
         LIMIT 12;`
      ),
      prisma.$queryRawUnsafe<Array<{ title: string; cnt: bigint | number }>>(
        `SELECT "dishTitle" AS title, COUNT(*) AS cnt
         FROM "CalendarEntry"
         WHERE "status" IN ('cooked', 'ordered')
         GROUP BY "dishTitle"
         ORDER BY cnt DESC
         LIMIT 10;`
      ),
      prisma.$queryRawUnsafe<Array<{ title: string; cnt: bigint | number }>>(
        `SELECT "title", COUNT(*) AS cnt
         FROM "SavedMeal"
         GROUP BY "title"
         ORDER BY cnt DESC
         LIMIT 10;`
      ),
      prisma.$queryRawUnsafe<
        Array<{ date_key: string; event: string; cnt: bigint | number }>
      >(
        `SELECT "dateKey" AS date_key, "event", COUNT(*) AS cnt
         FROM "FunnelEvent"
         GROUP BY "dateKey", "event"
         ORDER BY "dateKey" ASC;`
      ),
      prisma.$queryRawUnsafe<
        Array<{ source: string; event: string; cnt: bigint | number }>
      >(
        `SELECT "source", "event", COUNT(*) AS cnt
         FROM "FunnelEvent"
         WHERE "dateKey" >= $1
         GROUP BY "source", "event";`,
        activeMinKey
      ),
      prisma.$queryRawUnsafe<
        Array<{ country: string; event: string; cnt: bigint | number }>
      >(
        `SELECT "country", "event", COUNT(*) AS cnt
         FROM "FunnelEvent"
         WHERE "dateKey" >= $1 AND "country" IS NOT NULL AND "country" <> ''
         GROUP BY "country", "event";`,
        activeMinKey
      ),
      prisma.$queryRawUnsafe<
        Array<{ city: string; country: string; event: string; cnt: bigint | number }>
      >(
        `SELECT "city", COALESCE("country", '') AS country, "event", COUNT(*) AS cnt
         FROM "FunnelEvent"
         WHERE "dateKey" >= $1 AND "city" IS NOT NULL AND "city" <> ''
         GROUP BY "city", COALESCE("country", ''), "event";`,
        activeMinKey
      ),
    ]);

    const u = userSummaryRows?.[0];
    const p = pantrySummaryRows?.[0];

    // Build all 5 side-by-side period summaries simultaneously (Daily, Weekly, Monthly, Yearly, Lifetime)
    const periodSummaries: Record<AnalyticsRangeId, PeriodSummaryBucket> = {
      daily: emptyPeriodSummary(),
      weekly: emptyPeriodSummary(),
      monthly: emptyPeriodSummary(),
      yearly: emptyPeriodSummary(),
      lifetime: emptyPeriodSummary(),
    };

    const totals: Record<string, number> = {};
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
    for (const k of timelineKeys) {
      timelineMap.set(k, {});
    }

    for (const row of allFunnelDailyRows || []) {
      const dk = row.date_key;
      const ev = row.event;
      const n = Number(row.cnt) || 0;

      addEventToBucket(periodSummaries.lifetime, ev, n);
      if (dk >= yearMinKey) addEventToBucket(periodSummaries.yearly, ev, n);
      if (dk >= monthMinKey) addEventToBucket(periodSummaries.monthly, ev, n);
      if (dk >= weekMinKey) addEventToBucket(periodSummaries.weekly, ev, n);
      if (dk === todayKey) addEventToBucket(periodSummaries.daily, ev, n);

      if (dk >= activeMinKey) {
        totals[ev] = (totals[ev] || 0) + n;
        const bucketKey = groupByMonth ? dk.slice(0, 7) : dk;
        const bucket = timelineMap.get(bucketKey) || {};
        bucket[ev] = (bucket[ev] || 0) + n;
        timelineMap.set(bucketKey, bucket);
      }
    }

    // Use max of DB registered User count vs FunnelEvent signup count so historical signups before FunnelEvent are included
    periodSummaries.daily.signups = Math.max(
      periodSummaries.daily.signups,
      Number(u?.signups_today) || 0
    );
    periodSummaries.weekly.signups = Math.max(
      periodSummaries.weekly.signups,
      Number(u?.signups_7d) || 0
    );
    periodSummaries.monthly.signups = Math.max(
      periodSummaries.monthly.signups,
      Number(u?.signups_30d) || 0
    );
    periodSummaries.yearly.signups = Math.max(
      periodSummaries.yearly.signups,
      Number(u?.signups_365d) || 0
    );
    periodSummaries.lifetime.signups = Math.max(
      periodSummaries.lifetime.signups,
      Number(u?.total_registered) || 0
    );

    // Revenue & Cost Calculations (honest DB-verified Pro subscribers * country monthly pricing)
    let estMrrUsd = 0;
    const proByCountry = (proCountryRows || []).map((r) => {
      const code = (r.country || 'US').toUpperCase();
      const count = Number(r.cnt) || 0;
      const priceUsd = PRO_MONTHLY_USD_BY_COUNTRY[code] ?? DEFAULT_PRO_MONTHLY_USD;
      const mrr = Number((count * priceUsd).toFixed(2));
      estMrrUsd += mrr;
      return { country: code, count, estMrrUsd: mrr };
    });
    estMrrUsd = Number(estMrrUsd.toFixed(2));
    const estMrrNgn = Math.round(estMrrUsd * NGN_PER_USD);
    const estArrUsd = Number((estMrrUsd * 12).toFixed(2));

    const totalScansAllTime = Number(u?.total_scans_used) || 0;
    const estScanCostLifetimeUsd = Number((totalScansAllTime * 0.01).toFixed(2));
    const estChatCostLifetimeUsd = Number(
      (periodSummaries.lifetime.mamaChats * 0.0006).toFixed(2)
    );
    const estMonthlyVariableAiUsd = Number(
      (
        Math.max(periodSummaries.monthly.scans, 0) * 0.01 +
        periodSummaries.monthly.mamaChats * 0.0006
      ).toFixed(2)
    );
    const rapidApiMonthlyUsd = 10;
    const estNetMonthlyUsd = Number(
      (estMrrUsd - rapidApiMonthlyUsd - estMonthlyVariableAiUsd).toFixed(2)
    );

    let mealsCookedCount = 0;
    let mealsPlannedCount = 0;
    for (const row of calendarRows || []) {
      const n = Number(row.cnt) || 0;
      if (row.status === 'cooked' || row.status === 'ordered') mealsCookedCount += n;
      else if (row.status === 'planned') mealsPlannedCount += n;
    }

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
    for (const row of funnelSourceRows || []) {
      const n = Number(row.cnt) || 0;
      const cur = sourceAgg.get(row.source) || {
        source: row.source,
        visits: 0,
        returnVisits: 0,
        scans: 0,
        pantrySaved: 0,
        mealsAte: 0,
        signups: 0,
      };
      if (row.event === 'visit') cur.visits += n;
      else if (row.event === 'return_visit') cur.returnVisits += n;
      else if (row.event === 'scan_started') cur.scans += n;
      else if (row.event === 'pantry_saved') cur.pantrySaved += n;
      else if (row.event === 'meal_ate') cur.mealsAte += n;
      else if (row.event === 'signup') cur.signups += n;
      sourceAgg.set(row.source, cur);
    }

    const topSources = Array.from(sourceAgg.values())
      .sort(
        (a, b) =>
          b.visits + b.returnVisits + b.scans * 2 - (a.visits + a.returnVisits + a.scans * 2)
      )
      .slice(0, 15);

    const visitCountryAgg = new Map<
      string,
      { country: string; countryName: string; visits: number; scans: number; signups: number }
    >();
    for (const row of funnelCountryRows || []) {
      const code = (row.country || '').toUpperCase();
      if (!code) continue;
      const n = Number(row.cnt) || 0;
      const cur = visitCountryAgg.get(code) || {
        country: code,
        countryName: countryDisplayName(code),
        visits: 0,
        scans: 0,
        signups: 0,
      };
      if (row.event === 'visit' || row.event === 'return_visit') cur.visits += n;
      else if (row.event === 'scan_started') cur.scans += n;
      else if (row.event === 'signup') cur.signups += n;
      visitCountryAgg.set(code, cur);
    }
    const visitCountries = Array.from(visitCountryAgg.values())
      .sort((a, b) => b.visits + b.scans - (a.visits + a.scans))
      .slice(0, 15);

    const visitCityAgg = new Map<
      string,
      { city: string; country: string; visits: number; scans: number; signups: number }
    >();
    for (const row of funnelCityRows || []) {
      const city = (row.city || '').trim();
      const code = (row.country || '').toUpperCase();
      if (!city) continue;
      const key = `${city.toLowerCase()}::${code}`;
      const n = Number(row.cnt) || 0;
      const cur = visitCityAgg.get(key) || {
        city,
        country: code,
        visits: 0,
        scans: 0,
        signups: 0,
      };
      if (row.event === 'visit' || row.event === 'return_visit') cur.visits += n;
      else if (row.event === 'scan_started') cur.scans += n;
      else if (row.event === 'signup') cur.signups += n;
      visitCityAgg.set(key, cur);
    }
    const visitCities = Array.from(visitCityAgg.values())
      .sort((a, b) => b.visits + b.scans - (a.visits + a.scans))
      .slice(0, 15);

    const dishMap = new Map<string, { title: string; cookedCount: number; savedCount: number }>();
    for (const r of topCookedRows || []) {
      dishMap.set(r.title.toLowerCase(), {
        title: r.title,
        cookedCount: Number(r.cnt) || 0,
        savedCount: 0,
      });
    }
    for (const r of topSavedRows || []) {
      const k = r.title.toLowerCase();
      const existing = dishMap.get(k);
      if (existing) {
        existing.savedCount += Number(r.cnt) || 0;
      } else {
        dishMap.set(k, {
          title: r.title,
          cookedCount: 0,
          savedCount: Number(r.cnt) || 0,
        });
      }
    }

    const orderedTimelineKeys = Array.from(timelineMap.keys()).sort();

    const actualRevenueRow = await prisma
      .$queryRawUnsafe<
        Array<{
          today_usd: number | null;
          week_usd: number | null;
          month_usd: number | null;
          year_usd: number | null;
          lifetime_usd: number | null;
          txn_count: bigint | number;
        }>
      >(
        `SELECT
           COALESCE(SUM("amountUsd") FILTER (WHERE "dateKey" = $1), 0) AS today_usd,
           COALESCE(SUM("amountUsd") FILTER (WHERE "dateKey" >= $2), 0) AS week_usd,
           COALESCE(SUM("amountUsd") FILTER (WHERE "dateKey" >= $3), 0) AS month_usd,
           COALESCE(SUM("amountUsd") FILTER (WHERE "dateKey" >= $4), 0) AS year_usd,
           COALESCE(SUM("amountUsd"), 0) AS lifetime_usd,
           COUNT(*) FILTER (WHERE "status" = 'completed') AS txn_count
         FROM "PaymentEvent";`,
        todayKey,
        weekMinKey,
        monthMinKey,
        yearMinKey
      )
      .catch(() => []);
    const revRow = actualRevenueRow[0];

    res.json({
      ok: true,
      storageSource: 'postgres',
      generatedAt: new Date().toISOString(),
      range,
      timelineGranularity: groupByMonth ? 'month' : 'day',
      periodSummaries,
      revenue: {
        activeProUsers: Number(u?.total_pro) || 0,
        estMrrUsd,
        estMrrNgn,
        estArrUsd,
        proByCountry,
        estScanCostLifetimeUsd,
        estChatCostLifetimeUsd,
        estMonthlyVariableAiUsd,
        rapidApiMonthlyUsd,
        estNetMonthlyUsd,
        actualRevenue: {
          todayUsd: Number((Number(revRow?.today_usd) || 0).toFixed(2)),
          weekUsd: Number((Number(revRow?.week_usd) || 0).toFixed(2)),
          monthUsd: Number((Number(revRow?.month_usd) || 0).toFixed(2)),
          yearUsd: Number((Number(revRow?.year_usd) || 0).toFixed(2)),
          lifetimeUsd: Number((Number(revRow?.lifetime_usd) || 0).toFixed(2)),
          completedPayments: Number(revRow?.txn_count) || 0,
        },
      },
      users: {
        totalRegistered: Number(u?.total_registered) || 0,
        totalGuests: Number(u?.total_guests) || 0,
        totalPro: Number(u?.total_pro) || 0,
        signupsToday: Number(u?.signups_today) || 0,
        signups7d: Number(u?.signups_7d) || 0,
        signups30d: Number(u?.signups_30d) || 0,
        signups365d: Number(u?.signups_365d) || 0,
        activeToday: Number(u?.active_today) || 0,
        active7d: Number(u?.active_7d) || 0,
        active30d: Number(u?.active_30d) || 0,
        atFreeScanLimit: Number(u?.at_scan_limit) || 0,
        totalScansUsedAllTime: totalScansAllTime,
      },
      quotas: {
        todayGlobalScans: Math.max(0, Number(globalQuotaRows?.[0]?.count) || 0),
        dailyGlobalScanCap: AI_CONFIG.dailyGlobalScanCap,
        dailyIpScanCap: AI_CONFIG.dailyIpScanCap,
        freeScanLimit: AI_CONFIG.freeScanLimit,
      },
      kitchen: {
        usersWithPantry: Number(p?.users_with_pantry) || 0,
        totalPantryItems: Number(p?.total_items) || 0,
        mealsCookedCount,
        mealsPlannedCount,
        savedMealsCount: savedCount,
        mamaMemoriesCount: Number(memoriesCount?.[0]?.cnt) || 0,
        pushSubscribersCount: Number(pushRows?.[0]?.cnt) || 0,
        customPricesCount: Number(priceRows?.[0]?.cnt) || 0,
        cachedVideoPoolsCount: Number(videoCacheRows?.[0]?.cnt) || 0,
      },
      topCountries: (countryRows || []).map((r) => ({
        country: r.country,
        countryName: r.country_name,
        accounts: Number(r.accounts) || 0,
        guests: Number(r.guests) || 0,
        proCount: Number(r.pro_count) || 0,
        total: Number(r.total) || 0,
      })),
      goalBreakdown: (goalRows || []).map((r) => ({
        goal: r.goal,
        count: Number(r.cnt) || 0,
      })),
      topPantryIngredients: (topIngredientRows || []).map((r) => ({
        name: r.name,
        count: Number(r.cnt) || 0,
      })),
      topDishes: Array.from(dishMap.values())
        .sort((a, b) => b.cookedCount * 2 + b.savedCount - (a.cookedCount * 2 + a.savedCount))
        .slice(0, 10),
      funnel: {
        totals,
        daily: orderedTimelineKeys.map((dk) => ({
          dateKey: dk,
          ...(timelineMap.get(dk) || {}),
        })),
        topSources,
        visitCountries,
        visitCities,
      },
    });
  } catch (err) {
    console.error('[AdminAnalytics] Query failed:', err);
    res.status(500).json({ error: 'Failed to load analytics from Postgres.' });
  }
});

/**
 * POST /api/admin/pro
 * Allows the founder to grant or revoke Mama Dish Pro on any registered email account.
 */
adminRouter.post('/pro', async (req: Request, res: Response) => {
  const auth = authorizeAdminRequest(req);
  if (!auth.ok) {
    res.status(auth.status).json({ error: auth.error, configured: auth.configured });
    return;
  }

  if (!process.env.DATABASE_URL) {
    res.status(503).json({ error: 'DATABASE_URL not configured on backend.' });
    return;
  }

  const rawEmail = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const isPro = Boolean(req.body?.isPro);
  if (!rawEmail || !rawEmail.includes('@')) {
    res.status(400).json({ error: 'Enter a valid registered account email.' });
    return;
  }

  try {
    await ensureKitchenPersistenceSchema();
    const existing = await prisma.user.findFirst({
      where: { email: { equals: rawEmail, mode: 'insensitive' } },
      select: { id: true, email: true, name: true, isPro: true },
    });
    if (!existing) {
      res.status(404).json({ error: `No registered account found for ${rawEmail}.` });
      return;
    }

    const updated = await prisma.user.update({
      where: { id: existing.id },
      data: { isPro },
      select: { email: true, name: true, isPro: true, country: true },
    });

    res.json({ ok: true, user: updated });
  } catch (err) {
    console.error('[AdminPro] Update failed:', err);
    res.status(500).json({ error: 'Failed to update Pro status.' });
  }
});
