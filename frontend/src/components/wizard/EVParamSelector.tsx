'use client';

import React from 'react';
import { Battery, Zap, Wind, ShieldAlert, Check } from 'lucide-react';
import { EvParams } from '@safarai/types';

interface EVParamSelectorProps {
  evParams: EvParams;
  onUpdateEvParams: (params: EvParams) => void;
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
  const getSocColor = (soc: number) => {
    if (soc < 25) return 'bg-rose-500 text-rose-500';
    if (soc < 60) return 'bg-amber-500 text-amber-500';
    return 'bg-emerald-500 text-emerald-500';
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
          SafarAI models aerodynamic drag, Western Ghats elevation climb, and AC thermal load to guarantee zero range anxiety.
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
              {evParams.batteryCapacityKwh} kWh Pack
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
            <span className="text-base sm:text-lg font-black text-slate-900">
              {evParams.startingSocPercent}%
            </span>
          </div>

          <div className="space-y-2">
            <input
              type="range"
              min={10}
              max={100}
              step={5}
              value={evParams.startingSocPercent}
              onChange={(e) =>
                onUpdateEvParams({
                  ...evParams,
                  startingSocPercent: parseInt(e.target.value, 10),
                })
              }
              className="w-full h-3 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-azure-600 min-h-[44px]"
            />
            <div className="flex items-center justify-between text-[10px] font-bold text-slate-400">
              <span>10% (Low)</span>
              <span>50% (Half)</span>
              <span>80% (Fast-Charge Peak)</span>
              <span>100% (Full)</span>
            </div>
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

        {/* Physics Guarantee Banner */}
        <div className="p-4 bg-azure-50 border border-azure-200 rounded-2xl flex items-start gap-3">
          <ShieldAlert className="w-5 h-5 text-azure-700 shrink-0 mt-0.5" />
          <div className="text-xs font-medium text-azure-950 leading-relaxed">
            <span className="font-black">Physics-Backed Safety Buffer:</span> SafarAI reserves a minimum 15% safety SoC buffer upon reaching any charger so you never risk a zero-battery breakdown in remote ghats.
          </div>
        </div>
      </div>
    </div>
  );
};
