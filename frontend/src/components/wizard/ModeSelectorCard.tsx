'use client';

import React from 'react';
import { Zap, Compass, ShieldCheck, CloudSun, BatteryCharging, Utensils } from 'lucide-react';
import { TripMode } from '@safarai/types';

interface ModeSelectorCardProps {
  selectedMode: TripMode;
  onSelectMode: (mode: TripMode) => void;
}

export const ModeSelectorCard: React.FC<ModeSelectorCardProps> = ({
  selectedMode,
  onSelectMode,
}) => {
  return (
    <div className="w-full">
      <div className="text-center mb-6">
        <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-emerald-100 text-emerald-800 text-[11px] font-black uppercase tracking-wider rounded-full border border-emerald-300">
          Step 1 • Choose Your Odyssey Engine
        </span>
        <h2 className="text-2xl sm:text-3xl font-black text-slate-900 mt-2 tracking-tight">
          How Are You Journeying?
        </h2>
        <p className="text-slate-600 text-xs sm:text-sm max-w-lg mx-auto mt-1">
          Select your vehicle archetype. SafarAI tailors energy estimates for EVs or scenic corridor ideas for petrol and hybrid trips.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
        {/* Mode A: Electric Odyssey (EV) */}
        <button
          type="button"
          onClick={() => onSelectMode('EV')}
          className={`relative text-left p-5 sm:p-6 rounded-3xl border-2 transition-all duration-300 flex flex-col justify-between min-h-[220px] sm:min-h-[240px] ${
            selectedMode === 'EV'
              ? 'bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 text-white border-slate-900 shadow-neo-lg ring-4 ring-azure-500/20 translate-y-[-2px]'
              : 'bg-white/80 backdrop-blur-xl border-slate-200 text-slate-900 hover:border-slate-400 hover:shadow-md'
          }`}
        >
          {selectedMode === 'EV' && (
            <span className="absolute top-4 right-4 px-2.5 py-0.5 bg-azure-500 text-white text-[10px] font-black uppercase tracking-wider rounded-full shadow-sm">
              Active Mode
            </span>
          )}

          <div>
            <div className="flex items-center gap-3 mb-3">
              <div
                className={`w-12 h-12 rounded-2xl flex items-center justify-center border-2 ${
                  selectedMode === 'EV'
                    ? 'bg-azure-500 text-white border-azure-400'
                    : 'bg-azure-50 text-azure-600 border-azure-200'
                }`}
              >
                <Zap className="w-6 h-6 animate-pulse" />
              </div>
              <div>
                <h3 className="font-black text-lg sm:text-xl tracking-tight">
                  ⚡ Electric Odyssey
                </h3>
                <p
                  className={`text-xs font-semibold ${
                    selectedMode === 'EV' ? 'text-azure-300' : 'text-slate-500'
                  }`}
                >
                  Pure EV • Physics Range & Charging
                </p>
              </div>
            </div>

            <p
              className={`text-xs sm:text-sm leading-relaxed mb-4 ${
                selectedMode === 'EV' ? 'text-slate-300' : 'text-slate-600'
              }`}
            >
              Deterministic battery consumption estimates considering elevation gradients, aerodynamic drag, and charging stops from source-labelled station data.
            </p>
          </div>

          <div className="flex flex-wrap gap-2 pt-3 border-t border-slate-200/20">
            <span
              className={`inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-xl ${
                selectedMode === 'EV' ? 'bg-white/10 text-azure-200' : 'bg-slate-100 text-slate-700'
              }`}
            >
              <BatteryCharging className="w-3.5 h-3.5" /> Elevation & Drag Math
            </span>
            <span
              className={`inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-xl ${
                selectedMode === 'EV' ? 'bg-white/10 text-azure-200' : 'bg-slate-100 text-slate-700'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" /> Labelled Charger Data
            </span>
          </div>
        </button>

        {/* Mode B: Scenic Explorer (Petrol / Tourist) */}
        <button
          type="button"
          onClick={() => onSelectMode('PETROL')}
          className={`relative text-left p-5 sm:p-6 rounded-3xl border-2 transition-all duration-300 flex flex-col justify-between min-h-[220px] sm:min-h-[240px] ${
            selectedMode === 'PETROL'
              ? 'bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 text-white border-slate-900 shadow-neo-lg ring-4 ring-amber-500/20 translate-y-[-2px]'
              : 'bg-white/80 backdrop-blur-xl border-slate-200 text-slate-900 hover:border-slate-400 hover:shadow-md'
          }`}
        >
          {selectedMode === 'PETROL' && (
            <span className="absolute top-4 right-4 px-2.5 py-0.5 bg-amber-500 text-slate-950 text-[10px] font-black uppercase tracking-wider rounded-full shadow-sm">
              Active Mode
            </span>
          )}

          <div>
            <div className="flex items-center gap-3 mb-3">
              <div
                className={`w-12 h-12 rounded-2xl flex items-center justify-center border-2 ${
                  selectedMode === 'PETROL'
                    ? 'bg-amber-500 text-slate-950 border-amber-400'
                    : 'bg-amber-50 text-amber-600 border-amber-200'
                }`}
              >
                <Compass className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-black text-lg sm:text-xl tracking-tight">
                  🚗 Scenic Explorer
                </h3>
                <p
                  className={`text-xs font-semibold ${
                    selectedMode === 'PETROL' ? 'text-amber-300' : 'text-slate-500'
                  }`}
                >
                  Petrol / Hybrid • Curated Tourism & Food
                </p>
              </div>
            </div>

            <p
              className={`text-xs sm:text-sm leading-relaxed mb-4 ${
                selectedMode === 'PETROL' ? 'text-slate-300' : 'text-slate-600'
              }`}
            >
              No battery planning needed. For family and tourist road-trippers: highway food stops, stays and weather-aware ideas when sources are available.
            </p>
          </div>

          <div className="flex flex-wrap gap-2 pt-3 border-t border-slate-200/20">
            <span
              className={`inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-xl ${
                selectedMode === 'PETROL' ? 'bg-white/10 text-amber-200' : 'bg-slate-100 text-slate-700'
              }`}
            >
              <Utensils className="w-3.5 h-3.5" /> Iconic Highway Dhabas
            </span>
            <span
              className={`inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-xl ${
                selectedMode === 'PETROL' ? 'bg-white/10 text-amber-200' : 'bg-slate-100 text-slate-700'
              }`}
            >
              <CloudSun className="w-3.5 h-3.5" /> Weather when a source reports it
            </span>
          </div>
        </button>
      </div>
    </div>
  );
};
