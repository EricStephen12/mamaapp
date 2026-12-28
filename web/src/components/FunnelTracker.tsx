'use client';

import { useEffect } from 'react';
import { trackPageVisitOnce } from '@/lib/analytics';

export function FunnelTracker({ source }: { source: string }) {
  useEffect(() => {
    trackPageVisitOnce(source);
  }, [source]);
  return null;
}
