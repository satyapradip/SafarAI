'use client';

import React from 'react';
import Link from 'next/link';
import { MapPin, Zap, Star, CalendarCheck } from 'lucide-react';
import { ChargingStationDto } from '@safarai/types';
import { Button } from '@/components/ui/button';

interface StationCardProps {
  station: ChargingStationDto;
  isSelected?: boolean;
  onSelect?: (station: ChargingStationDto) => void;
}

export function StationCard({ station, isSelected, onSelect }: StationCardProps) {
  const getOccupancyBadge = () => {
    if (station.status !== 'ACTIVE') {
      return (
        <span className="inline-flex items-center space-x-1.5 px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 text-[11px] font-bold border border-slate-300">
          <span className="w-2 h-2 rounded-full bg-slate-400" />
          <span>Maintenance</span>
        </span>
      );
    }

    if (station.availableSlots === null) {
      return (
        <span className="inline-flex items-center space-x-1.5 px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 text-[11px] font-bold border border-slate-300">
          <span className="w-2 h-2 rounded-full bg-slate-400" />
          <span>Availability unknown</span>
        </span>
      );
    }

    if (station.availableSlots >= 3) {
      return (
        <span className="inline-flex items-center space-x-1.5 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-800 text-[11px] font-black border border-emerald-300 shadow-xs">
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
          <span>{station.availableSlots} / {station.totalSlots} Bays Free</span>
        </span>
      );
    }

    if (station.availableSlots > 0) {
      return (
        <span className="inline-flex items-center space-x-1.5 px-2.5 py-1 rounded-full bg-amber-50 text-amber-900 text-[11px] font-black border border-amber-300 shadow-xs">
          <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
          <span>{station.availableSlots} / {station.totalSlots} Left (Filling Fast)</span>
        </span>
      );
    }

    return (
      <span className="inline-flex items-center space-x-1.5 px-2.5 py-1 rounded-full bg-rose-50 text-rose-800 text-[11px] font-black border border-rose-300">
        <span className="w-2 h-2 rounded-full bg-rose-500" />
        <span>0 Bays Free (Wait ~15m)</span>
      </span>
    );
  };

  const distanceLabel =
    station.distanceMeters !== undefined
      ? station.distanceMeters >= 1000
        ? `${(station.distanceMeters / 1000).toFixed(1)} km away`
        : `${station.distanceMeters} m away`
      : 'On Route';

  return (
    <div
      onClick={() => onSelect?.(station)}
      className={`antigravity-card group relative rounded-3xl bg-white p-5 sm:p-6 transition-all duration-300 border flex flex-col justify-between cursor-pointer ${
        isSelected
          ? 'border-azure-500 ring-2 ring-azure-500/30 shadow-lg -translate-y-1'
          : 'border-slate-200/90 hover:border-azure-400 shadow-soft-float hover:-translate-y-0.5'
      }`}
    >
      <div>
        {/* Top Header: Network Tag + Live Occupancy Pulse */}
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
          <div className="flex items-center space-x-2">
            <span className="px-3 py-1 rounded-xl bg-azure-50 text-azure-800 text-[11px] font-black tracking-wide uppercase border border-azure-200/70">
              {station.networkName}
            </span>
            <span className="text-xs text-slate-500 font-bold">• {distanceLabel}</span>
          </div>

          {getOccupancyBadge()}
        </div>

        {/* Station Name & Address */}
        <div className="mt-3.5">
          <h3 className="text-base sm:text-lg font-black text-slate-900 group-hover:text-azure-600 transition-colors leading-snug font-display">
            {station.name}
          </h3>
          <p className="text-xs text-slate-600 mt-1.5 flex items-start space-x-1.5 leading-relaxed font-medium">
            <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
            <span className="line-clamp-2">{station.address}</span>
          </p>
        </div>

        {/* Specs Pill Grid: Max Power, Tariff, Connectors, Rating */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mt-4">
          {/* Max Power */}
          <div className="p-2.5 rounded-2xl bg-slate-50 border border-slate-200/80 flex flex-col items-start">
            <span className="text-[10px] text-slate-500 font-bold uppercase">Max Power</span>
            <div className="flex items-center space-x-1 text-slate-900 font-black text-sm mt-0.5">
              <Zap className="w-3.5 h-3.5 text-amber-500 shrink-0" />
              <span>{station.maxPowerKw === null ? 'Power unknown' : `${station.maxPowerKw} kW`}</span>
            </div>
          </div>

          {/* Tariff */}
          <div className="p-2.5 rounded-2xl bg-slate-50 border border-slate-200/80 flex flex-col items-start">
            <span className="text-[10px] text-slate-500 font-bold uppercase">Tariff</span>
            <div className="text-slate-900 font-black text-sm mt-0.5">
              {station.tariffPerKwh === null ? 'Tariff unknown' : <>₹{station.tariffPerKwh}<span className="text-[10px] text-slate-500 font-normal">/kWh</span></>}
            </div>
          </div>

          {/* Connectors */}
          <div className="p-2.5 rounded-2xl bg-slate-50 border border-slate-200/80 flex flex-col items-start">
            <span className="text-[10px] text-slate-500 font-bold uppercase">Plugs</span>
            <div className="flex items-center space-x-1 mt-0.5 overflow-hidden">
              {station.connectorTypes.map((c) => (
                <span key={c} className="text-[10px] font-black text-azure-700 bg-azure-50 px-1.5 py-0.5 rounded">
                  {c}
                </span>
              ))}
            </div>
          </div>

          {/* Rating */}
          <div className="p-2.5 rounded-2xl bg-slate-50 border border-slate-200/80 flex flex-col items-start">
            <span className="text-[10px] text-slate-500 font-bold uppercase">Rating</span>
            <div className="flex items-center space-x-1 text-slate-900 font-black text-sm mt-0.5">
              <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400 shrink-0" />
              <span>{station.averageRating}</span>
              <span className="text-[10px] text-slate-500 font-medium">({station.totalReviews})</span>
            </div>
          </div>
        </div>
      </div>

      {/* Action Footer */}
      <div className="mt-5 pt-3.5 border-t border-slate-100 flex items-center justify-between gap-3">
        <Link href={`/stations/${station.id}`} className="text-xs font-black text-azure-600 hover:text-azure-700">
          View Amenities & Reviews &rarr;
        </Link>

        <Link href={`/stations/${station.id}/book`}>
          <Button
            size="sm"
            disabled={station.status !== 'ACTIVE' || station.availableSlots === 0}
            className="rounded-2xl text-xs font-black bg-gradient-to-r from-azure-600 to-sky-600 hover:from-azure-700 hover:to-sky-700 text-white shadow-md shadow-azure-600/20 disabled:opacity-50 active:scale-95 transition-all gap-1.5"
          >
            <CalendarCheck className="w-3.5 h-3.5" />
            <span>Lock 30-Min Slot</span>
          </Button>
        </Link>
      </div>
    </div>
  );
}
