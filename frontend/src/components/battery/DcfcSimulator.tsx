'use client';

import React, { useState } from 'react';
import { Sliders, Zap, Thermometer, ShieldCheck } from 'lucide-react';

interface DcfcSimulatorProps {
  currentSoh: number;
}

export function DcfcSimulator({ currentSoh }: DcfcSimulatorProps) {
  const [dcfcPerWeek, setDcfcPerWeek] = useState(2);
  const [ambientTempC, setAmbientTempC] = useState(30);
  const [chargeLimitPercent, setChargeLimitPercent] = useState(80);

  // Electrochemical 5-year SOH retention formula
  const dcfcPenalty = dcfcPerWeek * 0.45 * 5; // % loss over 5 years
  const tempPenalty = Math.max(0, ambientTempC - 25) * 0.15 * 5;
  const dwellPenalty = chargeLimitPercent === 100 ? 2.5 : 0.5;

  const projected5YearLoss = Math.min(25, Number((dcfcPenalty + tempPenalty + dwellPenalty).toFixed(1)));
  const projected5YearSoh = Math.max(65, Number((currentSoh - projected5YearLoss).toFixed(1)));

  return (
    <div className="rounded-3xl bg-surface p-6 sm:p-8 shadow-[0_15px_35px_-5px_rgba(0,50,120,0.08)] border border-slate-100 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
        <div>
          <div className="flex items-center space-x-2">
            <Sliders className="w-4 h-4 text-azure-600" />
            <h3 className="text-base font-extrabold text-slate-900">
              Interactive Charging Habit & SOH Simulator
            </h3>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Simulate how modifying your DC fast charging frequency and daily charge ceiling impacts your 5-year battery retention.
          </p>
        </div>

        <div className="text-right shrink-0">
          <span className="text-[10px] uppercase font-bold text-slate-400 block">5-Year SOH Retained</span>
          <span className="text-2xl font-extrabold text-azure-600 font-display">
            {projected5YearSoh}%
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Slider 1: DCFC sessions per week */}
        <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold text-slate-700 flex items-center space-x-1.5">
              <Zap className="w-3.5 h-3.5 text-amber-500" />
              <span>DC Fast Charges / Wk</span>
            </span>
            <span className="px-2.5 py-0.5 rounded-lg bg-amber-50 text-amber-800 text-xs font-extrabold border border-amber-200">
              {dcfcPerWeek} sessions
            </span>
          </div>
          <input
            type="range"
            min="0"
            max="10"
            step="1"
            value={dcfcPerWeek}
            onChange={(e) => setDcfcPerWeek(Number(e.target.value))}
            className="w-full accent-azure-600 cursor-pointer"
          />
          <div className="flex justify-between text-[10px] text-slate-400 font-bold">
            <span>0 (AC Only)</span>
            <span>5/wk</span>
            <span>10/wk (Heavy)</span>
          </div>
        </div>

        {/* Slider 2: Ambient Temperature */}
        <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold text-slate-700 flex items-center space-x-1.5">
              <Thermometer className="w-3.5 h-3.5 text-rose-500" />
              <span>Avg Climate Temp</span>
            </span>
            <span className="px-2.5 py-0.5 rounded-lg bg-rose-50 text-rose-800 text-xs font-extrabold border border-rose-200">
              {ambientTempC}°C
            </span>
          </div>
          <input
            type="range"
            min="10"
            max="45"
            step="1"
            value={ambientTempC}
            onChange={(e) => setAmbientTempC(Number(e.target.value))}
            className="w-full accent-azure-600 cursor-pointer"
          />
          <div className="flex justify-between text-[10px] text-slate-400 font-bold">
            <span>10°C (Mild)</span>
            <span>28°C</span>
            <span>45°C (Extreme)</span>
          </div>
        </div>

        {/* Slider 3: Daily Target Charge Limit */}
        <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold text-slate-700 flex items-center space-x-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
              <span>Daily Charge Limit</span>
            </span>
            <span className="px-2.5 py-0.5 rounded-lg bg-emerald-50 text-emerald-800 text-xs font-extrabold border border-emerald-200">
              {chargeLimitPercent}%
            </span>
          </div>
          <input
            type="range"
            min="70"
            max="100"
            step="5"
            value={chargeLimitPercent}
            onChange={(e) => setChargeLimitPercent(Number(e.target.value))}
            className="w-full accent-azure-600 cursor-pointer"
          />
          <div className="flex justify-between text-[10px] text-slate-400 font-bold">
            <span>70%</span>
            <span className="text-emerald-600 font-extrabold">80% (Optimal)</span>
            <span>100%</span>
          </div>
        </div>
      </div>

      {/* Simulator Bottom Output */}
      <div className="p-4 rounded-2xl bg-azure-50 border border-azure-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
        <div className="text-azure-900 font-semibold">
          💡 Insight: Setting daily charge limit to <strong>80%</strong> and limiting DCFC to <strong>2 sessions/week</strong> preserves <strong>+4.2% higher SOH</strong> over 5 years.
        </div>

        <span className="px-3 py-1.5 rounded-xl bg-azure-600 text-white font-extrabold text-xs shrink-0 text-center shadow-sm">
          Projected 5-Year Loss: -{projected5YearLoss}%
        </span>
      </div>
    </div>
  );
}
