'use client';

import React from 'react';
import { Fuel, Gauge, Compass, Waves, Mountain, FastForward, Check } from 'lucide-react';
import { TouristParams } from '@safarai/types';

interface TouristParamSelectorProps {
  touristParams: TouristParams;
  onUpdateTouristParams: (params: TouristParams) => void;
}

const FUEL_TYPES: Array<{
  type: TouristParams['vehicleFuelType'];
  label: string;
  defaultMileage: number;
}> = [
  { type: 'PETROL', label: 'Petrol (ICE)', defaultMileage: 15.5 },
  { type: 'DIESEL', label: 'Diesel (High Torque)', defaultMileage: 18.5 },
  { type: 'HYBRID', label: 'Hybrid (Electric/Gas)', defaultMileage: 23.0 },
];

const CORRIDOR_PREFERENCES: Array<{
  key: TouristParams['scenicCorridorPreference'];
  title: string;
  desc: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    key: 'COASTAL',
    title: 'Scenic Coastal Corridors',
    desc: 'Ocean drives, sea views & fresh coastal seafood dhabas',
    icon: Waves,
  },
  {
    key: 'MOUNTAIN_GHATS',
    title: 'Mountain Passes & Ghats',
    desc: 'Winding twists, misty valley lookouts & waterfall cafes',
    icon: Mountain,
  },
  {
    key: 'EXPRESSWAY_DIRECT',
    title: 'Direct High-Speed Expressway',
    desc: 'Fastest transit time with verified modern highway plazas',
    icon: FastForward,
  },
];

export const TouristParamSelector: React.FC<TouristParamSelectorProps> = ({
  touristParams,
  onUpdateTouristParams,
}) => {
  return (
    <div className="w-full space-y-6">
      <div className="text-center mb-6">
        <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-amber-100 text-amber-800 text-[11px] font-black uppercase tracking-wider rounded-full border border-amber-300">
          Scenic Explorer Configuration
        </span>
        <h2 className="text-2xl sm:text-3xl font-black text-slate-900 mt-2 tracking-tight">
          Fuel Vehicle & Scenic Corridor Setup
        </h2>
        <p className="text-slate-600 text-xs sm:text-sm max-w-lg mx-auto mt-1">
          No battery planning needed. Fuel cost is estimated from the mileage you set; stops are suggested only when a source is available.
        </p>
      </div>

      {/* Fuel Type & Mileage Card */}
      <div className="bg-white/90 backdrop-blur-xl border-2 border-slate-900 rounded-3xl p-5 sm:p-6 shadow-neo-lg space-y-6">
        <div>
          <label className="block text-xs font-black text-slate-900 uppercase tracking-wider mb-2.5 flex items-center justify-between">
            <span className="flex items-center gap-1.5">
              <Fuel className="w-4 h-4 text-amber-600" />
              1. Fuel Archetype
            </span>
            <span className="text-[11px] font-bold text-amber-700">
              Avg. Mileage: {touristParams.fuelMileageKmpl} km/l
            </span>
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {FUEL_TYPES.map((fuel) => {
              const isSelected = touristParams.vehicleFuelType === fuel.type;

              return (
                <button
                  key={fuel.type}
                  type="button"
                  onClick={() =>
                    onUpdateTouristParams({
                      ...touristParams,
                      vehicleFuelType: fuel.type,
                      fuelMileageKmpl: fuel.defaultMileage,
                    })
                  }
                  className={`p-4 rounded-2xl border-2 text-left transition-all flex items-center justify-between ${
                    isSelected
                      ? 'bg-amber-50 border-amber-600 text-amber-950 shadow-neo ring-2 ring-amber-500/20'
                      : 'bg-slate-50 border-slate-200 text-slate-900 hover:border-slate-300 hover:bg-white'
                  }`}
                >
                  <div>
                    <div className="text-xs font-black">{fuel.label}</div>
                    <div className="text-[11px] font-semibold text-slate-500 mt-0.5">
                      ~{fuel.defaultMileage} km/l baseline
                    </div>
                  </div>
                  {isSelected && <Check className="w-4 h-4 text-amber-600" />}
                </button>
              );
            })}
          </div>
        </div>

        {/* Travel Pace */}
        <div className="pt-4 border-t border-slate-200">
          <label className="block text-xs font-black text-slate-900 uppercase tracking-wider mb-2.5 flex items-center gap-1.5">
            <Gauge className="w-4 h-4 text-amber-600" />
            2. Driving Pace & Stop Frequency
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {[
              {
                pace: 'RELAXED' as const,
                title: 'Relaxed & Scenic',
                desc: 'Frequent dhaba breaks, photo stops every 90m',
              },
              {
                pace: 'BALANCED' as const,
                title: 'Balanced Sightseeing',
                desc: 'Standard meal breaks, optimal driving tempo',
              },
              {
                pace: 'FAST_PACED' as const,
                title: 'Fast-Paced Explorer',
                desc: 'Continuous driving, short fuel top-ups',
              },
            ].map((p) => {
              const isSelected = touristParams.travelPace === p.pace;

              return (
                <button
                  key={p.pace}
                  type="button"
                  onClick={() =>
                    onUpdateTouristParams({
                      ...touristParams,
                      travelPace: p.pace,
                    })
                  }
                  className={`p-3.5 rounded-2xl border-2 text-left transition-all ${
                    isSelected
                      ? 'bg-amber-500 text-slate-950 border-amber-700 shadow-sm font-black'
                      : 'bg-slate-50 border-slate-200 text-slate-900 hover:border-slate-300'
                  }`}
                >
                  <div className="text-xs font-black">{p.title}</div>
                  <div
                    className={`text-[10px] font-medium mt-1 leading-snug ${
                      isSelected ? 'text-slate-950' : 'text-slate-500'
                    }`}
                  >
                    {p.desc}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Scenic Corridor Preference */}
        <div className="pt-4 border-t border-slate-200">
          <label className="block text-xs font-black text-slate-900 uppercase tracking-wider mb-2.5 flex items-center gap-1.5">
            <Compass className="w-4 h-4 text-amber-600" />
            3. Highway Corridor Preference
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {CORRIDOR_PREFERENCES.map((corr) => {
              const isSelected = touristParams.scenicCorridorPreference === corr.key;
              const Icon = corr.icon;

              return (
                <button
                  key={corr.key}
                  type="button"
                  onClick={() =>
                    onUpdateTouristParams({
                      ...touristParams,
                      scenicCorridorPreference: corr.key,
                    })
                  }
                  className={`p-4 rounded-2xl border-2 text-left transition-all flex flex-col justify-between min-h-[110px] ${
                    isSelected
                      ? 'bg-slate-900 text-white border-slate-900 shadow-neo'
                      : 'bg-white border-slate-200 text-slate-900 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <Icon className={`w-5 h-5 ${isSelected ? 'text-amber-300' : 'text-amber-600'}`} />
                    {isSelected && <Check className="w-4 h-4 text-amber-300" />}
                  </div>
                  <div className="mt-2">
                    <div className="text-xs font-black tracking-tight">{corr.title}</div>
                    <div
                      className={`text-[10px] font-medium leading-snug line-clamp-2 mt-0.5 ${
                        isSelected ? 'text-slate-300' : 'text-slate-500'
                      }`}
                    >
                      {corr.desc}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
