'use client';

import React from 'react';
import { ChargingStopRecommendation } from '@safarai/types';
import { Zap, Clock, Navigation, Wallet } from 'lucide-react';

interface ChargingRecommendationCardProps {
  stops: ChargingStopRecommendation[];
}

export function ChargingRecommendationCard({ stops }: ChargingRecommendationCardProps) {
  if (!stops || stops.length === 0) {
    return null;
  }

  return (
    <div className="bg-obsidian/70 backdrop-blur-xl border border-amber-500/30 rounded-2xl p-5 shadow-2xl space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-xl bg-amber-500/20 text-amber-400 border border-amber-500/30">
            <Zap className="w-5 h-5 fill-amber-400" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-100">
              Recommended Charging Stop Required
            </h3>
            <p className="text-[11px] text-amber-300/90 mt-0.5">
              Projected arrival SOC falls below safe reserve threshold without en-route top-up
            </p>
          </div>
        </div>
        <span className="text-[10px] font-bold uppercase tracking-wider bg-amber-500/20 text-amber-300 px-2.5 py-1 rounded-full border border-amber-500/30">
          {stops.length} Stop{stops.length > 1 ? 's' : ''} Planned
        </span>
      </div>

      <div className="space-y-3">
        {stops.map((stop, idx) => (
          <div
            key={stop.stationId || idx}
            className="p-4 bg-slate-950/80 rounded-xl border border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-4 transition-all hover:border-amber-500/40"
          >
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-slate-200">{stop.stationName}</span>
                <span className="text-[10px] bg-obsidian-panel text-slate-300 px-2 py-0.5 rounded font-medium">
                  {stop.networkName}
                </span>
                <span className="text-[10px] bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 px-2 py-0.5 rounded font-semibold">
                  Charging power {stop.chargerPowerKw} kW
                </span>
              </div>
              <div className="text-[11px] text-slate-400 flex items-center gap-4 pt-1">
                <span className="flex items-center gap-1">
                  <Navigation className="w-3.5 h-3.5 text-slate-500" />
                  {/* null = road detour UNKNOWN (DEC-052): never shown as a number. */}
                  Detour:{' '}
                  <strong className="text-slate-300">
                    {stop.detourDistanceKm === null ? 'unknown' : `+${stop.detourDistanceKm} km`}
                  </strong>
                </span>
                <span>•</span>
                <span>Connector: <strong className="text-slate-300">{stop.connectorType}</strong></span>
              </div>
            </div>

            <div className="flex items-center gap-4 sm:gap-6 bg-obsidian/60 p-2.5 rounded-lg border border-slate-800/80 text-xs">
              <div>
                <div className="text-[10px] text-slate-500 uppercase tracking-wider">Arrival & Target</div>
                <div className="font-bold text-slate-200 mt-0.5">
                  <span className="text-rose-400">{stop.arrivalSocPercent}%</span>
                  <span className="text-slate-500 mx-1">→</span>
                  <span className="text-emerald-400">{stop.targetSocPercent}%</span>
                </div>
              </div>

              <div>
                <div className="text-[10px] text-slate-500 uppercase tracking-wider flex items-center gap-1">
                  <Clock className="w-3 h-3" /> Charge Time
                </div>
                <div className="font-bold text-amber-300 mt-0.5">
                  ~{stop.estimatedChargeMinutes} min (estimate)
                </div>
              </div>

              <div>
                <div className="text-[10px] text-slate-500 uppercase tracking-wider flex items-center gap-1">
                  <Wallet className="w-3 h-3" /> Est. Cost
                </div>
                <div className="font-bold text-slate-100 mt-0.5">
                  {/* The legacy view carries no currency, so none is assumed. */}
                  {stop.estimatedCost === null ? 'Cost unknown' : `${stop.estimatedCost} (currency not reported)`}
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
