import React from 'react';
import { Skeleton } from '../skeleton';

export function RoutePlannerSkeleton() {
  return (
    <div className="space-y-6 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Header Banner */}
      <div className="p-6 sm:p-8 rounded-3xl bg-surface border border-slate-200/90 shadow-soft-float space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <Skeleton variant="pill" className="w-32 h-6" />
              <Skeleton variant="pill" className="w-24 h-6" />
            </div>
            <Skeleton variant="text" className="w-72 sm:w-96 h-8 rounded-xl" label="Loading route planner..." />
            <Skeleton variant="text" className="w-full max-w-xl h-4" />
          </div>
          <Skeleton variant="default" className="w-40 h-10 rounded-2xl" />
        </div>

        {/* Preset Corridors Scrollbar */}
        <div className="pt-4 border-t border-slate-100 flex items-center gap-2.5 overflow-x-hidden">
          <Skeleton variant="pill" className="w-24 h-9 shrink-0" />
          <Skeleton variant="pill" className="w-36 h-9 shrink-0" />
          <Skeleton variant="pill" className="w-40 h-9 shrink-0" />
          <Skeleton variant="pill" className="w-36 h-9 shrink-0" />
          <Skeleton variant="pill" className="w-32 h-9 shrink-0" />
        </div>
      </div>

      {/* Main Grid: Parameters on Left, Map & Topography on Right */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Route Setup & Vehicle Telemetry */}
        <div className="lg:col-span-5 space-y-6">
          {/* Origin & Destination Inputs Card */}
          <div className="p-6 rounded-3xl bg-surface border border-slate-200/90 shadow-soft-float space-y-4">
            <Skeleton variant="text" className="w-36 h-5 rounded-md" />
            <div className="space-y-3">
              <Skeleton variant="default" className="w-full h-12 rounded-2xl" />
              <div className="flex justify-center">
                <Skeleton variant="circle" className="w-8 h-8" />
              </div>
              <Skeleton variant="default" className="w-full h-12 rounded-2xl" />
            </div>
          </div>

          {/* EV Model & Environmental Load Parameters */}
          <div className="p-6 rounded-3xl bg-surface border border-slate-200/90 shadow-soft-float space-y-5">
            <div className="flex items-center justify-between">
              <Skeleton variant="text" className="w-44 h-5" />
              <Skeleton variant="pill" className="w-20 h-5" />
            </div>

            {/* Vehicle Select */}
            <Skeleton variant="default" className="w-full h-12 rounded-2xl" />

            {/* Parameter Sliders */}
            <div className="space-y-4 pt-2">
              {[1, 2, 3].map((i) => (
                <div key={i} className="space-y-1.5">
                  <div className="flex justify-between">
                    <Skeleton variant="text" className="w-28 h-3.5" />
                    <Skeleton variant="text" className="w-12 h-3.5" />
                  </div>
                  <Skeleton variant="default" className="w-full h-3 rounded-full" />
                </div>
              ))}
            </div>

            <Skeleton variant="default" className="w-full h-12 rounded-2xl mt-4" label="Calculate button..." />
          </div>
        </div>

        {/* Right Column: Elevation Profile & Recommended Routes */}
        <div className="lg:col-span-7 space-y-6">
          {/* Topographic Elevation Profile Card */}
          <div className="p-6 rounded-3xl bg-surface border border-slate-200/90 shadow-soft-float space-y-4">
            <div className="flex items-center justify-between">
              <div className="space-y-1">
                <Skeleton variant="text" className="w-56 h-5 rounded-md" />
                <Skeleton variant="text" className="w-40 h-3" />
              </div>
              <Skeleton variant="pill" className="w-28 h-6" />
            </div>

            {/* Chart Graphic Skeleton */}
            <div className="h-56 w-full rounded-2xl bg-slate-50 border border-slate-100 flex items-end p-4 gap-2">
              {[40, 65, 85, 95, 75, 55, 45, 60, 80, 70, 50, 60, 75, 90, 65, 45].map((h, i) => (
                <Skeleton
                  key={i}
                  variant="default"
                  style={{ height: `${h}%` }}
                  className="flex-1 rounded-t-lg"
                />
              ))}
            </div>
          </div>

          {/* Route Options Cards */}
          <div className="space-y-4">
            {[1, 2].map((i) => (
              <div
                key={i}
                className="p-6 rounded-3xl bg-surface border border-slate-200/90 shadow-soft-float space-y-4"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Skeleton variant="pill" className="w-28 h-6" />
                    <Skeleton variant="text" className="w-20 h-4" />
                  </div>
                  <Skeleton variant="text" className="w-24 h-6" />
                </div>

                <div className="grid grid-cols-3 gap-3 pt-2 border-t border-slate-100">
                  <div className="p-3 rounded-2xl bg-slate-50 space-y-1">
                    <Skeleton variant="text" className="w-16 h-3" />
                    <Skeleton variant="text" className="w-20 h-5" />
                  </div>
                  <div className="p-3 rounded-2xl bg-slate-50 space-y-1">
                    <Skeleton variant="text" className="w-16 h-3" />
                    <Skeleton variant="text" className="w-20 h-5" />
                  </div>
                  <div className="p-3 rounded-2xl bg-slate-50 space-y-1">
                    <Skeleton variant="text" className="w-16 h-3" />
                    <Skeleton variant="text" className="w-20 h-5" />
                  </div>
                </div>

                <div className="flex justify-end gap-3 pt-2">
                  <Skeleton variant="default" className="w-36 h-10 rounded-xl" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export default RoutePlannerSkeleton;
