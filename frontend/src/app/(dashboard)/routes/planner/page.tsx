'use client';

import React, { useState, useEffect } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import { apiClient } from '@/lib/api-client';
import { RoutePlanRequest, RoutePlanResponse } from '@safarai/types';
import { DynamicRouteMap } from '@/components/map/DynamicRouteMap';
import { ElevationSocChart } from '@/components/route/ElevationSocChart';
import { ChargingRecommendationCard } from '@/components/route/ChargingRecommendationCard';
import { EnergyBreakdownCard } from '@/components/route/EnergyBreakdownCard';
import {
  Navigation,
  Car,
  Battery,
  Thermometer,
  Fan,
  Weight,
  Shield,
  Zap,
  TrendingDown,
  CheckCircle2,
  AlertTriangle,
  BookmarkPlus,
  RotateCcw,
} from 'lucide-react';

interface PresetRoute {
  id: string;
  name: string;
  desc: string;
  origin: { latitude: number; longitude: number; name: string };
  destination: { latitude: number; longitude: number; name: string };
}

const PRESET_ROUTES: PresetRoute[] = [
  {
    id: 'mumbai-pune',
    name: 'Mumbai BKC → Pune Hinjewadi',
    desc: '148 km • Mumbai-Pune Expressway & Bhor Ghats climb',
    origin: { latitude: 19.0657, longitude: 72.8688, name: 'Bandra Kurla Complex, Mumbai' },
    destination: { latitude: 18.5913, longitude: 73.7389, name: 'Hinjewadi Tech Park, Pune' },
  },
  {
    id: 'mumbai-lonavala',
    name: 'Mumbai Powai → Lonavala Resort',
    desc: '85 km • Khandala mountain elevation ascent',
    origin: { latitude: 19.129, longitude: 72.909, name: 'Powai Lake, Mumbai' },
    destination: { latitude: 18.7557, longitude: 73.4182, name: 'Lonavala Hill Resort' },
  },
  {
    id: 'mumbai-vashi',
    name: 'Bandra → Navi Mumbai Vashi',
    desc: '28 km • Urban commuter route',
    origin: { latitude: 19.0596, longitude: 72.8295, name: 'Bandra West, Mumbai' },
    destination: { latitude: 19.0771, longitude: 72.9986, name: 'Vashi Express Hub, Navi Mumbai' },
  },
];

interface VehicleOption {
  id: string;
  make: string;
  model: string;
  batteryCapacityKwh: number;
  usableCapacityKwh: number;
  baseConsumptionKwhKm: number;
  currentSocPercent: number;
}

const DEFAULT_VEHICLES: VehicleOption[] = [
  {
    id: '11111111-1111-1111-1111-111111111111',
    make: 'Tata Motors',
    model: 'Nexon EV Max',
    batteryCapacityKwh: 40.5,
    usableCapacityKwh: 38.0,
    baseConsumptionKwhKm: 0.145,
    currentSocPercent: 80,
  },
  {
    id: '22222222-2222-2222-2222-222222222222',
    make: 'Hyundai',
    model: 'Ioniq 5 Long Range',
    batteryCapacityKwh: 72.6,
    usableCapacityKwh: 70.0,
    baseConsumptionKwhKm: 0.160,
    currentSocPercent: 85,
  },
  {
    id: '33333333-3333-3333-3333-333333333333',
    make: 'Mahindra',
    model: 'XUV400 EL',
    batteryCapacityKwh: 39.4,
    usableCapacityKwh: 37.0,
    baseConsumptionKwhKm: 0.152,
    currentSocPercent: 45,
  },
];

