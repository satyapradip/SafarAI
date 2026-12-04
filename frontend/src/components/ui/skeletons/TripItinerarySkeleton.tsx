import React from 'react';
import { Skeleton } from '../skeleton';

export function TripItinerarySkeleton() {
  return (
    <div className="space-y-8 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Header Banner */}
      <div className="p-6 sm:p-8 rounded-3xl bg-surface border border-slate-200/90 shadow-soft-float space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          {/* Fluid width: beside the tablet rail a fixed 480px title plus the action placeholders overflowed. */}
          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex items-center gap-2">
              <Skeleton variant="pill" className="w-24 h-6" />
              <Skeleton variant="pill" className="w-28 h-6" />
            </div>
            <Skeleton variant="text" className="w-full max-w-[480px] h-9 rounded-xl" label="Synthesizing AI Itinerary..." />
            <Skeleton variant="text" className="w-full max-w-lg h-4" />
          </div>

          <div className="flex shrink-0 items-center gap-3">
            <Skeleton variant="default" className="w-32 h-11 rounded-2xl" />
            <Skeleton variant="default" className="w-40 h-11 rounded-2xl" />
          </div>
        </div>

        {/* 4 Summary Stats */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4 border-t border-slate-100">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="p-3.5 rounded-2xl bg-slate-50 space-y-1.5">
              <Skeleton variant="text" className="w-20 h-3" />
              <Skeleton variant="text" className="w-28 h-6 rounded-md" />
            </div>
          ))}
        </div>
      </div>

      {/* Day Tabs */}
      <div className="flex items-center gap-2.5 overflow-x-hidden">
        <Skeleton variant="pill" className="w-32 h-10" />
        <Skeleton variant="pill" className="w-32 h-10" />
        <Skeleton variant="pill" className="w-32 h-10" />
      </div>

      {/* Timeline Milestones Stack */}
      <div className="space-y-4">
        {[1, 2, 3].map((step) => (
          <div
            key={step}
            className="p-6 rounded-3xl bg-surface border border-slate-200/90 shadow-soft-float flex flex-col md:flex-row md:items-center justify-between gap-6"
          >
            <div className="flex items-start space-x-4">
              <Skeleton variant="circle" className="w-12 h-12" />
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <Skeleton variant="pill" className="w-20 h-5" />
                  <Skeleton variant="text" className="w-16 h-3" />
                </div>
                <Skeleton variant="text" className="w-64 h-6 rounded-md" />
                <Skeleton variant="text" className="w-48 h-3.5" />
              </div>
            </div>

            <div className="flex items-center gap-3 self-end md:self-center">
              <Skeleton variant="pill" className="w-28 h-8" />
              <Skeleton variant="default" className="w-28 h-9 rounded-xl" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default TripItinerarySkeleton;
