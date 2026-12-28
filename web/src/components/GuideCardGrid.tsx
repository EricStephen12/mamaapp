import Link from 'next/link';
import { Clock, Globe2 } from 'lucide-react';
import type { CookGuide } from '@/lib/server/cookGuides';

export function GuideCardGrid({ guides }: { guides: CookGuide[] }) {
  return (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
        gap: 14,
      }}
    >
      {guides.map((guide) => (
        <Link
          key={guide.slug}
          href={`/cook/${guide.slug}`}
          style={{
            background: '#FFFFFF',
            border: '1px solid rgba(36, 40, 32, 0.08)',
            borderRadius: 18,
            padding: 18,
            textDecoration: 'none',
            color: '#242820',
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
              fontSize: 11.5,
              fontWeight: 700,
              color: '#58673A',
            }}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <Globe2 size={12} />
              {guide.regionLabel}
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <Clock size={12} />
              {guide.prepMinutes + guide.cookMinutes} min
            </span>
          </div>
          <h3 style={{ margin: 0, fontSize: 16.5, lineHeight: 1.3, color: '#242820' }}>
            {guide.title}
          </h3>
          <p style={{ margin: 0, fontSize: 13.5, lineHeight: 1.5, color: '#52574C' }}>
            {guide.summary}
          </p>
          <div style={{ marginTop: 'auto', fontSize: 11.5, color: '#7A7F73', fontWeight: 600 }}>
            {guide.mealTime} &middot; {guide.budgetTier === 'low' ? 'Low-cost pantry' : 'Moderate cost'} &middot; Draft
          </div>
        </Link>
      ))}
    </div>
  );
}
