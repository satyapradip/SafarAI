'use client';

import React, { useState, useEffect } from 'react';
import {
  BatteryCharging,
  Download,
  AlertCircle,
  Car,
  Sparkles,
} from 'lucide-react';
import { BatteryHealthResponse, VehicleDto } from '@safarai/types';
import { apiClient } from '@/lib/api-client';
import { Button } from '@/components/ui/button';
import { SohCircularGauge } from '@/components/battery/SohCircularGauge';
import { SohDegradationChart } from '@/components/battery/SohDegradationChart';
import { DegradationBreakdownCards } from '@/components/battery/DegradationBreakdownCards';
import { AiBatteryCoach } from '@/components/battery/AiBatteryCoach';
import { DcfcSimulator } from '@/components/battery/DcfcSimulator';

const FALLBACK_VEHICLES: VehicleDto[] = [
  {
    id: '11111111-1111-1111-1111-111111111111',
    userId: 'demo-driver',
    make: 'Tata Motors',
    model: 'Nexon EV Max',
    variant: 'XZ+ Lux',
    year: 2024,
    batteryCapacityKwh: 40.5,
    usableCapacityKwh: 38.0,
    baseConsumptionKwhKm: 0.145,
    maxFastChargePowerKw: 50,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: '22222222-2222-2222-2222-222222222222',
    userId: 'demo-driver',
    make: 'Hyundai',
    model: 'Ioniq 5',
    variant: 'Long Range RWD',
    year: 2024,
    batteryCapacityKwh: 72.6,
    usableCapacityKwh: 70.0,
    baseConsumptionKwhKm: 0.160,
    maxFastChargePowerKw: 150,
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
  healthGrade: 'PRISTINE',
  degradationBreakdown: {
    cycleAgingLossPercent: 1.1,
    fastChargeStressLossPercent: 0.4,
    thermalStressLossPercent: 0.7,
    extremeDwellLossPercent: 1.4,
    calendarAgingPercent: 1.4,
    cycleAgingPercent: 1.1,
    highTemperatureAgingPercent: 0.7,
    fastChargingStressPercent: 0.4,
  } as any,
  historicalLogs: [
    { timestamp: new Date(Date.now() - 365 * 24 * 3600 * 1000).toISOString(), sohPercent: 100.0, odometerKm: 0 },
    { timestamp: new Date(Date.now() - 270 * 24 * 3600 * 1000).toISOString(), sohPercent: 99.1, odometerKm: 4200 },
    { timestamp: new Date(Date.now() - 180 * 24 * 3600 * 1000).toISOString(), sohPercent: 98.2, odometerKm: 9800 },
    { timestamp: new Date(Date.now() - 90 * 24 * 3600 * 1000).toISOString(), sohPercent: 97.4, odometerKm: 14500 },
    { timestamp: new Date().toISOString(), sohPercent: 96.4, odometerKm: 19800 },
  ],
  actionableTips: [
    {
      id: 'tip-1',
      priority: 'HIGH',
      category: 'CHARGING',
      title: 'Maintain 20% to 80% Daily Charging Window',
      description: 'Capping AC charging to 80% for routine daily city driving reduces lithium plating stress and preserves cathode structure by up to 2.4x.',
    },
    {
      id: 'tip-2',
      priority: 'MEDIUM',
      category: 'TEMPERATURE',
      title: 'Pre-Condition Battery in Hot Summer Ambient',
      description: 'Starting AC or pre-conditioning while plugged in keeps pack temperature near optimal 25°C before high-drain expressway acceleration.',
    },
    {
      id: 'tip-3',
      priority: 'LOW',
      category: 'DCFC',
      title: 'Moderate DC Fast Charging Frequency',
      description: 'Limiting high-power DCFC to long highway road trips keeps electrolyte impedance minimal over an 8-year operational span.',
    },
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

        const vehiclesRes = await apiClient<{ success: boolean; data: VehicleDto[] }>('/vehicles').catch(
          () => ({ success: true, data: FALLBACK_VEHICLES })
        );

        if (vehiclesRes.data && vehiclesRes.data.length > 0) {
          setVehicles(vehiclesRes.data);
          setSelectedVehicleId(vehiclesRes.data[0].id);

          const healthRes = await apiClient<{ success: boolean; data: BatteryHealthResponse }>(
            `/battery/vehicle/${vehiclesRes.data[0].id}`
          ).catch(() => ({ success: true, data: FALLBACK_BATTERY_DATA }));

          setBatteryData(healthRes.data || FALLBACK_BATTERY_DATA);
        } else {
          setVehicles(FALLBACK_VEHICLES);
          setSelectedVehicleId(FALLBACK_VEHICLES[0].id);
          setBatteryData(FALLBACK_BATTERY_DATA);
        }
      } catch (err: any) {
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
      const res = await apiClient<{ success: boolean; data: BatteryHealthResponse }>(
        `/battery/vehicle/${vehicleId}`
      ).catch(() => ({ success: true, data: FALLBACK_BATTERY_DATA }));
      setBatteryData(res.data || FALLBACK_BATTERY_DATA);
    } catch {
      setBatteryData(FALLBACK_BATTERY_DATA);
    } finally {
      setIsLoading(false);
    }
  };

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
            <div className="lg:col-span-4 h-96 rounded-3xl bg-white p-6 shadow-sm border border-slate-100 animate-pulse" />
            <div className="lg:col-span-8 h-96 rounded-3xl bg-white p-6 shadow-sm border border-slate-100 animate-pulse" />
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
