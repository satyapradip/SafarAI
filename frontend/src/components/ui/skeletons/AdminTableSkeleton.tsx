import React from 'react';
import { Skeleton } from '../skeleton';

export function AdminTableSkeleton() {
  return (
    <div className="space-y-8 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-2">
          <Skeleton variant="text" className="w-80 h-8 rounded-xl" label="Loading admin table..." />
          <Skeleton variant="text" className="w-full max-w-md h-4" />
        </div>
        <Skeleton variant="default" className="w-48 h-11 rounded-2xl" />
      </div>

      {/* KPI Stats Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="p-6 rounded-3xl bg-surface border border-slate-100 shadow-sm space-y-3">
            <div className="flex items-center justify-between">
              <Skeleton variant="text" className="w-24 h-3.5" />
              <Skeleton variant="circle" className="w-5 h-5" />
            </div>
            <Skeleton variant="text" className="w-20 h-8 rounded-lg" />
            <Skeleton variant="text" className="w-28 h-3" />
          </div>
        ))}
      </div>

      {/* Table Container */}
      <div className="rounded-3xl bg-surface border border-slate-100 shadow-sm overflow-hidden">
        <div className="p-6 border-b border-slate-100 flex items-center justify-between">
          <div className="space-y-1">
            <Skeleton variant="text" className="w-52 h-5 rounded-md" />
            <Skeleton variant="text" className="w-72 h-3" />
          </div>
          <Skeleton variant="pill" className="w-28 h-8" />
        </div>

        {/* Table Rows */}
        <div className="divide-y divide-slate-100">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="p-4 sm:px-6 flex items-center justify-between gap-4">
              <div className="space-y-1.5 w-1/4">
                <Skeleton variant="text" className="w-3/4 h-4 rounded-md" />
                <Skeleton variant="text" className="w-1/2 h-3" />
              </div>
              <Skeleton variant="text" className="w-1/4 h-4 hidden md:block" />
              <Skeleton variant="text" className="w-16 h-4" />
              <Skeleton variant="text" className="w-16 h-4" />
              <Skeleton variant="pill" className="w-24 h-6" />
              <div className="flex items-center space-x-2">
                <Skeleton variant="default" className="w-16 h-8 rounded-xl" />
                <Skeleton variant="circle" className="w-8 h-8" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export default AdminTableSkeleton;
