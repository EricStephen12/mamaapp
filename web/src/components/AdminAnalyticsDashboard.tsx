'use client';

import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  ArrowLeft,
  BarChart3,
  ChefHat,
  Crown,
  Database,
  DollarSign,
  Globe,
  KeyRound,
  LayoutDashboard,
  Lock,
  LogOut,
  RefreshCw,
  ScanLine,
  TrendingUp,
  Users,
} from 'lucide-react';
import type {
  AdminAnalyticsPayload,
  AnalyticsRangeId,
} from '@/app/api/admin/analytics/route';
import {
  BreakdownDonutChart,
  HorizontalBarList,
  MiniSparkline,
  PeriodComparisonBarChart,
  QuotaRadialGauge,
  TrafficTrendChart,
  type TimelinePoint,
} from './AdminCharts';
import { MamaMascot } from './MamaMascot';
import styles from './AdminAnalyticsDashboard.module.css';

interface AdminAnalyticsDashboardProps {
  initialAuthorized: boolean;
  initialConfigured: boolean;
}

type AdminSectionId = 'overview' | 'traffic' | 'revenue' | 'kitchen';

const SECTIONS: { id: AdminSectionId; label: string; title: string; subtitle: string }[] = [
  {
    id: 'overview',
    label: 'Overview',
    title: 'Executive Overview',
    subtitle: 'Real-time visits, conversions, revenue, and AI quota telemetry',
  },
  {
    id: 'traffic',
    label: 'Traffic & Funnel',
    title: 'Traffic, SEO & Conversion Funnel',
    subtitle: 'Daily, weekly, monthly, yearly & lifetime visitor journey',
  },
  {
    id: 'revenue',
    label: 'Revenue & Pro',
    title: 'Revenue, Costs & Pro Subscriptions',
    subtitle: 'MRR/ARR in USD & NGN, paywall conversion, AI spend, and Pro access control',
  },
  {
    id: 'kitchen',
    label: 'Kitchen & Users',
    title: 'Users, Countries & Kitchen Intelligence',
    subtitle: 'Global audience, goal split, top scanned ingredients, and cooked dishes',
  },
];

const RANGE_OPTIONS: { id: AnalyticsRangeId; label: string; sub: string }[] = [
  { id: 'daily', label: 'Daily', sub: 'Today (UTC)' },
  { id: 'weekly', label: 'Weekly', sub: 'Last 7 days' },
  { id: 'monthly', label: 'Monthly', sub: 'Last 30 days' },
  { id: 'yearly', label: 'Yearly', sub: 'Last 365 days' },
  { id: 'lifetime', label: 'Lifetime', sub: 'All-time' },
];

const GOAL_META: Record<string, { label: string; color: string }> = {
  balanced: { label: 'Daily Energy (Free)', color: '#58673A' },
  clear_skin: { label: 'Clear Skin (Pro)', color: '#C8923B' },
  muscle_gym: { label: 'Gym Muscle (Pro)', color: '#1D7A52' },
  reduce_weight: { label: 'Slim & Debloat (Pro)', color: '#3B82F6' },
  curves_glutes: { label: 'Curves & Hips (Pro)', color: '#A855F7' },
  add_weight: { label: 'Clean Bulk (Pro)', color: '#EA580C' },
};

function pct(part: number, whole: number): string {
  if (!whole || whole <= 0) return '0%';
  const val = (part / whole) * 100;
  return val >= 10 ? `${Math.round(val)}%` : `${val.toFixed(1)}%`;
}

function SectionIcon({ id }: { id: AdminSectionId }) {
  if (id === 'traffic') return <TrendingUp size={16} />;
  if (id === 'revenue') return <DollarSign size={16} />;
  if (id === 'kitchen') return <ChefHat size={16} />;
  return <LayoutDashboard size={16} />;
}

