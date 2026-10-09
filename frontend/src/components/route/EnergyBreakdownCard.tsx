'use client';

import React from 'react';
import { Wind, Gauge, Mountain, BatteryCharging, Fan } from 'lucide-react';

interface EnergyBreakdownCardProps {
  totalDistanceKm: number;
  netEnergyConsumedKwh: number;
  breakdown?: {
    aerodynamicEnergyKwh: number;
    rollingResistanceEnergyKwh: number;
    /** null = not modelled: elevation unavailable. */
    elevationNetEnergyKwh: number | null;
    /** null = not modelled: elevation unavailable. */
    regenerativeRecoveryKwh: number | null;
    hvacAuxiliaryEnergyKwh: number;
  };
}

export function EnergyBreakdownCard({
  totalDistanceKm,
  netEnergyConsumedKwh,
  breakdown,
}: EnergyBreakdownCardProps) {
  if (!breakdown) {
    return null;
  }

  const efficiencyWhKm =
    totalDistanceKm > 0
      ? Math.round((netEnergyConsumedKwh / totalDistanceKm) * 1000)
      : 150;

  const items = [
    {
      label: 'Aerodynamic Drag',
      value: `${breakdown.aerodynamicEnergyKwh} kWh`,
      icon: <Wind className="w-4 h-4 text-cyan-400" />,
      desc: 'Speed kinetic resistance',
    },
    {
      label: 'Rolling Resistance',
      value: `${breakdown.rollingResistanceEnergyKwh} kWh`,
      icon: <Gauge className="w-4 h-4 text-slate-400" />,
      desc: 'Tire & road friction',
    },
    {
      label: 'Elevation Climb',
      value: breakdown.elevationNetEnergyKwh === null ? 'Not modelled' : `${breakdown.elevationNetEnergyKwh} kWh`,
      icon: <Mountain className="w-4 h-4 text-emerald-400" />,
      desc: breakdown.elevationNetEnergyKwh === null ? 'Elevation data unavailable' : 'Gravitational potential load',
    },
    {
      label: 'Regen Recuperated',
      value: breakdown.regenerativeRecoveryKwh === null ? 'Not modelled' : `-${breakdown.regenerativeRecoveryKwh} kWh`,
      icon: <BatteryCharging className="w-4 h-4 text-emerald-300" />,
      desc: 'Kinetic energy restored',
      highlight: true,
    },
    {
      label: 'HVAC & Auxiliaries',
      value: `${breakdown.hvacAuxiliaryEnergyKwh} kWh`,
      icon: <Fan className="w-4 h-4 text-teal-400" />,
      desc: 'Cabin thermal regulation',
    },
  ];

  return (
    <div className="bg-slate-900/60 backdrop-blur-xl border border-slate-800 rounded-2xl p-5 shadow-xl space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2">
            <Gauge className="w-4 h-4 text-emerald-400" />
            Physical Energy Consumption Breakdown
          </h3>
          <p className="text-[11px] text-slate-400 mt-0.5">
            Transparent physics modeling with kinetic drag, thermal multipliers, and regenerative recuperation
          </p>
        </div>
        <div className="text-right">
          <div className="text-[10px] text-slate-500 uppercase tracking-wider">Avg Efficiency</div>
          <div className="text-sm font-extrabold text-emerald-400">{efficiencyWhKm} Wh/km</div>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {items.map((item, idx) => (
          <div
            key={idx}
            className={`p-3 rounded-xl border flex flex-col justify-between ${
              item.highlight
                ? 'bg-emerald-950/30 border-emerald-500/30'
                : 'bg-slate-950/60 border-slate-800/80'
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <span className="p-1.5 rounded-lg bg-slate-900 border border-slate-800">
                {item.icon}
              </span>
              <span
                className={`text-xs font-bold ${
                  item.highlight ? 'text-emerald-300' : 'text-slate-100'
                }`}
              >
                {item.value}
              </span>
            </div>
            <div>
              <div className="text-[11px] font-semibold text-slate-300">{item.label}</div>
              <div className="text-[10px] text-slate-500 mt-0.5">{item.desc}</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
