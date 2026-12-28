'use client';

import { useId, useState } from 'react';

export interface TimelinePoint {
  label: string;
  visits: number;
  scans: number;
  mealsAte: number;
  paywall: number;
  signups: number;
}

/**
 * Compact sparkline inside KPI cards
 */
export function MiniSparkline({
  values,
  color = '#58673A',
}: {
  values: number[];
  color?: string;
}) {
  const gradId = useId().replace(/:/g, '');
  const pts = values.length >= 2 ? values : [0, ...(values.length ? values : [0])];
  const w = 104;
  const h = 34;
  const pad = 3;
  const max = Math.max(1, ...pts);

  const coords = pts.map((v, i) => {
    const x = pad + (i / Math.max(1, pts.length - 1)) * (w - pad * 2);
    const y = h - pad - (v / max) * (h - pad * 2);
    return { x, y };
  });

  const linePath = coords
    .map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
    .join(' ');
  const areaPath = `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${
    h - pad
  } L ${coords[0].x.toFixed(1)} ${h - pad} Z`;
  const last = coords[coords.length - 1];

  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true" style={{ overflow: 'visible' }}>
      <defs>
        <linearGradient id={`sp-${gradId}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.28" />
          <stop offset="100%" stopColor={color} stopOpacity="0.0" />
        </linearGradient>
      </defs>
      <path d={areaPath} fill={`url(#sp-${gradId})`} />
      <path
        d={linePath}
        fill="none"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx={last.x} cy={last.y} r="3" fill={color} />
    </svg>
  );
}

/**
 * Interactive Multi-Series Area & Line Chart with Hover Crosshair & Tooltip
 */
export function TrafficTrendChart({
  points,
  granularity,
}: {
  points: TimelinePoint[];
  granularity: 'day' | 'month';
}) {
  const gradVisits = useId().replace(/:/g, '');
  const gradScans = useId().replace(/:/g, '');
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [activeSeries, setActiveSeries] = useState<'all' | 'visits' | 'scans' | 'signups'>('all');

  const safePoints: TimelinePoint[] =
    points.length > 0
      ? points
      : [
          {
            label: new Date().toISOString().slice(0, 10),
            visits: 0,
            scans: 0,
            mealsAte: 0,
            paywall: 0,
            signups: 0,
          },
        ];

  const W = 720;
  const H = 256;
  const padL = 38;
  const padR = 16;
  const padT = 18;
  const padB = 34;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const maxVal = Math.max(
    4,
    ...safePoints.map((p) => {
      if (activeSeries === 'visits') return p.visits;
      if (activeSeries === 'scans') return p.scans;
      if (activeSeries === 'signups') return Math.max(p.signups, p.mealsAte);
      return Math.max(p.visits, p.scans, p.signups, p.mealsAte);
    })
  );

  // Nice rounded ceiling for 4 grid steps
  const step = Math.max(1, Math.ceil(maxVal / 4));
  const yMax = step * 4;
  const yTicks = [0, step, step * 2, step * 3, yMax];

  const getX = (idx: number) =>
    safePoints.length === 1
      ? padL + plotW / 2
      : padL + (idx / (safePoints.length - 1)) * plotW;

  const getY = (val: number) => padT + plotH - (Math.max(0, val) / yMax) * plotH;

  const buildSmoothPath = (getter: (p: TimelinePoint) => number) => {
    const pts = safePoints.map((p, i) => ({ x: getX(i), y: getY(getter(p)) }));
    if (pts.length === 1) {
      return `M ${padL} ${pts[0].y.toFixed(1)} L ${padL + plotW} ${pts[0].y.toFixed(1)}`;
    }
    let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i];
      const p1 = pts[i + 1];
      const cx = ((p0.x + p1.x) / 2).toFixed(1);
      d += ` C ${cx} ${p0.y.toFixed(1)}, ${cx} ${p1.y.toFixed(1)}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
    }
    return d;
  };

  const buildAreaPath = (lineD: string) => {
    const firstX = safePoints.length === 1 ? padL : getX(0);
    const lastX = safePoints.length === 1 ? padL + plotW : getX(safePoints.length - 1);
    const baseY = (padT + plotH).toFixed(1);
    return `${lineD} L ${lastX.toFixed(1)} ${baseY} L ${firstX.toFixed(1)} ${baseY} Z`;
  };

  const formatLabel = (raw: string) => {
    if (granularity === 'month' || raw.length === 7) {
      const [y, m] = raw.split('-');
      const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      const mi = Math.max(0, Math.min(11, Number(m) - 1));
      return `${months[mi]} '${(y || '').slice(2)}`;
    }
    const parts = raw.split('-');
    if (parts.length === 3) {
      const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      const mi = Math.max(0, Math.min(11, Number(parts[1]) - 1));
      return `${months[mi]} ${Number(parts[2])}`;
    }
    return raw;
  };

  const labelStep = Math.max(1, Math.ceil(safePoints.length / 7));

  const showVisits = activeSeries === 'all' || activeSeries === 'visits';
  const showScans = activeSeries === 'all' || activeSeries === 'scans';
  const showSignups = activeSeries === 'all' || activeSeries === 'signups';

  const visitsLine = buildSmoothPath((p) => p.visits);
  const scansLine = buildSmoothPath((p) => p.scans);
  const signupsLine = buildSmoothPath((p) => p.signups);

  const activePoint = hoverIdx !== null ? safePoints[hoverIdx] : null;
  const activeX = hoverIdx !== null ? getX(hoverIdx) : 0;

  return (
    <div>
      {/* Series Filter Legend Bar */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
          marginBottom: 12,
        }}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 14, fontSize: 12 }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 700, color: '#242820' }}>
            <span style={{ width: 10, height: 10, borderRadius: 3, background: '#58673A' }} />
            Visits
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 700, color: '#242820' }}>
            <span style={{ width: 10, height: 10, borderRadius: 3, background: '#C8923B' }} />
            Scans
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 700, color: '#242820' }}>
            <span style={{ width: 10, height: 10, borderRadius: 3, background: '#1D7A52' }} />
            Signups
          </span>
        </div>

        <div
          style={{
            display: 'inline-flex',
            background: '#F3F1EB',
            borderRadius: 10,
            padding: 2,
            gap: 2,
          }}
        >
          {(
            [
              ['all', 'All'],
              ['visits', 'Visits'],
              ['scans', 'Scans'],
              ['signups', 'Signups'],
            ] as const
          ).map(([id, lbl]) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveSeries(id)}
              style={{
                height: 26,
                padding: '0 9px',
                borderRadius: 8,
                border: 'none',
                background: activeSeries === id ? '#FFFFFF' : 'transparent',
                color: activeSeries === id ? '#242820' : '#666B5F',
                boxShadow: activeSeries === id ? '0 1px 3px rgba(0,0,0,0.08)' : 'none',
                fontSize: 11.5,
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              {lbl}
            </button>
          ))}
        </div>
      </div>

      <div style={{ position: 'relative', width: '100%' }}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          style={{ width: '100%', height: 'auto', display: 'block', overflow: 'visible' }}
          onMouseLeave={() => setHoverIdx(null)}
        >
          <defs>
            <linearGradient id={`gv-${gradVisits}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#58673A" stopOpacity="0.26" />
              <stop offset="100%" stopColor="#58673A" stopOpacity="0.01" />
            </linearGradient>
            <linearGradient id={`gs-${gradScans}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#C8923B" stopOpacity="0.2" />
              <stop offset="100%" stopColor="#C8923B" stopOpacity="0.0" />
            </linearGradient>
          </defs>

          {/* Horizontal Y-Axis Gridlines */}
          {yTicks.map((tick) => {
            const y = getY(tick);
            return (
              <g key={tick}>
                <line
                  x1={padL}
                  y1={y}
                  x2={W - padR}
                  y2={y}
                  stroke="rgba(36, 40, 32, 0.08)"
                  strokeDasharray={tick === 0 ? undefined : '4 4'}
                />
                <text
                  x={padL - 8}
                  y={y + 4}
                  textAnchor="end"
                  fontSize="11"
                  fontWeight="600"
                  fill="#7A7F73"
                >
                  {tick}
                </text>
              </g>
            );
          })}

          {/* X-Axis Labels */}
          {safePoints.map((p, idx) => {
            if (idx % labelStep !== 0 && idx !== safePoints.length - 1) return null;
            return (
              <text
                key={p.label}
                x={getX(idx)}
                y={H - 10}
                textAnchor="middle"
                fontSize="11"
                fontWeight="600"
                fill="#7A7F73"
              >
                {formatLabel(p.label)}
              </text>
            );
          })}

          {/* Visits Area & Curve */}
          {showVisits && (
            <>
              <path d={buildAreaPath(visitsLine)} fill={`url(#gv-${gradVisits})`} />
              <path
                d={visitsLine}
                fill="none"
                stroke="#58673A"
                strokeWidth="2.6"
                strokeLinecap="round"
              />
            </>
          )}

          {/* Scans Curve */}
          {showScans && (
            <>
              {activeSeries === 'scans' && (
                <path d={buildAreaPath(scansLine)} fill={`url(#gs-${gradScans})`} />
              )}
              <path
                d={scansLine}
                fill="none"
                stroke="#C8923B"
                strokeWidth="2.3"
                strokeLinecap="round"
              />
            </>
          )}

          {/* Signups Curve */}
          {showSignups && (
            <path
              d={signupsLine}
              fill="none"
              stroke="#1D7A52"
              strokeWidth="2.2"
              strokeDasharray="5 3"
              strokeLinecap="round"
            />
          )}

          {/* Hover Crosshair & Active Dots */}
          {hoverIdx !== null && activePoint && (
            <g>
              <line
                x1={activeX}
                y1={padT}
                x2={activeX}
                y2={padT + plotH}
                stroke="rgba(36, 40, 32, 0.25)"
                strokeWidth="1.2"
              />
              {showVisits && (
                <circle
                  cx={activeX}
                  cy={getY(activePoint.visits)}
                  r="4.5"
                  fill="#58673A"
                  stroke="#FFFFFF"
                  strokeWidth="2"
                />
              )}
              {showScans && (
                <circle
                  cx={activeX}
                  cy={getY(activePoint.scans)}
                  r="4.5"
                  fill="#C8923B"
                  stroke="#FFFFFF"
                  strokeWidth="2"
                />
              )}
              {showSignups && (
                <circle
                  cx={activeX}
                  cy={getY(activePoint.signups)}
                  r="4.5"
                  fill="#1D7A52"
                  stroke="#FFFFFF"
                  strokeWidth="2"
                />
              )}
            </g>
          )}

          {/* Invisible Hover Hit Columns */}
          {safePoints.map((p, idx) => {
            const colW = plotW / Math.max(1, safePoints.length);
            const x =
              safePoints.length === 1
                ? padL
                : Math.max(padL, getX(idx) - colW / 2);
            return (
              <rect
                key={`hit-${p.label}`}
                x={x}
                y={padT}
                width={safePoints.length === 1 ? plotW : colW}
                height={plotH}
                fill="transparent"
                style={{ cursor: 'crosshair' }}
                onMouseEnter={() => setHoverIdx(idx)}
                onTouchStart={() => setHoverIdx(idx)}
              />
            );
          })}
        </svg>

        {/* Floating Tooltip Card */}
        {hoverIdx !== null && activePoint && (
          <div
            style={{
              position: 'absolute',
              top: 8,
              left: activeX > W * 0.62 ? undefined : `${Math.max(8, (activeX / W) * 100)}%`,
              right: activeX > W * 0.62 ? `${Math.max(4, ((W - activeX) / W) * 100)}%` : undefined,
              background: 'rgba(19, 23, 17, 0.94)',
              color: '#F8F5EF',
              borderRadius: 12,
              padding: '9px 12px',
              fontSize: 12,
              pointerEvents: 'none',
              boxShadow: '0 10px 26px rgba(0, 0, 0, 0.24)',
              zIndex: 10,
              minWidth: 148,
            }}
          >
            <div style={{ fontWeight: 800, color: '#D9E5C3', marginBottom: 5 }}>
              {formatLabel(activePoint.label)} ({activePoint.label})
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
              <span>Visits:</span>
              <strong>{activePoint.visits}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
              <span>Scans:</span>
              <strong>{activePoint.scans}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
              <span>Meals Ate:</span>
              <strong>{activePoint.mealsAte}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
              <span>Paywall:</span>
              <strong>{activePoint.paywall}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
              <span>Signups:</span>
              <strong style={{ color: '#86EFAC' }}>{activePoint.signups}</strong>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Grouped Vertical Column Bar Chart comparing Daily, Weekly, Monthly, Yearly & Lifetime
 */
export function PeriodComparisonBarChart({
  buckets,
  activeId,
  onSelect,
}: {
  buckets: Array<{
    id: string;
    label: string;
    visits: number;
    scans: number;
    signups: number;
  }>;
  activeId: string;
  onSelect: (id: string) => void;
}) {
  const maxVal = Math.max(
    1,
    ...buckets.flatMap((b) => [b.visits, b.scans, b.signups])
  );

  return (
    <div>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: `repeat(${buckets.length}, minmax(0, 1fr))`,
          gap: 10,
          alignItems: 'end',
          height: 172,
          padding: '14px 6px 0',
          borderBottom: '1px solid rgba(36, 40, 32, 0.1)',
        }}
      >
        {buckets.map((b) => {
          const isSelected = b.id === activeId;
          const hVisits = Math.max(b.visits > 0 ? 10 : 3, Math.round((b.visits / maxVal) * 128));
          const hScans = Math.max(b.scans > 0 ? 10 : 3, Math.round((b.scans / maxVal) * 128));
          const hSignups = Math.max(b.signups > 0 ? 10 : 3, Math.round((b.signups / maxVal) * 128));

          return (
            <button
              key={b.id}
              type="button"
              onClick={() => onSelect(b.id)}
              title={`${b.label}: ${b.visits} visits, ${b.scans} scans, ${b.signups} signups`}
              style={{
                height: '100%',
                border: 'none',
                borderRadius: '12px 12px 0 0',
                background: isSelected ? 'rgba(88, 103, 58, 0.08)' : 'transparent',
                padding: '6px 6px 0',
                cursor: 'pointer',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'flex-end',
                alignItems: 'center',
                gap: 6,
              }}
            >
              <div style={{ fontSize: 11, fontWeight: 800, color: '#242820' }}>
                {b.visits.toLocaleString()}
              </div>
              <div style={{ display: 'flex', alignItems: 'flex-end', gap: 4 }}>
                <span
                  style={{
                    width: 12,
                    height: hVisits,
                    borderRadius: '4px 4px 0 0',
                    background: '#58673A',
                    transition: 'height 0.25s ease',
                  }}
                />
                <span
                  style={{
                    width: 12,
                    height: hScans,
                    borderRadius: '4px 4px 0 0',
                    background: '#C8923B',
                    transition: 'height 0.25s ease',
                  }}
                />
                <span
                  style={{
                    width: 12,
                    height: hSignups,
                    borderRadius: '4px 4px 0 0',
                    background: '#1D7A52',
                    transition: 'height 0.25s ease',
                  }}
                />
              </div>
            </button>
          );
        })}
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: `repeat(${buckets.length}, minmax(0, 1fr))`,
          gap: 10,
          paddingTop: 8,
          textAlign: 'center',
        }}
      >
        {buckets.map((b) => (
          <button
            key={`lbl-${b.id}`}
            type="button"
            onClick={() => onSelect(b.id)}
            style={{
              border: 'none',
              background: 'none',
              padding: 0,
              fontSize: 12,
              fontWeight: b.id === activeId ? 800 : 600,
              color: b.id === activeId ? '#58673A' : '#666B5F',
              cursor: 'pointer',
            }}
          >
            {b.label}
          </button>
        ))}
      </div>
    </div>
  );
}

