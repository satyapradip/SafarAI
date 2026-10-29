'use client';

import React from 'react';
import { MapPin, ArrowRight, Sparkles, Navigation } from 'lucide-react';
import { Waypoint } from '@safarai/types';
import { DRIVE_TIME_UNKNOWN, ROUGH_DISTANCE_EXPLANATION, ROUGH_DISTANCE_LABEL } from '@/lib/trip-estimates';

interface StepRouteProps {
  origin: Waypoint;
  destination: Waypoint;
  onUpdateOrigin: (origin: Waypoint) => void;
  onUpdateDestination: (destination: Waypoint) => void;
  /** Rough straight-line × 1.25 distance; null when it cannot be estimated. Never a route distance. */
  distanceKmEstimated?: number | null;
}

const POPULAR_CORRIDORS = [
  {
    title: 'Mumbai → Goa',
    tag: 'Coastal Highway NH66',
    distanceKm: 580,
    origin: { name: 'Mumbai, Maharashtra', latitude: 19.076, longitude: 72.8777 },
    destination: { name: 'Panaji, Goa', latitude: 15.2993, longitude: 74.124 },
  },
  {
    title: 'Delhi → Jaipur',
    tag: 'Golden Heritage Expressway',
    distanceKm: 280,
    origin: { name: 'New Delhi, Delhi', latitude: 28.6139, longitude: 77.209 },
    destination: { name: 'Jaipur, Rajasthan', latitude: 26.9124, longitude: 75.7873 },
  },
  {
    title: 'Bangalore → Ooty',
    tag: 'Western Ghats Nilgiri Climb',
    distanceKm: 275,
    origin: { name: 'Bengaluru, Karnataka', latitude: 12.9716, longitude: 77.5946 },
    destination: { name: 'Ooty, Tamil Nadu', latitude: 11.4102, longitude: 76.695 },
  },
  {
    title: 'Pune → Mahabaleshwar',
    tag: 'Sahyadri Plateau Ghats',
    distanceKm: 125,
    origin: { name: 'Pune, Maharashtra', latitude: 18.5204, longitude: 73.8567 },
    destination: { name: 'Mahabaleshwar, Maharashtra', latitude: 17.9237, longitude: 73.6586 },
  },
];

