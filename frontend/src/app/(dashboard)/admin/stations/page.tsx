'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  Building2,
  Plus,
  Zap,
  CheckCircle2,
  TrendingUp,
  RefreshCw,
} from 'lucide-react';
import { ChargingStationDto, StationStatus } from '@safarai/types';
import { apiClient } from '@/lib/api-client';
import { Button } from '@/components/ui/button';
import { AdminTableSkeleton } from '@/components/ui/skeletons/AdminTableSkeleton';
import { Skeleton } from '@/components/ui/skeleton';

export default function StationAdminPage() {
  const [stations, setStations] = useState<ChargingStationDto[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const fetchAdminStations = async () => {
    try {
      setIsLoading(true);
      setError(null);
      // Only the operator's own stations. A failure (signed out, not an operator) is shown as an error; it is
      // never replaced by the public station list, which would present other operators' stations as managed here.
      const res = await apiClient<ChargingStationDto[]>('/stations/admin/mine');
      const list = Array.isArray(res) ? res : (res as { data?: ChargingStationDto[] })?.data || [];
      setStations(list);
    } catch (err) {
      setError((err instanceof Error && err.message) || 'Failed to fetch admin stations');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchAdminStations();
  }, []);

  const handleStatusToggle = async (stationId: string, currentStatus: StationStatus) => {
    const nextStatus: StationStatus =
      currentStatus === 'ACTIVE' ? 'UNDER_MAINTENANCE' : 'ACTIVE';

    try {
      setUpdatingId(stationId);
      await apiClient(`/stations/${stationId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });

      setStations((prev) =>
        prev.map((s) => (s.id === stationId ? { ...s, status: nextStatus } : s))
      );
    } catch (err) {
      console.error('Failed to update status:', err);
    } finally {
      setUpdatingId(null);
    }
  };

  // Totals count only reported values; stations with an unreported value are counted separately.
  const totalBays = stations.reduce((acc, s) => acc + (s.totalSlots ?? 0), 0);
  const activeBays = stations.reduce((acc, s) => acc + (s.availableSlots ?? 0), 0);
  const totalPower = stations.reduce((acc, s) => acc + (s.maxPowerKw ?? 0), 0);
  const baysUnreported = stations.filter((s) => s.availableSlots === null || s.totalSlots === null).length;
  const powerUnreported = stations.filter((s) => s.maxPowerKw === null).length;

  if (isLoading && stations.length === 0) {
    return <AdminTableSkeleton />;
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full bg-blue-50 text-blue-700 text-[11px] font-extrabold uppercase tracking-wider mb-2 border border-blue-100">
            <Building2 className="w-3.5 h-3.5 text-blue-600" />
            <span>Charge Point Operator (CPO) Console</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 font-display">
            Station Fleet Operations
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Your stations as stored in SafarAI, with operational status controls.
          </p>
        </div>

        <div className="flex items-center space-x-3">
          <Button
            onClick={fetchAdminStations}
            variant="outline"
            className="rounded-2xl gap-1.5 text-xs font-bold"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh</span>
          </Button>

          <Link href="/admin/stations/new">
            <Button className="rounded-2xl gap-2 text-xs font-extrabold bg-azure-600 hover:bg-azure-700 text-white shadow-lg shadow-azure-600/25">
              <Plus className="w-4 h-4" />
              <span>Add New Station</span>
            </Button>
          </Link>
        </div>
      </div>

      {/* KPI Stats Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <div className="p-6 rounded-3xl bg-white border border-slate-100 shadow-sm space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-400 uppercase">Managed Stations</span>
            <Building2 className="w-5 h-5 text-azure-600" />
          </div>
          <div className="text-3xl font-extrabold text-slate-900">{stations.length}</div>
          <p className="text-[11px] text-slate-500 font-medium">Linked to your operator account</p>
        </div>

        <div className="p-6 rounded-3xl bg-white border border-slate-100 shadow-sm space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-400 uppercase">Active Charging Bays</span>
            <Zap className="w-5 h-5 text-emerald-500" />
          </div>
          <div className="text-3xl font-extrabold text-emerald-600">
            {activeBays} <span className="text-lg text-slate-400 font-normal">/ {totalBays} Free</span>
          </div>
          <p className="text-[11px] text-slate-500 font-medium">
            {baysUnreported > 0 ? `${baysUnreported} station(s) not reporting bays` : 'As last reported'}
          </p>
        </div>

        <div className="p-6 rounded-3xl bg-white border border-slate-100 shadow-sm space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-400 uppercase">Total Grid Capacity</span>
            <TrendingUp className="w-5 h-5 text-amber-500" />
          </div>
          <div className="text-3xl font-extrabold text-slate-900">{totalPower} kW</div>
          <p className="text-[11px] text-slate-500 font-medium">
            {powerUnreported > 0 ? `${powerUnreported} station(s) without rated power` : 'Sum of rated maximum power'}
          </p>
        </div>

        <div className="p-6 rounded-3xl bg-white border border-slate-100 shadow-sm space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-400 uppercase">Uptime & Health</span>
            <CheckCircle2 className="w-5 h-5 text-slate-400" />
          </div>
          {/* No uptime or fault source is connected: nothing is claimed. */}
          <div className="text-xl font-extrabold text-slate-500">Not reported</div>
          <p className="text-[11px] text-slate-500 font-medium">No uptime or fault data source is connected</p>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold">
          {error}
        </div>
      )}

      {/* Stations Table */}
      <div className="rounded-3xl bg-white border border-slate-100 shadow-sm overflow-hidden">
        <div className="p-6 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h3 className="text-base font-extrabold text-slate-900">Station Inventory & Live Controls</h3>
            <p className="text-xs text-slate-500 mt-0.5">Set a station&apos;s operational status. Unreported values are shown as such.</p>
          </div>
        </div>

        {isLoading ? (
          <div className="divide-y divide-slate-100 p-2">
            {[1, 2, 3, 4].map((idx) => (
              <div key={idx} className="p-4 flex items-center justify-between gap-4">
                <div className="space-y-1.5 w-1/4">
                  <Skeleton variant="text" className="w-3/4 h-4 rounded-md" />
                  <Skeleton variant="text" className="w-1/2 h-3" />
                </div>
                <Skeleton variant="text" className="w-1/4 h-4 hidden md:block" />
                <Skeleton variant="text" className="w-16 h-4" />
                <Skeleton variant="text" className="w-16 h-4" />
                <Skeleton variant="pill" className="w-20 h-6" />
                <Skeleton variant="default" className="w-20 h-8 rounded-xl" />
              </div>
            ))}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-400 font-bold uppercase tracking-wider text-[10px] border-b border-slate-100">
                <tr>
                  <th className="py-4 px-6">Station / Network</th>
                  <th className="py-4 px-4">Location</th>
                  <th className="py-4 px-4">Max Power</th>
                  <th className="py-4 px-4">Tariff</th>
                  <th className="py-4 px-4">Bays Free</th>
                  <th className="py-4 px-4">Status</th>
                  <th className="py-4 px-6 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
                {stations.map((st) => (
                  <tr key={st.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-4 px-6">
                      <div className="font-extrabold text-slate-900 text-sm">{st.name}</div>
                      <div className="text-[11px] text-azure-600 font-bold">{st.networkName}</div>
                    </td>
                    <td className="py-4 px-4 max-w-[200px] truncate text-slate-500">
                      {st.address}
                    </td>
                    <td className="py-4 px-4 font-extrabold text-slate-900">
                      {st.maxPowerKw === null ? 'Not reported' : `⚡ ${st.maxPowerKw} kW`}
                    </td>
                    <td className="py-4 px-4 font-extrabold text-azure-600">
                      {st.tariffPerKwh === null ? 'Not reported' : `₹${st.tariffPerKwh}/kWh`}
                    </td>
                    <td className="py-4 px-4">
                      <span
                        className={`inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-extrabold ${
                          (st.availableSlots ?? 0) > 0
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-rose-50 text-rose-700 border border-rose-200'
                        }`}
                      >
                        {st.availableSlots === null || st.totalSlots === null
                          ? 'Not reported'
                          : `${st.availableSlots} / ${st.totalSlots}`}
                      </span>
                    </td>
                    <td className="py-4 px-4">
                      <span
                        className={`inline-flex items-center px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase ${
                          st.status === 'ACTIVE'
                            ? 'bg-teal-50 text-teal-700 border border-teal-200'
                            : 'bg-amber-50 text-amber-700 border border-amber-200'
                        }`}
                      >
                        {st.status}
                      </span>
                    </td>
                    <td className="py-4 px-6 text-right">
                      <button
                        onClick={() => handleStatusToggle(st.id, st.status)}
                        disabled={updatingId === st.id}
                        className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border transition-all ${
                          st.status === 'ACTIVE'
                            ? 'bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-200'
                            : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-200'
                        }`}
                      >
                        {st.status === 'ACTIVE' ? 'Set Maintenance' : 'Set Active'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
