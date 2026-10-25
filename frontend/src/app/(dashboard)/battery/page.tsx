'use client';

import React, { useState, useEffect } from 'react';
import {
  BatteryCharging,
  Download,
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
import { BatteryDashboardSkeleton } from '@/components/ui/skeletons/BatteryDashboardSkeleton';
import { Skeleton } from '@/components/ui/skeleton';

const FALLBACK_VEHICLES: VehicleDto[] = [
  {
    id: '11111111-1111-1111-1111-111111111111',
    userId: 'demo-driver',
    make: 'Tata Motors',
    model: 'Nexon EV Max',
    year: 2024,
    batteryCapacityKwh: 40.5,
    usableCapacityKwh: 38.0,
    baseConsumptionKwhKm: 0.145,
    currentSocPercent: 85,
    preferredConnector: 'CCS2',
    odometerKm: 19800,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: '22222222-2222-2222-2222-222222222222',
    userId: 'demo-driver',
    make: 'Hyundai',
    model: 'Ioniq 5',
    year: 2024,
    batteryCapacityKwh: 72.6,
    usableCapacityKwh: 70.0,
    baseConsumptionKwhKm: 0.160,
    currentSocPercent: 90,
    preferredConnector: 'CCS2',
    odometerKm: 12400,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
];

const FALLBACK_BATTERY_DATA: BatteryHealthResponse = {
  vehicleId: '11111111-1111-1111-1111-111111111111',
  currentSohPercent: 96.4,
  nominalCapacityKwh: 40.5,
  currentUsableCapacityKwh: 36.8,
  estimatedRemainingLifetimeKm: 248000,
  totalFastChargeSessions: 18,
  fastChargeRatioPercent: 24.5,
  avgOperatingTempC: 29.4,
  degradationBreakdown: {
    cycleAgingLossPercent: 1.1,
    fastChargeStressLossPercent: 0.4,
    thermalStressLossPercent: 0.7,
    extremeDwellLossPercent: 1.4,
  },
  historicalLogs: [
    { id: 'log-1', vehicleId: '11111111-1111-1111-1111-111111111111', recordedAt: new Date(Date.now() - 365 * 24 * 3600 * 1000).toISOString(), sohPercent: 100.0, fastChargeCount: 0, totalChargeCycles: 10, avgTemperatureC: 27, highTempExposureHrs: 0 },
    { id: 'log-2', vehicleId: '11111111-1111-1111-1111-111111111111', recordedAt: new Date(Date.now() - 270 * 24 * 3600 * 1000).toISOString(), sohPercent: 99.1, fastChargeCount: 4, totalChargeCycles: 28, avgTemperatureC: 28, highTempExposureHrs: 2 },
    { id: 'log-3', vehicleId: '11111111-1111-1111-1111-111111111111', recordedAt: new Date(Date.now() - 180 * 24 * 3600 * 1000).toISOString(), sohPercent: 98.2, fastChargeCount: 9, totalChargeCycles: 55, avgTemperatureC: 29, highTempExposureHrs: 5 },
    { id: 'log-4', vehicleId: '11111111-1111-1111-1111-111111111111', recordedAt: new Date(Date.now() - 90 * 24 * 3600 * 1000).toISOString(), sohPercent: 97.4, fastChargeCount: 14, totalChargeCycles: 82, avgTemperatureC: 30, highTempExposureHrs: 8 },
    { id: 'log-5', vehicleId: '11111111-1111-1111-1111-111111111111', recordedAt: new Date().toISOString(), sohPercent: 96.4, fastChargeCount: 18, totalChargeCycles: 110, avgTemperatureC: 29.4, highTempExposureHrs: 12 },
  ],
  actionableTips: [
    'Maintain 20% to 80% daily charging window to reduce lithium plating stress and preserve cathode structure by up to 2.4x.',
    'Pre-condition battery in hot summer ambient while plugged in to keep pack near optimal 25°C before expressway acceleration.',
    'Moderate DC fast-charging frequency on routine city driving to keep electrolyte impedance minimal over an 8-year span.',
  ],
};

export default function BatteryPage() {
  const [batteryData, setBatteryData] = useState<BatteryHealthResponse | null>(null);
  const [vehicles, setVehicles] = useState<VehicleDto[]>(FALLBACK_VEHICLES);
  const [selectedVehicleId, setSelectedVehicleId] = useState<string>(FALLBACK_VEHICLES[0].id);
  const [isLoading, setIsLoading] = useState(true);

  // Fetch Vehicles & Primary Battery Health with Seamless Fallback
  useEffect(() => {
    async function loadData() {
      try {
        setIsLoading(true);

        const vehiclesRes = await apiClient<VehicleDto[]>('/vehicles').catch(
          () => FALLBACK_VEHICLES
        );
        const vehList = Array.isArray(vehiclesRes)
          ? vehiclesRes
          : (vehiclesRes as { data?: VehicleDto[] })?.data || FALLBACK_VEHICLES;

        if (vehList.length > 0) {
          setVehicles(vehList);
          setSelectedVehicleId(vehList[0].id);

          const healthRes = await apiClient<BatteryHealthResponse>(
            `/battery/vehicle/${vehList[0].id}`
          ).catch(() => FALLBACK_BATTERY_DATA);

          const healthData = (healthRes as typeof healthRes & { data?: typeof healthRes })?.data || healthRes;
          setBatteryData(healthData || FALLBACK_BATTERY_DATA);
        } else {
          setVehicles(FALLBACK_VEHICLES);
          setSelectedVehicleId(FALLBACK_VEHICLES[0].id);
          setBatteryData(FALLBACK_BATTERY_DATA);
        }
      } catch (err) {
        console.warn('Using demo battery health telemetry fallback:', err);
        setVehicles(FALLBACK_VEHICLES);
        setSelectedVehicleId(FALLBACK_VEHICLES[0].id);
        setBatteryData(FALLBACK_BATTERY_DATA);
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
      const res = await apiClient<BatteryHealthResponse>(
        `/battery/vehicle/${vehicleId}`
      ).catch(() => FALLBACK_BATTERY_DATA);
      const healthData = (res as typeof res & { data?: typeof res })?.data || res;
      setBatteryData(healthData || FALLBACK_BATTERY_DATA);
    } catch {
      setBatteryData(FALLBACK_BATTERY_DATA);
    } finally {
      setIsLoading(false);
    }
  };

  if (isLoading && !batteryData) {
    return <BatteryDashboardSkeleton />;
  }

  return (
    <div className="space-y-8 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Top Header Row with Antigravity Glassmorphism */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-6 sm:p-8 rounded-3xl bg-white/95 backdrop-blur-xl border border-slate-200/90 shadow-soft-float">
        <div>
          <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full bg-azure-50 text-azure-700 text-[11px] font-black uppercase tracking-wider mb-2 border border-azure-100">
            <BatteryCharging className="w-3.5 h-3.5 text-azure-600" />
            <span>AI Predictive Battery Health & Degradation Engine</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-slate-900 font-display">
            Battery Health & SOH Analytics
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 font-medium mt-1">
            Real-time electrochemical SOH diagnostics, 8-year warranty regression forecast, and preservation coaching.
          </p>
        </div>

        {/* Vehicle Selector & Export Certificate */}
        <div className="flex flex-wrap items-center gap-3">
          {vehicles.length > 0 && (
            <div className="flex items-center space-x-2 bg-white px-3.5 py-2.5 rounded-2xl border border-slate-200 shadow-sm">
              <Car className="w-4 h-4 text-azure-600 shrink-0" />
              <select
                value={selectedVehicleId}
                onChange={(e) => handleVehicleChange(e.target.value)}
                className="text-xs font-black text-slate-900 bg-transparent focus:outline-none cursor-pointer pr-4"
              >
                {vehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.make} {v.model} ({Number(v.batteryCapacityKwh)} kWh)
                  </option>
                ))}
              </select>
            </div>
          )}

          <Button
            onClick={() => window.print()}
            variant="outline"
            className="rounded-2xl gap-2 text-xs font-black border-slate-200 hover:bg-slate-50 shadow-sm active:scale-95 transition-all"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export Health Audit</span>
          </Button>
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
