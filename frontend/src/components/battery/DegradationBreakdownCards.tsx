'use client';

import React from 'react';
import { RotateCw, Zap, Flame, BatteryWarning } from 'lucide-react';
import { DegradationBreakdown } from '@safarai/types';

interface DegradationBreakdownCardsProps {
  breakdown: DegradationBreakdown;
  fastChargeCount: number;
  fastChargeRatio: number;
  avgTempC: number;
}

export function DegradationBreakdownCards({
  breakdown,
  fastChargeCount,
  fastChargeRatio,
  avgTempC,
}: DegradationBreakdownCardsProps) {
  const cards = [
    {
      title: 'Cycle Aging Loss',
      loss: `-${breakdown.cycleAgingLossPercent.toFixed(2)}%`,
      icon: <RotateCw className="w-5 h-5 text-azure-600" />,
      detail: 'SEI Layer Growth',
      subtext: 'Linear electrochemical charge-discharge cycling',
      status: 'Normal Linear Aging',
      statusColor: 'text-azure-700 bg-azure-50 border-azure-100',
    },
    {
      title: 'DC Fast-Charging Stress',
      loss: `-${breakdown.fastChargeStressLossPercent.toFixed(2)}%`,
      icon: <Zap className="w-5 h-5 text-amber-500" />,
      detail: `${fastChargeCount} Sessions (${fastChargeRatio}% ratio)`,
      subtext: 'High C-rate current lithium plating & electrode stress',
      status: fastChargeRatio > 35 ? 'Elevated Stress' : 'Optimal Profile',
      statusColor:
        fastChargeRatio > 35
          ? 'text-amber-700 bg-amber-50 border-amber-200'
          : 'text-emerald-700 bg-emerald-50 border-emerald-100',
    },
    {
      title: 'Thermal Stress Exposure',
      loss: `-${breakdown.thermalStressLossPercent.toFixed(2)}%`,
      icon: <Flame className="w-5 h-5 text-rose-500" />,
      detail: `${avgTempC.toFixed(1)}°C Avg Operating Temp`,
      subtext: 'Accelerated parasitic electrolyte breakdown above 35°C',
      status: avgTempC > 35 ? 'High Thermal Exposure' : 'Normal Range',
      statusColor:
        avgTempC > 35
          ? 'text-rose-700 bg-rose-50 border-rose-200'
          : 'text-emerald-700 bg-emerald-50 border-emerald-100',
    },
    {
      title: 'Extreme SOC Dwell Loss',
      loss: `-${breakdown.extremeDwellLossPercent.toFixed(2)}%`,
      icon: <BatteryWarning className="w-5 h-5 text-teal-600" />,
      detail: 'Calendar Aging Dwell',
      subtext: 'Cathode stress during prolonged storage at 100% or <10%',
      status: 'Protected Habit',
      statusColor: 'text-teal-700 bg-teal-50 border-teal-100',
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-base font-extrabold text-slate-900">
          4-Factor Degradation Root Cause Breakdown
        </h3>
        <span className="text-[11px] font-bold text-slate-400">
          Total Loss: -
          {(
            breakdown.cycleAgingLossPercent +
            breakdown.fastChargeStressLossPercent +
            breakdown.thermalStressLossPercent +
            breakdown.extremeDwellLossPercent
          ).toFixed(2)}
          % SOH
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {cards.map((c, i) => (
          <div
            key={i}
            className="p-5 rounded-3xl bg-white border border-slate-100 shadow-[0_8px_20px_-4px_rgba(0,50,120,0.06)] hover:border-azure-400/30 hover:shadow-md transition-all flex flex-col justify-between"
          >
            <div>
              <div className="flex items-center justify-between">
                <div className="w-10 h-10 rounded-2xl bg-slate-50 border border-slate-100 flex items-center justify-center shadow-sm">
                  {c.icon}
                </div>
                <span className="text-sm font-extrabold text-slate-900 font-display">
                  {c.loss}
                </span>
              </div>

              <div className="mt-3.5">
                <h4 className="text-xs font-extrabold text-slate-900">{c.title}</h4>
                <div className="text-[11px] font-bold text-azure-600 mt-0.5">{c.detail}</div>
                <p className="text-[10px] text-slate-500 mt-1 leading-relaxed">{c.subtext}</p>
              </div>
            </div>

            <div className="mt-4 pt-3 border-t border-slate-100">
              <span
                className={`inline-block px-2.5 py-1 rounded-xl text-[10px] font-extrabold border ${c.statusColor}`}
              >
                {c.status}
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
