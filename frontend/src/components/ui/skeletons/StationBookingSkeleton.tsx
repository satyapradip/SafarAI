import React from 'react';
import { Skeleton } from '../skeleton';

export function StationBookingSkeleton() {
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Back Navigation */}
      <div className="flex items-center space-x-2">
        <Skeleton variant="circle" className="w-4 h-4" />
        <Skeleton variant="text" className="w-32 h-4" label="Loading navigation..." />
      </div>

      {/* Main Reservation Card */}
      <div className="rounded-3xl bg-surface p-6 sm:p-10 border border-slate-100 shadow-[0_15px_35px_-5px_rgba(0,50,120,0.08)] space-y-8">
        {/* Header: Title & Verified Badge */}
        <div className="pb-6 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-2">
            <Skeleton variant="pill" className="w-24 h-6" />
            <Skeleton variant="text" className="w-72 h-8 rounded-xl" label="Loading booking title..." />
            <Skeleton variant="text" className="w-48 h-4" />
          </div>
          <Skeleton variant="pill" className="w-36 h-8" />
        </div>

        {/* Form Sections */}
        <div className="space-y-6">
          {/* Vehicle Selector */}
          <div className="space-y-2">
            <Skeleton variant="text" className="w-32 h-4" />
            <Skeleton variant="default" className="w-full h-12 rounded-2xl" />
          </div>

          {/* Connector Standard Choice */}
          <div className="space-y-2">
            <Skeleton variant="text" className="w-40 h-4" />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Skeleton variant="default" className="h-20 rounded-2xl" />
              <Skeleton variant="default" className="h-20 rounded-2xl" />
            </div>
          </div>

          {/* Arrival & Duration Sliders */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-2">
            <div className="space-y-2">
              <Skeleton variant="text" className="w-36 h-4" />
              <Skeleton variant="default" className="w-full h-12 rounded-2xl" />
            </div>
            <div className="space-y-2">
              <Skeleton variant="text" className="w-36 h-4" />
              <Skeleton variant="default" className="w-full h-12 rounded-2xl" />
            </div>
          </div>

          {/* Pricing & Estimation Breakdown Banner */}
          <div className="p-6 rounded-2xl bg-slate-50 border border-slate-100 space-y-3">
            <div className="flex justify-between items-center">
              <Skeleton variant="text" className="w-32 h-4" />
              <Skeleton variant="text" className="w-20 h-4" />
            </div>
            <div className="flex justify-between items-center">
              <Skeleton variant="text" className="w-40 h-4" />
              <Skeleton variant="text" className="w-24 h-5" />
            </div>
            <div className="pt-2 border-t border-slate-200/80 flex justify-between items-center">
              <Skeleton variant="text" className="w-28 h-5" />
              <Skeleton variant="text" className="w-28 h-6" />
            </div>
          </div>

          {/* Submit Action Button */}
          <Skeleton variant="default" className="w-full h-14 rounded-2xl" label="Loading reservation action..." />
        </div>
      </div>
    </div>
  );
}

export default StationBookingSkeleton;
