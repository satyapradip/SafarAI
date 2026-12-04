import React from 'react';
import { Skeleton } from '../skeleton';

export function BatteryDashboardSkeleton() {
  return (
    <div className="space-y-8 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <Skeleton variant="pill" className="w-24 h-6" />
            <Skeleton variant="pill" className="w-32 h-6" />
          </div>
          <Skeleton variant="text" className="w-72 sm:w-96 h-8 rounded-xl" label="Loading battery dashboard..." />
          <Skeleton variant="text" className="w-full max-w-lg h-4" />
        </div>

        <div className="flex items-center space-x-3">
          <Skeleton variant="default" className="w-36 h-10 rounded-2xl" />
        </div>
      </div>

      {/* Top Row: Circular SOH Gauge + Degradation Forecast Curve */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left: Circular Gauge Card */}
        <div className="lg:col-span-4 p-6 sm:p-8 rounded-3xl bg-surface border border-slate-200/90 shadow-soft-float flex flex-col items-center justify-center space-y-6">
          <div className="flex items-center justify-between w-full">
            <Skeleton variant="text" className="w-32 h-4" />
            <Skeleton variant="circle" className="w-6 h-6" />
          </div>

          {/* Big Circular SOH Ring */}
          <div className="relative flex items-center justify-center">
            <Skeleton variant="circle" className="w-48 h-48" />
            <div className="absolute flex flex-col items-center space-y-1">
              <Skeleton variant="text" className="w-16 h-8 rounded-md" />
              <Skeleton variant="text" className="w-12 h-3" />
            </div>
          </div>

          <div className="w-full space-y-2 pt-2 border-t border-slate-100">
            <div className="flex justify-between">
              <Skeleton variant="text" className="w-24 h-3.5" />
              <Skeleton variant="text" className="w-16 h-3.5" />
            </div>
            <div className="flex justify-between">
              <Skeleton variant="text" className="w-28 h-3.5" />
              <Skeleton variant="text" className="w-20 h-3.5" />
            </div>
          </div>
        </div>

        {/* Right: Degradation Regression Chart */}
        <div className="lg:col-span-8 p-6 sm:p-8 rounded-3xl bg-surface border border-slate-200/90 shadow-soft-float space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
              <Skeleton variant="text" className="w-64 h-5 rounded-md" />
              <Skeleton variant="text" className="w-48 h-3" />
            </div>
            <Skeleton variant="pill" className="w-36 h-7" />
          </div>

          {/* Chart Mock Area */}
          <div className="h-64 w-full rounded-2xl bg-slate-50 border border-slate-100 flex items-end p-6 gap-3">
            {[98, 95, 93, 91, 89, 87, 85, 83, 81, 79, 78, 77].map((val, idx) => (
              <div key={idx} className="flex-1 flex flex-col items-center gap-2 h-full justify-end">
                <Skeleton
                  variant="default"
                  style={{ height: `${val}%` }}
                  className="w-full rounded-t-md"
                />
                <Skeleton variant="text" className="w-4 h-2.5" />
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* KPI Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
        {[1, 2, 3].map((i) => (
          <div
            key={i}
            className="p-6 rounded-3xl bg-surface border border-slate-200/90 shadow-soft-float space-y-3"
          >
            <div className="flex items-center justify-between">
              <Skeleton variant="text" className="w-28 h-4" />
              <Skeleton variant="circle" className="w-6 h-6" />
            </div>
            <Skeleton variant="text" className="w-24 h-8 rounded-lg" />
            <Skeleton variant="text" className="w-40 h-3.5" />
          </div>
        ))}
      </div>
    </div>
  );
}

export default BatteryDashboardSkeleton;
