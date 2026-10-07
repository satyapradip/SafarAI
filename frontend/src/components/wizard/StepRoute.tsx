'use client';

import React, { useState, useEffect } from 'react';
import { MapPin, Navigation, Sparkles } from 'lucide-react';
import { Waypoint } from '@safarai/types';
import {
  COMPREHENSIVE_INDIAN_HUBS,
  searchLocationsDynamic,
  LocationHub,
} from '@/lib/geocoding';

interface StepRouteProps {
  origin: Waypoint;
  destination: Waypoint;
  onUpdateOrigin: (origin: Waypoint) => void;
  onUpdateDestination: (destination: Waypoint) => void;
  distanceKmEstimated?: number;
  durationMinutesEstimated?: number;
}

const POPULAR_CORRIDORS = [
  {
    title: 'Kolkata → Goa',
    tag: 'Grand Coast-to-Coast Odyssey',
    distanceKm: 2150,
    origin: { name: 'Kolkata Howrah Station', latitude: 22.5892, longitude: 88.3433 },
    destination: { name: 'Goa Panaji City', latitude: 15.4909, longitude: 73.8278 },
  },
  {
    title: 'Mumbai → Goa',
    tag: 'Coastal Highway NH66',
    distanceKm: 580,
    origin: { name: 'Mumbai BKC (Bandra Kurla)', latitude: 19.0657, longitude: 72.8688 },
    destination: { name: 'Goa Panaji City', latitude: 15.4909, longitude: 73.8278 },
  },
  {
    title: 'Delhi → Jaipur',
    tag: 'Golden Heritage Expressway',
    distanceKm: 280,
    origin: { name: 'Delhi Connaught Place', latitude: 28.6304, longitude: 77.2177 },
    destination: { name: 'Jaipur Pink City', latitude: 26.9124, longitude: 75.7873 },
  },
  {
    title: 'Bangalore → Ooty',
    tag: 'Western Ghats Nilgiri Climb',
    distanceKm: 275,
    origin: { name: 'Bengaluru Indiranagar', latitude: 12.9784, longitude: 77.6408 },
    destination: { name: 'Coorg Madikeri', latitude: 12.4244, longitude: 75.7382 },
  },
  {
    title: 'Pune → Mahabaleshwar',
    tag: 'Sahyadri Plateau Ghats',
    distanceKm: 125,
    origin: { name: 'Pune Shivaji Nagar', latitude: 18.5204, longitude: 73.8567 },
    destination: { name: 'Mahabaleshwar Plateau', latitude: 17.9237, longitude: 73.6586 },
  },
];

