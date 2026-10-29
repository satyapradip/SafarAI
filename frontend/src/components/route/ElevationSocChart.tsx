'use client';

import React from 'react';
import {
  ResponsiveContainer,
  ComposedChart,
  Area,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { RouteWaypoint } from '@safarai/types';
import { Mountain } from 'lucide-react';

interface ElevationSocChartProps {
  waypoints: RouteWaypoint[];
  safetyMarginPercent?: number;
}

export function ElevationSocChart({
  waypoints,
  safetyMarginPercent = 15,
}: ElevationSocChartProps) {
  if (!waypoints || waypoints.length === 0) {
    return (
      <div className="h-64 flex flex-col items-center justify-center bg-slate-900/40 rounded-xl border border-slate-800/80 text-slate-500 text-xs">
        <Mountain className="w-8 h-8 text-slate-600 mb-2" />
        <div>Calculate a journey to view elevation & battery discharge profiles</div>
      </div>
    );
  }

  const chartData = waypoints.map((wp) => ({
    distance: wp.distanceFromStartKm,
    elevation: wp.elevationMeters,
    soc: wp.estimatedSocPercent,
    speed: wp.speedKmh,
  }));

  // Elevation null = UNAVAILABLE: no elevation series is drawn and nothing is plotted as 0 m.
  const measured = chartData.map((d) => d.elevation).filter((e): e is number => e !== null);
  const elevationAvailable = measured.length === chartData.length;
  const minElev = elevationAvailable ? Math.min(...measured) : 0;
  const maxElev = elevationAvailable ? Math.max(...measured) : 0;
  const elevDomainMin = Math.max(0, Math.floor((minElev - 20) / 50) * 50);
  const elevDomainMax = Math.ceil((maxElev + 50) / 50) * 50;

  return (
    <div className="bg-slate-900/60 backdrop-blur-xl border border-slate-800 rounded-2xl p-5 shadow-xl space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2">
            <Mountain className="w-4 h-4 text-emerald-400" />
            Synchronized Elevation & Battery SOC Profile
          </h3>
          {elevationAvailable ? (
            <p className="text-[11px] text-slate-400 mt-0.5">
              Step-by-step kinetic drag, gradient ascent consumption, and downhill regeneration curve
            </p>
          ) : (
            <p className="text-[11px] text-amber-300 mt-0.5" data-testid="elevation-unavailable">
              Elevation data unavailable: terrain (climbs and regeneration) is not included in this SOC estimate.
            </p>
          )}
        </div>
        <div className="flex items-center gap-4 text-xs">
          {elevationAvailable && (
            <div className="flex items-center gap-1.5 text-emerald-400 font-medium">
              <span className="w-3 h-2 bg-emerald-500/40 border border-emerald-400 rounded-sm"></span>
              Elevation (m)
            </div>
          )}
          <div className="flex items-center gap-1.5 text-cyan-400 font-medium">
            <span className="w-3 h-0.5 bg-cyan-400"></span>
            Battery SOC (%)
          </div>
        </div>
      </div>

      <div className="h-64 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={chartData} margin={{ top: 10, right: 10, left: -15, bottom: 0 }}>
            <defs>
              <linearGradient id="elevationGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#10b981" stopOpacity={0.4} />
                <stop offset="95%" stopColor="#10b981" stopOpacity={0.0} />
              </linearGradient>
              <linearGradient id="socGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#06b6d4" stopOpacity={0.2} />
                <stop offset="95%" stopColor="#06b6d4" stopOpacity={0.0} />
              </linearGradient>
            </defs>

            <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />

            <XAxis
              dataKey="distance"
              stroke="#64748b"
              fontSize={11}
              tickFormatter={(v) => `${v} km`}
            />

            {/* Left Y Axis: Elevation (hidden when elevation is unavailable) */}
            <YAxis
              yAxisId="left"
              domain={[elevDomainMin, elevDomainMax]}
              stroke="#10b981"
              fontSize={11}
              tickFormatter={(v) => `${v}m`}
              hide={!elevationAvailable}
            />

            {/* Right Y Axis: SOC */}
            <YAxis
              yAxisId="right"
              orientation="right"
              domain={[0, 100]}
              stroke="#06b6d4"
              fontSize={11}
              tickFormatter={(v) => `${v}%`}
            />

            <Tooltip
              content={({ active, payload }) => {
                if (active && payload && payload.length) {
                  const data = payload[0].payload;
                  return (
                    <div className="bg-slate-950/90 backdrop-blur-md border border-slate-700 p-3 rounded-xl shadow-2xl text-xs space-y-1.5">
                      <div className="font-bold text-slate-200 border-b border-slate-800 pb-1">
                        Distance: {data.distance} km
                      </div>
                      <div className="flex items-center justify-between gap-4 text-emerald-400">
                        <span>Terrain Elevation:</span>
                        <strong className="font-semibold">
                          {data.elevation === null ? 'Unavailable' : `${data.elevation} meters`}
                        </strong>
                      </div>
                      <div className="flex items-center justify-between gap-4 text-cyan-400">
                        <span>Projected SOC:</span>
                        <strong className="font-semibold">{data.soc}%</strong>
                      </div>
                      <div className="flex items-center justify-between gap-4 text-slate-400">
                        <span>Step Avg Speed:</span>
                        <span className="font-medium">{data.speed} km/h</span>
                      </div>
                    </div>
                  );
                }
                return null;
              }}
            />

            {elevationAvailable && (
              <Area
                yAxisId="left"
                type="monotone"
                dataKey="elevation"
                stroke="#10b981"
                strokeWidth={2}
                fillOpacity={1}
                fill="url(#elevationGrad)"
              />
            )}

            <Line
              yAxisId="right"
              type="monotone"
              dataKey="soc"
              stroke="#06b6d4"
              strokeWidth={3}
              dot={false}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>

      <div className="flex items-center justify-between text-[11px] text-slate-400 px-2 pt-1 border-t border-slate-800/80">
        <div>
          Baseline Range Safety Margin:{' '}
          <span className="font-semibold text-amber-400">{safetyMarginPercent}% Reserve Buffer</span>
        </div>
        <div className="text-slate-500">
          Peak Elevation: <span className="text-slate-300 font-semibold">{maxElev}m</span> • Min: <span className="text-slate-300 font-semibold">{minElev}m</span>
        </div>
      </div>
    </div>
  );
}
