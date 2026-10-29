'use client';

import { Search, Check, RotateCcw } from 'lucide-react';
import { ConnectorType } from '@safarai/types';

interface StationFilterBarProps {
  search: string;
  onSearchChange: (value: string) => void;
  selectedConnectors: ConnectorType[];
  onToggleConnector: (connector: ConnectorType) => void;
  minPowerKw: number | undefined;
  onMinPowerChange: (power: number | undefined) => void;
  availableOnly: boolean;
  onToggleAvailableOnly: () => void;
  sortBy: 'distance' | 'power' | 'tariff' | 'rating';
  onSortChange: (sort: 'distance' | 'power' | 'tariff' | 'rating') => void;
  onReset: () => void;
  totalResults: number;
}

export function StationFilterBar({
  search,
  onSearchChange,
  selectedConnectors,
  onToggleConnector,
  minPowerKw,
  onMinPowerChange,
  availableOnly,
  onToggleAvailableOnly,
  sortBy,
  onSortChange,
  onReset,
  totalResults,
}: StationFilterBarProps) {
  const connectors: { label: string; value: ConnectorType }[] = [
    { label: 'CCS2 (DC Fast)', value: 'CCS2' },
    { label: 'Type 2 (AC Rapid)', value: 'TYPE2' },
    { label: 'CHAdeMO (DC)', value: 'CHADEMO' },
  ];

  const powerOptions: { label: string; value: number | undefined }[] = [
    { label: 'All Power', value: undefined },
    { label: '⚡ 50 kW+', value: 50 },
    { label: '🚀 120 kW+', value: 120 },
    { label: '⚡⚡ 350 kW', value: 350 },
  ];

  return (
    <div className="bg-white rounded-3xl p-4 sm:p-5 shadow-[0_10px_30px_-5px_rgba(0,50,120,0.06)] border border-slate-100 space-y-4">
      {/* Search Input & Sort Selector Row */}
      <div className="flex flex-col sm:flex-row items-center gap-3">
        {/* Search Input */}
        <div className="relative flex-1 w-full">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search by city, highway, or network name (e.g. Pune, Tata, Jio-bp)..."
            className="w-full pl-10 pr-20 py-2.5 bg-slate-50 border border-slate-200/80 rounded-2xl text-xs sm:text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-azure-500 focus:bg-white transition-all"
          />
          <div className="absolute right-3 top-1/2 -translate-y-1/2 px-2 py-0.5 rounded-lg bg-slate-200/60 text-[10px] font-extrabold text-slate-600">
            {totalResults} hubs
          </div>
        </div>

        {/* Sort Selector */}
        <div className="flex items-center space-x-2 w-full sm:w-auto shrink-0">
          <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
            Sort:
          </span>
          <select
            value={sortBy}
            onChange={(e) => onSortChange(e.target.value as StationFilterBarProps['sortBy'])}
            className="bg-slate-50 border border-slate-200/80 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-azure-500 cursor-pointer"
          >
            <option value="distance">📍 Distance (Nearest)</option>
            <option value="power">⚡ Highest Power (kW)</option>
            <option value="tariff">💰 Lowest Tariff (₹/kWh)</option>
            <option value="rating">⭐ Highest Rated</option>
          </select>

          {/* Reset Filters */}
          <button
            onClick={onReset}
            title="Reset filters"
            className="w-9 h-9 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200/80 flex items-center justify-center text-slate-500 hover:text-azure-600 transition-colors shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Filter Pills Row */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
        {/* Connector Pills */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mr-1">
            Plugs:
          </span>
          {connectors.map((c) => {
            const isSelected = selectedConnectors.includes(c.value);
            return (
              <button
                key={c.value}
                onClick={() => onToggleConnector(c.value)}
                className={`px-3 py-1.5 rounded-xl text-xs font-extrabold transition-all flex items-center space-x-1 ${
                  isSelected
                    ? 'bg-azure-600 text-white shadow-sm shadow-azure-600/20'
                    : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200/70'
                }`}
              >
                {isSelected && <Check className="w-3 h-3 text-white" />}
                <span>{c.label}</span>
              </button>
            );
          })}
        </div>

        {/* Power Quick Toggles */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mr-1">
            Power:
          </span>
          {powerOptions.map((p, idx) => {
            const isSelected = minPowerKw === p.value;
            return (
              <button
                key={idx}
                onClick={() => onMinPowerChange(p.value)}
                className={`px-2.5 py-1 rounded-xl text-xs font-extrabold transition-all ${
                  isSelected
                    ? 'bg-amber-500 text-white shadow-sm shadow-amber-500/20'
                    : 'bg-slate-50 hover:bg-slate-100 text-slate-600 border border-slate-200/70'
                }`}
              >
                {p.label}
              </button>
            );
          })}
        </div>

        {/* Available Only Toggle Switch */}
        <div className="flex items-center space-x-2">
          <button
            onClick={onToggleAvailableOnly}
            className={`px-3 py-1.5 rounded-xl text-xs font-extrabold transition-all flex items-center space-x-1.5 ${
              availableOnly
                ? 'bg-emerald-600 text-white shadow-sm shadow-emerald-600/20'
                : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200/70'
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full ${
                availableOnly ? 'bg-white' : 'bg-emerald-500'
              }`}
            />
            <span>Reported Available Only</span>
          </button>
        </div>
      </div>
    </div>
  );
}