export const StepRoute: React.FC<StepRouteProps> = ({
  origin,
  destination,
  onUpdateOrigin,
  onUpdateDestination,
  distanceKmEstimated,
  durationMinutesEstimated,
}) => {
  const [originQuery, setOriginQuery] = useState(origin.name);
  const [destQuery, setDestQuery] = useState(destination.name);
  const [activeDropdown, setActiveDropdown] = useState<'origin' | 'destination' | null>(null);

  const [originResults, setOriginResults] = useState<LocationHub[]>(COMPREHENSIVE_INDIAN_HUBS.slice(0, 10));
  const [destResults, setDestResults] = useState<LocationHub[]>(COMPREHENSIVE_INDIAN_HUBS.slice(0, 10));

  // Sync if parent changes
  useEffect(() => {
    setOriginQuery(origin.name);
  }, [origin.name]);

  useEffect(() => {
    setDestQuery(destination.name);
  }, [destination.name]);

  // Debounced search for origin
  useEffect(() => {
    let active = true;
    const controller = new AbortController();

    const timer = setTimeout(async () => {
      try {
        const res = await searchLocationsDynamic(originQuery, controller.signal);
        if (active) setOriginResults(res);
      } catch {}
    }, 200);

    return () => {
      active = false;
      controller.abort();
      clearTimeout(timer);
    };
  }, [originQuery]);

  // Debounced search for destination
  useEffect(() => {
    let active = true;
    const controller = new AbortController();

    const timer = setTimeout(async () => {
      try {
        const res = await searchLocationsDynamic(destQuery, controller.signal);
        if (active) setDestResults(res);
      } catch {}
    }, 200);

    return () => {
      active = false;
      controller.abort();
      clearTimeout(timer);
    };
  }, [destQuery]);

  const handleSelectOrigin = (hub: LocationHub) => {
    onUpdateOrigin({
      name: hub.name,
      latitude: hub.latitude,
      longitude: hub.longitude,
    });
    setOriginQuery(hub.name);
    setActiveDropdown(null);
  };

  const handleSelectDest = (hub: LocationHub) => {
    onUpdateDestination({
      name: hub.name,
      latitude: hub.latitude,
      longitude: hub.longitude,
    });
    setDestQuery(hub.name);
    setActiveDropdown(null);
  };

  const handleSelectCorridor = (corridor: (typeof POPULAR_CORRIDORS)[0]) => {
    onUpdateOrigin(corridor.origin);
    onUpdateDestination(corridor.destination);
    setOriginQuery(corridor.origin.name);
    setDestQuery(corridor.destination.name);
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
          Enter your starting point and destination across any Indian city, or pick one of India’s most scenic road trip corridors.
        </p>
      </div>

      {/* Origin & Destination Inputs */}
      <div className="bg-white/90 backdrop-blur-xl border-2 border-slate-900 rounded-3xl p-5 sm:p-6 shadow-neo-lg relative">
        {/* Backdrop for closing dropdown */}
        {activeDropdown && (
          <div className="fixed inset-0 z-30" onClick={() => setActiveDropdown(null)} />
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 relative z-40">
          {/* Origin */}
          <div className="relative">
            <label className="block text-xs font-black text-slate-900 uppercase tracking-wider mb-2 flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-full bg-emerald-500 border border-slate-900 inline-block" />
              Origin / Starting Point
            </label>
            <div className="relative">
              <MapPin className="w-5 h-5 text-emerald-600 absolute left-3.5 top-3.5" />
              <input
                type="text"
                value={originQuery}
                onChange={(e) => {
                  setOriginQuery(e.target.value);
                  setActiveDropdown('origin');
                }}
                onFocus={() => setActiveDropdown('origin')}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && originResults.length > 0) {
                    e.preventDefault();
                    handleSelectOrigin(originResults[0]);
                  }
                }}
                onBlur={() => {
                  setTimeout(() => {
                    if (originQuery && originQuery !== origin.name && originResults.length > 0) {
                      handleSelectOrigin(originResults[0]);
                    }
                  }, 250);
                }}
                placeholder="e.g. Kolkata, Mumbai, Delhi..."
                className="w-full pl-11 pr-4 py-3.5 bg-slate-50 border-2 border-slate-200 rounded-2xl text-xs sm:text-sm font-bold text-slate-900 placeholder-slate-400 focus:outline-none focus:border-azure-600 focus:bg-white transition-all min-h-[48px]"
              />
            </div>

            {/* Origin Dropdown */}
            {activeDropdown === 'origin' && (
              <div className="absolute z-50 left-0 right-0 mt-2 bg-white/95 backdrop-blur-xl border-2 border-slate-900 rounded-2xl shadow-xl overflow-hidden max-h-56 overflow-y-auto">
                <div className="p-2 text-[10px] font-black uppercase text-slate-400 border-b border-slate-100">
                  Select Starting Point
                </div>
                {originResults.map((hub) => (
                  <button
                    key={`wizard-origin-${hub.name}-${hub.latitude}`}
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      handleSelectOrigin(hub);
                    }}
                    className="w-full px-3.5 py-2.5 text-left text-xs font-bold text-slate-900 hover:bg-emerald-50 flex items-center justify-between"
                  >
                    <span className="flex items-center gap-2">
                      <MapPin className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      <span className="truncate">{hub.name}</span>
                    </span>
                    <span className="text-[10px] text-slate-400 font-medium shrink-0 ml-2">
                      {hub.isGeocoded ? '📍 Pinpoint' : hub.state}
                    </span>
                  </button>
                ))}
              </div>
            )}

            <p className="text-[11px] font-semibold text-slate-400 mt-1.5 pl-1">
              Lat: {origin.latitude.toFixed(4)}, Lng: {origin.longitude.toFixed(4)}
            </p>
          </div>

          {/* Destination */}
          <div className="relative">
            <label className="block text-xs font-black text-slate-900 uppercase tracking-wider mb-2 flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-full bg-rose-500 border border-slate-900 inline-block" />
              Destination / Final Stop
            </label>
            <div className="relative">
              <Navigation className="w-5 h-5 text-rose-500 absolute left-3.5 top-3.5" />
              <input
                type="text"
                value={destQuery}
                onChange={(e) => {
                  setDestQuery(e.target.value);
                  setActiveDropdown('destination');
                }}
                onFocus={() => setActiveDropdown('destination')}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && destResults.length > 0) {
                    e.preventDefault();
                    handleSelectDest(destResults[0]);
                  }
                }}
                onBlur={() => {
                  setTimeout(() => {
                    if (destQuery && destQuery !== destination.name && destResults.length > 0) {
                      handleSelectDest(destResults[0]);
                    }
                  }, 250);
                }}
                placeholder="e.g. Goa, Pune, Jaipur..."
                className="w-full pl-11 pr-4 py-3.5 bg-slate-50 border-2 border-slate-200 rounded-2xl text-xs sm:text-sm font-bold text-slate-900 placeholder-slate-400 focus:outline-none focus:border-azure-600 focus:bg-white transition-all min-h-[48px]"
              />
            </div>

            {/* Destination Dropdown */}
            {activeDropdown === 'destination' && (
              <div className="absolute z-50 left-0 right-0 mt-2 bg-white/95 backdrop-blur-xl border-2 border-slate-900 rounded-2xl shadow-xl overflow-hidden max-h-56 overflow-y-auto">
                <div className="p-2 text-[10px] font-black uppercase text-slate-400 border-b border-slate-100">
                  Select Destination Point
                </div>
                {destResults.map((hub) => (
                  <button
                    key={`wizard-dest-${hub.name}-${hub.latitude}`}
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      handleSelectDest(hub);
                    }}
                    className="w-full px-3.5 py-2.5 text-left text-xs font-bold text-slate-900 hover:bg-azure-50 flex items-center justify-between"
                  >
                    <span className="flex items-center gap-2">
                      <Navigation className="w-3.5 h-3.5 text-azure-600 shrink-0" />
                      <span className="truncate">{hub.name}</span>
                    </span>
                    <span className="text-[10px] text-slate-400 font-medium shrink-0 ml-2">
                      {hub.isGeocoded ? '📍 Pinpoint' : hub.state}
                    </span>
                  </button>
                ))}
              </div>
            )}

            <p className="text-[11px] font-semibold text-slate-400 mt-1.5 pl-1">
              Lat: {destination.latitude.toFixed(4)}, Lng: {destination.longitude.toFixed(4)}
            </p>
          </div>
        </div>

        {/* Live Distance Estimate Banner */}
        {distanceKmEstimated && distanceKmEstimated > 0 && (
          <div className="mt-5 p-3.5 bg-slate-100 border border-slate-300 rounded-2xl flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm font-bold text-slate-900">
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-0.5 bg-slate-900 text-white rounded-lg text-xs font-black">
                Estimated Highway Corridor
              </span>
              <span>~{distanceKmEstimated} km</span>
            </div>
            {durationMinutesEstimated && (
              <div className="text-slate-600 font-medium">
                Approx. {Math.floor(durationMinutesEstimated / 60)}h {durationMinutesEstimated % 60}m drive time
              </div>
            )}
          </div>
        )}
      </div>

      {/* Popular Scenic Highway Corridors */}
      <div>
        <div className="flex items-center gap-2 mb-3">
          <Sparkles className="w-4 h-4 text-azure-600" />
          <h3 className="text-xs font-black uppercase tracking-wider text-slate-900">
            Popular Pre-Configured Indian Corridors
          </h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {POPULAR_CORRIDORS.map((corridor) => {
            const isSelected =
              Math.abs(origin.latitude - corridor.origin.latitude) < 0.05 &&
              Math.abs(destination.latitude - corridor.destination.latitude) < 0.05;

            return (
              <button
                key={corridor.title}
                type="button"
                onClick={() => handleSelectCorridor(corridor)}
                className={`p-3.5 rounded-2xl border-2 text-left transition-all ${
                  isSelected
                    ? 'border-azure-600 bg-azure-50/80 shadow-neo-sm scale-[1.02]'
                    : 'border-slate-200 bg-white hover:border-slate-400 hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs font-black text-slate-900">{corridor.title}</span>
                  <span className="text-[10px] font-bold text-azure-700 bg-azure-100 px-2 py-0.5 rounded-full">
                    ~{corridor.distanceKm} km
                  </span>
                </div>
                <p className="text-[11px] font-medium text-slate-500">{corridor.tag}</p>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
