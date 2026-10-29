'use client';

import React, { useState, useEffect } from 'react';
import {
  BatteryCharging,
  BatteryWarning,
  Car,
} from 'lucide-react';
import { BatteryHealthResponse, VehicleDto } from '@safarai/types';
import { apiClient } from '@/lib/api-client';
import { SohCircularGauge } from '@/components/battery/SohCircularGauge';
import { SohDegradationChart } from '@/components/battery/SohDegradationChart';
import { DegradationBreakdownCards } from '@/components/battery/DegradationBreakdownCards';
import { BatteryDashboardSkeleton } from '@/components/ui/skeletons/BatteryDashboardSkeleton';
import { Skeleton } from '@/components/ui/skeleton';
import { BATTERY_STATE_COPY, deriveBatteryHealthState } from '@/lib/battery-health-state';

/**
 * Battery health (R0 containment).
 *
 * Shows only the signed-in traveler's vehicles and health derived from recorded battery logs. There is no
 * fallback vehicle or dataset: without a vehicle, recorded history or a reachable API the page says so.
 */
export default function BatteryPage() {
  const [batteryData, setBatteryData] = useState<BatteryHealthResponse | null>(null);
  const [healthFailed, setHealthFailed] = useState(false);
  const [vehicles, setVehicles] = useState<VehicleDto[]>([]);
  const [vehiclesLoaded, setVehiclesLoaded] = useState(false);
  const [selectedVehicleId, setSelectedVehicleId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const loadHealth = async (vehicleId: string) => {
    try {
      setHealthFailed(false);
      setBatteryData(await apiClient<BatteryHealthResponse>(`/battery/vehicle/${vehicleId}`));
    } catch {
      // No fallback dataset: a failed load is shown as unavailable.
      setBatteryData(null);
      setHealthFailed(true);
    }
  };

  // Fetch the traveler's vehicles and the first vehicle's battery health. No fallback data.
  useEffect(() => {
    async function loadData() {
      setIsLoading(true);
      try {
        const vehList = await apiClient<VehicleDto[]>('/vehicles');
        const list = Array.isArray(vehList) ? vehList : [];
        setVehicles(list);
        setVehiclesLoaded(true);
        if (list.length > 0) {
          setSelectedVehicleId(list[0].id);
          await loadHealth(list[0].id);
        }
      } catch {
        setVehicles([]);
        setVehiclesLoaded(false);
      } finally {
        setIsLoading(false);
      }
    }

    loadData();
  }, []);

  const handleVehicleChange = async (vehicleId: string) => {
    setSelectedVehicleId(vehicleId);
    setIsLoading(true);
    setBatteryData(null);
    await loadHealth(vehicleId);
    setIsLoading(false);
  };

  if (isLoading && !vehiclesLoaded && vehicles.length === 0) {
    return <BatteryDashboardSkeleton />;
  }

  const view = deriveBatteryHealthState({
    vehiclesLoaded,
    vehicleCount: vehicles.length,
    health: batteryData,
    healthFailed,
  });

  return (
    <div className="space-y-8 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Top Header Row with Antigravity Glassmorphism */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-6 sm:p-8 rounded-3xl bg-white/95 backdrop-blur-xl border border-slate-200/90 shadow-soft-float">
        <div>
          <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full bg-azure-50 text-azure-700 text-[11px] font-black uppercase tracking-wider mb-2 border border-azure-100">
            <BatteryCharging className="w-3.5 h-3.5 text-azure-600" />
            <span>Battery Health</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-slate-900 font-display">
            Battery Health & SOH
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 font-medium mt-1">
            Estimated from the battery logs recorded for your vehicle. Live vehicle telemetry is not connected.
          </p>
        </div>

        {/* Vehicle Selector */}
        <div className="flex flex-wrap items-center gap-3">
          {vehicles.length > 0 && selectedVehicleId && (
            <div className="flex items-center space-x-2 bg-white px-3.5 py-2.5 rounded-2xl border border-slate-200 shadow-sm">
              <Car className="w-4 h-4 text-azure-600 shrink-0" />
              <select
                value={selectedVehicleId}
                onChange={(e) => handleVehicleChange(e.target.value)}
                className="text-xs font-black text-slate-900 bg-transparent focus:outline-none cursor-pointer pr-4"
                aria-label="Vehicle"
              >
                {vehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.make} {v.model}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      </div>

      {isLoading && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-4 p-8 rounded-3xl bg-white border border-slate-100 shadow-sm flex flex-col items-center justify-center space-y-4">
              <Skeleton variant="circle" className="w-44 h-44" />
              <Skeleton variant="text" className="w-32 h-4" />
            </div>
            <div className="lg:col-span-8 p-8 rounded-3xl bg-white border border-slate-100 shadow-sm space-y-4">
              <Skeleton variant="text" className="w-48 h-6 rounded-md" />
              <div className="h-64 rounded-2xl bg-slate-50 border border-slate-100 flex items-end p-6 gap-3">
                {[80, 75, 70, 68, 65, 62, 60, 58].map((val, idx) => (
                  <Skeleton key={idx} variant="default" style={{ height: `${val}%` }} className="flex-1 rounded-t-md" />
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {!isLoading && view.kind === 'ESTIMATED' && (
        <div className="space-y-8">
          <p className="text-xs text-slate-500 font-semibold" data-testid="battery-health-basis">
            Model estimate from {view.health.historicalLogs.length} recorded battery log
            {view.health.historicalLogs.length === 1 ? '' : 's'}. Not a live reading or a diagnostic.
          </p>

          {/* Top Row: Circular SOH Gauge + Recorded SOH History */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            {/* Left: Circular Gauge */}
            <div className="lg:col-span-4 flex flex-col">
              <SohCircularGauge
                sohPercent={view.health.currentSohPercent}
                usableKwh={view.health.currentUsableCapacityKwh}
                nominalKwh={view.health.nominalCapacityKwh}
                remainingKm={view.health.estimatedRemainingLifetimeKm}
              />
            </div>

            {/* Right: Recorded SOH History */}
            <div className="lg:col-span-8 flex flex-col">
              <SohDegradationChart
                currentSoh={view.health.currentSohPercent}
                logs={view.health.historicalLogs}
              />
            </div>
          </div>

          {/* Degradation Breakdown (model, from recorded logs) */}
          <DegradationBreakdownCards
            breakdown={view.health.degradationBreakdown}
            fastChargeCount={view.health.totalFastChargeSessions}
            fastChargeRatio={view.health.fastChargeRatioPercent}
            avgTempC={view.health.avgOperatingTempC}
          />
        </div>
      )}

      {!isLoading && view.kind !== 'ESTIMATED' && (
        <div
          className="p-10 rounded-3xl bg-white border border-slate-200/90 text-center space-y-3 shadow-soft-float"
          role="status"
          data-testid={`battery-state-${view.kind.toLowerCase()}`}
        >
          <BatteryWarning className="w-10 h-10 text-slate-300 mx-auto" />
          <h2 className="text-base font-black text-slate-900">{BATTERY_STATE_COPY[view.kind].title}</h2>
          <p className="text-xs text-slate-600 max-w-sm mx-auto font-medium">{BATTERY_STATE_COPY[view.kind].body}</p>
        </div>
      )}
    </div>
  );
}
