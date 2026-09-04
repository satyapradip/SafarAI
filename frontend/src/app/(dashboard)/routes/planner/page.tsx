'use client';

import React, { useState, useEffect, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams, useRouter } from 'next/navigation';
import { useQuery, useMutation } from '@tanstack/react-query';
import { apiClient } from '@/lib/api-client';
import { RoutePlanRequest, RoutePlanResponse, TripIntentResponse } from '@safarai/types';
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
  Sparkles,
  Calendar,
  Users,
  Wallet,
  Loader2,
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

function PlannerLoadingSkeleton() {
  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12 animate-pulse">
      <div className="h-28 rounded-3xl bg-slate-200" />
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="h-20 rounded-2xl bg-slate-200" />
        <div className="h-20 rounded-2xl bg-slate-200" />
        <div className="h-20 rounded-2xl bg-slate-200" />
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-4 h-96 rounded-2xl bg-slate-200" />
        <div className="lg:col-span-8 h-96 rounded-2xl bg-slate-200" />
      </div>
    </div>
  );
}

function RoutePlannerContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const intentSessionId = searchParams.get('intentSession');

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

  // Fetch Trip Intent Session if provided in query params
  const { data: intentData, isLoading: isIntentLoading } = useQuery({
    queryKey: ['tripIntent', intentSessionId],
    queryFn: async () => {
      if (!intentSessionId) return null;
      return await apiClient<TripIntentResponse>(`/trips/intent/${intentSessionId}`);
    },
    enabled: Boolean(intentSessionId),
  });

  // Synchronize hydrated intent into state
  useEffect(() => {
    if (!intentData) return;

    const { intent } = intentData;
    if (intent.origin && intent.destination) {
      setSelectedPresetId('custom-intent');
      setOrigin({
        latitude: intent.origin.latitude,
        longitude: intent.origin.longitude,
        name: intent.origin.name,
      });
      setDestination({
        latitude: intent.destination.latitude,
        longitude: intent.destination.longitude,
        name: intent.destination.name,
      });
    }

    if (intent.evParams) {
      setCurrentSocPercent(intent.evParams.startingSocPercent ?? 85);
      setSafetyMarginPercent(intent.evParams.targetArrivalSocPercent ?? 15);
      if (intent.evParams.acComfortLevel === 'ECO') {
        setTargetCabinTempC(24);
        setHvacActive(true);
      } else if (intent.evParams.acComfortLevel === 'MAX') {
        setTargetCabinTempC(19);
        setHvacActive(true);
      } else {
        setTargetCabinTempC(22);
        setHvacActive(true);
      }

      // Try matching vehicle model
      const matchingVehicle = vehicles.find((v) =>
        intent.evParams?.vehicleModel.toLowerCase().includes(v.model.toLowerCase())
      );
      if (matchingVehicle) {
        setSelectedVehicleId(matchingVehicle.id);
      }
    }

    if (intent.travelerCount) {
      setPayloadKg(intent.travelerCount * 70 + intent.travelerCount * 15);
    }
  }, [intentData, vehicles]);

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

  // Automatically trigger calculation on initial page load or parameter changes
  const triggerCalculation = () => {
    const batteryCapacity =
      intentData?.intent.evParams?.batteryCapacityKwh ??
      Number(activeVehicle.batteryCapacityKwh) ??
      50;

    planMutation.mutate({
      origin,
      destination,
      vehicleId: activeVehicle.id,
      currentSocPercent,
      batteryCapacityKwh: batteryCapacity,
      baseConsumptionKwhKm: Number(activeVehicle.baseConsumptionKwhKm) || 0.15,
      ambientTemperatureC,
      hvacActive,
      targetCabinTempC,
      payloadKg,
      safetyMarginPercent,
    });
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      triggerCalculation();
    }, 400);
    return () => clearTimeout(timer);
  }, [
    selectedPresetId,
    selectedVehicleId,
    origin,
    destination,
    currentSocPercent,
    ambientTemperatureC,
    hvacActive,
    targetCabinTempC,
    payloadKg,
    safetyMarginPercent,
  ]);

  const handleSelectPreset = (preset: PresetRoute) => {
    setSelectedPresetId(preset.id);
    setOrigin(preset.origin);
    setDestination(preset.destination);
  };

  const handleSelectPoint = (
    type: 'origin' | 'destination',
    coords: { latitude: number; longitude: number; name: string }
  ) => {
    setSelectedPresetId(''); // unselect preset button since custom point is chosen
    if (type === 'origin') {
      setOrigin(coords);
    } else {
      setDestination(coords);
    }
  };

  const handleClearIntent = () => {
    router.push('/routes/planner');
    setSelectedPresetId('mumbai-pune');
    setOrigin(PRESET_ROUTES[0].origin);
    setDestination(PRESET_ROUTES[0].destination);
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

      {/* Active Trip Wizard Intent Banner (Hydrated from Phase 2 Wizard) */}
      {isIntentLoading && (
        <div className="p-4 rounded-2xl bg-azure-50/80 border border-azure-200 flex items-center gap-3 text-azure-800 text-xs font-semibold animate-pulse">
          <Loader2 className="w-4 h-4 animate-spin text-azure-600" />
          <span>Hydrating route intent parameters from your Trip Wizard session...</span>
        </div>
      )}

      {intentData && (
        <div className="p-5 rounded-3xl bg-gradient-to-r from-emerald-500/10 via-azure-500/10 to-sky-500/10 border-2 border-slate-900 shadow-neo flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-400 text-slate-950 font-black text-[10px] tracking-wide uppercase border border-slate-900 shadow-xs">
                <Sparkles className="w-3 h-3" />
                Active Wizard Session
              </span>
              <span className="text-xs font-bold text-slate-700">
                {intentData.modeHeadline}
              </span>
            </div>

            <h2 className="text-base sm:text-lg font-black text-slate-900 flex flex-wrap items-center gap-2">
              <span>{intentData.intent.origin.name}</span>
              <span className="text-azure-600">→</span>
              <span>{intentData.intent.destination.name}</span>
            </h2>

            <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold text-slate-600">
              <span className="flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5 text-slate-500" />
                {intentData.intent.startDate} ({intentData.intent.durationDays} Days)
              </span>
              <span>•</span>
              <span className="flex items-center gap-1">
                <Users className="w-3.5 h-3.5 text-slate-500" />
                {intentData.intent.travelerCount} Travelers ({intentData.intent.groupType})
              </span>
              <span>•</span>
              <span className="flex items-center gap-1">
                <Wallet className="w-3.5 h-3.5 text-slate-500" />
                Budget: {intentData.intent.budgetTier}
              </span>
              {intentData.intent.interests && intentData.intent.interests.length > 0 && (
                <>
                  <span>•</span>
                  <span className="text-slate-500">
                    Interests: {intentData.intent.interests.join(', ')}
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 self-stretch md:self-auto shrink-0">
            <Link
              href="/trips/plan"
              className="px-4 py-2.5 rounded-2xl bg-white hover:bg-slate-100 text-slate-900 border-2 border-slate-900 font-bold text-xs flex items-center gap-1.5 shadow-neo-sm hover:shadow-neo active:translate-x-0.5 active:translate-y-0.5 transition-all"
            >
              <span>Modify Wizard</span>
            </Link>
            <button
              onClick={handleClearIntent}
              className="px-4 py-2.5 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white border-2 border-slate-900 font-bold text-xs flex items-center gap-1.5 shadow-neo-sm hover:shadow-neo active:translate-x-0.5 active:translate-y-0.5 transition-all"
              title="Switch to default preset routes"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Presets</span>
            </button>
          </div>
        </div>
      )}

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
                  {intentData?.intent.evParams?.batteryCapacityKwh ?? Number(activeVehicle.batteryCapacityKwh)} kWh Pack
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

            {/* HVAC Toggle & Target Cabin Temperature */}
            <div className="space-y-3 pt-2 border-t border-slate-800/80">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                  <Fan className="w-3.5 h-3.5 text-azure-400" /> Active Climate Control (AC)
                </span>
                <button
                  type="button"
                  onClick={() => setHvacActive(!hvacActive)}
                  className={`w-11 h-6 flex items-center rounded-full p-1 transition-colors ${
                    hvacActive ? 'bg-emerald-500' : 'bg-slate-800'
                  }`}
                >
                  <div
                    className={`bg-white w-4 h-4 rounded-full shadow-md transform transition-transform ${
                      hvacActive ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              {hvacActive && (
                <div className="space-y-1.5 pl-5 border-l-2 border-slate-800">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-400">Target Cabin Temp</span>
                    <span className="font-bold text-slate-200">{targetCabinTempC}°C</span>
                  </div>
                  <input
                    type="range"
                    min="18"
                    max="26"
                    step="1"
                    value={targetCabinTempC}
                    onChange={(e) => setTargetCabinTempC(Number(e.target.value))}
                    className="w-full h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-azure-500"
                  />
                  <div className="flex justify-between text-[10px] text-slate-500">
                    <span>18°C Chilled</span>
                    <span>22°C Comfortable</span>
                    <span>26°C Mild</span>
                  </div>
                </div>
              )}
            </div>

            {/* Extra Vehicle Payload (Luggage + Passengers) */}
            <div className="space-y-1.5 pt-2 border-t border-slate-800/80">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-300 flex items-center gap-1.5">
                  <Weight className="w-3.5 h-3.5 text-amber-400" /> Passenger & Cargo Weight
                </span>
                <span className="font-bold text-slate-200 text-[11px]">{payloadKg} kg</span>
              </div>
              <input
                type="range"
                min="0"
                max="600"
                step="25"
                value={payloadKg}
                onChange={(e) => setPayloadKg(Number(e.target.value))}
                className="w-full h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-amber-500"
              />
              <div className="flex justify-between text-[10px] text-slate-500">
                <span>0 kg (Solo Driver)</span>
                <span>300 kg (Family)</span>
                <span>600 kg (Max Load)</span>
              </div>
            </div>

            {/* Safety Reserve Margin */}
            <div className="space-y-1.5 pt-2 border-t border-slate-800/80">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-300 flex items-center gap-1.5">
                  <Shield className="w-3.5 h-3.5 text-purple-400" /> Battery Safety Buffer
                </span>
                <span className="font-bold text-purple-400 text-[11px]">{safetyMarginPercent}%</span>
              </div>
              <input
                type="range"
                min="5"
                max="30"
                step="5"
                value={safetyMarginPercent}
                onChange={(e) => setSafetyMarginPercent(Number(e.target.value))}
                className="w-full h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-purple-500"
              />
              <div className="flex justify-between text-[10px] text-slate-500">
                <span>5% Aggressive</span>
                <span>15% Recommended</span>
                <span>30% Conservative</span>
              </div>
            </div>
          </div>
        </div>

        {/* Visualizations Panel (Right 8 cols) */}
        <div className="lg:col-span-8 space-y-6">
          {/* Quick Stats Banner */}
          {plan && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-4 rounded-2xl bg-white border border-slate-200/90 shadow-soft-float">
                <div className="text-[10px] uppercase font-bold text-slate-600 flex items-center gap-1">
                  <Navigation className="w-3 h-3 text-azure-600" /> Total Distance
                </div>
                <div className="text-xl font-black text-slate-900 mt-1">
                  {plan.totalDistanceKm} <span className="text-xs font-semibold text-slate-600">km</span>
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-white border border-slate-200/90 shadow-soft-float">
                <div className="text-[10px] uppercase font-bold text-slate-600 flex items-center gap-1">
                  <Zap className="w-3 h-3 text-emerald-600" /> Net Energy
                </div>
                <div className="text-xl font-black text-slate-900 mt-1">
                  {plan.netEnergyConsumedKwh} <span className="text-xs font-semibold text-slate-600">kWh</span>
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-white border border-slate-200/90 shadow-soft-float">
                <div className="text-[10px] uppercase font-bold text-slate-600 flex items-center gap-1">
                  <Battery className="w-3 h-3 text-purple-600" /> Arrival SOC
                </div>
                <div
                  className={`text-xl font-black mt-1 flex items-center gap-1.5 ${
                    plan.projectedArrivalSocPercent < safetyMarginPercent
                      ? 'text-rose-600'
                      : 'text-slate-900'
                  }`}
                >
                  {plan.projectedArrivalSocPercent < safetyMarginPercent && (
                    <AlertTriangle className="w-4 h-4 text-rose-500 animate-pulse shrink-0" />
                  )}
                  <span>{plan.projectedArrivalSocPercent}%</span>
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-white border border-slate-200/90 shadow-soft-float">
                <div className="text-[10px] uppercase font-bold text-slate-600 flex items-center gap-1">
                  <TrendingDown className="w-3 h-3 text-cyan-600" /> Max Climb
                </div>
                <div className="text-xl font-black text-slate-900 mt-1">
                  +{plan.elevationProfile.totalElevationGainMeters}{' '}
                  <span className="text-xs font-semibold text-slate-600">m</span>
                </div>
              </div>
            </div>
          )}

          {/* Interactive Active Corridor & Pin Drop Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 p-4 bg-white border border-slate-200/90 rounded-2xl shadow-soft-float">
            <div className="flex flex-wrap items-center gap-4 text-xs">
              <div className="flex items-center gap-2">
                <span className="w-3 h-3 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.8)]"></span>
                <div>
                  <span className="text-[10px] uppercase font-extrabold text-slate-400 block">Start Point</span>
                  <span className="font-bold text-slate-800 line-clamp-1">{origin.name || `${origin.latitude.toFixed(4)}, ${origin.longitude.toFixed(4)}`}</span>
                </div>
              </div>

              <span className="text-slate-300 font-black">→</span>

              <div className="flex items-center gap-2">
                <span className="w-3 h-3 rounded-full bg-sky-500 shadow-[0_0_8px_rgba(14,165,233,0.8)]"></span>
                <div>
                  <span className="text-[10px] uppercase font-extrabold text-slate-400 block">Destination</span>
                  <span className="font-bold text-slate-800 line-clamp-1">{destination.name || `${destination.latitude.toFixed(4)}, ${destination.longitude.toFixed(4)}`}</span>
                </div>
              </div>
            </div>

            <button
              onClick={triggerCalculation}
              disabled={planMutation.isPending}
              className="px-4 py-2 rounded-xl bg-azure-600 hover:bg-azure-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-sm transition-all disabled:opacity-50"
            >
              <Navigation className="w-3.5 h-3.5" />
              <span>{planMutation.isPending ? 'Simulating...' : 'Recalculate Route'}</span>
            </button>
          </div>

          {/* Interactive Map Canvas */}
          <div className="relative rounded-3xl overflow-hidden border border-slate-200/90 shadow-soft-float bg-slate-900 min-h-[420px]">
            <DynamicRouteMap
              origin={origin}
              destination={destination}
              routeCoordinates={plan?.routePolylineGeoJson.coordinates}
              chargingStops={plan?.chargingStops}
              arrivalSocPercent={plan?.projectedArrivalSocPercent}
              onSelectPoint={handleSelectPoint}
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

          {/* Energy Breakdown */}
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

export default function RoutePlannerPage() {
  return (
    <Suspense fallback={<PlannerLoadingSkeleton />}>
      <RoutePlannerContent />
    </Suspense>
  );
}