export function AdminAnalyticsDashboard({
  initialAuthorized,
  initialConfigured,
}: AdminAnalyticsDashboardProps) {
  const [authorized, setAuthorized] = useState(initialAuthorized);
  const [configured, setConfigured] = useState(initialConfigured);
  const [adminKeyInput, setAdminKeyInput] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState('');

  const [section, setSection] = useState<AdminSectionId>('overview');
  const [range, setRange] = useState<AnalyticsRangeId>('monthly');
  const [data, setData] = useState<AdminAnalyticsPayload | null>(null);
  const [loading, setLoading] = useState(initialAuthorized);
  const [loadError, setLoadError] = useState('');

  const [proEmail, setProEmail] = useState('');
  const [proBusy, setProBusy] = useState(false);
  const [proFeedback, setProFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  const loadAnalytics = useCallback(async (targetRange: AnalyticsRangeId) => {
    setLoading(true);
    setLoadError('');
    try {
      const res = await fetch(`/api/admin/analytics?range=${targetRange}`, {
        cache: 'no-store',
      });
      const json = (await res.json().catch(() => null)) as
        | (AdminAnalyticsPayload & { error?: string; configured?: boolean })
        | null;

      if (res.status === 401 || res.status === 403 || res.status === 503) {
        setAuthorized(false);
        if (typeof json?.configured === 'boolean') {
          setConfigured(json.configured);
        }
        setAuthError(json?.error || 'Enter your admin password to unlock.');
        return;
      }
      if (!res.ok || !json?.ok) {
        setLoadError(json?.error || 'Could not load analytics.');
        return;
      }
      setData(json);
    } catch {
      setLoadError('Network error while loading analytics. Check your connection and retry.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (authorized) {
      void loadAnalytics(range);
    }
  }, [authorized, range, loadAnalytics]);

  async function handleUnlock(e: FormEvent) {
    e.preventDefault();
    if (!adminKeyInput.trim() || authBusy) return;
    setAuthBusy(true);
    setAuthError('');
    try {
      const res = await fetch('/api/admin/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ adminKey: adminKeyInput.trim() }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        configured?: boolean;
      };
      if (typeof json.configured === 'boolean') {
        setConfigured(json.configured);
      }
      if (!res.ok || !json.ok) {
        setAuthError(json.error || 'Incorrect admin password.');
        return;
      }
      setAdminKeyInput('');
      setAuthorized(true);
    } catch {
      setAuthError('Could not reach server. Try again.');
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleLockSession() {
    await fetch('/api/admin/session', { method: 'DELETE' }).catch(() => {});
    setData(null);
    setAuthorized(false);
  }

  async function handleProUpdate(grantPro: boolean) {
    const clean = proEmail.trim().toLowerCase();
    if (!clean || !clean.includes('@') || proBusy) return;
    setProBusy(true);
    setProFeedback(null);
    try {
      const res = await fetch('/api/admin/pro', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: clean, isPro: grantPro }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
      };
      if (!res.ok || !json.ok) {
        setProFeedback({ ok: false, msg: json.error || 'Could not update account.' });
        return;
      }
      setProFeedback({
        ok: true,
        msg: grantPro
          ? `Granted Mama Dish Pro to ${clean}.`
          : `Removed Pro from ${clean}.`,
      });
      setProEmail('');
      void loadAnalytics(range);
    } catch {
      setProFeedback({ ok: false, msg: 'Network error updating Pro access.' });
    } finally {
      setProBusy(false);
    }
  }

  const timelinePoints = useMemo<TimelinePoint[]>(() => {
    return (data?.funnel?.daily || []).map((row) => ({
      label: row.dateKey,
      visits: Number(row.visit || 0) + Number(row.return_visit || 0),
      scans: Number(row.scan_started || 0),
      mealsAte: Number(row.meal_ate || 0),
      paywall: Number(row.paywall_viewed || 0),
      signups: Number(row.signup || 0),
    }));
  }, [data?.funnel?.daily]);

  const sparkVisits = useMemo(() => timelinePoints.slice(-10).map((p) => p.visits), [timelinePoints]);
  const sparkScans = useMemo(() => timelinePoints.slice(-10).map((p) => p.scans), [timelinePoints]);
  const sparkSignups = useMemo(
    () => timelinePoints.slice(-10).map((p) => p.signups),
    [timelinePoints]
  );
  const sparkPaywall = useMemo(
    () => timelinePoints.slice(-10).map((p) => p.paywall),
    [timelinePoints]
  );

  // ===== LOCKED PASSWORD GATE =====
  if (!authorized) {
    return (
      <div
        style={{
          minHeight: '100dvh',
          background: '#131711',
          color: '#F8F5EF',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 20,
        }}
      >
        <div
          style={{
            width: '100%',
            maxWidth: 420,
            background: '#FFFFFF',
            color: '#242820',
            borderRadius: 24,
            padding: '28px 24px',
            boxShadow: '0 32px 80px rgba(0, 0, 0, 0.45)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 18 }}>
            <div
              style={{
                width: 48,
                height: 48,
                borderRadius: 14,
                background: '#131711',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <MamaMascot size={38} pose="idle" />
            </div>
            <div>
              <div
                style={{
                  fontSize: 10.5,
                  fontWeight: 800,
                  letterSpacing: '0.8px',
                  textTransform: 'uppercase',
                  color: '#58673A',
                }}
              >
                Admin Console · Locked
              </div>
              <h1
                style={{
                  margin: 0,
                  fontFamily: 'var(--font-serif), Georgia, serif',
                  fontSize: 24,
                  fontWeight: 700,
                }}
              >
                Mama Dish Admin
              </h1>
            </div>
          </div>

          {!configured ? (
            <div
              style={{
                background: '#FFFBEB',
                border: '1px solid rgba(200, 146, 59, 0.4)',
                borderRadius: 14,
                padding: '12px 14px',
                fontSize: 12.5,
                lineHeight: 1.5,
                color: '#5C4318',
                marginBottom: 16,
              }}
            >
              <strong style={{ display: 'block', marginBottom: 3 }}>
                Environment variable required
              </strong>
              Add <code>MAMA_ADMIN_KEY</code> to Cloudflare Workers (<code>mamaapp</code>) and
              Render (<code>mama-backend</code>), then reload.
            </div>
          ) : (
            <p style={{ margin: '0 0 16px', fontSize: 13, color: '#666B5F', lineHeight: 1.5 }}>
              Sign in with your admin password to access executive metrics, charts, and Pro controls.
            </p>
          )}

          {authError && (
            <div
              role="alert"
              style={{
                background: '#FEF2F2',
                border: '1px solid rgba(185, 28, 28, 0.25)',
                borderRadius: 12,
                padding: '10px 12px',
                fontSize: 12.5,
                color: '#991B1B',
                marginBottom: 14,
              }}
            >
              {authError}
            </div>
          )}

          <form onSubmit={handleUnlock} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ position: 'relative' }}>
              <KeyRound
                size={16}
                color="#666B5F"
                style={{ position: 'absolute', left: 13, top: '50%', transform: 'translateY(-50%)' }}
              />
              <input
                type="password"
                value={adminKeyInput}
                onChange={(e) => setAdminKeyInput(e.target.value)}
                placeholder="Enter admin password..."
                autoComplete="current-password"
                style={{
                  width: '100%',
                  height: 44,
                  borderRadius: 12,
                  border: '1px solid rgba(36, 40, 32, 0.16)',
                  background: '#F8F7F3',
                  color: '#242820',
                  padding: '0 14px 0 38px',
                  fontSize: 14,
                  outline: 'none',
                }}
              />
            </div>

            <button
              type="submit"
              disabled={authBusy || !adminKeyInput.trim()}
              style={{
                height: 44,
                borderRadius: 12,
                border: 'none',
                background: '#58673A',
                color: '#FFFFFF',
                fontSize: 14,
                fontWeight: 800,
                cursor: authBusy ? 'wait' : 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
                opacity: authBusy || !adminKeyInput.trim() ? 0.65 : 1,
              }}
            >
              <Lock size={15} />
              <span>{authBusy ? 'Signing in...' : 'Open Dashboard'}</span>
            </button>
          </form>

          <div style={{ marginTop: 16, textAlign: 'center' }}>
            <Link
              href="/"
              style={{
                fontSize: 12.5,
                fontWeight: 700,
                color: '#666B5F',
                textDecoration: 'none',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
              }}
            >
              <ArrowLeft size={14} />
              <span>Back to Mama Dish</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // ===== COMPUTED DASHBOARD METRICS =====
  const activeSection = SECTIONS.find((s) => s.id === section) || SECTIONS[0];
  const activeRangeInfo = RANGE_OPTIONS.find((r) => r.id === range) || RANGE_OPTIONS[2];
  const fTotals = data?.funnel?.totals || {};

  const newVisits = Number(fTotals.visit || 0);
  const returnVisits = Number(fTotals.return_visit || 0);
  const totalSessions = newVisits + returnVisits;
  const scansStarted = Number(fTotals.scan_started || 0);
  const pantriesSaved = Number(fTotals.pantry_saved || 0);
  const budgetsStarted = Number(fTotals.budget_started || 0);
  const mealsAteEvents = Number(fTotals.meal_ate || 0);
  const mamaChats = Number(fTotals.mama_chat || 0);
  const paywallViews = Number(fTotals.paywall_viewed || 0);
  const paywallClicks = Number(fTotals.paywall_cta_clicked || 0);
  const periodSignups = Number(data?.periodSummaries?.[range]?.signups ?? fTotals.signup ?? 0);

  const totalAccounts = data?.users.totalRegistered || 0;
  const totalGuests = data?.users.totalGuests || 0;
  const totalPro = data?.users.totalPro || 0;
  const totalPeople = totalAccounts + totalGuests;
  const rev = data?.revenue;

  const periodBucketsForChart = RANGE_OPTIONS.map((opt) => {
    const b = data?.periodSummaries?.[opt.id];
    return {
      id: opt.id,
      label: opt.label,
      visits: b?.visits || 0,
      scans: b?.scans || 0,
      signups: b?.signups || 0,
    };
  });

  const audienceSlices = [
    { label: 'Free Accounts', value: Math.max(0, totalAccounts - totalPro), color: '#58673A' },
    { label: 'Guest Users', value: totalGuests, color: '#C8923B' },
    { label: 'Pro Subscribers', value: totalPro, color: '#1D7A52' },
  ];

  const goalSlices = (data?.goalBreakdown || []).map((g) => ({
    label: GOAL_META[g.goal]?.label || g.goal,
    value: g.count,
    color: GOAL_META[g.goal]?.color || '#6B7064',
  }));

  const funnelItems = [
    { key: 'visits', label: '1. Total Visits', value: totalSessions, rightLabel: `${totalSessions.toLocaleString()} (100%)` },
    { key: 'scans', label: '2. Camera Scans Started', value: scansStarted, rightLabel: `${scansStarted.toLocaleString()} (${pct(scansStarted, totalSessions)})` },
    { key: 'pantry', label: '3. Pantries Saved', value: pantriesSaved, rightLabel: `${pantriesSaved.toLocaleString()} (${pct(pantriesSaved, totalSessions)})` },
    { key: 'budget', label: '4. Budget Flow ("No Food")', value: budgetsStarted, rightLabel: `${budgetsStarted.toLocaleString()} (${pct(budgetsStarted, totalSessions)})` },
    { key: 'ate', label: '5. Meals Logged ("Ate")', value: mealsAteEvents, rightLabel: `${mealsAteEvents.toLocaleString()} (${pct(mealsAteEvents, totalSessions)})` },
    { key: 'chat', label: '6. Ask Mama Chats', value: mamaChats, rightLabel: `${mamaChats.toLocaleString()} (${pct(mamaChats, totalSessions)})` },
    { key: 'pw', label: '7. Pro Paywall Views', value: paywallViews, rightLabel: `${paywallViews.toLocaleString()} (${pct(paywallViews, totalSessions)})` },
    { key: 'pw_click', label: '8. Unlock Pro Clicks', value: paywallClicks, rightLabel: `${paywallClicks.toLocaleString()} (${pct(paywallClicks, paywallViews || totalSessions)})` },
    { key: 'signup', label: '9. Account Signups', value: periodSignups, rightLabel: `${periodSignups.toLocaleString()} (${pct(periodSignups, totalSessions)})` },
  ];

  const countryBarItems = (data?.topCountries || []).slice(0, 8).map((c) => ({
    key: c.country,
    label: c.countryName,
    sub: `(${c.country})`,
    value: c.total,
    rightLabel: `${c.total} (${c.accounts} acct · ${c.guests} guest${c.proCount ? ` · ${c.proCount} Pro` : ''})`,
  }));

  const visitCountryBarItems = (data?.funnel?.visitCountries || []).slice(0, 10).map((vc) => ({
    key: `vc-${vc.country}`,
    label: vc.countryName,
    sub: `(${vc.country})`,
    value: Math.max(1, vc.visits),
    rightLabel: `${vc.visits} visits · ${vc.scans} scans${vc.signups ? ` · ${vc.signups} signups` : ''}`,
  }));

  const visitCityBarItems = (data?.funnel?.visitCities || []).slice(0, 10).map((ci) => ({
    key: `city-${ci.city}-${ci.country}`,
    label: ci.city,
    sub: ci.country ? `(${ci.country})` : undefined,
    value: Math.max(1, ci.visits),
    rightLabel: `${ci.visits} visits · ${ci.scans} scans`,
  }));

  const sourceBarItems = (data?.funnel?.topSources || []).slice(0, 8).map((s) => ({
    key: s.source,
    label: s.source,
    value: s.visits + s.returnVisits,
    rightLabel: `${s.visits + s.returnVisits} visits · ${s.scans} scans · ${s.signups} signups`,
  }));

  const ingredientBarItems = (data?.topPantryIngredients || []).slice(0, 10).map((ing) => ({
    key: ing.name,
    label: ing.name.charAt(0).toUpperCase() + ing.name.slice(1),
    value: ing.count,
    rightLabel: `${ing.count} kitchens`,
  }));

  const dishBarItems = (data?.topDishes || []).slice(0, 8).map((d) => ({
    key: d.title,
    label: d.title,
    value: d.cookedCount + d.savedCount,
    rightLabel: `${d.cookedCount} ate · ${d.savedCount} saved`,
  }));

  const dailyRows = [...(data?.funnel?.daily || [])].reverse();
  const isPostgres = data?.storageSource === 'postgres';

  return (
    <div className={styles.shell}>
      {/* ===== DESKTOP LEFT ADMIN SIDEBAR ===== */}
      <aside className={styles.sidebar}>
        <div>
          <div className={styles.brandBox}>
            <div className={styles.brandAvatar}>
              <MamaMascot size={30} pose="happy" />
            </div>
            <div>
              <div className={styles.brandTitle}>Mama Dish</div>
              <span className={styles.brandBadge}>Admin Console</span>
            </div>
          </div>

          <span className={styles.navGroupLabel}>Analytics Views</span>
          <nav className={styles.navList}>
            {SECTIONS.map((s) => (
              <button
                key={s.id}
                type="button"
                className={`${styles.navBtn} ${section === s.id ? styles.navBtnActive : ''}`}
                onClick={() => setSection(s.id)}
              >
                <SectionIcon id={s.id} />
                <span>{s.label}</span>
              </button>
            ))}
          </nav>
        </div>

        <div className={styles.sidebarFooter}>
          <div className={styles.statusCard}>
            <div style={{ fontSize: 11.5, fontWeight: 700, color: '#FFFFFF' }}>
              <span className={`${styles.statusDot} ${!isPostgres ? styles.statusDotWarn : ''}`} />
              {isPostgres ? 'Neon Postgres Live' : 'Edge / Local Store'}
            </div>
            {data?.generatedAt && (
              <div style={{ fontSize: 11, color: 'rgba(248, 245, 239, 0.55)', marginTop: 3 }}>
                Synced {new Date(data.generatedAt).toLocaleTimeString()}
              </div>
            )}
          </div>

          <Link href="/" className={styles.footerLink}>
            <ArrowLeft size={15} />
            <span>Open Live App</span>
          </Link>

          <button
            type="button"
            className={styles.footerLink}
            onClick={() => void handleLockSession()}
          >
            <LogOut size={15} />
            <span>Lock Admin</span>
          </button>
        </div>
      </aside>

      {/* ===== MAIN DASHBOARD WORKSPACE ===== */}
      <div className={styles.workspace}>
        {/* Sticky Top Command Bar */}
        <header className={styles.topbar}>
          <div className={styles.topbarInner}>
            <div>
              <h1 className={styles.pageTitle}>{activeSection.title}</h1>
              <p className={styles.pageSub}>
                {activeSection.subtitle} · Window: <strong>{activeRangeInfo.label}</strong> (
                {activeRangeInfo.sub})
              </p>
            </div>

            <div className={styles.toolbarControls}>
              <div className={styles.rangeSegmented}>
                {RANGE_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    className={`${styles.rangeBtn} ${range === opt.id ? styles.rangeBtnActive : ''}`}
                    onClick={() => setRange(opt.id)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                className={styles.iconActionBtn}
                onClick={() => void loadAnalytics(range)}
                disabled={loading}
              >
                <RefreshCw size={13.5} />
                <span>{loading ? 'Syncing...' : 'Refresh'}</span>
              </button>
            </div>
          </div>

          {/* Mobile / Tablet Section Switcher */}
          <div className={styles.mobileNavStrip}>
            {SECTIONS.map((s) => (
              <button
                key={`mob-${s.id}`}
                type="button"
                className={`${styles.mobileTabBtn} ${
                  section === s.id ? styles.mobileTabBtnActive : ''
                }`}
                onClick={() => setSection(s.id)}
              >
                <SectionIcon id={s.id} />
                <span>{s.label}</span>
              </button>
            ))}
            <button
              type="button"
              className={styles.mobileTabBtn}
              onClick={() => void handleLockSession()}
            >
              <LogOut size={14} />
              <span>Lock</span>
            </button>
          </div>
        </header>

        <main className={styles.content}>
          {data?.backendWarning && (
            <div
              style={{
                background: '#FFFBEB',
                border: '1px solid rgba(200, 146, 59, 0.35)',
                borderRadius: 14,
                padding: '10px 14px',
                fontSize: 12.5,
                color: '#5C4318',
                display: 'flex',
                alignItems: 'center',
                gap: 9,
              }}
            >
              <Database size={16} color="#C8923B" style={{ flexShrink: 0 }} />
              <span>{data.backendWarning}</span>
            </div>
          )}

          {loadError && (
            <div
              style={{
                background: '#FEF2F2',
                border: '1px solid rgba(185, 28, 28, 0.25)',
                borderRadius: 14,
                padding: '11px 14px',
                fontSize: 12.5,
                color: '#991B1B',
              }}
            >
              {loadError}
            </div>
          )}

          {/* ===== TOP 4 KPI CARDS WITH SPARKLINES (SHOWN ACROSS VIEWS) ===== */}
          <section className={styles.kpiGrid}>
            <div className={styles.kpiCard}>
              <div className={styles.kpiHeader}>
                <span className={styles.kpiLabel}>Visits ({activeRangeInfo.label})</span>
                <span className={styles.kpiIconBadge}>
                  <Activity size={16} />
                </span>
              </div>
              <div className={styles.kpiBodyRow}>
                <div className={styles.kpiValue}>{totalSessions.toLocaleString()}</div>
                <MiniSparkline values={sparkVisits} color="#58673A" />
              </div>
              <div className={styles.kpiFoot}>
                <span>
                  {newVisits.toLocaleString()} new · {returnVisits.toLocaleString()} return
                </span>
                <span className={styles.deltaPill}>{pct(returnVisits, totalSessions)} return</span>
              </div>
            </div>

            <div className={styles.kpiCard}>
              <div className={styles.kpiHeader}>
                <span className={styles.kpiLabel}>Total Users &amp; Guests</span>
                <span className={styles.kpiIconBadge}>
                  <Users size={16} />
                </span>
              </div>
              <div className={styles.kpiBodyRow}>
                <div className={styles.kpiValue}>{totalPeople.toLocaleString()}</div>
                <MiniSparkline values={sparkSignups} color="#1D7A52" />
              </div>
              <div className={styles.kpiFoot}>
                <span>
                  <strong>{totalAccounts}</strong> accounts · <strong>{totalGuests}</strong> guests
                </span>
                <span className={styles.deltaPill}>+{data?.users.signups7d || 0} (7d)</span>
              </div>
            </div>

            <div className={styles.kpiCard}>
              <div className={styles.kpiHeader}>
                <span className={styles.kpiLabel}>
                  {(rev?.actualRevenue?.completedPayments ?? 0) > 0
                    ? 'Verified Revenue (Paddle)'
                    : 'Est. Monthly Revenue'}
                </span>
                <span className={styles.kpiIconBadge}>
                  <DollarSign size={16} />
                </span>
              </div>
              <div className={styles.kpiBodyRow}>
                <div className={styles.kpiValue}>
                  $
                  {(
                    (rev?.actualRevenue?.completedPayments ?? 0) > 0
                      ? range === 'daily'
                        ? rev?.actualRevenue?.todayUsd ?? 0
                        : range === 'weekly'
                        ? rev?.actualRevenue?.weekUsd ?? 0
                        : range === 'yearly'
                        ? rev?.actualRevenue?.yearUsd ?? 0
                        : range === 'lifetime'
                        ? rev?.actualRevenue?.lifetimeUsd ?? 0
                        : rev?.actualRevenue?.monthUsd ?? 0
                      : rev?.estMrrUsd ?? 0
                  ).toFixed(2)}
                </div>
                <MiniSparkline values={sparkPaywall} color="#C8923B" />
              </div>
              <div className={styles.kpiFoot}>
                <span>
                  {(rev?.actualRevenue?.completedPayments ?? 0) > 0
                    ? `${rev?.actualRevenue?.completedPayments} paid · Est. MRR $${(
                        rev?.estMrrUsd ?? 0
                      ).toFixed(2)}`
                    : `~₦${(rev?.estMrrNgn ?? 0).toLocaleString()}/mo`}
                </span>
                <span className={styles.deltaPill}>{totalPro} Pro active</span>
              </div>
            </div>

            <div className={styles.kpiCard}>
              <div className={styles.kpiHeader}>
                <span className={styles.kpiLabel}>Kitchen Scans &amp; AI Cost</span>
                <span className={styles.kpiIconBadge}>
                  <ScanLine size={16} />
                </span>
              </div>
              <div className={styles.kpiBodyRow}>
                <div className={styles.kpiValue}>
                  {(data?.users.totalScansUsedAllTime || 0).toLocaleString()}
                </div>
                <MiniSparkline values={sparkScans} color="#C8923B" />
              </div>
              <div className={styles.kpiFoot}>
                <span>
                  ~${((rev?.estScanCostLifetimeUsd ?? 0) + (rev?.estChatCostLifetimeUsd ?? 0)).toFixed(2)}{' '}
                  AI est.
                </span>
                <span className={styles.deltaPill}>
                  Today {data?.quotas.todayGlobalScans || 0}/{data?.quotas.dailyGlobalScanCap || 100}
                </span>
              </div>
            </div>
          </section>

          {/* ================= VIEW 1: EXECUTIVE OVERVIEW ================= */}
          {section === 'overview' && (
            <>
              {/* 8/4 Primary Interactive Trend Chart + Audience & Scan Quota Gauge */}
              <section className={styles.mainChartRow}>
                <div className={styles.panel}>
                  <div className={styles.panelHead}>
                    <div>
                      <h2 className={styles.panelTitle}>
                        Traffic, Scans &amp; Signups Trend ({activeRangeInfo.label})
                      </h2>
                      <p className={styles.panelSub}>
                        Hover any point to inspect exact daily or monthly metrics
                      </p>
                    </div>
                  </div>
                  <TrafficTrendChart
                    points={timelinePoints}
                    granularity={data?.timelineGranularity || 'day'}
                  />
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                  <div className={styles.panel}>
                    <div className={styles.panelHead}>
                      <div>
                        <h3 className={styles.panelTitle}>Audience Breakdown</h3>
                        <p className={styles.panelSub}>Accounts vs Guests vs Pro</p>
                      </div>
                    </div>
                    <BreakdownDonutChart
                      centerValue={totalPeople.toLocaleString()}
                      centerLabel="TOTAL PEOPLE"
                      slices={audienceSlices}
                    />
                  </div>

                  <div className={styles.panel}>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 12,
                      }}
                    >
                      <QuotaRadialGauge
                        used={data?.quotas.todayGlobalScans || 0}
                        cap={data?.quotas.dailyGlobalScanCap || 100}
                      />
                      <div style={{ flex: 1, fontSize: 12, color: '#666B5F', lineHeight: 1.55 }}>
                        <div>
                           Pantries saved:{' '}
                          <strong style={{ color: '#181B15' }}>
                            {data?.kitchen.usersWithPantry || 0}
                          </strong>
                        </div>
                        <div>
                          Meals eaten:{' '}
                          <strong style={{ color: '#181B15' }}>
                            {data?.kitchen.mealsCookedCount || 0}
                          </strong>
                        </div>
                        <div>
                          At 2/2 scan cap:{' '}
                          <strong style={{ color: '#C8923B' }}>
                            {data?.users.atFreeScanLimit || 0} leads
                          </strong>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </section>

              {/* 2-Column: 5-Period Grouped Bar Chart + Conversion Funnel */}
              <section className={styles.twoColRow}>
                <div className={styles.panel}>
                  <div className={styles.panelHead}>
                    <div>
                      <h2 className={styles.panelTitle}>
                        Daily · Weekly · Monthly · Yearly · Lifetime Chart
                      </h2>
                      <p className={styles.panelSub}>
                        Olive = Visits · Gold = Scans · Green = Signups (click any bar to switch)
                      </p>
                    </div>
                    <BarChart3 size={17} color="#58673A" />
                  </div>
                  <PeriodComparisonBarChart
                    buckets={periodBucketsForChart}
                    activeId={range}
                    onSelect={(id) => setRange(id as AnalyticsRangeId)}
                  />
                </div>

                <div className={styles.panel}>
                  <div className={styles.panelHead}>
                    <div>
                      <h2 className={styles.panelTitle}>
                        Conversion Funnel ({activeRangeInfo.label})
                      </h2>
                      <p className={styles.panelSub}>
                        Visit → Scan → Pantry → Meal Ate → Paywall → Signup
                      </p>
                    </div>
                  </div>
                  <HorizontalBarList
                    items={funnelItems.slice(0, 7)}
                    emptyText="No funnel activity yet."
                    barColor="#58673A"
                  />
                </div>
              </section>

              {/* 3-Column Bottom Executive Snapshot */}
              <section className={styles.threeColRow}>
                <div className={styles.panel}>
                  <div className={styles.panelHead}>
                    <div>
                      <h3 className={styles.panelTitle}>Top Entry &amp; SEO Pages</h3>
                      <p className={styles.panelSub}>Pages driving traffic &amp; scans</p>
                    </div>
                  </div>
                  <HorizontalBarList
                    items={sourceBarItems.slice(0, 5)}
                    emptyText="No page visits recorded yet."
                    barColor="#58673A"
                  />
                </div>

                <div className={styles.panel}>
                  <div className={styles.panelHead}>
                    <div>
                      <h3 className={styles.panelTitle}>Where Visits Come From</h3>
                      <p className={styles.panelSub}>
                        {visitCountryBarItems.length > 0
                          ? `Visitor countries & cities (${activeRangeInfo.label})`
                          : 'Users & guests by country'}
                      </p>
                    </div>
                    <Globe size={16} color="#58673A" />
                  </div>
                  <HorizontalBarList
                    items={
                      visitCountryBarItems.length > 0
                        ? visitCountryBarItems.slice(0, 5)
                        : countryBarItems.slice(0, 5)
                    }
                    emptyText="Locations appear automatically as visitors open Mama Dish."
                    barColor="#6E7F49"
                  />
                  {visitCityBarItems.length > 0 && (
                    <div
                      style={{
                        marginTop: 12,
                        paddingTop: 10,
                        borderTop: '1px solid rgba(36, 40, 32, 0.08)',
                        display: 'flex',
                        flexWrap: 'wrap',
                        gap: 6,
                      }}
                    >
                      {visitCityBarItems.slice(0, 4).map((ci) => (
                        <span
                          key={ci.key}
                          style={{
                            fontSize: 11.5,
                            fontWeight: 700,
                            padding: '3px 8px',
                            borderRadius: 999,
                            background: '#F3F1EB',
                            color: '#242820',
                          }}
                        >
                          {ci.label} {ci.sub}: {ci.value}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className={styles.panel}>
                  <div className={styles.panelHead}>
                    <div>
                      <h3 className={styles.panelTitle}>Top Pantry Ingredients</h3>
                      <p className={styles.panelSub}>Most scanned kitchen items</p>
                    </div>
                  </div>
                  <HorizontalBarList
                    items={ingredientBarItems.slice(0, 5)}
                    emptyText="No pantry items saved yet."
                    barColor="#C8923B"
                  />
                </div>
              </section>
            </>
          )}

          {/* ================= VIEW 2: TRAFFIC & FUNNEL ================= */}
          {section === 'traffic' && (
            <>
              <div className={styles.panel}>
                <div className={styles.panelHead}>
                  <div>
                    <h2 className={styles.panelTitle}>
                      Multi-Series Traffic &amp; Conversion Chart ({activeRangeInfo.label})
                    </h2>
                    <p className={styles.panelSub}>
                      Toggle All / Visits / Scans / Signups and hover points for details
                    </p>
                  </div>
                </div>
                <TrafficTrendChart
                  points={timelinePoints}
                  granularity={data?.timelineGranularity || 'day'}
                />
              </div>

              <section className={styles.twoColRow}>
                <div className={styles.panel}>
                  <div className={styles.panelHead}>
                    <div>
                      <h2 className={styles.panelTitle}>
                        Full 9-Step User Journey ({activeRangeInfo.label})
                      </h2>
                      <p className={styles.panelSub}>Conversion rate from total sessions</p>
                    </div>
                  </div>
                  <HorizontalBarList
                    items={funnelItems}
                    emptyText="No funnel events yet."
                    barColor="#58673A"
                  />
                </div>

                <div className={styles.panel}>
                  <div className={styles.panelHead}>
                    <div>
                      <h2 className={styles.panelTitle}>
                        Top Entry &amp; SEO Landing Pages ({activeRangeInfo.label})
                      </h2>
                      <p className={styles.panelSub}>Which routes lead to scans &amp; signups</p>
                    </div>
                  </div>
                  <HorizontalBarList
                    items={sourceBarItems}
                    emptyText="No landing page visits recorded in this window."
                    barColor="#6E7F49"
                  />
                </div>
              </section>

              {/* Visitor Locations: Countries & Cities */}
              <section className={styles.twoColRow}>
                <div className={styles.panel}>
                  <div className={styles.panelHead}>
                    <div>
                      <h2 className={styles.panelTitle}>
                        Visits by Country ({activeRangeInfo.label})
                      </h2>
                      <p className={styles.panelSub}>
                        Live visitor location detected via Cloudflare edge geo
                      </p>
                    </div>
                    <Globe size={17} color="#58673A" />
                  </div>
                  <HorizontalBarList
                    items={
                      visitCountryBarItems.length > 0 ? visitCountryBarItems : countryBarItems
                    }
                    emptyText="Visitor countries will populate automatically as visits arrive."
                    barColor="#58673A"
                  />
                </div>

                <div className={styles.panel}>
                  <div className={styles.panelHead}>
                    <div>
                      <h2 className={styles.panelTitle}>
                        Visits by City / Region ({activeRangeInfo.label})
                      </h2>
                      <p className={styles.panelSub}>
                        Top cities visiting Mama Dish (e.g. Lagos, Abuja, London, Houston)
                      </p>
                    </div>
                    <Globe size={17} color="#C8923B" />
                  </div>
                  <HorizontalBarList
                    items={visitCityBarItems}
                    emptyText="City breakdown populates automatically as new visits arrive."
                    barColor="#C8923B"
                  />
                </div>
              </section>

              {/* All 5 Periods Comparison Table */}
              <div className={styles.panel}>
                <div className={styles.panelHead}>
                  <div>
                    <h2 className={styles.panelTitle}>
                      All Periods Matrix: Daily · Weekly · Monthly · Yearly · Lifetime
                    </h2>
                    <p className={styles.panelSub}>Side-by-side numbers across every timeframe</p>
                  </div>
                </div>
                <div className={styles.tableWrap}>
                  <table className={styles.dataTable}>
                    <thead>
                      <tr>
                        <th>Metric</th>
                        {RANGE_OPTIONS.map((opt) => (
                          <th key={opt.id}>{opt.label}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {(
                        [
                          ['Total Visits', (b) => b.visits],
                          ['New Visitors', (b) => b.newVisits],
                          ['Returning Visitors', (b) => b.returnVisits],
                          ['Camera Scans Started', (b) => b.scans],
                          ['Pantries Saved', (b) => b.pantriesSaved],
                          ['Budget Flow Started', (b) => b.budgetsStarted],
                          ['Meals Ate Logged', (b) => b.mealsAte],
                          ['Ask Mama Chats', (b) => b.mamaChats],
                          ['Pro Paywall Views', (b) => b.paywallViews],
                          ['Pro Unlock Clicks', (b) => b.paywallClicks],
                          ['Account Signups', (b) => b.signups],
                        ] as Array<
                          [string, (b: AdminAnalyticsPayload['periodSummaries']['daily']) => number]
                        >
                      ).map(([lbl, fn]) => (
                        <tr key={lbl}>
                          <td style={{ fontWeight: 700 }}>{lbl}</td>
                          {RANGE_OPTIONS.map((opt) => (
                            <td key={opt.id} style={{ fontWeight: opt.id === range ? 800 : 500 }}>
                              {(data?.periodSummaries?.[opt.id]
                                ? fn(data.periodSummaries[opt.id])
                                : 0
                              ).toLocaleString()}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Chronological Log Table */}
              <div className={styles.panel}>
                <div className={styles.panelHead}>
                  <div>
                    <h2 className={styles.panelTitle}>
                      {data?.timelineGranularity === 'month' ? 'Monthly' : 'Daily'} Activity Log (
                      {activeRangeInfo.label})
                    </h2>
                  </div>
                </div>
                <div className={styles.tableWrap}>
                  <table className={styles.dataTable}>
                    <thead>
                      <tr>
                        <th>{data?.timelineGranularity === 'month' ? 'Month' : 'Date (UTC)'}</th>
                        <th>New</th>
                        <th>Return</th>
                        <th>Scans</th>
                        <th>Pantries</th>
                        <th>Ate</th>
                        <th>Chat</th>
                        <th>Paywall</th>
                        <th>Unlock Click</th>
                        <th>Signups</th>
                      </tr>
                    </thead>
                    <tbody>
                      {dailyRows.map((row) => (
                        <tr key={row.dateKey}>
                          <td style={{ fontWeight: 700 }}>{row.dateKey}</td>
                          <td>{Number(row.visit || 0)}</td>
                          <td>{Number(row.return_visit || 0)}</td>
                          <td style={{ fontWeight: 700 }}>{Number(row.scan_started || 0)}</td>
                          <td>{Number(row.pantry_saved || 0)}</td>
                          <td>{Number(row.meal_ate || 0)}</td>
                          <td>{Number(row.mama_chat || 0)}</td>
                          <td style={{ color: '#8A5D14', fontWeight: 700 }}>
                            {Number(row.paywall_viewed || 0)}
                          </td>
                          <td style={{ color: '#B7791F', fontWeight: 700 }}>
                            {Number(row.paywall_cta_clicked || 0)}
                          </td>
                          <td style={{ color: '#1D7A52', fontWeight: 800 }}>
                            {Number(row.signup || 0)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}

          {/* ================= VIEW 3: REVENUE & PRO ================= */}
          {section === 'revenue' && (
            <>
              <section className={styles.twoColRow}>
                {/* Revenue vs Cost Chart */}
                <div className={styles.panel}>
                  <div className={styles.panelHead}>
                    <div>
                      <h2 className={styles.panelTitle}>Monthly Revenue vs Infrastructure Cost</h2>
                      <p className={styles.panelSub}>
                        Est. MRR: ${(rev?.estMrrUsd ?? 0).toFixed(2)} (~₦
                        {(rev?.estMrrNgn ?? 0).toLocaleString()}/mo) · Est. ARR: $
                        {(rev?.estArrUsd ?? 0).toFixed(2)}/yr
                      </p>
                    </div>
                  </div>
                  <HorizontalBarList
                    items={[
                      {
                        key: 'mrr',
                        label: 'Estimated Monthly Pro Revenue (MRR)',
                        value: Math.max(0.01, rev?.estMrrUsd ?? 0),
                        rightLabel: `$${(rev?.estMrrUsd ?? 0).toFixed(2)} (~₦${(rev?.estMrrNgn ?? 0).toLocaleString()})`,
                      },
                      {
                        key: 'rapid',
                        label: 'RapidAPI TikTok Pro Plan (100k req/mo)',
                        value: rev?.rapidApiMonthlyUsd ?? 10,
                        rightLabel: `$${(rev?.rapidApiMonthlyUsd ?? 10).toFixed(2)}/mo`,
                      },
                      {
                        key: 'ai30',
                        label: 'OpenRouter 30-Day Variable AI Spend',
                        value: Math.max(0.01, rev?.estMonthlyVariableAiUsd ?? 0),
                        rightLabel: `$${(rev?.estMonthlyVariableAiUsd ?? 0).toFixed(2)}/mo`,
                      },
                      {
                        key: 'ailife',
                        label: 'Lifetime OpenRouter Vision + Chat Spend',
                        value: Math.max(
                          0.01,
                          (rev?.estScanCostLifetimeUsd ?? 0) + (rev?.estChatCostLifetimeUsd ?? 0)
                        ),
                        rightLabel: `$${(
                          (rev?.estScanCostLifetimeUsd ?? 0) + (rev?.estChatCostLifetimeUsd ?? 0)
                        ).toFixed(2)} total`,
                      },
                    ]}
                    emptyText="No cost data yet."
                    barColor="#58673A"
                  />
                </div>

                {/* Paywall Conversion Funnel + Manual Pro Control */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                  <div className={styles.panel}>
                    <div className={styles.panelHead}>
                      <div>
                        <h2 className={styles.panelTitle}>Pro Monetization Funnel (Lifetime)</h2>
                        <p className={styles.panelSub}>
                          Users hitting free caps → Paywall views → Unlock clicks → Active Pro
                        </p>
                      </div>
                    </div>
                    <HorizontalBarList
                      items={[
                        {
                          key: 'cap',
                          label: 'Users at 2/2 Free Scan Limit',
                          value: data?.users.atFreeScanLimit || 0,
                          rightLabel: `${data?.users.atFreeScanLimit || 0} leads`,
                        },
                        {
                          key: 'pwv',
                          label: 'Pro Paywall Views',
                          value: data?.periodSummaries?.lifetime?.paywallViews || 0,
                          rightLabel: `${data?.periodSummaries?.lifetime?.paywallViews || 0} views`,
                        },
                        {
                          key: 'pwc',
                          label: 'Unlock Pro CTA Clicks',
                          value: data?.periodSummaries?.lifetime?.paywallClicks || 0,
                          rightLabel: `${data?.periodSummaries?.lifetime?.paywallClicks || 0} clicks`,
                        },
                        {
                          key: 'pro',
                          label: 'Active Pro Subscribers',
                          value: totalPro,
                          rightLabel: `${totalPro} active`,
                        },
                      ]}
                      emptyText="No paywall events yet."
                      barColor="#C8923B"
                    />
                  </div>

                  {/* Grant / Revoke Pro */}
                  <div className={styles.panel}>
                    <div className={styles.panelHead}>
                      <div>
                        <h3 className={styles.panelTitle}>Grant or Revoke Mama Dish Pro</h3>
                        <p className={styles.panelSub}>
                          Upgrade your own email or paying customers in 1 click
                        </p>
                      </div>
                      <Crown size={17} color="#58673A" />
                    </div>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      <input
                        type="email"
                        value={proEmail}
                        onChange={(e) => setProEmail(e.target.value)}
                        placeholder="Enter registered user email..."
                        style={{
                          flex: 1,
                          minWidth: 190,
                          height: 40,
                          borderRadius: 11,
                          border: '1px solid rgba(36, 40, 32, 0.16)',
                          background: '#F8F7F3',
                          color: '#242820',
                          padding: '0 12px',
                          fontSize: 13,
                          outline: 'none',
                        }}
                      />
                      <button
                        type="button"
                        disabled={proBusy || !proEmail.includes('@')}
                        onClick={() => void handleProUpdate(true)}
                        style={{
                          height: 40,
                          padding: '0 14px',
                          borderRadius: 11,
                          border: 'none',
                          background: '#58673A',
                          color: '#FFFFFF',
                          fontSize: 12.5,
                          fontWeight: 800,
                          cursor: 'pointer',
                          opacity: proBusy || !proEmail.includes('@') ? 0.55 : 1,
                        }}
                      >
                        Grant Pro
                      </button>
                      <button
                        type="button"
                        disabled={proBusy || !proEmail.includes('@')}
                        onClick={() => void handleProUpdate(false)}
                        style={{
                          height: 40,
                          padding: '0 13px',
                          borderRadius: 11,
                          border: '1px solid rgba(36, 40, 32, 0.15)',
                          background: '#FFFFFF',
                          color: '#666B5F',
                          fontSize: 12.5,
                          fontWeight: 700,
                          cursor: 'pointer',
                          opacity: proBusy || !proEmail.includes('@') ? 0.55 : 1,
                        }}
                      >
                        Remove Pro
                      </button>
                    </div>
                    {proFeedback && (
                      <div
                        style={{
                          marginTop: 8,
                          fontSize: 12,
                          fontWeight: 700,
                          color: proFeedback.ok ? '#1D7A52' : '#991B1B',
                        }}
                      >
                        {proFeedback.msg}
                      </div>
                    )}
                  </div>
                </div>
              </section>
            </>
          )}

          {/* ================= VIEW 4: KITCHEN & USERS ================= */}
          {section === 'kitchen' && (
            <>
              <section className={styles.twoColRow}>
                <div className={styles.panel}>
                  <div className={styles.panelHead}>
                    <div>
                      <h2 className={styles.panelTitle}>Goal Distribution</h2>
                      <p className={styles.panelSub}>Free Daily Energy vs Pro Body Goals</p>
                    </div>
                  </div>
                  <BreakdownDonutChart
                    centerValue={totalPeople.toLocaleString()}
                    centerLabel="USERS BY GOAL"
                    slices={
                      goalSlices.length > 0
                        ? goalSlices
                        : [{ label: 'Daily Energy (Free)', value: 1, color: '#58673A' }]
                    }
                  />
                </div>

                <div className={styles.panel}>
                  <div className={styles.panelHead}>
                    <div>
                      <h2 className={styles.panelTitle}>Users by Country</h2>
                      <p className={styles.panelSub}>Accounts, guests, and Pro subscribers</p>
                    </div>
                    <Globe size={17} color="#58673A" />
                  </div>
                  <HorizontalBarList
                    items={countryBarItems}
                    emptyText="No user country records yet."
                    barColor="#58673A"
                  />
                </div>
              </section>

              <section className={styles.twoColRow}>
                <div className={styles.panel}>
                  <div className={styles.panelHead}>
                    <div>
                      <h2 className={styles.panelTitle}>Top Scanned Pantry Ingredients</h2>
                      <p className={styles.panelSub}>
                        {(data?.kitchen.totalPantryItems || 0).toLocaleString()} items across{' '}
                        {data?.kitchen.usersWithPantry || 0} saved pantries
                      </p>
                    </div>
                  </div>
                  <HorizontalBarList
                    items={ingredientBarItems}
                    emptyText="No pantry ingredients saved yet."
                    barColor="#C8923B"
                  />
                </div>

                <div className={styles.panel}>
                  <div className={styles.panelHead}>
                    <div>
                      <h2 className={styles.panelTitle}>Most Cooked &amp; Bookmarked Dishes</h2>
                      <p className={styles.panelSub}>
                        {data?.kitchen.mealsCookedCount || 0} eaten ·{' '}
                        {data?.kitchen.mealsPlannedCount || 0} planned ·{' '}
                        {data?.kitchen.savedMealsCount || 0} saved
                      </p>
                    </div>
                  </div>
                  <HorizontalBarList
                    items={dishBarItems}
                    emptyText="No cooked or saved dishes yet."
                    barColor="#1D7A52"
                  />
                </div>
              </section>
            </>
          )}
        </main>
      </div>
    </div>
  );
}
