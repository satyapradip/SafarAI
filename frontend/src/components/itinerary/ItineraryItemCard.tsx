'use client';

import React from 'react';
import {
  ItineraryItemDto,
  ItineraryItemType,
} from '@safarai/types';
import {
  Compass,
  Car,
  Zap,
  Utensils,
  Camera,
  CloudRain,
  BedDouble,
  Flag,
  MapPin,
  Clock,
  IndianRupee,
  ShieldAlert,
  CheckCircle,
  Thermometer,
} from 'lucide-react';

interface ItineraryItemCardProps {
  item: ItineraryItemDto;
  isActive?: boolean;
  onSelect?: (item: ItineraryItemDto) => void;
}

export function ItineraryItemCard({
  item,
  isActive = false,
  onSelect,
}: ItineraryItemCardProps) {
  const getTypeBadge = (type: ItineraryItemType) => {
    switch (type) {
      case 'DEPARTURE':
        return {
          label: 'Trip Departure',
          icon: <Compass className="w-4 h-4 text-emerald-500" />,
          bgColor: 'bg-emerald-50 border-emerald-200 text-emerald-700',
        };
      case 'DRIVE':
        return {
          label: 'Scenic Transit',
          icon: <Car className="w-4 h-4 text-blue-500" />,
          bgColor: 'bg-blue-50 border-blue-200 text-blue-700',
        };
      case 'CHARGING_STOP':
        return {
          label: '⚡ EV Fast Charge',
          icon: <Zap className="w-4 h-4 text-amber-500" />,
          bgColor: 'bg-amber-50 border-amber-200 text-amber-800',
        };
      case 'FOOD_STOP':
        return {
          label: '🍲 Dhaba Pit-Stop',
          icon: <Utensils className="w-4 h-4 text-orange-500" />,
          bgColor: 'bg-orange-50 border-orange-200 text-orange-800',
        };
      case 'ATTRACTION':
        return {
          label: 'Scenic Lookout',
          icon: <Camera className="w-4 h-4 text-purple-500" />,
          bgColor: 'bg-purple-50 border-purple-200 text-purple-800',
        };
      case 'WEATHER_SWAP':
        return {
          label: '🌧️ Weather Alternative',
          icon: <CloudRain className="w-4 h-4 text-rose-500" />,
          bgColor: 'bg-rose-50 border-rose-300 text-rose-800 font-semibold',
        };
      case 'HOTEL_CHECKIN':
        return {
          label: '🏨 Overnight Stay',
          icon: <BedDouble className="w-4 h-4 text-indigo-500" />,
          bgColor: 'bg-indigo-50 border-indigo-200 text-indigo-800',
        };
      case 'REST_STOP':
        return {
          label: 'Journey Rest',
          icon: <Flag className="w-4 h-4 text-teal-500" />,
          bgColor: 'bg-teal-50 border-teal-200 text-teal-800',
        };
      default:
        return {
          label: 'Activity',
          icon: <CheckCircle className="w-4 h-4 text-slate-500" />,
          bgColor: 'bg-slate-50 border-slate-200 text-slate-700',
        };
    }
  };

  const badge = getTypeBadge(item.type);

  return (
    <div
      onClick={() => onSelect?.(item)}
      className={`relative group rounded-2xl border p-4 sm:p-5 transition-all duration-200 cursor-pointer ${
        isActive
          ? 'bg-white shadow-lg border-emerald-500 ring-2 ring-emerald-500/20'
          : 'bg-white/90 hover:bg-white shadow-sm hover:shadow-md border-slate-200/80 hover:border-slate-300'
      }`}
    >
      {/* Header Row: Time slot & Category Badge */}
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
        <div className="flex items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border ${badge.bgColor}`}
          >
            {badge.icon}
            {badge.label}
          </span>
          <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500">
            <Clock className="w-3.5 h-3.5" />
            {item.timeSlot} ({item.durationMinutes}m)
          </span>
        </div>

        {/* Cost Pill (an UNKNOWN cost is null: nothing is shown, never 0) */}
        {item.estimatedCost !== null && item.estimatedCost > 0 && (
          <span className="inline-flex items-center gap-0.5 text-xs font-semibold text-slate-700 bg-slate-100 px-2.5 py-1 rounded-lg">
            <IndianRupee className="w-3 h-3" />
            {item.estimatedCost}
          </span>
        )}
      </div>

      {/* Main Title & Description */}
      <div className="mb-3">
        <h4 className="text-base sm:text-lg font-bold text-slate-900 group-hover:text-emerald-600 transition-colors">
          {item.title}
        </h4>
        <p className="text-xs sm:text-sm text-slate-600 line-clamp-2 mt-1 leading-relaxed">
          {item.description}
        </p>
      </div>

      {/* Weather alternative banner (suggested indoor alternative for a rainy outdoor stop) */}
      {item.isSwapped && item.swapDetails && (
        <div className="mb-3 rounded-xl bg-gradient-to-r from-amber-50 to-orange-50 border border-amber-200/90 p-3 text-xs text-amber-900">
          <div className="flex items-start gap-2">
            <CloudRain className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <span className="font-bold text-amber-950">Weather alternative suggested:</span>{' '}
              Outdoor stop <span className="font-semibold underline decoration-amber-400">{item.swapDetails.originalTitle}</span> has a suggested alternative: <span className="font-semibold">{item.swapDetails.indoorAlternative}</span>.
              <p className="text-amber-800/90 mt-0.5">{item.swapDetails.reason}</p>
            </div>
          </div>
        </div>
      )}

      {/* Tourist Scam Advisory Alert */}
      {item.scamAdvisory && (
        <div className="mb-3 rounded-xl bg-rose-50 border border-rose-200 p-2.5 text-xs text-rose-900">
          <div className="flex items-start gap-2">
            <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <p className="leading-snug">{item.scamAdvisory}</p>
          </div>
        </div>
      )}

      {/* Footer Meta Row: Location, SOC, Weather & Map Focus */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          {/* Location Name */}
          <span className="inline-flex items-center gap-1 text-slate-600 font-medium truncate max-w-[200px]">
            <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            {item.locationName}
          </span>

          {/* EV SOC Expected */}
          {item.socExpectedPercent !== undefined && (
            <span className="inline-flex items-center gap-1 font-semibold px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200">
              <Zap className="w-3 h-3 text-emerald-500" />
              {item.socExpectedPercent}% SOC
            </span>
          )}

          {/* Charger Power */}
          {item.chargingPowerKw && (
            <span className="inline-flex items-center gap-1 font-medium px-2 py-0.5 rounded-md bg-amber-50 text-amber-700 border border-amber-200">
              {item.chargingPowerKw} kW DCFC
            </span>
          )}

          {/* Weather Tag */}
          {item.weather && (
            <span
              className={`inline-flex items-center gap-1 font-medium px-2 py-0.5 rounded-md border ${
                item.weather.isAdverse
                  ? 'bg-rose-50 border-rose-200 text-rose-700'
                  : 'bg-slate-50 border-slate-200 text-slate-600'
              }`}
            >
              <Thermometer className="w-3 h-3" />
              {item.weather.tempC}°C • {item.weather.condition} ({item.weather.rainProbabilityPercent}% rain)
            </span>
          )}
        </div>

        {/* Focus on map trigger */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onSelect?.(item);
          }}
          className="inline-flex items-center gap-1 text-emerald-600 hover:text-emerald-700 font-semibold transition-colors"
        >
          <MapPin className="w-3.5 h-3.5" />
          Focus Map
        </button>
      </div>
    </div>
  );
}
