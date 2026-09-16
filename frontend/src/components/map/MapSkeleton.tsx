import React from 'react';
import { Radio, Compass, Navigation } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';

export function MapSkeleton() {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading interactive spatial map..."
      className="relative w-full h-full min-h-[450px] rounded-3xl bg-slate-950/95 border border-slate-800/80 shadow-2xl overflow-hidden flex flex-col items-center justify-center select-none"
    >
      {/* Background Spatial Coordinates Grid */}
      <div className="absolute inset-0 bg-[linear-gradient(to_right,#1e293b18_1px,transparent_1px),linear-gradient(to_bottom,#1e293b18_1px,transparent_1px)] bg-[size:32px_32px] pointer-events-none" />

      {/* Radial Glow & Radar Pulse Ring */}
      <div className="absolute w-96 h-96 rounded-full bg-cyan-500/5 blur-3xl pointer-events-none" />
      <div className="absolute w-72 h-72 rounded-full border border-cyan-500/20 animate-ping opacity-25 pointer-events-none" />
      <div className="absolute w-48 h-48 rounded-full border border-emerald-500/30 animate-pulse pointer-events-none" />

      {/* Simulated Spatial Charging Nodes */}
      <div className="absolute top-1/4 left-1/4 flex items-center space-x-1 opacity-60">
        <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse shadow-sm shadow-emerald-400/50" />
        <span className="text-[9px] font-mono font-bold text-emerald-400/80 bg-slate-900/80 px-1.5 py-0.5 rounded border border-emerald-500/30">
          STN-01
        </span>
      </div>

      <div className="absolute bottom-1/3 right-1/4 flex items-center space-x-1 opacity-60">
        <span className="w-2.5 h-2.5 rounded-full bg-azure-400 animate-pulse shadow-sm shadow-azure-400/50" />
        <span className="text-[9px] font-mono font-bold text-azure-400/80 bg-slate-900/80 px-1.5 py-0.5 rounded border border-azure-500/30">
          STN-02
        </span>
      </div>

      {/* Floating Spatial HUD Pill in Center */}
      <div className="relative z-10 flex flex-col items-center space-y-4 px-6 py-5 rounded-2xl bg-slate-900/90 border border-slate-700/80 backdrop-blur-xl shadow-2xl max-w-xs text-center">
        <div className="relative flex items-center justify-center">
          <div className="p-3.5 rounded-2xl bg-slate-800 text-cyan-400 border border-cyan-500/30 shadow-lg shadow-cyan-500/10">
            <Compass className="w-7 h-7 animate-spin [animation-duration:8s]" />
          </div>
          <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
        </div>

        <div className="space-y-1">
          <div className="text-xs font-black uppercase tracking-wider text-slate-200 flex items-center justify-center gap-1.5 font-display">
            <Navigation className="w-3.5 h-3.5 text-cyan-400" />
            <span>Topographic Map Loading</span>
          </div>
          <p className="text-[11px] text-slate-400 font-medium">
            Syncing Leaflet tiles, elevation contours & CCS2 live telemetry...
          </p>
        </div>

        {/* Minimal loading bar */}
        <div className="w-full pt-1">
          <Skeleton variant="pill" className="w-full h-1.5 bg-slate-800" />
        </div>
      </div>

      {/* Bottom Floating Coordinates HUD Overlay */}
      <div className="absolute bottom-4 left-4 right-4 flex items-center justify-between pointer-events-none">
        <div className="flex items-center space-x-2 px-3 py-1.5 rounded-xl bg-slate-900/80 border border-slate-800 text-[10px] font-mono text-slate-400 backdrop-blur-md">
          <Radio className="w-3 h-3 text-emerald-400 animate-pulse" />
          <span>GPS FIX: 18.9220° N, 72.8347° E</span>
        </div>
        <div className="text-[10px] font-mono text-slate-500 px-2 py-1 rounded bg-slate-900/60 border border-slate-800/60">
          LEAFLET v1.9 • POSTGIS
        </div>
      </div>
    </div>
  );
}

export default MapSkeleton;
