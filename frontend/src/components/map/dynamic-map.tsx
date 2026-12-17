'use client';

import dynamic from 'next/dynamic';
import type { BountyTerritory, LeafletMapProps } from './leaflet-map';

export type { BountyTerritory, LeafletMapProps };

const LeafletMap = dynamic(() => import('./leaflet-map'), {
  ssr: false,
  loading: () => (
    <div className="w-full h-full flex flex-col items-center justify-center bg-[#0a0d0f] text-xs text-gray-400 gap-2 rounded-xl border border-[var(--color-border)]">
      <div className="w-6 h-6 border-2 border-[#2dd4bf] border-t-transparent rounded-full animate-spin" />
      <span>Loading Live Map…</span>
    </div>
  ),
});

export function DynamicMap(props: LeafletMapProps) {
  return <LeafletMap {...props} />;
}
