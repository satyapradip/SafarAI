import React from 'react';
import { Map as MapIcon } from 'lucide-react';

/**
 * Placeholder while the map component loads. Neutral by design (non-negotiable 1): no coordinates, station
 * markers, provider or version text, so nothing here can be read as a location or a result.
 */
export function MapSkeleton() {
  return (
    <div
      data-avoid-floating=""
      role="status"
      aria-live="polite"
      aria-busy="true"
      className="skeleton-shimmer relative flex h-full min-h-[450px] w-full select-none flex-col items-center justify-center gap-3 rounded-3xl border border-slate-200"
    >
      <MapIcon className="h-8 w-8 text-slate-400" aria-hidden="true" />
      <p className="text-sm font-medium text-slate-600">Loading the map…</p>
    </div>
  );
}

export default MapSkeleton;
