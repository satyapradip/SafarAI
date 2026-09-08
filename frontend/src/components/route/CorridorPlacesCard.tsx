'use client';

import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@/lib/api-client';
import { HighwayPlaceDto } from '@safarai/types';
import {
  Utensils,
  Star,
  Zap,
  ShieldCheck,
  Coffee,
  Check,
  ChevronRight,
  Filter,
} from 'lucide-react';

interface CorridorPlacesCardProps {
  origin: { latitude: number; longitude: number; name?: string };
  destination: { latitude: number; longitude: number; name?: string };
}

type TabType = 'ALL' | 'FOOD' | 'VIEWPOINT' | 'STAY';

export function CorridorPlacesCard({ origin, destination }: CorridorPlacesCardProps) {
  const [activeTab, setActiveTab] = useState<TabType>('ALL');
  const [pureVegOnly, setPureVegOnly] = useState<boolean>(false);
  const [cleanWashroomOnly, setCleanWashroomOnly] = useState<boolean>(false);
  const [evChargerOnly, setEvChargerOnly] = useState<boolean>(false);

  // Fetch corridor places from backend API
  const { data: places, isLoading } = useQuery<HighwayPlaceDto[]>({
    queryKey: [
      'corridorPlaces',
      origin.latitude,
      origin.longitude,
      destination.latitude,
      destination.longitude,
    ],
    queryFn: async () => {
      const params = new URLSearchParams({
        originLat: origin.latitude.toString(),
        originLng: origin.longitude.toString(),
        destLat: destination.latitude.toString(),
        destLng: destination.longitude.toString(),
        maxDetourKm: '25',
      });
      const res = await apiClient<{ success: boolean; data: HighwayPlaceDto[] }>(
        `/places/corridor?${params.toString()}`
      );
      return res.data;
    },
    enabled: Boolean(origin.latitude && destination.latitude),
    staleTime: 5 * 60 * 1000,
  });

  // Client-side quick filter tabs
  const filteredPlaces = (places || []).filter((place) => {
    // Tab filter
    if (activeTab === 'FOOD' && place.category !== 'DHABA' && place.category !== 'RESTAURANT') {
      return false;
    }
    if (activeTab === 'VIEWPOINT' && place.category !== 'VIEWPOINT') {
      return false;
    }
    if (activeTab === 'STAY' && place.category !== 'STAY') {
      return false;
    }

    // Pure veg toggle
    if (pureVegOnly && place.dietary !== 'PURE_VEG' && place.dietary !== 'JAIN_FRIENDLY') {
      return false;
    }

    // Clean washrooms toggle
    if (cleanWashroomOnly) {
      if (!place.amenities.includes('CLEAN_WASHROOM') || place.cleanlinessScore < 4.0) {
        return false;
      }
    }

    // EV charger toggle
    if (evChargerOnly && !place.hasEvCharger) {
      return false;
    }

    return true;
  });

  const getCategoryBadge = (category: string) => {
    switch (category) {
      case 'DHABA':
        return { label: '🍲 Highway Dhaba', bg: 'bg-amber-500/10 text-amber-700 border-amber-300' };
      case 'RESTAURANT':
        return { label: '🍽️ Restaurant', bg: 'bg-orange-500/10 text-orange-700 border-orange-300' };
      case 'VIEWPOINT':
        return { label: '🏞️ Scenic Viewpoint', bg: 'bg-emerald-500/10 text-emerald-700 border-emerald-300' };
      case 'STAY':
        return { label: '🏨 Heritage Stay', bg: 'bg-purple-500/10 text-purple-700 border-purple-300' };
      default:
        return { label: '📍 Rest Stop', bg: 'bg-slate-500/10 text-slate-700 border-slate-300' };
    }
  };

  return (
    <div className="antigravity-card rounded-3xl bg-white border border-slate-200/90 shadow-soft-float p-5 sm:p-7 space-y-6">
      {/* Header with Title & Live Count */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center space-x-3">
          <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-amber-500 to-orange-600 flex items-center justify-center text-white shadow-md shadow-orange-500/20 shrink-0">
            <Utensils className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base sm:text-lg font-black text-slate-900 font-display flex items-center gap-2">
              <span>Highway Dhabas, Scenic Spots & Stays</span>
              <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300">
                Verified
              </span>
            </h3>
            <p className="text-xs text-slate-600 font-medium mt-0.5">
              Curated stops situated directly along your corridor with zero detour anxiety
            </p>
          </div>
        </div>

        {places && (
          <div className="inline-flex items-center px-3 py-1 rounded-full bg-slate-100 border border-slate-200 text-xs font-bold text-slate-700 self-start sm:self-center">
            <span>{filteredPlaces.length} verified stops found</span>
          </div>
        )}
      </div>

      {/* Category Tabs & Quick Toggles */}
      <div className="space-y-3">
        {/* Category Tabs */}
        <div className="flex items-center space-x-2 overflow-x-auto pb-1 scrollbar-none">
          {[
            { id: 'ALL', label: 'All Stops' },
            { id: 'FOOD', label: '🍲 Dhabas & Food' },
            { id: 'VIEWPOINT', label: '🏞️ Viewpoints' },
            { id: 'STAY', label: '🏨 Stays & Resorts' },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as TabType)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-all shrink-0 min-h-[36px] ${
                activeTab === tab.id
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Quick Filter Pills */}
        <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-100 text-xs">
          <span className="text-slate-400 font-bold flex items-center gap-1 text-[11px] mr-1">
            <Filter className="w-3 h-3" /> Filters:
          </span>

          <button
            onClick={() => setPureVegOnly(!pureVegOnly)}
            className={`px-3 py-1 rounded-xl font-bold flex items-center gap-1.5 transition-all min-h-[32px] ${
              pureVegOnly
                ? 'bg-emerald-50 text-emerald-700 border-2 border-emerald-400 shadow-xs'
                : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
            }`}
          >
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            <span>Pure Veg Only</span>
            {pureVegOnly && <Check className="w-3 h-3" />}
          </button>

          <button
            onClick={() => setCleanWashroomOnly(!cleanWashroomOnly)}
            className={`px-3 py-1 rounded-xl font-bold flex items-center gap-1.5 transition-all min-h-[32px] ${
              cleanWashroomOnly
                ? 'bg-blue-50 text-blue-700 border-2 border-blue-400 shadow-xs'
                : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5 text-blue-500" />
            <span>Clean Washrooms (4.0+)</span>
            {cleanWashroomOnly && <Check className="w-3 h-3" />}
          </button>

          <button
            onClick={() => setEvChargerOnly(!evChargerOnly)}
            className={`px-3 py-1 rounded-xl font-bold flex items-center gap-1.5 transition-all min-h-[32px] ${
              evChargerOnly
                ? 'bg-amber-50 text-amber-700 border-2 border-amber-400 shadow-xs'
                : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
            }`}
          >
            <Zap className="w-3.5 h-3.5 text-amber-500" />
            <span>On-Site EV Charger</span>
            {evChargerOnly && <Check className="w-3 h-3" />}
          </button>
        </div>
      </div>

      {/* Places Cards Grid */}
      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-44 rounded-2xl bg-slate-100 animate-pulse" />
          ))}
        </div>
      ) : filteredPlaces.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredPlaces.map((place) => {
            const catBadge = getCategoryBadge(place.category);

            return (
              <div
                key={place.id}
                className="group rounded-2xl border border-slate-200/90 bg-white hover:border-azure-400/60 p-4 transition-all shadow-xs hover:shadow-soft-float flex flex-col justify-between"
              >
                <div>
                  {/* Top Thumbnail & Badges */}
                  <div className="relative h-32 rounded-xl overflow-hidden mb-3 bg-slate-100">
                    {/* Background photo */}
                    <img
                      src={place.photoUrl}
                      alt={place.name}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      loading="lazy"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent pointer-events-none" />

                    {/* Category pill */}
                    <div className="absolute top-2.5 left-2.5">
                      <span className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase border backdrop-blur-md bg-white/90 ${catBadge.bg}`}>
                        {catBadge.label}
                      </span>
                    </div>

                    {/* Detour badge */}
                    <div className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-full bg-black/60 backdrop-blur-md text-[10px] font-bold text-white">
                      +{place.detourDistanceKm} km ({place.avgDetourMinutes}m)
                    </div>

                    {/* Title in photo overlay */}
                    <div className="absolute bottom-2.5 left-2.5 right-2.5 text-white">
                      <h4 className="text-sm font-black tracking-tight leading-snug drop-shadow-sm">
                        {place.name}
                      </h4>
                      <p className="text-[10px] text-slate-200 truncate">{place.highway}</p>
                    </div>
                  </div>

                  {/* Rating, Cleanliness & Dietary tags */}
                  <div className="flex flex-wrap items-center gap-2 mb-2.5">
                    <div className="flex items-center gap-1 px-2 py-0.5 rounded-lg bg-amber-50 text-amber-800 text-[11px] font-bold border border-amber-200">
                      <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                      <span>{place.rating.toFixed(1)}</span>
                      <span className="text-slate-400 font-normal">({place.reviewCount})</span>
                    </div>

                    {place.cleanlinessScore >= 4.0 && (
                      <div className="px-2 py-0.5 rounded-lg bg-blue-50 text-blue-800 text-[10px] font-bold border border-blue-200">
                        🚻 {place.cleanlinessScore.toFixed(1)} Cleanliness
                      </div>
                    )}

                    {place.dietary === 'PURE_VEG' ? (
                      <div className="px-2 py-0.5 rounded-lg bg-emerald-50 text-emerald-700 text-[10px] font-black border border-emerald-200">
                        🌱 Pure Veg
                      </div>
                    ) : place.dietary === 'JAIN_FRIENDLY' ? (
                      <div className="px-2 py-0.5 rounded-lg bg-emerald-50 text-emerald-700 text-[10px] font-black border border-emerald-200">
                        🌱 Jain Friendly
                      </div>
                    ) : (
                      <div className="px-2 py-0.5 rounded-lg bg-slate-100 text-slate-600 text-[10px] font-medium">
                        Veg & Non-Veg
                      </div>
                    )}
                  </div>

                  {/* Specialty Dishes / Highlights */}
                  {place.specialtyDishes && place.specialtyDishes.length > 0 && (
                    <div className="mb-3">
                      <div className="text-[10px] font-bold uppercase text-slate-600 mb-1 flex items-center gap-1">
                        <Coffee className="w-2.5 h-2.5 text-amber-600" /> Must-Try Dishes
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {place.specialtyDishes.slice(0, 3).map((dish, dIdx) => (
                          <span
                            key={dIdx}
                            className="px-2 py-0.5 rounded-md bg-slate-100 text-[10px] font-medium text-slate-700"
                          >
                            {dish}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* EV Charger Highlight if present */}
                  {place.hasEvCharger && (
                    <div className="p-2 rounded-xl bg-amber-500/10 border border-amber-300/60 mb-2 flex items-center gap-2 text-[11px] font-bold text-amber-900">
                      <Zap className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                      <span className="truncate">{place.evChargerDetails || 'On-site EV fast charger available'}</span>
                    </div>
                  )}

                  <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
                    {place.description}
                  </p>
                </div>

                {/* Bottom Card Action */}
                <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between">
                  <span className="text-[11px] text-slate-600 font-medium">
                    {place.priceRange === 'BUDGET' ? '₹ Budget-friendly' : place.priceRange === 'PREMIUM' ? '₹₹₹ Luxury' : '₹₹ Moderate'}
                  </span>

                  <a
                    href={`https://www.google.com/maps/search/?api=1&query=${place.location.latitude},${place.location.longitude}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-bold text-azure-600 hover:text-azure-700 transition"
                  >
                    <span>View on Map</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* Empty State */
        <div className="text-center py-8 px-4 rounded-2xl bg-slate-50 border border-slate-200">
          <Utensils className="w-8 h-8 text-slate-400 mx-auto mb-2" />
          <div className="text-sm font-bold text-slate-700">No stops match current filters</div>
          <p className="text-xs text-slate-600 mt-1 max-w-sm mx-auto">
            Try turning off the Pure Veg or EV Charger filters to see all available corridor stops.
          </p>
          <button
            onClick={() => {
              setActiveTab('ALL');
              setPureVegOnly(false);
              setCleanWashroomOnly(false);
              setEvChargerOnly(false);
            }}
            className="mt-3 px-4 py-1.5 rounded-xl bg-slate-900 text-white text-xs font-bold shadow-xs hover:bg-slate-800 transition"
          >
            Reset Filters
          </button>
        </div>
      )}
    </div>
  );
}
