import React from 'react';
import { Skeleton } from '@/components/ui/skeleton';

export default function DashboardLoading() {
  return (
    <div className="space-y-8 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Hero Welcome Header Skeleton */}
      <div className="p-6 sm:p-8 rounded-3xl bg-surface border border-slate-200/90 shadow-soft-float space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div className="space-y-2">
            <div className="flex items-center gap-3">
              <Skeleton variant="text" className="w-64 sm:w-80 h-9 rounded-xl" label="Loading dashboard..." />
              <Skeleton variant="pill" className="w-24 h-6" />
            </div>
            <Skeleton variant="text" className="w-full max-w-xl h-4" />
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Skeleton variant="default" className="w-36 h-10 rounded-2xl" />
            <Skeleton variant="default" className="w-36 h-10 rounded-2xl" />
            <Skeleton variant="default" className="w-44 h-10 rounded-2xl" />
          </div>
        </div>
      </div>

      {/* Quick Actions 4-Column Grid */}
      <div className="space-y-3">
        <Skeleton variant="text" className="w-48 h-5 rounded-md" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="p-5 rounded-3xl bg-surface border border-slate-200/90 shadow-soft-float space-y-3">
              <div className="flex justify-between items-center">
                <Skeleton variant="pill" className="w-24 h-5" />
                <Skeleton variant="circle" className="w-7 h-7" />
              </div>
              <Skeleton variant="text" className="w-36 h-6 rounded-md" />
              <Skeleton variant="text" className="w-full h-3" />
              <Skeleton variant="text" className="w-24 h-4 pt-2" />
            </div>
          ))}
        </div>
      </div>

      {/* Active Corridors 2-Card Grid */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <Skeleton variant="text" className="w-56 h-6 rounded-md" />
          <Skeleton variant="text" className="w-24 h-4" />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {[1, 2].map((i) => (
            <div key={i} className="p-6 rounded-3xl bg-surface border border-slate-200/90 shadow-soft-float space-y-4">
              <div className="flex justify-between items-start">
                <div className="space-y-1.5 w-3/4">
                  <Skeleton variant="pill" className="w-24 h-5" />
                  <Skeleton variant="text" className="w-56 h-6 rounded-md" />
                  <Skeleton variant="text" className="w-full h-3.5" />
                </div>
                <Skeleton variant="text" className="w-16 h-6" />
              </div>

              <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100">
                <Skeleton variant="default" className="h-14 rounded-2xl" />
                <Skeleton variant="default" className="h-14 rounded-2xl" />
                <Skeleton variant="default" className="h-14 rounded-2xl" />
              </div>

              <div className="flex gap-3 pt-2">
                <Skeleton variant="default" className="flex-1 h-10 rounded-xl" />
                <Skeleton variant="default" className="flex-1 h-10 rounded-xl" />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Metric Overview Cards (4 Columns) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="p-6 rounded-3xl bg-surface border border-slate-200/80 shadow-soft-float space-y-2">
            <div className="flex justify-between items-center">
              <Skeleton variant="text" className="w-28 h-3.5" />
              <Skeleton variant="circle" className="w-6 h-6" />
            </div>
            <Skeleton variant="text" className="w-24 h-8 rounded-lg" />
            <Skeleton variant="text" className="w-36 h-3" />
          </div>
        ))}
      </div>
    </div>
  );
}
