import React from 'react';
import { Skeleton } from '../skeleton';

export function FleetBatterySkeleton() {
  return (
    <div className="space-y-8 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-2">
          <Skeleton variant="text" className="w-80 sm:w-96 h-8 rounded-xl" label="Loading fleet battery..." />
          <Skeleton variant="text" className="w-full max-w-md h-4" />
        </div>

        <div className="flex items-center space-x-3">
          <Skeleton variant="default" className="w-36 h-10 rounded-2xl" />
          <Skeleton variant="default" className="w-44 h-10 rounded-2xl" />
        </div>
      </div>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="p-6 rounded-3xl bg-surface border border-slate-100 shadow-sm space-y-3">
            <div className="flex items-center justify-between">
              <Skeleton variant="text" className="w-28 h-3.5" />
              <Skeleton variant="circle" className="w-5 h-5" />
            </div>
            <Skeleton variant="text" className="w-24 h-8 rounded-lg" />
            <Skeleton variant="text" className="w-32 h-3" />
          </div>
        ))}
      </div>

      {/* Filter Tabs Skeleton */}
      <div className="flex items-center space-x-2">
        <Skeleton variant="pill" className="w-28 h-9" />
        <Skeleton variant="pill" className="w-36 h-9" />
        <Skeleton variant="pill" className="w-40 h-9" />
        <Skeleton variant="pill" className="w-24 h-9" />
      </div>

      {/* Fleet Vehicles Table Skeleton */}
      <div className="rounded-3xl bg-surface border border-slate-100 shadow-sm overflow-hidden">
        <div className="p-6 border-b border-slate-100 flex items-center justify-between">
          <Skeleton variant="text" className="w-48 h-5 rounded-md" />
          <Skeleton variant="text" className="w-32 h-4" />
        </div>

        <div className="divide-y divide-slate-100">
          {[1, 2, 3, 4, 5].map((row) => (
            <div key={row} className="p-4 sm:px-6 flex items-center justify-between gap-4">
              <div className="flex items-center space-x-4 min-w-[200px]">
                <Skeleton variant="circle" className="w-9 h-9" />
                <div className="space-y-1">
                  <Skeleton variant="text" className="w-28 h-4" />
                  <Skeleton variant="text" className="w-20 h-3" />
                </div>
              </div>
              <Skeleton variant="text" className="w-24 h-4 hidden sm:block" />
              <Skeleton variant="text" className="w-16 h-4" />
              <Skeleton variant="pill" className="w-20 h-6" />
              <Skeleton variant="default" className="w-20 h-8 rounded-xl" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export default FleetBatterySkeleton;
