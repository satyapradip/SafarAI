'use client';

import React, { useState, useEffect } from 'react';
import {
  BatteryWarning,
  Car,
} from 'lucide-react';
import { PageHeader } from '@/components/ui/page-header';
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
    <div className="space-y-8">
      <PageHeader
        eyebrow="Battery health"
        title="Battery health & SOH"
        description="Estimated from the battery logs recorded for your vehicle. Live vehicle telemetry is not connected."
        actions={
          vehicles.length > 0 &&
          selectedVehicleId && (
            // Vehicle selector
            <div className="flex min-h-[44px] items-center gap-2 rounded-control border border-slate-200 bg-surface px-3.5">
              <Car className="h-4 w-4 shrink-0 text-azure-600" aria-hidden="true" />
              <select
                value={selectedVehicleId}
                onChange={(e) => handleVehicleChange(e.target.value)}
                className="cursor-pointer bg-transparent pr-4 text-sm font-medium text-slate-900 focus:outline-none"
                aria-label="Vehicle"
              >
                {vehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.make} {v.model}
                  </option>
                ))}
              </select>
            </div>
          )
        }
      />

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
