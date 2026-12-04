'use client';

import React from 'react';
import { BatteryCharging, ShieldCheck, Zap } from 'lucide-react';

interface SohCircularGaugeProps {
  sohPercent: number;
  usableKwh: number;
  nominalKwh: number;
  remainingKm: number;
}

export function SohCircularGauge({
  sohPercent,
  usableKwh,
  nominalKwh,
  remainingKm,
}: SohCircularGaugeProps) {
  // SVG Circular Gauge calculations
  const size = 260;
  const strokeWidth = 18;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  // Arc spans 240 degrees (from 150deg to 390deg)
  const arcLength = (240 / 360) * circumference;
  const strokeDashoffset = arcLength - (sohPercent / 100) * arcLength;

  const getHealthBadge = () => {
    // Bands of the estimated value only; no cell chemistry or stress cause is measured.
    if (sohPercent >= 95) {
      return {
        label: 'Estimated 95% or above',
        color: 'text-emerald-700 bg-emerald-50 border-emerald-200',
        desc: 'Model estimate from recorded battery logs',
      };
    }
    if (sohPercent >= 88) {
      return {
        label: 'Estimated 88–95%',
        color: 'text-azure-700 bg-azure-50 border-azure-200',
        desc: 'Model estimate from recorded battery logs',
      };
    }
    if (sohPercent >= 80) {
      return {
        label: 'Estimated 80–88%',
        color: 'text-amber-700 bg-amber-50 border-amber-200',
        desc: 'Model estimate from recorded battery logs',
      };
    }
    return {
      label: 'Estimated below 80%',
      color: 'text-rose-700 bg-rose-50 border-rose-200',
      desc: 'Model estimate from recorded battery logs',
    };
  };

  const health = getHealthBadge();

  return (
    <div className="rounded-3xl bg-surface p-6 sm:p-8 shadow-[0_15px_35px_-5px_rgba(0,50,120,0.08)] border border-slate-100 flex flex-col items-center justify-between text-center relative overflow-hidden">
      {/* Background Soft Radial Glow */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-64 h-64 bg-azure-400/10 rounded-full blur-3xl pointer-events-none -z-10" />

      {/* Header Pill */}
      <div className="w-full flex items-center justify-between pb-3 border-b border-slate-100">
        <div className="flex items-center space-x-2">
          <BatteryCharging className="w-4 h-4 text-azure-600" />
          <span className="text-xs font-extrabold text-slate-900 uppercase tracking-wider">
            Battery State of Health (SOH)
          </span>
        </div>
        <span className="text-[11px] font-bold text-slate-400">Model Estimate</span>
      </div>

      {/* 3D Circular SVG Gauge */}
      <div className="relative my-6 flex items-center justify-center">
        <svg width={size} height={size} className="transform -rotate-210">
          <defs>
            <linearGradient id="sohGradient" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#0ea5e9" />
              <stop offset="60%" stopColor="#0066cc" />
              <stop offset="100%" stopColor="#10b981" />
            </linearGradient>
          </defs>

          {/* Track Arc Background */}
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="#f1f5f9"
            strokeWidth={strokeWidth}
            strokeDasharray={`${arcLength} ${circumference}`}
            strokeLinecap="round"
          />

          {/* Glowing Filled SOH Arc */}
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="url(#sohGradient)"
            strokeWidth={strokeWidth}
            strokeDasharray={`${arcLength} ${circumference}`}
            strokeDashoffset={strokeDashoffset}
            strokeLinecap="round"
            className="transition-all duration-1000 ease-out"
            style={{
              filter: 'drop-shadow(0 4px 10px rgba(0, 102, 204, 0.35))',
            }}
          />
        </svg>

        {/* Center Percentage Display */}
        <div className="absolute flex flex-col items-center justify-center space-y-1">
          <div className="text-4xl sm:text-5xl font-extrabold text-slate-900 font-display tracking-tight leading-none">
            {sohPercent.toFixed(1)}%
          </div>
          <span className="text-xs font-extrabold text-slate-400 uppercase tracking-wider">
            Current SOH
          </span>
          <div className="text-[11px] font-bold text-emerald-600 flex items-center space-x-1 pt-1">
            <Zap className="w-3 h-3 text-emerald-500" />
            <span>{usableKwh} / {nominalKwh} kWh Usable</span>
          </div>
        </div>
      </div>

      {/* Health Status Tier Pill & Remaining Distance */}
      <div className="w-full space-y-3 pt-2">
        <div
          className={`inline-flex items-center space-x-2 px-4 py-2 rounded-2xl text-xs font-extrabold border ${health.color}`}
        >
          <ShieldCheck className="w-4 h-4 shrink-0" />
          <span>{health.label}</span>
        </div>

        <p className="text-xs text-slate-500 font-medium leading-snug">{health.desc}</p>

        {/* Remaining Useful Lifetime Pill */}
        <div className="p-3 rounded-2xl bg-slate-50 border border-slate-100 flex items-center justify-between text-xs">
          <span className="font-bold text-slate-500">Model-estimated remaining life:</span>
          <span className="font-extrabold text-slate-900 font-display">
            ~{remainingKm.toLocaleString()} km remaining
          </span>
        </div>
      </div>
    </div>
  );
}
