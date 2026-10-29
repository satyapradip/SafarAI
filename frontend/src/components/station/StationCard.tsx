'use client';

import React from 'react';
import Link from 'next/link';
import { MapPin, Zap, Star } from 'lucide-react';
import { ChargingStationDto } from '@safarai/types';
import { describeStationAvailability } from '@/lib/station-availability';

interface StationCardProps {
  station: ChargingStationDto;
  isSelected?: boolean;
  onSelect?: (station: ChargingStationDto) => void;
}

const TONE_CLASSES: Record<string, { pill: string; dot: string }> = {
  unknown: { pill: 'bg-slate-100 text-slate-700 border-slate-300', dot: 'bg-slate-400' },
  available: { pill: 'bg-emerald-50 text-emerald-800 border-emerald-300', dot: 'bg-emerald-500' },
  occupied: { pill: 'bg-amber-50 text-amber-900 border-amber-300', dot: 'bg-amber-500' },
  problem: { pill: 'bg-rose-50 text-rose-800 border-rose-300', dot: 'bg-rose-500' },
};

export function StationCard({ station, isSelected, onSelect }: StationCardProps) {
  // Availability from the canonical section only; the legacy availableSlots field is not read.
  const availability = describeStationAvailability(station.availability);

  const getOccupancyBadge = () => {
    if (station.status !== 'ACTIVE') {
      return (
        <span className="inline-flex items-center space-x-1.5 px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 text-[11px] font-bold border border-slate-300">
          <span className="w-2 h-2 rounded-full bg-slate-400" />
          <span>Not active</span>
        </span>
      );
    }

    const tone = TONE_CLASSES[availability.tone];
    return (
      <span
        className={`inline-flex items-center space-x-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border ${tone.pill}`}
        title={availability.source ? `Reported by ${availability.source}` : undefined}
      >
        <span className={`w-2 h-2 rounded-full ${tone.dot}`} />
        <span>{availability.label}</span>
      </span>
    );
  };

  const distanceLabel =
    station.distanceMeters !== undefined
      ? station.distanceMeters >= 1000
        ? `${(station.distanceMeters / 1000).toFixed(1)} km away`
        : `${station.distanceMeters} m away`
      : null;

  const hasReviews = typeof station.averageRating === 'number' && (station.totalReviews ?? 0) > 0;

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
        {/* Top Header: Network Tag + Reported Availability */}
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
          <div className="flex items-center space-x-2">
            <span className="px-3 py-1 rounded-xl bg-azure-50 text-azure-800 text-[11px] font-black tracking-wide uppercase border border-azure-200/70">
              {station.networkName}
            </span>
            {distanceLabel && <span className="text-xs text-slate-500 font-bold">• {distanceLabel}</span>}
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
              {station.connectorTypes.length === 0 ? (
                <span className="text-[11px] font-bold text-slate-500">Connectors unknown</span>
              ) : (
                station.connectorTypes.map((c) => (
                  <span key={c} className="text-[10px] font-black text-azure-700 bg-azure-50 px-1.5 py-0.5 rounded">
                    {c}
                  </span>
                ))
              )}
            </div>
          </div>

          {/* Rating */}
          <div className="p-2.5 rounded-2xl bg-slate-50 border border-slate-200/80 flex flex-col items-start">
            <span className="text-[10px] text-slate-500 font-bold uppercase">Rating</span>
            <div className="flex items-center space-x-1 text-slate-900 font-black text-sm mt-0.5">
              {hasReviews ? (
                <>
                  <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400 shrink-0" />
                  <span>{station.averageRating}</span>
                  <span className="text-[10px] text-slate-500 font-medium">({station.totalReviews})</span>
                </>
              ) : (
                <span className="text-[11px] font-bold text-slate-500">No reviews</span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Action Footer. No booking is offered here: a SafarAI hold is not a charger reservation. */}
      <div className="mt-5 pt-3.5 border-t border-slate-100 flex items-center justify-between gap-3">
        <Link href={`/stations/${station.id}`} className="text-xs font-black text-azure-600 hover:text-azure-700">
          View Station Details &rarr;
        </Link>
        <span className="text-[10px] text-slate-500 font-semibold">Source: {station.provenance.sourceName}</span>
      </div>
    </div>
  );
}
