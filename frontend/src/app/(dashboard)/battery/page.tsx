'use client';

import React, { useState, useEffect } from 'react';
import {
  BatteryCharging,
  Download,
  AlertCircle,
  Car,
} from 'lucide-react';
import { BatteryHealthResponse, VehicleDto } from '@safarai/types';
import { apiClient } from '@/lib/api-client';
import { Button } from '@/components/ui/button';
import { SohCircularGauge } from '@/components/battery/SohCircularGauge';
import { SohDegradationChart } from '@/components/battery/SohDegradationChart';
import { DegradationBreakdownCards } from '@/components/battery/DegradationBreakdownCards';
import { AiBatteryCoach } from '@/components/battery/AiBatteryCoach';
import { DcfcSimulator } from '@/components/battery/DcfcSimulator';

export default function BatteryPage() {
  const [batteryData, setBatteryData] = useState<BatteryHealthResponse | null>(null);
  const [vehicles, setVehicles] = useState<VehicleDto[]>([]);
  const [selectedVehicleId, setSelectedVehicleId] = useState<string>('');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Fetch Vehicles & Primary Battery Health
  useEffect(() => {
    async function loadData() {
      try {
        setIsLoading(true);
        setError(null);

        const vehiclesRes = await apiClient<{ success: boolean; data: VehicleDto[] }>('/vehicles').catch(
          () => ({ success: true, data: [] })
        );

        if (vehiclesRes.data && vehiclesRes.data.length > 0) {
          setVehicles(vehiclesRes.data);
          setSelectedVehicleId(vehiclesRes.data[0].id);

          const healthRes = await apiClient<{ success: boolean; data: BatteryHealthResponse }>(
            `/battery/vehicle/${vehiclesRes.data[0].id}`
          );
          setBatteryData(healthRes.data);
        } else {
          // Fetch default primary
          const healthRes = await apiClient<{ success: boolean; data: BatteryHealthResponse }>(
            '/battery/my'
          );
          setBatteryData(healthRes.data);
        }
      } catch (err: any) {
        console.error('Failed to load battery health:', err);
        setError(err.message || 'Unable to retrieve vehicle battery telemetry');
      } finally {
        setIsLoading(false);
      }
    }

    loadData();
  }, []);

  const handleVehicleChange = async (vehicleId: string) => {
    setSelectedVehicleId(vehicleId);
    try {
      setIsLoading(true);
      const res = await apiClient<{ success: boolean; data: BatteryHealthResponse }>(
        `/battery/vehicle/${vehicleId}`
      );
      setBatteryData(res.data);
    } catch (err: any) {
      setError(err.message || 'Failed to load vehicle telemetry');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="space-y-8 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Top Header Row */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full bg-azure-50 text-azure-700 text-[11px] font-extrabold uppercase tracking-wider mb-2 border border-azure-100">
            <BatteryCharging className="w-3.5 h-3.5 text-azure-600" />
            <span>AI Predictive Battery Health & Degradation Engine</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 font-display">
            Battery Health & SOH Analytics
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Real-time electrochemical SOH diagnostics, 8-year warranty regression forecast, and preservation coaching.
          </p>
        </div>

        {/* Vehicle Selector & Export Certificate */}
        <div className="flex flex-wrap items-center gap-3">
          {vehicles.length > 0 && (
            <div className="flex items-center space-x-2 bg-white px-3 py-2 rounded-2xl border border-slate-200/80 shadow-sm">
              <Car className="w-4 h-4 text-azure-600 shrink-0" />
              <select
                value={selectedVehicleId}
                onChange={(e) => handleVehicleChange(e.target.value)}
                className="text-xs font-bold text-slate-900 bg-transparent focus:outline-none cursor-pointer pr-4"
              >
                {vehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.make} {v.model} ({v.batteryCapacityKwh} kWh)
                  </option>
                ))}
              </select>
            </div>
          )}

          <Button
            onClick={() => window.print()}
            variant="outline"
            className="rounded-2xl gap-2 text-xs font-bold shadow-sm"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export Health Audit</span>
          </Button>
        </div>
      </div>

      {isLoading && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-4 h-96 rounded-3xl bg-white p-6 shadow-sm border border-slate-100 animate-pulse" />
            <div className="lg:col-span-8 h-96 rounded-3xl bg-white p-6 shadow-sm border border-slate-100 animate-pulse" />
          </div>
        </div>
      )}

      {error && !isLoading && (
        <div className="p-6 rounded-3xl bg-rose-50 border border-rose-200 text-rose-800 text-center space-y-3">
          <AlertCircle className="w-8 h-8 text-rose-500 mx-auto" />
          <div className="font-extrabold text-sm">{error}</div>
          <Button
            onClick={() => window.location.reload()}
            variant="outline"
            size="sm"
            className="rounded-xl"
          >
            Retry Connection
          </Button>
        </div>
      )}

      {!isLoading && batteryData && (
        <div className="space-y-8">
          {/* Top Row: Circular SOH Gauge + Recharts Degradation Forecast */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            {/* Left: Circular Gauge */}
            <div className="lg:col-span-4 flex flex-col">
              <SohCircularGauge
                sohPercent={batteryData.currentSohPercent}
                usableKwh={batteryData.currentUsableCapacityKwh}
                nominalKwh={batteryData.nominalCapacityKwh}
                remainingKm={batteryData.estimatedRemainingLifetimeKm}
              />
            </div>

            {/* Right: 8-Year Forecast Chart */}
            <div className="lg:col-span-8 flex flex-col">
              <SohDegradationChart
                currentSoh={batteryData.currentSohPercent}
                logs={batteryData.historicalLogs}
              />
            </div>
          </div>

          {/* 4-Factor Degradation Root Cause Breakdown */}
          <DegradationBreakdownCards
            breakdown={batteryData.degradationBreakdown}
            fastChargeCount={batteryData.totalFastChargeSessions}
            fastChargeRatio={batteryData.fastChargeRatioPercent}
            avgTempC={batteryData.avgOperatingTempC}
          />

          {/* AI Battery Preservation Coaching HUD */}
          <AiBatteryCoach
            tips={batteryData.actionableTips}
            sohPercent={batteryData.currentSohPercent}
          />

          {/* Interactive DCFC & Climate Lifestyle Simulator */}
          <DcfcSimulator currentSoh={batteryData.currentSohPercent} />
        </div>
      )}
    </div>
  );
}
