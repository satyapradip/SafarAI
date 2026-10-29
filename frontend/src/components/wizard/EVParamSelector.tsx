'use client';

import React from 'react';
import { Battery, Zap, Wind, ShieldAlert, Check } from 'lucide-react';
import { type EvParamsDraft, parseSocInput } from '@/lib/ev-inputs';

/**
 * EV step of the trip wizard (R1-G5, D5). Nothing is preselected: a preset counts only once the traveler
 * selects it, and the starting battery level is typed for this trip. No default vehicle or SOC exists.
 */
interface EVParamSelectorProps {
  evParams: EvParamsDraft;
  onUpdateEvParams: (params: EvParamsDraft) => void;
}

const POPULAR_EVS = [
  {
    model: 'Tata Nexon EV Max',
    capacityKwh: 40.5,
    tag: '40.5 kWh • 453 km ARAI',
    badge: 'Most Popular',
  },
  {
    model: 'MG ZS EV',
    capacityKwh: 50.3,
    tag: '50.3 kWh • 461 km ARAI',
    badge: 'Long Range',
  },
  {
    model: 'Hyundai Ioniq 5',
    capacityKwh: 72.6,
    tag: '72.6 kWh • 631 km ARAI',
    badge: 'Ultra Fast 800V',
  },
  {
    model: 'Mahindra XUV400 EL',
    capacityKwh: 39.4,
    tag: '39.4 kWh • 456 km ARAI',
    badge: 'High Torque',
  },
];