export const StepRoute: React.FC<StepRouteProps> = ({
  origin,
  destination,
  onUpdateOrigin,
  onUpdateDestination,
  distanceKmEstimated,
}) => {
  const handleSelectCorridor = (corridor: (typeof POPULAR_CORRIDORS)[0]) => {
    onUpdateOrigin(corridor.origin);
    onUpdateDestination(corridor.destination);
  };

  return (
    <div className="w-full space-y-6">
      <div className="text-center mb-6">
        <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-azure-100 text-azure-800 text-[11px] font-black uppercase tracking-wider rounded-full border border-azure-300">
          Step 2 • Define Route & Destination
        </span>
        <h2 className="text-2xl sm:text-3xl font-black text-slate-900 mt-2 tracking-tight">
          Where Does Your Journey Begin?
        </h2>
        <p className="text-slate-600 text-xs sm:text-sm max-w-lg mx-auto mt-1">
          Enter your starting point and destination, or pick one of India’s most scenic road trip corridors.
        </p>
      </div>

      {/* Origin & Destination Inputs */}
      <div className="bg-white/90 backdrop-blur-xl border-2 border-slate-900 rounded-3xl p-5 sm:p-6 shadow-neo-lg">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 relative">
          {/* Origin */}
          <div>
            <label className="block text-xs font-black text-slate-900 uppercase tracking-wider mb-2 flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-full bg-emerald-500 border border-slate-900 inline-block" />
              Origin / Starting Point
            </label>
            <div className="relative">
              <MapPin className="w-5 h-5 text-emerald-600 absolute left-3.5 top-3.5" />
              <input
                type="text"
                value={origin.name}
                onChange={(e) =>
                  onUpdateOrigin({
                    ...origin,
                    name: e.target.value,
                  })
                }
                placeholder="e.g. Bandra, Mumbai"
                className="w-full pl-11 pr-4 py-3.5 bg-slate-50 border-2 border-slate-200 rounded-2xl text-xs sm:text-sm font-bold text-slate-900 placeholder-slate-400 focus:outline-none focus:border-azure-600 focus:bg-white transition-all min-h-[48px]"
              />
            </div>
            <p className="text-[11px] font-semibold text-slate-400 mt-1.5 pl-1">
              Lat: {origin.latitude.toFixed(3)}, Lng: {origin.longitude.toFixed(3)}
            </p>
          </div>

          {/* Destination */}
          <div>
            <label className="block text-xs font-black text-slate-900 uppercase tracking-wider mb-2 flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-full bg-rose-500 border border-slate-900 inline-block" />
              Destination / Final Stop
            </label>
            <div className="relative">
              <Navigation className="w-5 h-5 text-rose-500 absolute left-3.5 top-3.5" />
              <input
                type="text"
                value={destination.name}
                onChange={(e) =>
                  onUpdateDestination({
                    ...destination,
                    name: e.target.value,
                  })
                }
                placeholder="e.g. Anjuna, Goa"
                className="w-full pl-11 pr-4 py-3.5 bg-slate-50 border-2 border-slate-200 rounded-2xl text-xs sm:text-sm font-bold text-slate-900 placeholder-slate-400 focus:outline-none focus:border-azure-600 focus:bg-white transition-all min-h-[48px]"
              />
            </div>
            <p className="text-[11px] font-semibold text-slate-400 mt-1.5 pl-1">
              Lat: {destination.latitude.toFixed(3)}, Lng: {destination.longitude.toFixed(3)}
            </p>
          </div>
        </div>

        {/* Rough distance preview: an estimate, not a route. Drive time comes only from route planning. */}
        {typeof distanceKmEstimated === 'number' && distanceKmEstimated > 0 && (
          <div
            className="mt-5 p-3.5 bg-slate-100 border border-slate-300 rounded-2xl flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm font-bold text-slate-900"
            data-testid="wizard-rough-distance"
          >
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-0.5 bg-slate-900 text-white rounded-lg text-xs font-black">
                {ROUGH_DISTANCE_LABEL}
              </span>
              <span>≈ {distanceKmEstimated} km</span>
              <span className="text-slate-500 font-medium">{ROUGH_DISTANCE_EXPLANATION}</span>
            </div>
            <div className="text-slate-600 font-medium">{DRIVE_TIME_UNKNOWN}</div>
          </div>
        )}
      </div>

      {/* Popular Scenic Corridors Quick-Picks */}
      <div>
        <div className="flex items-center justify-between mb-3 px-1">
          <h3 className="text-xs font-black text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
            <Sparkles className="w-4 h-4 text-amber-500" />
            Popular Curated Corridors (1-Click Fill)
          </h3>
          <span className="text-[11px] font-bold text-slate-500">Curated by SafarAI Explorers</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {POPULAR_CORRIDORS.map((corridor, idx) => {
            const isSelected =
              origin.name.includes(corridor.origin.name.split(',')[0]) &&
              destination.name.includes(corridor.destination.name.split(',')[0]);

            return (
              <button
                key={idx}
                type="button"
                onClick={() => handleSelectCorridor(corridor)}
                className={`p-3.5 rounded-2xl border-2 text-left transition-all duration-200 flex flex-col justify-between min-h-[96px] ${
                  isSelected
                    ? 'bg-slate-900 text-white border-slate-900 shadow-neo'
                    : 'bg-white border-slate-200 text-slate-900 hover:border-slate-400 hover:bg-slate-50'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs font-black tracking-tight">{corridor.title}</span>
                    <ArrowRight className={`w-3.5 h-3.5 ${isSelected ? 'text-azure-300' : 'text-slate-400'}`} />
                  </div>
                  <p className={`text-[11px] font-medium line-clamp-1 ${isSelected ? 'text-slate-300' : 'text-slate-500'}`}>
                    {corridor.tag}
                  </p>
                </div>
                <div className="mt-2 text-[11px] font-black">
                  <span className={isSelected ? 'text-azure-300' : 'text-emerald-700'}>
                    ~{corridor.distanceKm} km
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
