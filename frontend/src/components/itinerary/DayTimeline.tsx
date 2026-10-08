'use client';

import React, { useState } from 'react';
import { DayPlanDto, ItineraryItemDto } from '@safarai/types';
import { ItineraryItemCard } from './ItineraryItemCard';
import {
  Calendar,
  Clock,
  Route,
  CloudRain,
  Sun,
  AlertCircle,
  Sparkles,
} from 'lucide-react';

interface DayTimelineProps {
  days: DayPlanDto[];
  activeItemId?: string | null;
  onSelectItem?: (item: ItineraryItemDto) => void;
}

export function DayTimeline({
  days,
  activeItemId,
  onSelectItem,
}: DayTimelineProps) {
  const [selectedDayIndex, setSelectedDayIndex] = useState<number>(0);

  if (!days || days.length === 0) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white/80 p-8 text-center text-slate-500">
        <Sparkles className="w-8 h-8 text-slate-400 mx-auto mb-2 animate-bounce" />
        <p>No multi-day itinerary slots available.</p>
      </div>
    );
  }

  const activeDay = days[selectedDayIndex] || days[0];

  return (
    <div className="space-y-5">
      {/* Day Selector Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-thin">
        {days.map((day, idx) => {
          const isSelected = idx === selectedDayIndex;
          return (
            <button
              key={day.dayNumber}
              type="button"
              onClick={() => setSelectedDayIndex(idx)}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-xl font-medium text-xs sm:text-sm whitespace-nowrap transition-all duration-200 ${
                isSelected
                  ? 'bg-slate-900 text-white shadow-md ring-2 ring-slate-900/10'
                  : 'bg-white/90 hover:bg-white text-slate-700 hover:text-slate-900 border border-slate-200/80 shadow-sm'
              }`}
            >
              <Calendar className="w-4 h-4 opacity-75" />
              <span>Day {day.dayNumber}</span>
              <span className={`text-[11px] px-1.5 py-0.5 rounded-md ${isSelected ? 'bg-white/20 text-slate-100' : 'bg-slate-100 text-slate-500'}`}>
                {day.date.split('-').slice(1).join('/')}
              </span>
            </button>
          );
        })}
      </div>

      {/* Active Day Summary Banner */}
      <div className="rounded-2xl bg-gradient-to-br from-slate-900 to-slate-800 text-white p-5 sm:p-6 shadow-md border border-slate-700/50">
        <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-emerald-400 mb-1">
              <Sparkles className="w-3.5 h-3.5" />
              Day {activeDay.dayNumber} Expedition
            </div>
            <h3 className="text-lg sm:text-xl font-bold text-white leading-tight">
              {activeDay.theme}
            </h3>
          </div>

          {/* Weather summary pill (omitted when weather data is unavailable) */}
          {activeDay.weatherSummary && (
            <div className="inline-flex items-center gap-2 bg-white/10 backdrop-blur-sm border border-white/10 px-3 py-1.5 rounded-xl text-xs">
              {activeDay.weatherSummary.rainWarning ? (
                <CloudRain className="w-4 h-4 text-cyan-300" />
              ) : (
                <Sun className="w-4 h-4 text-amber-300" />
              )}
              <span>
                {activeDay.weatherSummary.condition} • {activeDay.weatherSummary.avgTempC}°C
              </span>
            </div>
          )}
        </div>

        <p className="text-xs sm:text-sm text-slate-300 leading-relaxed mb-4">
          {activeDay.summary}
        </p>

        {/* Rain warning alert bar if active */}
        {activeDay.weatherSummary?.rainWarning && (
          <div className="mb-4 flex items-center gap-2 rounded-xl bg-cyan-950/60 border border-cyan-500/30 p-2.5 text-xs text-cyan-200">
            <AlertCircle className="w-4 h-4 text-cyan-400 shrink-0" />
            <span>
              Precipitation forecast along corridor. Outdoor stops dynamically swapped for covered venues.
            </span>
          </div>
        )}

        {/* Day Stats Row */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-3 border-t border-slate-700/60 text-xs">
          <div>
            <span className="text-slate-400 block mb-0.5">Transit Distance</span>
            <span className="text-sm font-bold text-white flex items-center gap-1">
              <Route className="w-3.5 h-3.5 text-emerald-400" />
              {activeDay.distanceKm} km
            </span>
          </div>
          <div>
            <span className="text-slate-400 block mb-0.5">Driving Duration</span>
            <span className="text-sm font-bold text-white flex items-center gap-1">
              <Clock className="w-3.5 h-3.5 text-blue-400" />
              {Math.floor(activeDay.estimatedDriveTimeMinutes / 60)}h {activeDay.estimatedDriveTimeMinutes % 60}m
            </span>
          </div>
          <div className="col-span-2 sm:col-span-1">
            <span className="text-slate-400 block mb-0.5">Planned Stops</span>
            <span className="text-sm font-bold text-white">
              {activeDay.items.length} Waypoints
            </span>
          </div>
        </div>
      </div>

      {/* Chronological Vertical Timeline of Stops */}
      <div className="relative pl-6 sm:pl-8 space-y-4 before:absolute before:left-[11px] sm:before:left-[15px] before:top-4 before:bottom-4 before:w-0.5 before:bg-gradient-to-b before:from-emerald-500 before:via-blue-400 before:to-slate-300">
        {activeDay.items.map((item, index) => {
          const isItemActive = activeItemId === item.id;
          return (
            <div key={item.id || index} className="relative">
              {/* Timeline Connector Node */}
              <div
                className={`absolute -left-[27px] sm:-left-[31px] top-6 w-4 h-4 rounded-full border-2 transition-all duration-200 ${
                  isItemActive
                    ? 'bg-emerald-500 border-white ring-4 ring-emerald-500/20 scale-125'
                    : item.isSwapped
                    ? 'bg-amber-400 border-white'
                    : 'bg-white border-slate-400'
                }`}
              />

              {/* Item Card */}
              <ItineraryItemCard
                item={item}
                isActive={isItemActive}
                onSelect={(selected) => onSelectItem?.(selected)}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}
