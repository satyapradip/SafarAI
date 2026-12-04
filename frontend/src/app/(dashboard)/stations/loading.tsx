import React from 'react';
import { StationCardSkeleton } from '@/components/ui/skeletons/StationCardSkeleton';
import { MapSkeleton } from '@/components/map/MapSkeleton';
import { Skeleton } from '@/components/ui/skeleton';

export default function StationsLoading() {
  return (
    <div className="space-y-6 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Header Banner */}
      <div className="p-6 sm:p-8 rounded-3xl bg-surface border border-slate-200/90 shadow-soft-float space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <Skeleton variant="pill" className="w-24 h-6" />
              <Skeleton variant="pill" className="w-32 h-6" />
            </div>
            <Skeleton variant="text" className="w-80 sm:w-96 h-8 rounded-xl" label="Loading station locator..." />
            <Skeleton variant="text" className="w-full max-w-lg h-4" />
          </div>
          <Skeleton variant="default" className="w-36 h-11 rounded-2xl" />
        </div>

        {/* Filter Bar */}
        <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center gap-3">
          <Skeleton variant="default" className="w-full sm:w-72 h-11 rounded-2xl" />
          <Skeleton variant="pill" className="w-24 h-9" />
          <Skeleton variant="pill" className="w-28 h-9" />
          <Skeleton variant="pill" className="w-24 h-9" />
        </div>
      </div>

      {/* Split View: Cards List & Interactive Map */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Station Cards List */}
        <div className="lg:col-span-6 space-y-4">
          <div className="flex items-center justify-between text-xs font-bold text-slate-400 px-1">
            <Skeleton variant="text" className="w-48 h-4" />
            <Skeleton variant="text" className="w-24 h-4" />
          </div>

          <div className="space-y-4">
            <StationCardSkeleton count={3} />
          </div>
        </div>

        {/* Right Column: Sticky Map */}
        <div className="lg:col-span-6 lg:sticky lg:top-24 h-[600px] w-full">
          <MapSkeleton />
        </div>
      </div>
    </div>
  );
}