export const EVParamSelector: React.FC<EVParamSelectorProps> = ({
  evParams,
  onUpdateEvParams,
}) => {
  const getSocColor = (soc: number | null) => {
    if (soc === null) return 'text-slate-400';
    if (soc < 25) return 'text-rose-600';
    if (soc < 60) return 'text-amber-600';
    return 'text-emerald-600';
  };

  return (
    <div className="w-full space-y-6">
      <div className="text-center mb-6">
        <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-azure-100 text-azure-800 text-[11px] font-black uppercase tracking-wider rounded-full border border-azure-300">
          Electric Odyssey Configuration
        </span>
        <h2 className="text-2xl sm:text-3xl font-black text-slate-900 mt-2 tracking-tight">
          Vehicle Battery & Climate Setup
        </h2>
        <p className="text-slate-600 text-xs sm:text-sm max-w-lg mx-auto mt-1">
          SafarAI estimates energy use from the battery facts you give here. Choose your vehicle and enter your current battery level.
        </p>
      </div>

      {/* Vehicle Model Selector */}
      <div className="bg-white/90 backdrop-blur-xl border-2 border-slate-900 rounded-3xl p-5 sm:p-6 shadow-neo-lg space-y-6">
        <div>
          <label className="block text-xs font-black text-slate-900 uppercase tracking-wider mb-2.5 flex items-center justify-between">
            <span className="flex items-center gap-1.5">
              <Zap className="w-4 h-4 text-azure-600" />
              1. Select Your Electric Vehicle Model
            </span>
            <span className="text-[11px] font-bold text-azure-700">
              {evParams.batteryCapacityKwh === null ? 'Not selected' : `${evParams.batteryCapacityKwh} kWh Pack`}
            </span>
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {POPULAR_EVS.map((ev) => {
              const isSelected = evParams.vehicleModel === ev.model;

              return (
                <button
                  key={ev.model}
                  type="button"
                  onClick={() =>
                    onUpdateEvParams({
                      ...evParams,
                      vehicleModel: ev.model,
                      batteryCapacityKwh: ev.capacityKwh,
                    })
                  }
                  className={`p-4 rounded-2xl border-2 text-left transition-all flex items-center justify-between ${
                    isSelected
                      ? 'bg-azure-50 border-azure-600 text-azure-950 shadow-neo ring-2 ring-azure-500/20'
                      : 'bg-slate-50 border-slate-200 text-slate-900 hover:border-slate-300 hover:bg-white'
                  }`}
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-black">{ev.model}</span>
                      <span
                        className={`text-[9px] font-black uppercase px-2 py-0.5 rounded-full ${
                          isSelected ? 'bg-azure-600 text-white' : 'bg-slate-200 text-slate-700'
                        }`}
                      >
                        {ev.badge}
                      </span>
                    </div>
                    <p className="text-[11px] font-medium text-slate-500 mt-0.5">{ev.tag}</p>
                  </div>
                  <div
                    className={`w-5 h-5 rounded-lg border flex items-center justify-center shrink-0 ${
                      isSelected ? 'bg-azure-600 border-azure-600 text-white' : 'border-slate-300 bg-white'
                    }`}
                  >
                    {isSelected && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Starting State of Charge (SOC) Slider */}
        <div className="pt-4 border-t border-slate-200">
          <div className="flex items-center justify-between mb-2">
            <label className="text-xs font-black text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
              <Battery className="w-4 h-4 text-emerald-600" />
              2. Starting Battery Level (State of Charge)
            </label>
            <span className={`text-base sm:text-lg font-black ${getSocColor(evParams.startingSocPercent)}`}>
              {evParams.startingSocPercent === null ? 'Not entered' : `${evParams.startingSocPercent}%`}
            </span>
          </div>

          <div className="space-y-2">
            {/* Typed for this trip: no starting value exists until the traveler enters one. */}
            <input
              type="number"
              inputMode="decimal"
              min={0}
              max={100}
              placeholder="Current battery level, e.g. 72"
              value={evParams.startingSocPercent ?? ''}
              onChange={(e) => onUpdateEvParams({ ...evParams, startingSocPercent: parseSocInput(e.target.value) })}
              className="w-full bg-white border-2 border-slate-200 rounded-2xl px-4 py-3 text-sm font-bold text-slate-900 min-h-[44px]"
              data-testid="wizard-soc-input"
            />
            <p className="text-[10px] font-bold text-slate-500">Read it from your vehicle display (0–100 %).</p>
          </div>
        </div>

        {/* Climate & AC Thermal Comfort */}
        <div className="pt-4 border-t border-slate-200">
          <label className="block text-xs font-black text-slate-900 uppercase tracking-wider mb-2.5 flex items-center gap-1.5">
            <Wind className="w-4 h-4 text-azure-600" />
            3. Cabin Air Conditioning (Thermal HVAC Load)
          </label>

          <div className="grid grid-cols-3 gap-3">
            {[
              { level: 'ECO' as const, label: 'Eco Mild', desc: 'Minimal HVAC load' },
              { level: 'NORMAL' as const, label: 'Comfort 22°C', desc: 'Standard cooling' },
              { level: 'MAX' as const, label: 'Summer 42°C', desc: 'High thermal draw' },
            ].map((ac) => {
              const isSelected = evParams.acComfortLevel === ac.level;

              return (
                <button
                  key={ac.level}
                  type="button"
                  onClick={() =>
                    onUpdateEvParams({
                      ...evParams,
                      acComfortLevel: ac.level,
                    })
                  }
                  className={`p-3 rounded-2xl border-2 text-center transition-all ${
                    isSelected
                      ? 'bg-azure-600 text-white border-azure-800 shadow-sm'
                      : 'bg-slate-50 border-slate-200 text-slate-900 hover:border-slate-300'
                  }`}
                >
                  <div className="text-xs font-black">{ac.label}</div>
                  <div
                    className={`text-[10px] font-medium mt-0.5 ${
                      isSelected ? 'text-azure-200' : 'text-slate-500'
                    }`}
                  >
                    {ac.desc}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Planning-estimate notice (R1-G5: no guarantee is made) */}
        <div className="p-4 bg-azure-50 border border-azure-200 rounded-2xl flex items-start gap-3">
          <ShieldAlert className="w-5 h-5 text-azure-700 shrink-0 mt-0.5" />
          <div className="text-xs font-medium text-azure-950 leading-relaxed">
            <span className="font-black">Planning estimate, not a guarantee:</span> energy use is estimated from the facts you enter and generic assumptions (shown with the plan). Real consumption varies; always keep a margin and check charger availability yourself.
          </div>
        </div>
      </div>
    </div>
  );
};
