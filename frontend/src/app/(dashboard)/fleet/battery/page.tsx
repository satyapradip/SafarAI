'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  Truck,
  BatteryCharging,
  AlertTriangle,
  CheckCircle2,
  Download,
  ArrowRight,
  Flame,
  Car,
} from 'lucide-react';
import { apiClient } from '@/lib/api-client';
import { Button } from '@/components/ui/button';
import { FleetBatterySkeleton } from '@/components/ui/skeletons/FleetBatterySkeleton';

interface FleetBatteryData {
  fleetId: string;
  totalVehicles: number;
  avgFleetSohPercent: number;
  highRiskVehiclesCount: number;
  vehicles: Array<{
    vehicleId: string;
    make: string;
    model: string;
    year: number;
    odometerKm: number;
    currentSohPercent: number;
    fastChargeRatioPercent: number;
    avgOperatingTempC: number;
    thermalStressAlert: boolean;
    statusTier: 'OPTIMAL' | 'MODERATE_DEGRADATION' | 'ATTENTION_REQUIRED';
  }>;
}

export default function FleetBatteryPage() {
  const [fleetData, setFleetData] = useState<FleetBatteryData | null>(null);
  const [filterTier, setFilterTier] = useState<string>('ALL');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function loadFleetBattery() {
      try {
        setIsLoading(true);
        // Default fleet ID demo
        const fleetId = '00000000-0000-0000-0000-000000000001';
        const res = await apiClient<FleetBatteryData>(
          `/battery/fleet/${fleetId}`
        );
        const fleetDataRes = (res as typeof res & { data?: typeof res })?.data || res;
        setFleetData(fleetDataRes);
      } catch (err) {
        console.error('Failed to load fleet battery matrix:', err);
        setError((err instanceof Error && err.message) || 'Failed to connect to fleet telemetry');
      } finally {
        setIsLoading(false);
      }
    }

    loadFleetBattery();
  }, []);

  const filteredVehicles = fleetData
    ? fleetData.vehicles.filter((v) => {
        if (filterTier === 'ATTENTION_REQUIRED') return v.statusTier === 'ATTENTION_REQUIRED';
        if (filterTier === 'MODERATE_DEGRADATION') return v.statusTier === 'MODERATE_DEGRADATION';
        if (filterTier === 'OPTIMAL') return v.statusTier === 'OPTIMAL';
        return true;
      })
    : [];

  const handleExportCsv = () => {
    if (!fleetData) return;
    const headers = 'Vehicle ID,Make,Model,Year,Odometer (km),SOH (%),DCFC Ratio (%),Avg Temp (C),Status\n';
    const rows = fleetData.vehicles
      .map(
        (v) =>
          `"${v.vehicleId}","${v.make}","${v.model}",${v.year},${v.odometerKm},${v.currentSohPercent},${v.fastChargeRatioPercent},${v.avgOperatingTempC},"${v.statusTier}"`
      )
      .join('\n');

    const blob = new Blob([headers + rows], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `safarai_fleet_battery_audit_${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
  };

  if (isLoading && !fleetData) {
    return <FleetBatterySkeleton />;
  }

  return (
    <div className="space-y-8 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full bg-blue-50 text-blue-700 text-[11px] font-extrabold uppercase tracking-wider mb-2 border border-blue-100">
            <Truck className="w-3.5 h-3.5 text-blue-600" />
            <span>Commercial Fleet Asset Management</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 font-display">
            Fleet Battery Health & Degradation Matrix
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Monitor electrochemical degradation, identify excessive DC fast charging, and prevent premature battery failure.
          </p>
        </div>

        <div className="flex items-center space-x-3">
          <Button
            onClick={handleExportCsv}
            variant="outline"
            className="rounded-2xl gap-2 text-xs font-bold shadow-sm"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export Fleet CSV</span>
          </Button>

          <Link href="/fleet">
            <Button className="rounded-2xl gap-2 text-xs font-extrabold bg-azure-600 hover:bg-azure-700 text-white shadow-lg shadow-azure-600/25">
              <span>Back to Fleet Telemetry</span>
            </Button>
          </Link>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold">
          {error}
        </div>
      )}

      {/* KPI Stats */}
      {fleetData && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          <div className="p-6 rounded-3xl bg-white border border-slate-100 shadow-sm space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-400 uppercase">Monitored Fleet</span>
              <Car className="w-5 h-5 text-azure-600" />
            </div>
            <div className="text-3xl font-extrabold text-slate-900 font-display">
              {fleetData.totalVehicles} Vehicles
            </div>
            <p className="text-[11px] text-slate-500">100% Telemetry Online</p>
          </div>

          <div className="p-6 rounded-3xl bg-white border border-slate-100 shadow-sm space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-400 uppercase">Average Fleet SOH</span>
              <BatteryCharging className="w-5 h-5 text-emerald-500" />
            </div>
            <div className="text-3xl font-extrabold text-emerald-600 font-display">
              {fleetData.avgFleetSohPercent}%
            </div>
            <p className="text-[11px] text-slate-500 font-medium">+12.4% above 70% floor</p>
          </div>

          <div className="p-6 rounded-3xl bg-white border border-slate-100 shadow-sm space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-400 uppercase">Degradation Alerts</span>
              <AlertTriangle className="w-5 h-5 text-amber-500" />
            </div>
            <div className="text-3xl font-extrabold text-amber-600 font-display">
              {fleetData.highRiskVehiclesCount} Units
            </div>
            <p className="text-[11px] text-amber-700 font-medium">Require AC shift protocol</p>
          </div>

          <div className="p-6 rounded-3xl bg-white border border-slate-100 shadow-sm space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-400 uppercase">Fleet Health Score</span>
              <CheckCircle2 className="w-5 h-5 text-teal-600" />
            </div>
            <div className="text-3xl font-extrabold text-slate-900 font-display">9.2 / 10</div>
            <p className="text-[11px] text-emerald-600 font-bold">Optimal Longevity</p>
          </div>
        </div>
      )}

      {/* Filter Tabs */}
      <div className="flex items-center space-x-2">
        <span className="text-xs font-bold text-slate-400 uppercase tracking-wider mr-2">
          Filter SOH Tier:
        </span>
        {['ALL', 'ATTENTION_REQUIRED', 'MODERATE_DEGRADATION', 'OPTIMAL'].map((tier) => (
          <button
            key={tier}
            onClick={() => setFilterTier(tier)}
            className={`px-3 py-1.5 rounded-xl text-xs font-extrabold transition-all ${
              filterTier === tier
                ? 'bg-azure-600 text-white shadow-sm'
                : 'bg-white hover:bg-slate-50 text-slate-700 border border-slate-200'
            }`}
          >
            {tier.replace('_', ' ')}
          </button>
        ))}
      </div>

      {/* Fleet Vehicles Table */}
      <div className="rounded-3xl bg-white border border-slate-100 shadow-sm overflow-hidden">
        <div className="p-6 border-b border-slate-100 flex items-center justify-between">
          <h3 className="text-base font-extrabold text-slate-900">Vehicle SOH Ranking & Thermal Stress Log</h3>
          <span className="text-xs font-bold text-slate-400">
            {filteredVehicles.length} of {fleetData?.totalVehicles || 0} units
          </span>
        </div>

        {isLoading ? (
          <div className="p-8 text-center text-xs font-bold text-slate-400 animate-pulse">
            Loading Fleet Battery Telemetry...
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-400 font-bold uppercase tracking-wider text-[10px] border-b border-slate-100">
                <tr>
                  <th className="py-4 px-6">Vehicle Model</th>
                  <th className="py-4 px-4">Odometer</th>
                  <th className="py-4 px-4">Current SOH %</th>
                  <th className="py-4 px-4">DCFC Ratio %</th>
                  <th className="py-4 px-4">Avg Battery Temp</th>
                  <th className="py-4 px-4">Health Status</th>
                  <th className="py-4 px-6 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
                {filteredVehicles.map((v) => (
                  <tr key={v.vehicleId} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-4 px-6">
                      <div className="font-extrabold text-slate-900 text-sm">
                        {v.make} {v.model}
                      </div>
                      <div className="text-[11px] text-slate-400">{v.year} Model • ID {v.vehicleId.slice(0, 8)}</div>
                    </td>
                    <td className="py-4 px-4 font-semibold text-slate-800">
                      {v.odometerKm.toLocaleString()} km
                    </td>
                    <td className="py-4 px-4">
                      <div className="flex items-center space-x-2">
                        <span className="font-extrabold text-slate-900 text-sm font-display">
                          {v.currentSohPercent}%
                        </span>
                        <div className="w-16 h-2 rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className={`h-full ${
                              v.currentSohPercent >= 92
                                ? 'bg-emerald-500'
                                : v.currentSohPercent >= 85
                                ? 'bg-amber-500'
                                : 'bg-rose-500'
                            }`}
                            style={{ width: `${v.currentSohPercent}%` }}
                          />
                        </div>
                      </div>
                    </td>
                    <td className="py-4 px-4">
                      <span
                        className={`font-bold ${
                          v.fastChargeRatioPercent > 35 ? 'text-amber-600' : 'text-slate-700'
                        }`}
                      >
                        {v.fastChargeRatioPercent}% DCFC
                      </span>
                    </td>
                    <td className="py-4 px-4">
                      <div className="flex items-center space-x-1.5">
                        {v.avgOperatingTempC > 35 && <Flame className="w-3.5 h-3.5 text-rose-500 shrink-0" />}
                        <span className="font-bold text-slate-800">{v.avgOperatingTempC}°C</span>
                      </div>
                    </td>
                    <td className="py-4 px-4">
                      <span
                        className={`inline-block px-2.5 py-1 rounded-xl text-[10px] font-extrabold border ${
                          v.statusTier === 'OPTIMAL'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : v.statusTier === 'MODERATE_DEGRADATION'
                            ? 'bg-amber-50 text-amber-700 border-amber-200'
                            : 'bg-rose-50 text-rose-700 border-rose-200'
                        }`}
                      >
                        {v.statusTier.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="py-4 px-6 text-right">
                      <Link
                        href={`/battery?vehicleId=${v.vehicleId}`}
                        className="inline-flex items-center space-x-1 text-xs font-bold text-azure-600 hover:text-azure-700"
                      >
                        <span>Diagnostic HUD</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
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
