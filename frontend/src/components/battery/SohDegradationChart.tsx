'use client';

import React from 'react';
import {
  ResponsiveContainer,
  ComposedChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ReferenceLine,
} from 'recharts';
import { TrendingDown } from 'lucide-react';
import { BatteryHealthLogDto } from '@safarai/types';

interface SohDegradationChartProps {
  currentSoh: number;
  logs: BatteryHealthLogDto[];
}

export function SohDegradationChart({ currentSoh, logs }: SohDegradationChartProps) {
  // Recorded logs plus the current model estimate only. No forward projection is drawn: there is no
  // validated degradation model behind one, so a future curve would be invented.
  const chartData = [
    ...(logs ?? []).map((log) => ({
      timeline: new Date(log.recordedAt).toLocaleDateString([], { month: 'short', year: 'numeric' }),
      actualSoh: log.sohPercent,
      warrantyThreshold: 70,
    })),
    { timeline: 'Current estimate', actualSoh: currentSoh, warrantyThreshold: 70 },
  ];

  return (
    <div className="rounded-3xl bg-surface p-6 sm:p-8 shadow-[0_15px_35px_-5px_rgba(0,50,120,0.08)] border border-slate-100 space-y-6">
      {/* Chart Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
        <div>
          <div className="flex items-center space-x-2">
            <TrendingDown className="w-4 h-4 text-azure-600" />
            <h3 className="text-base font-extrabold text-slate-900">
              Recorded SOH History
            </h3>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            State of health from recorded battery logs and the current model estimate, with a 70% reference line.
          </p>
        </div>
      </div>

      {/* Recharts Degradation Graph */}
      <div className="h-72 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={chartData} margin={{ top: 10, right: 20, left: -20, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
            <XAxis
              dataKey="timeline"
              stroke="#94a3b8"
              fontSize={11}
              fontWeight={600}
              tickLine={false}
            />
            <YAxis
              domain={[60, 100]}
              stroke="#94a3b8"
              fontSize={11}
              fontWeight={600}
              tickLine={false}
              tickFormatter={(v) => `${v}%`}
            />
            <Tooltip
              contentStyle={{
                backgroundColor: '#ffffff',
                borderRadius: '16px',
                border: '1px solid #e2e8f0',
                boxShadow: '0 10px 25px rgba(0,0,0,0.1)',
                fontSize: '12px',
                fontWeight: 'bold',
              }}
              formatter={(value: number | string, name: string) => {
                if (name === 'actualSoh') return [`${value}%`, 'Recorded SOH'];
                if (name === 'warrantyThreshold') return [`${value}%`, '70% reference'];
                return [value, name];
              }}
            />
            <Legend
              wrapperStyle={{ fontSize: '11px', fontWeight: 700, paddingTop: '10px' }}
              formatter={(value) => {
                if (value === 'actualSoh') return 'Recorded SOH';
                if (value === 'warrantyThreshold') return '70% reference';
                return value;
              }}
            />

            {/* 70% reference line */}
            <ReferenceLine
              y={70}
              stroke="#ef4444"
              strokeDasharray="4 4"
              strokeWidth={1.5}
              label={{
                value: '70% reference',
                position: 'insideBottomRight',
                fill: '#ef4444',
                fontSize: 10,
                fontWeight: 700,
              }}
            />

            {/* Actual Recorded SOH */}
            <Line
              type="monotone"
              dataKey="actualSoh"
              stroke="#0ea5e9"
              strokeWidth={3}
              dot={{ r: 5, fill: '#0066cc', stroke: '#ffffff', strokeWidth: 2 }}
              activeDot={{ r: 7 }}
              connectNulls={false}
            />

          </ComposedChart>
        </ResponsiveContainer>
      </div>

    </div>
  );
}