export default function RoutePlannerPage() {
  // Route selection state
  const [selectedPresetId, setSelectedPresetId] = useState<string>('mumbai-pune');
  const [origin, setOrigin] = useState(PRESET_ROUTES[0].origin);
  const [destination, setDestination] = useState(PRESET_ROUTES[0].destination);

  // Vehicle state
  const [selectedVehicleId, setSelectedVehicleId] = useState<string>(DEFAULT_VEHICLES[0].id);

  // Journey parameters
  const [currentSocPercent, setCurrentSocPercent] = useState<number>(75);
  const [ambientTemperatureC, setAmbientTemperatureC] = useState<number>(28);
  const [hvacActive, setHvacActive] = useState<boolean>(true);
  const [targetCabinTempC, setTargetCabinTempC] = useState<number>(22);
  const [payloadKg, setPayloadKg] = useState<number>(150);
  const [safetyMarginPercent, setSafetyMarginPercent] = useState<number>(15);

  // Save trip notification feedback
  const [tripSavedMessage, setTripSavedMessage] = useState<string | null>(null);

  // Fetch available vehicles from backend
  const { data: dbVehicles } = useQuery({
    queryKey: ['vehicles'],
    queryFn: async () => {
      try {
        return await apiClient<VehicleOption[]>('/vehicles');
      } catch {
        return DEFAULT_VEHICLES;
      }
    },
  });

  const vehicles = dbVehicles && dbVehicles.length > 0 ? dbVehicles : DEFAULT_VEHICLES;
  const activeVehicle = vehicles.find((v) => v.id === selectedVehicleId) || vehicles[0];

  // Route Plan Mutation
  const planMutation = useMutation({
    mutationFn: async (payload: RoutePlanRequest) => {
      return await apiClient<RoutePlanResponse>('/routes/plan', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },
  });

  // Save Trip Mutation
  const saveTripMutation = useMutation({
    mutationFn: async (plan: RoutePlanResponse) => {
      const iceCost = Math.round(plan.totalDistanceKm * 8.5); // Approx ₹8.5/km ICE benchmark
      const evCost = Math.round(plan.netEnergyConsumedKwh * 18.0); // Approx ₹18/kWh EV charging
      const co2Saved = Math.round(plan.totalDistanceKm * 0.12 * 10) / 10; // ~120g CO2 saved per km

      return await apiClient('/trips', {
        method: 'POST',
        body: JSON.stringify({
          vehicleId: activeVehicle.id,
          startLocationName: origin.name,
          endLocationName: destination.name,
          startLatitude: origin.latitude,
          startLongitude: origin.longitude,
          endLatitude: destination.latitude,
          endLongitude: destination.longitude,
          distanceKm: plan.totalDistanceKm,
          durationMinutes: plan.totalDurationMinutes,
          energyUsedKwh: plan.netEnergyConsumedKwh,
          avgSpeedKmh: Math.round((plan.totalDistanceKm / (plan.totalDurationMinutes / 60)) * 10) / 10,
          costIncurred: evCost,
          iceCostBaseline: iceCost,
          co2SavedKg: co2Saved,
        }),
      });
    },
    onSuccess: () => {
      setTripSavedMessage('Trip successfully saved to your Journey History!');
      setTimeout(() => setTripSavedMessage(null), 4000);
    },
  });

  // Automatically trigger calculation on initial page load or preset change
  const triggerCalculation = () => {
    planMutation.mutate({
      origin,
      destination,
      vehicleId: activeVehicle.id,
      currentSocPercent,
      batteryCapacityKwh: Number(activeVehicle.batteryCapacityKwh) || 50,
      baseConsumptionKwhKm: Number(activeVehicle.baseConsumptionKwhKm) || 0.15,
      ambientTemperatureC,
      hvacActive,
      targetCabinTempC,
      payloadKg,
      safetyMarginPercent,
    });
  };

  useEffect(() => {
    triggerCalculation();
  }, [selectedPresetId, selectedVehicleId]);

  const handleSelectPreset = (preset: PresetRoute) => {
    setSelectedPresetId(preset.id);
    setOrigin(preset.origin);
    setDestination(preset.destination);
  };

  const plan = planMutation.data;

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12">
      {/* Header with Antigravity Glassmorphism and High Contrast */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-6 rounded-3xl bg-white/95 backdrop-blur-xl border border-slate-200/90 shadow-soft-float">
        <div>
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-azure-50 text-azure-600 border border-azure-200/60 shadow-xs">
              <Navigation className="w-5 h-5" />
            </div>
            <h1 className="text-2xl sm:text-3xl font-black text-slate-900 font-display tracking-tight">
              Route & Range Intelligence Planner
            </h1>
          </div>
          <p className="text-xs sm:text-sm text-slate-600 font-medium mt-1.5 max-w-2xl">
            Deterministic physics simulation: aerodynamic drag, temperature efficiency loss, elevation gradients, and corridor fast-chargers.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => triggerCalculation()}
            disabled={planMutation.isPending}
            className="flex items-center gap-2 px-5 py-3 rounded-2xl bg-gradient-to-r from-azure-600 to-sky-600 hover:from-azure-700 hover:to-sky-700 text-white font-black text-xs shadow-lg shadow-azure-600/25 transition-all active:scale-95 disabled:opacity-50"
          >
            <RotateCcw className={`w-4 h-4 ${planMutation.isPending ? 'animate-spin' : ''}`} />
            {planMutation.isPending ? 'Simulating Physics...' : 'Recalculate Journey'}
          </button>
        </div>
      </div>

      {/* Preset Route Selectors */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {PRESET_ROUTES.map((preset) => {
          const isSelected = selectedPresetId === preset.id;
          return (
            <button
              key={preset.id}
              onClick={() => handleSelectPreset(preset)}
              className={`antigravity-card p-4 rounded-2xl border text-left transition-all ${
                isSelected
                  ? 'bg-azure-50/95 border-azure-500 shadow-md shadow-azure-500/10 ring-2 ring-azure-500/30'
                  : 'bg-white border-slate-200/90 shadow-sm hover:border-slate-300 hover:bg-slate-50/80'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className={`text-xs font-black ${isSelected ? 'text-azure-950' : 'text-slate-900'}`}>{preset.name}</span>
                {isSelected && (
                  <span className="w-2.5 h-2.5 rounded-full bg-azure-600 animate-pulse"></span>
                )}
              </div>
              <p className={`text-[11px] font-medium mt-1.5 ${isSelected ? 'text-azure-800' : 'text-slate-600'}`}>{preset.desc}</p>
            </button>
          );
        })}
      </div>

      {/* Main Grid: Parameters on Left, Map & Visualizations on Right */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Parameters Configuration Panel (Left 4 cols) */}
        <div className="lg:col-span-4 space-y-5">
          <div className="bg-slate-900/70 backdrop-blur-xl border border-slate-800 rounded-2xl p-5 shadow-2xl space-y-5">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-2 border-b border-slate-800/80 pb-3">
              <Car className="w-4 h-4 text-emerald-400" />
              Vehicle & Environmental Parameters
            </h2>

            {/* Vehicle Selector */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-300 flex items-center justify-between">
                <span>Active Electric Vehicle</span>
                <span className="text-[10px] text-emerald-400 font-normal">
                  {Number(activeVehicle.batteryCapacityKwh)} kWh Pack
                </span>
              </label>
              <select
                value={selectedVehicleId}
                onChange={(e) => setSelectedVehicleId(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 text-xs text-slate-200 focus:outline-none focus:border-emerald-500 transition-colors"
              >
                {vehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.make} {v.model} ({Number(v.batteryCapacityKwh)} kWh)
                  </option>
                ))}
              </select>
            </div>

            {/* Starting SOC Slider */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-300 flex items-center gap-1.5">
                  <Battery className="w-3.5 h-3.5 text-emerald-400" /> Starting Battery SOC
                </span>
                <span
                  className={`font-black px-2 py-0.5 rounded text-[11px] ${
                    currentSocPercent < 25
                      ? 'bg-rose-500/20 text-rose-300'
                      : currentSocPercent < 50
                      ? 'bg-amber-500/20 text-amber-300'
                      : 'bg-emerald-500/20 text-emerald-300'
                  }`}
                >
                  {currentSocPercent}%
                </span>
              </div>
              <input
                type="range"
                min="10"
                max="100"
                step="1"
                value={currentSocPercent}
                onChange={(e) => setCurrentSocPercent(Number(e.target.value))}
                className="w-full h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-emerald-500"
              />
              <div className="flex justify-between text-[10px] text-slate-500">
                <span>10% Reserve</span>
                <span>50%</span>
                <span>100% Full</span>
              </div>
            </div>

            {/* Ambient Temperature Slider */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-300 flex items-center gap-1.5">
                  <Thermometer className="w-3.5 h-3.5 text-cyan-400" /> Ambient Temperature
                </span>
                <span className="font-bold text-slate-200 text-[11px]">{ambientTemperatureC}°C</span>
              </div>
              <input
                type="range"
                min="-10"
                max="45"
                step="1"
                value={ambientTemperatureC}
                onChange={(e) => setAmbientTemperatureC(Number(e.target.value))}
                className="w-full h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-cyan-500"
              />
              <div className="flex justify-between text-[10px] text-slate-500">
                <span>-10°C Cold</span>
                <span>25°C Optimal</span>
                <span>45°C Extreme Heat</span>
              </div>
            </div>

            {/* HVAC Climate Controls */}
            <div className="p-3 bg-slate-950/80 rounded-xl border border-slate-800 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                  <Fan className="w-3.5 h-3.5 text-teal-400" /> Climate Control (AC / Heat Pump)
                </span>
                <button
                  type="button"
                  onClick={() => setHvacActive(!hvacActive)}
                  className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${
                    hvacActive ? 'bg-emerald-500' : 'bg-slate-700'
                  }`}
                >
                  <span
                    className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                      hvacActive ? 'translate-x-4' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>

              {hvacActive && (
                <div className="pt-2 border-t border-slate-800/80 space-y-1">
                  <div className="flex items-center justify-between text-[11px] text-slate-400">
                    <span>Cabin Target Setpoint</span>
                    <span className="font-bold text-slate-200">{targetCabinTempC}°C</span>
                  </div>
                  <input
                    type="range"
                    min="16"
                    max="28"
                    step="1"
                    value={targetCabinTempC}
                    onChange={(e) => setTargetCabinTempC(Number(e.target.value))}
                    className="w-full h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-teal-500"
                  />
                </div>
              )}
            </div>

            {/* Cargo / Passenger Weight & Safety Margin */}
            <div className="grid grid-cols-2 gap-3 pt-1">
              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-slate-400 flex items-center gap-1">
                  <Weight className="w-3 h-3 text-slate-500" /> Payload (kg)
                </label>
                <input
                  type="number"
                  min="0"
                  max="600"
                  step="25"
                  value={payloadKg}
                  onChange={(e) => setPayloadKg(Number(e.target.value))}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-200"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-slate-400 flex items-center gap-1">
                  <Shield className="w-3 h-3 text-slate-500" /> Reserve Buffer
                </label>
                <select
                  value={safetyMarginPercent}
                  onChange={(e) => setSafetyMarginPercent(Number(e.target.value))}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2 py-1.5 text-xs text-slate-200"
                >
                  <option value={10}>10% Aggressive</option>
                  <option value={15}>15% Standard</option>
                  <option value={20}>20% Conservative</option>
                </select>
              </div>
            </div>

            {/* Primary Action Button */}
            <button
              onClick={() => triggerCalculation()}
              disabled={planMutation.isPending}
              className="w-full py-3 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 font-extrabold text-xs shadow-lg shadow-emerald-500/20 transition-all active:scale-95 disabled:opacity-50"
            >
              {planMutation.isPending ? 'Simulating Energy Curves...' : 'Calculate Journey Plan'}
            </button>
          </div>
        </div>

        {/* Visualizations & Interactive Map (Right 8 cols) */}
        <div className="lg:col-span-8 space-y-6">
          {/* Summary KPI Banner */}
          {plan && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-4 bg-slate-900/70 border border-slate-800 rounded-xl space-y-1 shadow-lg">
                <div className="text-[10px] text-slate-500 uppercase font-bold tracking-wider flex items-center gap-1">
                  <Navigation className="w-3 h-3 text-emerald-400" /> Distance
                </div>
                <div className="text-xl font-black text-slate-100">{plan.totalDistanceKm} km</div>
                <div className="text-[10px] text-slate-400">~{plan.totalDurationMinutes} mins drive</div>
              </div>

              <div className="p-4 bg-slate-900/70 border border-slate-800 rounded-xl space-y-1 shadow-lg">
                <div className="text-[10px] text-slate-500 uppercase font-bold tracking-wider flex items-center gap-1">
                  <Zap className="w-3 h-3 text-amber-400" /> Energy Used
                </div>
                <div className="text-xl font-black text-slate-100">{plan.netEnergyConsumedKwh} kWh</div>
                <div className="text-[10px] text-slate-400">
                  {Math.round((plan.netEnergyConsumedKwh / plan.totalDistanceKm) * 1000)} Wh/km
                </div>
              </div>

              <div className="p-4 bg-slate-900/70 border border-slate-800 rounded-xl space-y-1 shadow-lg">
                <div className="text-[10px] text-slate-500 uppercase font-bold tracking-wider flex items-center gap-1">
                  <TrendingDown className="w-3 h-3 text-cyan-400" /> Arrival SOC
                </div>
                <div
                  className={`text-xl font-black ${
                    plan.projectedArrivalSocPercent < safetyMarginPercent
                      ? 'text-rose-400'
                      : plan.projectedArrivalSocPercent < 30
                      ? 'text-amber-400'
                      : 'text-emerald-400'
                  }`}
                >
                  {plan.projectedArrivalSocPercent}%
                </div>
                <div className="text-[10px] text-slate-400">Departs at {plan.departureSocPercent}%</div>
              </div>

              <div className="p-4 bg-slate-900/70 border border-slate-800 rounded-xl space-y-1 shadow-lg flex flex-col justify-between">
                <div className="text-[10px] text-slate-500 uppercase font-bold tracking-wider">
                  Journey Status
                </div>
                {plan.isChargingRequired ? (
                  <div className="flex items-center gap-1.5 text-amber-400 text-xs font-bold">
                    <AlertTriangle className="w-4 h-4" /> Stop Required
                  </div>
                ) : (
                  <div className="flex items-center gap-1.5 text-emerald-400 text-xs font-bold">
                    <CheckCircle2 className="w-4 h-4" /> Reachable Direct
                  </div>
                )}
                <div className="text-[10px] text-slate-500">
                  {plan.chargingStops.length} stop recommendation
                </div>
              </div>
            </div>
          )}

          {/* Interactive Leaflet Map */}
          <div className="h-[460px]">
            <DynamicRouteMap
              origin={origin}
              destination={destination}
              routeCoordinates={plan?.routePolylineGeoJson.coordinates}
              chargingStops={plan?.chargingStops}
              arrivalSocPercent={plan?.projectedArrivalSocPercent}
            />
          </div>

          {/* Recommended Charging Stop Card (if stops exist) */}
          {plan && plan.chargingStops.length > 0 && (
            <ChargingRecommendationCard stops={plan.chargingStops} />
          )}

          {/* Synchronized Elevation & SOC Degradation Profile Chart */}
          {plan && (
            <ElevationSocChart
              waypoints={plan.waypoints}
              safetyMarginPercent={safetyMarginPercent}
            />
          )}

          {/* Energy Breakdown Breakdown */}
          {plan && (
            <EnergyBreakdownCard
              totalDistanceKm={plan.totalDistanceKm}
              netEnergyConsumedKwh={plan.netEnergyConsumedKwh}
              breakdown={plan.breakdown}
            />
          )}

          {/* Trip Actions Banner */}
          {plan && (
            <div className="p-4 bg-slate-900/80 backdrop-blur-xl border border-slate-800 rounded-2xl flex flex-col sm:flex-row items-center justify-between gap-4">
              <div>
                <div className="text-xs font-bold text-slate-200">
                  Journey plan ready for navigation
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  Save this route to your trip logs or start real-time telemetry tracking.
                </div>
              </div>

              <div className="flex items-center gap-3 w-full sm:w-auto">
                <button
                  onClick={() => saveTripMutation.mutate(plan)}
                  disabled={saveTripMutation.isPending}
                  className="flex-1 sm:flex-initial flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-xs border border-slate-700 transition-all active:scale-95 disabled:opacity-50"
                >
                  <BookmarkPlus className="w-4 h-4 text-emerald-400" />
                  {saveTripMutation.isPending ? 'Saving...' : 'Save Trip Plan'}
                </button>
              </div>
            </div>
          )}

          {/* Toast Notification */}
          {tripSavedMessage && (
            <div className="p-3.5 bg-emerald-500/20 border border-emerald-500/40 rounded-xl text-xs font-semibold text-emerald-300 flex items-center gap-2 animate-fade-in shadow-xl">
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              {tripSavedMessage}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
