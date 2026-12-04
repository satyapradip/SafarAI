import React from 'react';
import { Skeleton } from '../skeleton';

export interface StationCardSkeletonProps {
  count?: number;
}

export function StationCardSkeleton({ count = 1 }: StationCardSkeletonProps) {
  const cards = Array.from({ length: count });

  return (
    <>
      {cards.map((_, idx) => (
        <div
          key={idx}
          className="rounded-3xl bg-surface p-5 sm:p-6 border border-slate-200/80 shadow-soft-float flex flex-col justify-between space-y-4"
        >
          <div>
            {/* Top Header: Network Pill + Distance + Bay Availability Badge */}
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div className="flex items-center space-x-2">
                <Skeleton variant="pill" className="w-20 h-6" label="Loading network tag..." />
                <Skeleton variant="text" className="w-16 h-3" label="Loading distance..." />
              </div>
              <Skeleton variant="pill" className="w-28 h-6" label="Loading bay availability..." />
            </div>

            {/* Station Title & Address */}
            <div className="mt-4 space-y-2">
              <Skeleton variant="text" className="w-3/4 h-5 rounded-lg" label="Loading station name..." />
              <div className="flex items-center space-x-2 pt-1">
                <Skeleton variant="circle" className="w-3.5 h-3.5" />
                <Skeleton variant="text" className="w-5/6 h-3.5" label="Loading address..." />
              </div>
            </div>

            {/* Plug Connectors & Power Output Badges */}
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <Skeleton variant="pill" className="w-24 h-7" label="Loading connector standard..." />
              <Skeleton variant="pill" className="w-24 h-7" label="Loading power rating..." />
            </div>
          </div>

          {/* Footer: Tariff Rate & Book Button */}
          <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
            <div className="space-y-1">
              <Skeleton variant="text" className="w-12 h-2.5" />
              <Skeleton variant="text" className="w-20 h-4" label="Loading tariff..." />
            </div>
            <Skeleton variant="default" className="w-28 h-9 rounded-xl" label="Loading booking action..." />
          </div>
        </div>
      ))}
    </>
  );
}

export default StationCardSkeleton;
