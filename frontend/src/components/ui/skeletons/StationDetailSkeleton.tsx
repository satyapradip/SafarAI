import React from 'react';
import { Skeleton } from '../skeleton';

export function StationDetailSkeleton() {
  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Top Back Navigation & Verification Badge */}
      <div className="flex items-center justify-between">
        <div className="flex items-center space-x-2">
          <Skeleton variant="circle" className="w-4 h-4" />
          <Skeleton variant="text" className="w-28 h-4" label="Loading navigation..." />
        </div>
        <Skeleton variant="pill" className="w-52 h-7" label="Loading telemetry status..." />
      </div>

      {/* Main Station Header Card */}
      <div className="rounded-3xl bg-surface p-6 sm:p-8 shadow-[0_15px_35px_-5px_rgba(0,50,120,0.08)] border border-slate-100 space-y-6">
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-6 pb-6 border-b border-slate-100">
          <div className="space-y-3 flex-1">
            <div className="flex items-center space-x-2">
              <Skeleton variant="pill" className="w-24 h-6" />
              <Skeleton variant="pill" className="w-16 h-6" />
            </div>

            <Skeleton variant="text" className="w-3/4 sm:w-1/2 h-8 rounded-xl" label="Loading station name..." />

            <div className="flex items-center space-x-2">
              <Skeleton variant="circle" className="w-4 h-4" />
              <Skeleton variant="text" className="w-2/3 h-4" label="Loading address..." />
            </div>
          </div>

          {/* Primary Lock Slot CTA & Tariff */}
          <div className="shrink-0 flex flex-col sm:items-end space-y-3">
            <Skeleton variant="text" className="w-28 h-7 rounded-lg" label="Loading pricing..." />
            <Skeleton variant="default" className="w-44 h-12 rounded-2xl" label="Loading book button..." />
          </div>
        </div>

        {/* Live Slot Occupancy & Power Metrics */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100 space-y-2">
            <Skeleton variant="text" className="w-24 h-3" />
            <Skeleton variant="text" className="w-36 h-6 rounded-md" />
            <Skeleton variant="text" className="w-full h-2 rounded-full mt-2" />
          </div>
          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100 space-y-2">
            <Skeleton variant="text" className="w-24 h-3" />
            <Skeleton variant="text" className="w-28 h-6 rounded-md" />
            <Skeleton variant="text" className="w-32 h-3" />
          </div>
          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100 space-y-2">
            <Skeleton variant="text" className="w-24 h-3" />
            <Skeleton variant="text" className="w-28 h-6 rounded-md" />
            <Skeleton variant="text" className="w-36 h-3" />
          </div>
        </div>
      </div>

      {/* Charging Connectors Available Grid */}
      <div className="rounded-3xl bg-surface p-6 sm:p-8 border border-slate-100 shadow-sm space-y-4">
        <Skeleton variant="text" className="w-48 h-6 rounded-lg" label="Loading connectors..." />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 pt-2">
          {[1, 2, 3].map((i) => (
            <div key={i} className="p-4 rounded-2xl border border-slate-100 bg-slate-50/60 space-y-3">
              <div className="flex items-center justify-between">
                <Skeleton variant="pill" className="w-20 h-5" />
                <Skeleton variant="pill" className="w-16 h-5" />
              </div>
              <Skeleton variant="text" className="w-28 h-5" />
              <Skeleton variant="text" className="w-20 h-3" />
            </div>
          ))}
        </div>
      </div>

      {/* Station Amenities */}
      <div className="rounded-3xl bg-surface p-6 sm:p-8 border border-slate-100 shadow-sm space-y-4">
        <Skeleton variant="text" className="w-36 h-5 rounded-lg" label="Loading amenities..." />
        <div className="flex flex-wrap gap-2.5 pt-1">
          {[1, 2, 3, 4, 5].map((i) => (
            <Skeleton key={i} variant="pill" className="w-36 h-9" />
          ))}
        </div>
      </div>
    </div>
  );
}

export default StationDetailSkeleton;
