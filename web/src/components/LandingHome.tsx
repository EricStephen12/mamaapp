import Link from 'next/link';
import { ArrowRight, CalendarDays, Camera, Clock, Globe2, Package, ScanLine, Wallet } from 'lucide-react';
import { FunnelTracker } from './FunnelTracker';
import { MamaPlatePlaceholder } from './MamaPlatePlaceholder';
import { SiteFooter } from './SiteFooter';
import { SiteHeader } from './SiteHeader';
import { COOK_GUIDES } from '@/lib/server/cookGuides';
import { BRAND_TAGLINE } from '@/lib/server/siteConfig';

const FEATURED_SLUGS = [
  'yam-and-eggs',
  'eggs-and-rice',
  'chicken-and-rice',
  'pasta-and-tomatoes',
  'beans-and-rice',
  'plantain-and-eggs',
  'potatoes-and-eggs',
  'canned-fish-and-rice',
];

export function LandingHome() {
  const featured = FEATURED_SLUGS.map((s) => COOK_GUIDES.find((g) => g.slug === s)).filter(
    (g): g is NonNullable<typeof g> => Boolean(g)
  );

  return (
    <div className="doc-shell" style={{ background: '#FAF7F2', color: '#242820' }}>
      <FunnelTracker source="/" />
      <SiteHeader active="home" />

      <main className="doc-main" style={{ maxWidth: 960, paddingTop: 40, paddingBottom: 64 }}>
        {/* Hero */}
        <section
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
            alignItems: 'center',
            gap: 32,
            marginBottom: 56,
          }}
        >
          <div>
            <p
              style={{
                margin: '0 0 10px',
                fontSize: 12,
                fontWeight: 800,
                letterSpacing: '0.08em',
                textTransform: 'uppercase',
                color: '#58673A',
              }}
            >
              Global kitchen companion &middot; Free to try
            </p>
            <h1
              style={{
                margin: '0 0 16px',
                fontFamily: 'var(--font-serif), Georgia, serif',
                fontSize: 'clamp(34px, 5vw, 50px)',
                lineHeight: 1.08,
                fontWeight: 700,
                letterSpacing: '-0.02em',
                color: '#242820',
              }}
            >
              {BRAND_TAGLINE}
            </h1>
            <p
              style={{
                margin: '0 0 26px',
                fontSize: 16.5,
                lineHeight: 1.6,
                color: '#52574C',
                maxWidth: 480,
              }}
            >
              Take a photo of what is already in your fridge or pantry. Mama Dish builds your editable ingredient list, matches meals to your location and budget, logs what you eat, and helps plan the next three days.
            </p>

            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 12 }}>
              <Link
                href="/feed?scan=1"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 9,
                  height: 52,
                  padding: '0 24px',
                  borderRadius: 999,
                  background: '#58673A',
                  color: '#FFFFFF',
                  fontSize: 16,
                  fontWeight: 800,
                  textDecoration: 'none',
                  boxShadow: '0 10px 24px rgba(88, 103, 58, 0.25)',
                }}
              >
                <ScanLine size={19} />
                <span>Scan your kitchen</span>
              </Link>
              <Link
                href="/feed"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  height: 52,
                  padding: '0 20px',
                  borderRadius: 999,
                  border: '1px solid rgba(36, 40, 32, 0.16)',
                  background: '#FFFFFF',
                  color: '#242820',
                  fontSize: 15,
                  fontWeight: 700,
                  textDecoration: 'none',
                }}
              >
                <span>Open meal feed</span>
                <ArrowRight size={15} />
              </Link>
            </div>
            <p style={{ margin: '12px 0 0', fontSize: 12.5, color: '#6E7367' }}>
              No signup needed to start. Includes 2 free AI kitchen scans; edit your pantry manually anytime.
            </p>
          </div>

          <div
            style={{
              background: '#161A13',
              borderRadius: 28,
              padding: 28,
              color: '#F8F5EF',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 16,
              minHeight: 280,
              boxShadow: '0 20px 50px rgba(15, 18, 13, 0.16)',
            }}
          >
            <MamaPlatePlaceholder
              variant="dark"
              iconSize={170}
              style={{ position: 'relative', width: 220, height: 170 }}
            />
            <div style={{ textAlign: 'center', maxWidth: 260 }}>
              <div style={{ fontSize: 15, fontWeight: 700, color: '#EEF5E3' }}>
                One connected kitchen
              </div>
              <div style={{ fontSize: 12.5, color: 'rgba(248, 245, 239, 0.72)', marginTop: 4 }}>
                Pantry &middot; Meals &middot; Three-day plan &middot; Local budget
              </div>
            </div>
          </div>
        </section>

        {/* How it works */}
        <section style={{ marginBottom: 56 }}>
          <h2
            style={{
              margin: '0 0 20px',
              fontFamily: 'var(--font-serif), Georgia, serif',
              fontSize: 28,
              fontWeight: 700,
              color: '#242820',
            }}
          >
            How it works
          </h2>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
              gap: 16,
            }}
          >
            {[
              {
                icon: <Camera size={20} color="#58673A" />,
                title: '1. Scan what you own',
                text: 'Snap your fridge or counter, fix any item names or quantities, and save your pantry.',
              },
              {
                icon: <Globe2 size={20} color="#58673A" />,
                title: '2. See meals that fit',
                text: 'Browse dishes built from those ingredients, ranked by your country, currency, and meal time.',
              },
              {
                icon: <CalendarDays size={20} color="#58673A" />,
                title: '3. Log and plan ahead',
                text: 'Tap Ate to update your pantry and calendar automatically, then review suggestions for the next three days.',
              },
            ].map((step) => (
              <div
                key={step.title}
                style={{
                  background: '#FFFFFF',
                  border: '1px solid rgba(36, 40, 32, 0.08)',
                  borderRadius: 20,
                  padding: 20,
                }}
              >
                <div
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: 12,
                    background: 'rgba(88, 103, 58, 0.1)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    marginBottom: 12,
                  }}
                >
                  {step.icon}
                </div>
                <h3 style={{ margin: '0 0 6px', fontSize: 16, fontWeight: 800, color: '#242820' }}>
                  {step.title}
                </h3>
                <p style={{ margin: 0, fontSize: 14, lineHeight: 1.55, color: '#52574C' }}>
                  {step.text}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* 4 Hubs */}
        <section style={{ marginBottom: 56 }}>
          <h2
            style={{
              margin: '0 0 18px',
              fontFamily: 'var(--font-serif), Georgia, serif',
              fontSize: 28,
              fontWeight: 700,
              color: '#242820',
            }}
          >
            Browse by what you need
          </h2>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
              gap: 14,
            }}
          >
            {[
              {
                href: '/ingredients',
                icon: <Package size={18} color="#58673A" />,
                title: 'By ingredient',
                sub: 'Yam & eggs, rice, pasta, oats, fish',
              },
              {
                href: '/meal-time',
                icon: <Clock size={18} color="#58673A" />,
                title: 'By meal time',
                sub: 'Quick breakfasts, lunches, and dinners',
              },
              {
                href: '/budget',
                icon: <Wallet size={18} color="#58673A" />,
                title: 'On a budget',
                sub: 'Low-cost pantry combinations',
              },
              {
                href: '/cuisines',
                icon: <Globe2 size={18} color="#58673A" />,
                title: 'Global kitchens',
                sub: 'Everyday meals across regions',
              },
            ].map((hub) => (
              <Link
                key={hub.href}
                href={hub.href}
                style={{
                  background: '#FFFFFF',
                  border: '1px solid rgba(36, 40, 32, 0.08)',
                  borderRadius: 18,
                  padding: 18,
                  textDecoration: 'none',
                  color: '#242820',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                }}
              >
                {hub.icon}
                <strong style={{ fontSize: 15.5 }}>{hub.title}</strong>
                <span style={{ fontSize: 13, color: '#666B5F', lineHeight: 1.45 }}>{hub.sub}</span>
              </Link>
            ))}
          </div>
        </section>

        {/* Featured Draft Cooking Guides */}
        <section>
          <div
            style={{
              display: 'flex',
              alignItems: 'baseline',
              justifyContent: 'space-between',
              gap: 12,
              flexWrap: 'wrap',
              marginBottom: 16,
            }}
          >
            <h2
              style={{
                margin: 0,
                fontFamily: 'var(--font-serif), Georgia, serif',
                fontSize: 28,
                fontWeight: 700,
                color: '#242820',
              }}
            >
              Everyday cooking guides
            </h2>
            <Link
              href="/cook"
              style={{
                fontSize: 14,
                fontWeight: 700,
                color: '#58673A',
                textDecoration: 'none',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
              }}
            >
              <span>View all 20 guides</span>
              <ArrowRight size={14} />
            </Link>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
              gap: 14,
            }}
          >
            {featured.map((guide) => (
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
                  gap: 6,
                }}
              >
                <div style={{ fontSize: 11.5, fontWeight: 700, color: '#58673A' }}>
                  {guide.regionLabel} &middot; {guide.prepMinutes + guide.cookMinutes} min
                </div>
                <strong style={{ fontSize: 16, lineHeight: 1.3 }}>{guide.title}</strong>
                <span style={{ fontSize: 13, color: '#666B5F', lineHeight: 1.45 }}>
                  {guide.summary}
                </span>
              </Link>
            ))}
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