/**
 * SVG Donut Ring Chart with Center Metric + Legend
 */
export function BreakdownDonutChart({
  centerValue,
  centerLabel,
  slices,
}: {
  centerValue: string;
  centerLabel: string;
  slices: Array<{ label: string; value: number; color: string }>;
}) {
  const total = slices.reduce((acc, s) => acc + Math.max(0, s.value), 0);
  const size = 148;
  const stroke = 18;
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;

  let offsetAcc = 0;

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 18,
        flexWrap: 'wrap',
      }}
    >
      <div style={{ position: 'relative', width: size, height: size, flexShrink: 0 }}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke="#EFECE4"
            strokeWidth={stroke}
          />
          {total > 0 &&
            slices.map((s) => {
              if (s.value <= 0) return null;
              const segLen = (s.value / total) * circ;
              const dashOffset = -offsetAcc;
              offsetAcc += segLen;
              return (
                <circle
                  key={s.label}
                  cx={size / 2}
                  cy={size / 2}
                  r={r}
                  fill="none"
                  stroke={s.color}
                  strokeWidth={stroke}
                  strokeDasharray={`${segLen} ${Math.max(0, circ - segLen)}`}
                  strokeDashoffset={dashOffset}
                  transform={`rotate(-90 ${size / 2} ${size / 2})`}
                />
              );
            })}
        </svg>
        <div
          style={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            textAlign: 'center',
            pointerEvents: 'none',
          }}
        >
          <strong style={{ fontSize: 22, fontWeight: 800, lineHeight: 1.05, color: '#242820' }}>
            {centerValue}
          </strong>
          <span style={{ fontSize: 10.5, fontWeight: 700, color: '#666B5F', marginTop: 2 }}>
            {centerLabel}
          </span>
        </div>
      </div>

      <div style={{ flex: 1, minWidth: 140, display: 'flex', flexDirection: 'column', gap: 8 }}>
        {slices.map((s) => {
          const share = total > 0 ? Math.round((s.value / total) * 100) : 0;
          return (
            <div
              key={s.label}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                fontSize: 12.5,
                gap: 8,
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7, color: '#242820', fontWeight: 600 }}>
                <span
                  style={{
                    width: 9,
                    height: 9,
                    borderRadius: 999,
                    background: s.color,
                    flexShrink: 0,
                  }}
                />
                <span>{s.label}</span>
              </span>
              <span style={{ fontWeight: 800, color: '#242820', whiteSpace: 'nowrap' }}>
                {s.value.toLocaleString()}{' '}
                <span style={{ color: '#7A7F73', fontWeight: 600, fontSize: 11.5 }}>
                  ({share}%)
                </span>
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/**
 * Semi-circular Radial Gauge for Daily Scan Quota / OpenRouter Credit Cap
 */
export function QuotaRadialGauge({
  used,
  cap,
}: {
  used: number;
  cap: number;
}) {
  const safeCap = Math.max(1, cap);
  const ratio = Math.min(1, Math.max(0, used / safeCap));
  const pctNum = Math.round(ratio * 100);
  const r = 52;
  const arcLen = Math.PI * r;
  const filled = arcLen * ratio;
  const color = pctNum >= 85 ? '#B91C1C' : pctNum >= 60 ? '#C8923B' : '#58673A';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
      <svg width="136" height="80" viewBox="0 0 136 80">
        <path
          d="M 16 68 A 52 52 0 0 1 120 68"
          fill="none"
          stroke="#EFECE4"
          strokeWidth="12"
          strokeLinecap="round"
        />
        <path
          d="M 16 68 A 52 52 0 0 1 120 68"
          fill="none"
          stroke={color}
          strokeWidth="12"
          strokeLinecap="round"
          strokeDasharray={`${filled} ${arcLen}`}
        />
        <text x="68" y="56" textAnchor="middle" fontSize="20" fontWeight="800" fill="#242820">
          {used}/{safeCap}
        </text>
        <text x="68" y="72" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#7A7F73">
          TODAY&apos;S SCAN CAP ({pctNum}%)
        </text>
      </svg>
    </div>
  );
}

/**
 * Horizontal Ranked Bar List (Countries, Ingredients, Dishes, Pages)
 */
export function HorizontalBarList({
  items,
  emptyText,
  barColor = '#58673A',
}: {
  items: Array<{ key: string; label: string; sub?: string; value: number; rightLabel: string }>;
  emptyText: string;
  barColor?: string;
}) {
  if (!items.length) {
    return <p style={{ margin: 0, fontSize: 13, color: '#7A7F73' }}>{emptyText}</p>;
  }
  const max = Math.max(1, ...items.map((i) => i.value));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {items.map((item) => {
        const wPct = Math.min(100, Math.max(item.value > 0 ? 5 : 0, (item.value / max) * 100));
        return (
          <div key={item.key}>
            <div
              style={{
                display: 'flex',
                alignItems: 'baseline',
                justifyContent: 'space-between',
                gap: 8,
                fontSize: 12.5,
                marginBottom: 4,
              }}
            >
              <span
                style={{
                  fontWeight: 700,
                  color: '#242820',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {item.label}
                {item.sub && (
                  <span style={{ color: '#7A7F73', fontWeight: 500, marginLeft: 5, fontSize: 11.5 }}>
                    {item.sub}
                  </span>
                )}
              </span>
              <span style={{ fontWeight: 700, color: '#58673A', whiteSpace: 'nowrap', fontSize: 12 }}>
                {item.rightLabel}
              </span>
            </div>
            <div
              style={{
                height: 7,
                borderRadius: 999,
                background: '#F1EFE8',
                overflow: 'hidden',
              }}
            >
              <div
                style={{
                  height: '100%',
                  width: `${wPct}%`,
                  background: barColor,
                  borderRadius: 999,
                  transition: 'width 0.25s ease',
                }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}
