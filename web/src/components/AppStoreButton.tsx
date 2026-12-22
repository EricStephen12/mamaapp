'use client';

import { useState } from 'react';
import Link from 'next/link';
import { X } from 'lucide-react';

export function AppStoreButton() {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button type="button" className="cta-secondary" onClick={() => setOpen(true)}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M15.96 6.32c.64-.78 1.07-1.86.95-2.94-.92.04-2.04.61-2.7 1.39-.59.68-1.1 1.78-.96 2.84 1.03.08 2.07-.52 2.71-1.29z" />
        </svg>
        App Store
      </button>

      {open && (
        <div className="modal-backdrop" onClick={() => setOpen(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
              <div>
                <h3 style={{ margin: 0, fontFamily: 'var(--font-serif), Georgia, serif', fontSize: 24 }}>
                  iOS App Coming Soon
                </h3>
                <p style={{ margin: '8px 0 0', fontSize: 14, lineHeight: 1.5, color: 'var(--ink-muted)' }}>
                  Mama Dish for iPhone is on the way. You can use the full web feed right in Safari today — or grab the Android Beta on Google Play.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close"
                className="modal-close"
                onClick={() => setOpen(false)}
              >
                <X size={16} />
              </button>
            </div>
            <div style={{ display: 'flex', gap: 10, marginTop: 18 }}>
              <Link href="/feed" className="cta-primary" style={{ flex: 1, justifyContent: 'center' }} onClick={() => setOpen(false)}>
                Open Web Feed
              </Link>
              <a
                href="https://play.google.com/store/apps/details?id=com.mamakitchen.app"
                target="_blank"
                rel="noopener noreferrer"
                className="cta-secondary"
              >
                Android Beta
              </a>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
