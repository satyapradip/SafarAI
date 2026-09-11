'use client';

import React from 'react';
import { Zap, Gauge, Flame, AlertTriangle } from 'lucide-react';

interface TelemetryGaugeProps {
  speedKmh: number;
  speedLimitKmh?: number;
  socPercent: number;
  powerDrawKw: number;
  isRegenActive: boolean;
  estimatedRangeKm: number;
  vehicleMode?: 'EV' | 'PETROL';
  highContrastMode?: boolean;
}

export function TelemetryGauge({
  speedKmh,
  speedLimitKmh = 100,
  socPercent,
  powerDrawKw,
  isRegenActive,
  estimatedRangeKm,
  vehicleMode = 'EV',
  highContrastMode = true,
}: TelemetryGaugeProps) {
  const isOverspeed = speedLimitKmh ? speedKmh > speedLimitKmh : false;
  const isLowBattery = vehicleMode === 'EV' && socPercent < 15;

  // Speed arc calculation (0 to 160 km/h maps to 240 degrees)
  const maxSpeed = 160;
  const clampedSpeed = Math.min(Math.max(speedKmh, 0), maxSpeed);
  const speedPercentage = clampedSpeed / maxSpeed;
  const radius = 70;
  const circumference = 2 * Math.PI * radius;
  // 240-degree arc: dasharray covers 240 deg (approx 0.666 of circle)
  const arcLength = circumference * (240 / 360);
  const speedStrokeOffset = arcLength * (1 - speedPercentage);

  // SOC arc calculation (0 to 100%)
  const clampedSoc = Math.min(Math.max(socPercent, 0), 100);
  const socPercentage = clampedSoc / 100;
  const socStrokeOffset = arcLength * (1 - socPercentage);

  // Colors for SOC
  const getSocColor = () => {
    if (vehicleMode === 'PETROL') return '#f59e0b';
    if (socPercent < 15) return '#ef4444';
    if (socPercent < 30) return '#f59e0b';
    return '#10b981';
  };

  const getSocBgGlow = () => {
    if (vehicleMode === 'PETROL') return 'rgba(245, 158, 11, 0.2)';
    if (socPercent < 15) return 'rgba(239, 68, 68, 0.35)';
    if (socPercent < 30) return 'rgba(245, 158, 11, 0.2)';
    return 'rgba(16, 185, 129, 0.2)';
  };

  const hudBg = highContrastMode
    ? 'bg-black/90 border-emerald-500/20 shadow-[0_0_30px_rgba(0,0,0,0.8)]'
    : 'bg-slate-900/80 border-slate-700/50 backdrop-blur-xl';

  return (
    <div
      className={`relative rounded-3xl border p-4 sm:p-6 transition-all duration-300 ${hudBg}`}
      data-testid="telemetry-gauge"
    >
      {/* Low Battery Warning Banner */}
      {isLowBattery && (
        <div className="mb-4 flex items-center justify-between rounded-xl bg-red-950/80 border border-red-500/50 px-4 py-2 text-red-300 animate-pulse">
          <div className="flex items-center gap-2 text-xs sm:text-sm font-semibold">
            <AlertTriangle className="h-4 w-4 text-red-400" />
            <span>CRITICAL BATTERY: {Math.round(socPercent)}% SOC</span>
          </div>
          <span className="text-xs font-mono font-bold text-red-200">
            {estimatedRangeKm} km left
          </span>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 items-center">
        {/* ================= SPEEDOMETER GAUGE ================= */}
        <div className="flex flex-col items-center justify-center relative">
          <div className="relative w-44 h-44 sm:w-52 sm:h-52 flex items-center justify-center">
            <svg className="w-full h-full -rotate-[210deg] transform" viewBox="0 0 180 180">
              {/* Background track */}
              <circle
                cx="90"
                cy="90"
                r={radius}
                fill="none"
                stroke={highContrastMode ? '#1e293b' : '#334155'}
                strokeWidth="12"
                strokeDasharray={`${arcLength} ${circumference}`}
                strokeLinecap="round"
              />
              {/* Speed progress arc */}
              <circle
                cx="90"
                cy="90"
                r={radius}
                fill="none"
                stroke={isOverspeed ? '#ef4444' : '#06b6d4'}
                strokeWidth="12"
                strokeDasharray={`${arcLength} ${circumference}`}
                strokeDashoffset={speedStrokeOffset}
                strokeLinecap="round"
                className="transition-all duration-300 ease-out"
                style={{
                  filter: isOverspeed
                    ? 'drop-shadow(0 0 8px rgba(239, 68, 68, 0.8))'
                    : 'drop-shadow(0 0 8px rgba(6, 182, 212, 0.7))',
                }}
              />
            </svg>

            {/* Center Digital Speed Readout */}
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
              <span
                className={`text-5xl sm:text-6xl font-black tracking-tighter font-mono ${
                  isOverspeed ? 'text-red-400' : 'text-cyan-300'
                }`}
                style={{ textShadow: isOverspeed ? '0 0 20px rgba(239, 68, 68, 0.6)' : '0 0 20px rgba(6, 182, 212, 0.6)' }}
              >
                {Math.round(clampedSpeed)}
              </span>
              <span className="text-xs uppercase tracking-widest text-slate-400 font-semibold mt-0.5">
                km / h
              </span>

              {/* Speed Limit Sign */}
              {speedLimitKmh && (
                <div
                  className={`mt-2 flex items-center justify-center h-6 w-10 rounded border-2 font-bold text-xs ${
                    isOverspeed
                      ? 'border-red-500 bg-red-950/60 text-red-200 animate-bounce'
                      : 'border-slate-400 bg-black/40 text-slate-300'
                  }`}
                  title="Speed Limit"
                >
                  {speedLimitKmh}
                </div>
              )}
            </div>
          </div>

          <div className="mt-1 flex items-center gap-1.5 text-xs text-slate-400 font-mono">
            <Gauge className="h-3.5 w-3.5 text-cyan-400" />
            <span>CRUISING SPEED</span>
          </div>
        </div>

        {/* ================= BATTERY SOC / FUEL GAUGE ================= */}
        <div className="flex flex-col items-center justify-center relative">
          <div className="relative w-44 h-44 sm:w-52 sm:h-52 flex items-center justify-center">
            <svg className="w-full h-full -rotate-[210deg] transform" viewBox="0 0 180 180">
              {/* Background track */}
              <circle
                cx="90"
                cy="90"
                r={radius}
                fill="none"
                stroke={highContrastMode ? '#1e293b' : '#334155'}
                strokeWidth="12"
                strokeDasharray={`${arcLength} ${circumference}`}
                strokeLinecap="round"
              />
              {/* SOC progress arc */}
              <circle
                cx="90"
                cy="90"
                r={radius}
                fill="none"
                stroke={getSocColor()}
                strokeWidth="12"
                strokeDasharray={`${arcLength} ${circumference}`}
                strokeDashoffset={socStrokeOffset}
                strokeLinecap="round"
                className="transition-all duration-300 ease-out"
                style={{
                  filter: `drop-shadow(0 0 8px ${getSocBgGlow()})`,
                }}
              />
            </svg>

            {/* Center Digital SOC Readout */}
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
              <div className="flex items-baseline gap-0.5">
                <span
                  className="text-5xl sm:text-6xl font-black tracking-tighter font-mono"
                  style={{
                    color: getSocColor(),
                    textShadow: `0 0 20px ${getSocBgGlow()}`,
                  }}
                >
                  {Math.round(clampedSoc)}
                </span>
                <span className="text-xl font-bold font-mono text-slate-400">%</span>
              </div>

              <span className="text-xs uppercase tracking-widest text-slate-400 font-semibold mt-0.5">
                {vehicleMode === 'EV' ? 'STATE OF CHARGE' : 'FUEL LEVEL'}
              </span>

              {/* Range badge */}
              <div className="mt-2 px-2.5 py-0.5 rounded-full bg-slate-800/80 border border-slate-700 text-xs font-mono font-semibold text-emerald-300">
                ~{Math.round(estimatedRangeKm)} km range
              </div>
            </div>
          </div>

          <div className="mt-1 flex items-center gap-1.5 text-xs text-slate-400 font-mono">
            {vehicleMode === 'EV' ? (
              <Zap className="h-3.5 w-3.5 text-emerald-400" />
            ) : (
              <Flame className="h-3.5 w-3.5 text-amber-400" />
            )}
            <span>{vehicleMode === 'EV' ? 'TRACTION BATTERY' : 'FUEL TANK'}</span>
          </div>
        </div>
      </div>

      {/* ================= POWER / REGEN FOOTER ================= */}
      {vehicleMode === 'EV' && (
        <div className="mt-4 pt-3 border-t border-slate-800 flex items-center justify-between text-xs sm:text-sm font-mono">
          <div className="flex items-center gap-2">
            <span className="text-slate-400">Power Draw:</span>
            <span
              className={`font-bold ${
                isRegenActive
                  ? 'text-emerald-400'
                  : powerDrawKw > 60
                  ? 'text-amber-400'
                  : 'text-slate-200'
              }`}
            >
              {isRegenActive ? `-${Math.abs(powerDrawKw).toFixed(1)} kW` : `${powerDrawKw.toFixed(1)} kW`}
            </span>
          </div>

          {isRegenActive && (
            <div className="flex items-center gap-1.5 px-2 py-0.5 rounded bg-emerald-950/80 border border-emerald-500/60 text-emerald-300 font-bold text-xs animate-pulse">
              <Zap className="h-3 w-3 text-emerald-400" />
              <span>REGENERATIVE BRAKING</span>
            </div>
          )}

          {!isRegenActive && (
            <div className="text-slate-500 text-xs">
              0.145 kWh/km avg
            </div>
          )}
        </div>
      )}
    </div>
  );
}
