'use client';

import React from 'react';
import { Calendar as CalendarIcon, Clock, SunMedium } from 'lucide-react';

interface StepDatesProps {
  startDate: string;
  durationDays: number;
  onUpdateStartDate: (date: string) => void;
  onUpdateDurationDays: (days: number) => void;
}

const DURATION_PRESETS = [
  { days: 1, label: '1 Day', desc: 'Day Excursion' },
  { days: 2, label: '2 Days', desc: 'Weekend Getaway (1 Night)' },
  { days: 3, label: '3 Days', desc: 'Long Weekend (2 Nights)' },
  { days: 4, label: '4 Days', desc: 'Mid-Week Escape (3 Nights)' },
  { days: 5, label: '5 Days', desc: 'Scenic Explorer (4 Nights)' },
  { days: 7, label: '7 Days', desc: 'Grand Odyssey (6 Nights)' },
];

export const StepDates: React.FC<StepDatesProps> = ({
  startDate,
  durationDays,
  onUpdateStartDate,
  onUpdateDurationDays,
}) => {
  // Format preview dates
  const start = new Date(startDate || new Date());
  const end = new Date(start);
  end.setDate(start.getDate() + Math.max(1, durationDays) - 1);

  const formatDateLabel = (d: Date) =>
    d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });

  return (
    <div className="w-full space-y-6">
      <div className="text-center mb-6">
        <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-indigo-100 text-indigo-800 text-[11px] font-black uppercase tracking-wider rounded-full border border-indigo-300">
          Step 3 • Travel Calendar & Duration
        </span>
        <h2 className="text-2xl sm:text-3xl font-black text-slate-900 mt-2 tracking-tight">
          When Are You Setting Off?
        </h2>
        <p className="text-slate-600 text-xs sm:text-sm max-w-lg mx-auto mt-1">
          Pick your departure date and total journey length. SafarAI coordinates day-by-day stops and overnight accommodations.
        </p>
      </div>

      {/* Date & Duration Card */}
      <div className="bg-white/90 backdrop-blur-xl border-2 border-slate-900 rounded-3xl p-5 sm:p-6 shadow-neo-lg space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* Departure Date */}
          <div>
            <label className="block text-xs font-black text-slate-900 uppercase tracking-wider mb-2 flex items-center gap-1.5">
              <CalendarIcon className="w-4 h-4 text-indigo-600" />
              Departure Date
            </label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => onUpdateStartDate(e.target.value)}
              className="w-full px-4 py-3.5 bg-slate-50 border-2 border-slate-200 rounded-2xl text-xs sm:text-sm font-bold text-slate-900 focus:outline-none focus:border-indigo-600 focus:bg-white transition-all min-h-[48px]"
            />
            <p className="text-[11px] font-semibold text-slate-500 mt-1.5 pl-1">
              Leaves on: <span className="font-bold text-indigo-700">{formatDateLabel(start)}</span>
            </p>
          </div>

          {/* Trip Duration Stepper */}
          <div>
            <label className="block text-xs font-black text-slate-900 uppercase tracking-wider mb-2 flex items-center gap-1.5">
              <Clock className="w-4 h-4 text-indigo-600" />
              Trip Duration (Days)
            </label>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => onUpdateDurationDays(Math.max(1, durationDays - 1))}
                className="w-12 h-12 rounded-2xl border-2 border-slate-900 bg-slate-100 hover:bg-slate-200 text-slate-900 font-black text-lg flex items-center justify-center transition-all active:scale-95"
              >
                -
              </button>
              <div className="flex-1 py-3 bg-slate-50 border-2 border-slate-900 rounded-2xl text-center">
                <span className="text-xl sm:text-2xl font-black text-slate-900">
                  {durationDays} {durationDays === 1 ? 'Day' : 'Days'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => onUpdateDurationDays(Math.min(7, durationDays + 1))}
                className="w-12 h-12 rounded-2xl border-2 border-slate-900 bg-slate-100 hover:bg-slate-200 text-slate-900 font-black text-lg flex items-center justify-center transition-all active:scale-95"
              >
                +
              </button>
            </div>
            <p className="text-[11px] font-semibold text-slate-500 mt-1.5 pl-1">
              Returns on: <span className="font-bold text-indigo-700">{formatDateLabel(end)}</span>
            </p>
          </div>
        </div>

        {/* Quick Duration Preset Pills */}
        <div>
          <label className="block text-xs font-black text-slate-900 uppercase tracking-wider mb-2.5">
            Quick Duration Selection
          </label>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
            {DURATION_PRESETS.map((preset) => {
              const isSelected = durationDays === preset.days;
              return (
                <button
                  key={preset.days}
                  type="button"
                  onClick={() => onUpdateDurationDays(preset.days)}
                  className={`p-3 rounded-2xl border-2 text-center transition-all ${
                    isSelected
                      ? 'bg-indigo-600 text-white border-indigo-900 shadow-neo'
                      : 'bg-slate-50 border-slate-200 text-slate-800 hover:border-slate-400 hover:bg-white'
                  }`}
                >
                  <div className="text-sm font-black">{preset.label}</div>
                  <div
                    className={`text-[10px] font-semibold mt-0.5 ${
                      isSelected ? 'text-indigo-200' : 'text-slate-500'
                    }`}
                  >
                    {preset.desc.split('(')[0]}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Schedule Summary Banner */}
        <div className="p-4 bg-indigo-50 border border-indigo-200 rounded-2xl flex items-center justify-between gap-3 text-xs sm:text-sm font-bold text-indigo-950">
          <div className="flex items-center gap-2">
            <SunMedium className="w-5 h-5 text-indigo-600 shrink-0" />
            <span>
              {formatDateLabel(start)} → {formatDateLabel(end)} ({durationDays} Days, {Math.max(0, durationDays - 1)} Nights)
            </span>
          </div>
          <span className="hidden sm:inline px-2.5 py-1 bg-white border border-indigo-300 rounded-lg text-xs font-black text-indigo-700">
            Weather Tracking Active
          </span>
        </div>
      </div>
    </div>
  );
};
