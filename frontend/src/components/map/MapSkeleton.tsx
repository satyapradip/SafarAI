import React from 'react';
import { MapPin } from 'lucide-react';

export function MapSkeleton() {
  return (
    <div className="w-full h-full min-h-[400px] rounded-xl bg-slate-900/80 border border-slate-800 flex flex-col items-center justify-center space-y-3 animate-pulse">
      <div className="p-4 rounded-full bg-slate-800 text-emerald-400">
        <MapPin className="w-8 h-8 animate-bounce" />
      </div>
      <div className="text-xs font-semibold text-slate-300">Initializing Interactive PostGIS Map...</div>
      <div className="text-[10px] text-slate-500">Loading Leaflet viewport & spatial stations</div>
    </div>
  );
}
