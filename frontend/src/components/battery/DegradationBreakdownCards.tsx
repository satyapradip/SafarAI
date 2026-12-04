'use client';

import React from 'react';
import { RotateCw, Zap, Flame, BatteryWarning } from 'lucide-react';
import { DegradationBreakdown } from '@safarai/types';

/** The canonical breakdown fields, or the older field names some responses still use. */
type DegradationBreakdownInput = Partial<DegradationBreakdown> & {
  cycleAgingPercent?: number;
  fastChargingStressPercent?: number;
  highTemperatureAgingPercent?: number;
  calendarAgingPercent?: number;
};

interface DegradationBreakdownCardsProps {
  breakdown?: DegradationBreakdownInput;
  fastChargeCount?: number;
  fastChargeRatio?: number;
  avgTempC?: number;
}

export function DegradationBreakdownCards({
  breakdown = {},
  fastChargeCount = 18,
  fastChargeRatio = 24.5,
  avgTempC = 29.4,
}: DegradationBreakdownCardsProps) {
  const cycleAgingLoss = Number(breakdown?.cycleAgingLossPercent ?? breakdown?.cycleAgingPercent ?? 1.1) || 1.1;
  const fastChargeLoss = Number(breakdown?.fastChargeStressLossPercent ?? breakdown?.fastChargingStressPercent ?? 0.4) || 0.4;
  const thermalLoss = Number(breakdown?.thermalStressLossPercent ?? breakdown?.highTemperatureAgingPercent ?? 0.7) || 0.7;
  const dwellLoss = Number(breakdown?.extremeDwellLossPercent ?? breakdown?.calendarAgingPercent ?? 1.4) || 1.4;
  const totalLoss = cycleAgingLoss + fastChargeLoss + thermalLoss + dwellLoss;

  const cards = [
    {
      title: 'Cycle Aging Loss',
      loss: `-${cycleAgingLoss.toFixed(2)}%`,
      icon: <RotateCw className="w-5 h-5 text-azure-600" />,
      detail: 'SEI Layer Growth',
      subtext: 'Linear electrochemical charge-discharge cycling',
      status: 'Normal Linear Aging',
      statusColor: 'text-azure-700 bg-azure-50 border-azure-200/80',
    },
    {
      title: 'DC Fast-Charging Stress',
      loss: `-${fastChargeLoss.toFixed(2)}%`,
      icon: <Zap className="w-5 h-5 text-amber-500" />,
      detail: `${fastChargeCount} Sessions (${Number(fastChargeRatio).toFixed(1)}% ratio)`,
      subtext: 'High C-rate current lithium plating & electrode stress',
      status: fastChargeRatio > 35 ? 'Elevated Stress' : 'Optimal Profile',
      statusColor:
        fastChargeRatio > 35
          ? 'text-amber-700 bg-amber-50 border-amber-200'
          : 'text-emerald-700 bg-emerald-50 border-emerald-200',
    },
    {
      title: 'Thermal Stress Exposure',
      loss: `-${thermalLoss.toFixed(2)}%`,
      icon: <Flame className="w-5 h-5 text-rose-500" />,
      detail: `${Number(avgTempC).toFixed(1)}°C Avg Operating Temp`,
      subtext: 'Accelerated parasitic electrolyte breakdown above 35°C',
      status: avgTempC > 35 ? 'High Thermal Exposure' : 'Normal Range',
      statusColor:
        avgTempC > 35
          ? 'text-rose-700 bg-rose-50 border-rose-200'
          : 'text-emerald-700 bg-emerald-50 border-emerald-200',
    },
    {
      title: 'Extreme SOC Dwell Loss',
      loss: `-${dwellLoss.toFixed(2)}%`,
      icon: <BatteryWarning className="w-5 h-5 text-teal-600" />,
      detail: 'Calendar Aging Dwell',
      subtext: 'Cathode stress during prolonged storage at 100% or <10%',
      status: 'Protected Habit',
      statusColor: 'text-teal-700 bg-teal-50 border-teal-200',
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-base font-black text-slate-900 font-display">
          4-Factor Degradation Root Cause Breakdown
        </h3>
        <span className="text-xs font-black text-slate-600 bg-slate-100 px-3 py-1 rounded-full border border-slate-200/80">
          Total Loss: -{totalLoss.toFixed(2)}% SOH
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {cards.map((c, i) => (
          <div
            key={i}
            className="antigravity-card p-5 rounded-3xl bg-surface border border-slate-200/90 shadow-soft-float hover:border-azure-400/50 flex flex-col justify-between"
          >
            <div>
              <div className="flex items-center justify-between">
                <div className="w-10 h-10 rounded-2xl bg-slate-50 border border-slate-200/80 flex items-center justify-center shadow-xs">
                  {c.icon}
                </div>
                <span className="text-sm font-black text-slate-900 font-display">
                  {c.loss}
                </span>
              </div>

              <div className="mt-3.5">
                <h4 className="text-xs font-black text-slate-900">{c.title}</h4>
                <div className="text-[11px] font-black text-azure-600 mt-0.5">{c.detail}</div>
                <p className="text-[11px] text-slate-600 mt-1 leading-relaxed font-medium">{c.subtext}</p>
              </div>
            </div>

            <div className="mt-4 pt-3 border-t border-slate-100">
              <span
                className={`inline-block px-2.5 py-1 rounded-xl text-[10px] font-black border ${c.statusColor}`}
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
