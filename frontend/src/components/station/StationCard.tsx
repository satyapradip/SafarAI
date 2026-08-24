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
        <span className="inline-flex items-center space-x-1.5 px-2.5 py-1 rounded-full bg-slate-100 text-slate-600 text-[11px] font-bold border border-slate-200">
          <span className="w-2 h-2 rounded-full bg-slate-400" />
          <span>Maintenance</span>
        </span>
      );
    }

    if (station.availableSlots >= 3) {
      return (
        <span className="inline-flex items-center space-x-1.5 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-extrabold border border-emerald-200">
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
          <span>{station.availableSlots} / {station.totalSlots} Bays Free</span>
        </span>
      );
    }

    if (station.availableSlots > 0) {
      return (
        <span className="inline-flex items-center space-x-1.5 px-2.5 py-1 rounded-full bg-amber-50 text-amber-700 text-[11px] font-extrabold border border-amber-200">
          <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
          <span>{station.availableSlots} / {station.totalSlots} Left (Filling Fast)</span>
        </span>
      );
    }

    return (
      <span className="inline-flex items-center space-x-1.5 px-2.5 py-1 rounded-full bg-rose-50 text-rose-700 text-[11px] font-extrabold border border-rose-200">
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
      className={`group relative rounded-3xl bg-white p-5 sm:p-6 transition-all duration-300 border flex flex-col justify-between cursor-pointer ${
        isSelected
          ? 'border-azure-500 ring-2 ring-azure-500/20 shadow-[0_15px_35px_-5px_rgba(0,102,204,0.20)] -translate-y-1'
          : 'border-slate-100 hover:border-azure-400/40 hover:shadow-[0_12px_30px_-5px_rgba(0,50,120,0.10)] hover:-translate-y-0.5'
      }`}
    >
      <div>
        {/* Top Header: Network Tag + Live Occupancy Pulse */}
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
          <div className="flex items-center space-x-2">
            <span className="px-3 py-1 rounded-xl bg-azure-50 text-azure-700 text-[11px] font-extrabold tracking-wide uppercase border border-azure-100">
              {station.networkName}
            </span>
            <span className="text-xs text-slate-400 font-semibold">• {distanceLabel}</span>
          </div>

          {getOccupancyBadge()}
        </div>

        {/* Station Name & Address */}
        <div className="mt-3.5">
          <h3 className="text-base sm:text-lg font-extrabold text-slate-900 group-hover:text-azure-600 transition-colors leading-snug">
            {station.name}
          </h3>
          <p className="text-xs text-slate-500 mt-1 flex items-start space-x-1.5 leading-relaxed">
            <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
            <span className="line-clamp-2">{station.address}</span>
          </p>
        </div>

        {/* Specs Pill Grid: Max Power, Tariff, Connectors, Rating */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mt-4">
          {/* Max Power */}
          <div className="p-2.5 rounded-2xl bg-slate-50 border border-slate-100 flex flex-col items-start">
            <span className="text-[10px] text-slate-400 font-bold uppercase">Max Power</span>
            <div className="flex items-center space-x-1 text-slate-900 font-extrabold text-sm mt-0.5">
              <Zap className="w-3.5 h-3.5 text-amber-500 shrink-0" />
              <span>{station.maxPowerKw} kW</span>
            </div>
          </div>

          {/* Tariff */}
          <div className="p-2.5 rounded-2xl bg-slate-50 border border-slate-100 flex flex-col items-start">
            <span className="text-[10px] text-slate-400 font-bold uppercase">Tariff</span>
            <span className="text-azure-600 font-extrabold text-sm mt-0.5">
              ₹{station.tariffPerKwh}/kWh
            </span>
          </div>

          {/* Connectors */}
          <div className="p-2.5 rounded-2xl bg-slate-50 border border-slate-100 flex flex-col items-start col-span-2 sm:col-span-1">
            <span className="text-[10px] text-slate-400 font-bold uppercase">Connectors</span>
            <div className="flex flex-wrap gap-1 mt-0.5">
              {station.connectorTypes.map((c, i) => (
                <span
                  key={i}
                  className="px-1.5 py-0.5 rounded bg-white text-[10px] font-extrabold text-slate-700 border border-slate-200"
                >
                  {c}
                </span>
              ))}
            </div>
          </div>

          {/* Rating */}
          <div className="p-2.5 rounded-2xl bg-slate-50 border border-slate-100 flex flex-col items-start col-span-2 sm:col-span-1">
            <span className="text-[10px] text-slate-400 font-bold uppercase">Rating</span>
            <div className="flex items-center space-x-1 text-slate-900 font-extrabold text-sm mt-0.5">
              <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400 shrink-0" />
              <span>{station.averageRating || 4.9}</span>
              <span className="text-[10px] text-slate-400 font-normal">({station.totalReviews || 12})</span>
            </div>
          </div>
        </div>
      </div>

      {/* Action Buttons: Reserve 30-Min Slot & Details */}
      <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between gap-3">
        <Link href={`/stations/${station.id}`} className="flex-1">
          <Button
            variant="outline"
            className="w-full h-11 rounded-2xl text-xs font-bold text-slate-700 border-slate-200 hover:bg-slate-50"
          >
            View Details
          </Button>
        </Link>

        <Link href={`/stations/${station.id}/book`} className="flex-1">
          <Button
            className={`w-full h-11 rounded-2xl text-xs font-extrabold gap-1.5 shadow-md ${
              station.availableSlots > 0 && station.status === 'ACTIVE'
                ? 'bg-gradient-to-r from-azure-600 to-sky-600 hover:from-azure-700 hover:to-sky-700 text-white shadow-azure-600/25'
                : 'bg-slate-200 text-slate-500 cursor-not-allowed'
            }`}
            disabled={station.availableSlots === 0 || station.status !== 'ACTIVE'}
          >
            <CalendarCheck className="w-3.5 h-3.5" />
            <span>Lock 30-Min Slot</span>
          </Button>
        </Link>
      </div>
    </div>
  );
}
