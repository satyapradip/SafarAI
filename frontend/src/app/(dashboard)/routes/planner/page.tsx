'use client';

import React, { useState, useEffect, useMemo, useRef, useCallback, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams, useRouter } from 'next/navigation';
import { useQuery, useMutation } from '@tanstack/react-query';
import { apiClient, ApiError } from '@/lib/api-client';
import {
  ARCHITECTURE_POLICY_DEFAULTS,
  CONNECTOR_TYPES,
  RoutePlanRequest,
  RoutePlanResponse,
  TripIntentResponse,
  deriveChargingUiState,
  plannerOptionalRequestFields,
  resolvedPolicyDisplay,
  type ConnectorType,
} from '@safarai/types';
import { DynamicRouteMap } from '@/components/map/DynamicRouteMap';
import { ElevationSocChart } from '@/components/route/ElevationSocChart';
import { estimatedChargingNeeded } from '@/lib/trip-results';
import { ChargingPlanCard } from '@/components/route/ChargingPlanCard';
import { EnergyBreakdownCard } from '@/components/route/EnergyBreakdownCard';
import { DiscoveryPanel } from '@/components/station/DiscoveryPanel';
import { SafetyRadarBadge } from '@/components/safety/SafetyRadarBadge';
import { RoutePlannerSkeleton } from '@/components/ui/skeletons/RoutePlannerSkeleton';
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
  AlertTriangle,
  BookmarkPlus,
  RotateCcw,
  Sparkles,
  Calendar,
  Users,
  Wallet,
  Loader2,
  MapPin,
  Flag,
  ArrowLeftRight,
  Search,
  X,
} from 'lucide-react';

/**
 * Whether the plan's energy estimate includes terrain. A missing assessment (older backend) is
 * treated as not modelled, so an unconfirmed estimate is never shown as reliable.
 */
function terrainModelled(plan: RoutePlanResponse): boolean {
  return plan.energyAssessment?.terrain === 'MODELLED';
}

/** The charging decision; UNKNOWN unless the backend decided it with terrain modelled. */
function chargingRequirement(plan: RoutePlanResponse): 'REQUIRED' | 'NOT_REQUIRED' | 'UNKNOWN' {
  return terrainModelled(plan) ? plan.energyAssessment.chargingRequirement : 'UNKNOWN';
}

/** Display names for the canonical connector types. */
const CONNECTOR_LABELS: Readonly<Record<ConnectorType, string>> = {
  CCS2: 'CCS2',
  TYPE2: 'Type 2',
  CHADEMO: 'CHAdeMO',
  AC_TYPE1: 'Type 1',
  GB_T: 'GB/T',
};

/** Plain-language message for a failed route plan, keyed by the backend's canonical route codes. */
function routeErrorMessage(error: unknown): string {
  const code = error instanceof ApiError ? error.code : null;
  switch (code) {
    case 'NO_ROUTE_FOUND':
      return 'No drivable route exists between these points. Check the start and destination.';
    case 'ROUTE_PROVIDER_UNAVAILABLE':
      return 'The routing service is temporarily unavailable. Please try again shortly.';
    case 'INVALID_PROVIDER_RESPONSE':
      return 'The routing service returned an unusable route, so none is shown. Please try again.';
    case 'PROVIDER_NOT_CONFIGURED':
      return 'Route planning is not available on this server: no routing provider is configured.';
    default:
      return error instanceof Error && error.message ? error.message : 'The route could not be calculated.';
  }
}

interface PresetRoute {
  id: string;
  name: string;
  desc: string;
  origin: { latitude: number; longitude: number; name: string };
  destination: { latitude: number; longitude: number; name: string };
}

import {
  COMPREHENSIVE_INDIAN_HUBS,
  searchLocationsDynamic,
  LocationHub,
} from '@/lib/geocoding';
import { isValidLatLng } from '@/lib/place-coordinates';
import { PLANNER_SESSION_REQUIRED, plannerItineraryHref, plannerLiveHref } from '@/lib/trip-navigation';
import { EV_FACTS_REQUIRED, SOC_REQUIRED, parsePositiveInput, parseSocInput, plannerVehicleFields } from '@/lib/ev-inputs';

const PRESET_ROUTES: PresetRoute[] = [
  {
    id: 'mumbai-pune',
    name: 'Mumbai BKC → Pune Hinjewadi',
    desc: '148 km • Mumbai-Pune Expressway & Bhor Ghats climb',
    origin: { latitude: 19.0657, longitude: 72.8688, name: 'Bandra Kurla Complex, Mumbai' },
    destination: { latitude: 18.5913, longitude: 73.7389, name: 'Hinjewadi Tech Park, Pune' },
  },
  {
    id: 'kolkata-goa',
    name: 'Kolkata Howrah → North Goa Panaji',
    desc: '2,150 km • Grand East-to-West Coastal & Deccan Expressway Odyssey',
    origin: { latitude: 22.5892, longitude: 88.3433, name: 'Kolkata Howrah Station' },
    destination: { latitude: 15.4909, longitude: 73.8278, name: 'Goa Panaji City' },
  },
  {
    id: 'mumbai-goa',
    name: 'Mumbai BKC → Goa Panaji',
    desc: '585 km • Scenic NH 66 Coastal Konkan Expressway',
    origin: { latitude: 19.0657, longitude: 72.8688, name: 'Bandra Kurla Complex, Mumbai' },
    destination: { latitude: 15.4909, longitude: 73.8278, name: 'Goa Panaji City' },
  },
  {
    id: 'bengaluru-mysuru',
    name: 'Bengaluru → Mysuru Palace',
    desc: '144 km • 10-lane expressway & highway fast hubs',
    origin: { latitude: 12.9784, longitude: 77.6408, name: 'Indiranagar, Bengaluru' },
    destination: { latitude: 12.3051, longitude: 76.6551, name: 'Mysuru Palace Gate' },
  },
  {
    id: 'delhi-agra',
    name: 'Delhi CP → Agra Taj',
    desc: '210 km • Yamuna Expressway high-speed corridor',
    origin: { latitude: 28.6304, longitude: 77.2177, name: 'Connaught Place, New Delhi' },
    destination: { latitude: 27.1751, longitude: 78.0421, name: 'Taj East Gate, Agra' },
  },
  {
    id: 'delhi-jaipur',
    name: 'Delhi Aerocity → Jaipur Pink City',
    desc: '268 km • Delhi-Mumbai Expressway NH48',
    origin: { latitude: 28.5501, longitude: 77.1215, name: 'Aerocity, New Delhi' },
    destination: { latitude: 26.9124, longitude: 75.7873, name: 'MI Road, Jaipur' },
  },
  {
    id: 'pune-goa',
    name: 'Pune Hinjewadi → North Goa Panaji',
    desc: '440 km • Western Ghats descent & coastal corridor',
    origin: { latitude: 18.5913, longitude: 73.7389, name: 'Hinjewadi, Pune' },
    destination: { latitude: 15.4909, longitude: 73.8278, name: 'Panaji City, Goa' },
  },
  {
    id: 'mumbai-lonavala',
    name: 'Mumbai Powai → Lonavala Resort',
    desc: '85 km • Khandala mountain elevation ascent',
    origin: { latitude: 19.129, longitude: 72.909, name: 'Powai Lake, Mumbai' },
    destination: { latitude: 18.7557, longitude: 73.4182, name: 'Lonavala Hill Resort' },
  },
];

/** One of the signed-in traveler's own vehicles (GET /vehicles). Only its rated capacity is read. */
interface VehicleOption {
  id: string;
  make: string;
  model: string;
  batteryCapacityKwh: number;
}

function PlannerLoadingSkeleton() {
  return <RoutePlannerSkeleton />;
}

function RoutePlannerContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const intentSessionId = searchParams.get('intentSession');
  // A corridor link (e.g. from the landing page) names one of the presets below; unknown ids are ignored.
  const initialPreset = PRESET_ROUTES.find((p) => p.id === searchParams.get('preset')) ?? PRESET_ROUTES[0];

  // Route selection state
  const [selectedPresetId, setSelectedPresetId] = useState<string>(initialPreset.id);
  const [origin, setOrigin] = useState(initialPreset.origin);
  const [destination, setDestination] = useState(initialPreset.destination);
  const [originQuery, setOriginQuery] = useState<string>(initialPreset.origin.name);
  const [destQuery, setDestQuery] = useState<string>(initialPreset.destination.name);
  const [activeDropdown, setActiveDropdown] = useState<'origin' | 'destination' | null>(null);

  // Dynamic geocoding search results
  const [originResults, setOriginResults] = useState<LocationHub[]>(COMPREHENSIVE_INDIAN_HUBS.slice(0, 15));
  const [destResults, setDestResults] = useState<LocationHub[]>(COMPREHENSIVE_INDIAN_HUBS.slice(0, 15));
  const [isSearchingOrigin, setIsSearchingOrigin] = useState(false);
  const [isSearchingDest, setIsSearchingDest] = useState(false);

  // Debounced dynamic location search for Origin
  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    setIsSearchingOrigin(true);

    const timer = setTimeout(async () => {
      try {
        const results = await searchLocationsDynamic(originQuery, controller.signal);
        if (active) {
          setOriginResults(results);
          setIsSearchingOrigin(false);
        }
      } catch {
        if (active) setIsSearchingOrigin(false);
      }
    }, 200);

    return () => {
      active = false;
      controller.abort();
      clearTimeout(timer);
    };
  }, [originQuery]);

  // Debounced dynamic location search for Destination
  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    setIsSearchingDest(true);

    const timer = setTimeout(async () => {
      try {
        const results = await searchLocationsDynamic(destQuery, controller.signal);
        if (active) {
          setDestResults(results);
          setIsSearchingDest(false);
        }
      } catch {
        if (active) setIsSearchingDest(false);
      }
    }, 200);

    return () => {
      active = false;
      controller.abort();
      clearTimeout(timer);
    };
  }, [destQuery]);

  // Vehicle state
  // R1-G5 (D5): '' = facts typed below. Only the traveler's own saved vehicles are listed; none is invented.
  const [selectedVehicleId, setSelectedVehicleId] = useState<string>('');
  const [typedCapacityKwh, setTypedCapacityKwh] = useState<number | null>(null);
  const [typedConsumptionKwhKm, setTypedConsumptionKwhKm] = useState<number | null>(null);
  // What is missing before a plan can be requested; nothing is defaulted to fill it.
  const [plannerMissing, setPlannerMissing] = useState<Array<'batteryCapacityKwh' | 'currentSocPercent'>>([]);

  // Journey parameters
  // Entered for this trip; no starting value (previously 75 %), and a saved vehicle's stored SOC is never used.
  const [currentSocPercent, setCurrentSocPercent] = useState<number | null>(null);
  const [ambientTemperatureC, setAmbientTemperatureC] = useState<number>(28);
  const [hvacActive, setHvacActive] = useState<boolean>(true);
  const [targetCabinTempC, setTargetCabinTempC] = useState<number>(22);
  const [payloadKg, setPayloadKg] = useState<number>(150);
  const [conditionsConfirmed, setConditionsConfirmed] = useState(false);
  // Reserve the user explicitly chose; null = the configured system default (sent as nothing, DEC-054).
  const [reserveOverride, setReserveOverride] = useState<number | null>(null);
  // Connectors the user explicitly selected; empty = unknown. Never pre-filled (DEC-052).
  const [selectedConnectors, setSelectedConnectors] = useState<ConnectorType[]>([]);
  const connectorFieldsetRef = useRef<HTMLFieldSetElement>(null);


  // Fetch available vehicles from backend
  const { data: dbVehicles } = useQuery({
    queryKey: ['vehicles'],
    queryFn: async () => {
      try {
        return await apiClient<VehicleOption[]>('/vehicles');
      } catch {
        // No list: no saved vehicle is offered, and none is invented.
        return [];
      }
    },
  });

  const vehicles = useMemo(() => dbVehicles ?? [], [dbVehicles]);
  const activeVehicle = vehicles.find((v) => v.id === selectedVehicleId) ?? null;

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
      setOriginQuery(intent.origin.name);
      setDestQuery(intent.destination.name);
      setSelectedPresetId('');
    }

    if (intent.evParams) {
      // The SOC the traveler entered in the wizard; never a fallback value.
      setCurrentSocPercent(intent.evParams.startingSocPercent);
      // The intent's target arrival SOC is not the minimum reserve, so it does not pre-fill the reserve.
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
    onSuccess: (data) => {
      try {
        localStorage.setItem(
          'safarai_last_active_trip',
          JSON.stringify({
            originName: origin.name,
            destinationName: destination.name,
            destName: destination.name,
            originCoords: [origin.latitude, origin.longitude],
            destCoords: [destination.latitude, destination.longitude],
            originLat: origin.latitude,
            originLng: origin.longitude,
            destLat: destination.latitude,
            destLng: destination.longitude,
            corridorName: `${origin.name} ➔ ${destination.name}`,
            totalDistanceKm: data.totalDistanceKm,
            distanceKm: data.totalDistanceKm,
            totalDurationMinutes: data.totalDurationMinutes,
            durationMinutes: data.totalDurationMinutes,
            mode: 'EV',
          })
        );
        window.dispatchEvent(new Event('safarai_active_trip_updated'));
      } catch {
        // Best-effort: storage may be full or blocked; the plan itself is unaffected.
      }
    },
  });

  // R1-G6: no save-trip call. The only trip store is the legacy completed-trip log (DEC-045: its metrics
  // are NOT NULL and it cannot hold a planned trip), so saving a plan wrote planned estimates (energy, a
  // ₹18/kWh cost, a ₹8.5/km ICE baseline, 120 g/km CO2) as a COMPLETED trip. Saving plans waits for trip-plan
  // persistence.

  // Automatically trigger calculation on initial page load or parameter changes. Every value read
  // below is a dependency; `mutate` is stable (TanStack Query), so the callback changes only when
  // a planning input does.
  const mutatePlan = planMutation.mutate;
  const resetPlan = planMutation.reset;
  const triggerCalculation = useCallback(() => {
    if (!conditionsConfirmed) {
      resetPlan();
      return;
    }
    // R1-G5 (D5): only explicit facts (no 50 kWh, 0.15 kWh/km or 75 % fallback, no invented vehicle id).
    const vehicle = plannerVehicleFields({
      savedVehicleId: activeVehicle ? activeVehicle.id : null,
      intentCapacityKwh: intentData?.intent.evParams?.batteryCapacityKwh ?? null,
      typedCapacityKwh,
      typedConsumptionKwhKm,
      startingSocPercent: currentSocPercent,
    });
    if (!vehicle.ok) {
      setPlannerMissing(vehicle.missing);
      resetPlan();
      return;
    }
    setPlannerMissing([]);

    mutatePlan({
      origin,
      destination,
      ...vehicle.fields,
      ambientTemperatureC,
      hvacActive,
      targetCabinTempC,
      payloadKg,
      // Reserve and connectors only when the user supplied them.
      ...plannerOptionalRequestFields({ reserveOverride, selectedConnectors }),
    });
  }, [
    mutatePlan,
    resetPlan,
    conditionsConfirmed,
    intentData,
    activeVehicle,
    typedCapacityKwh,
    typedConsumptionKwhKm,
    origin,
    destination,
    currentSocPercent,
    ambientTemperatureC,
    hvacActive,
    targetCabinTempC,
    payloadKg,
    reserveOverride,
    selectedConnectors,
  ]);

  // Debounced: recalculate 400 ms after the last planning-input change.
  useEffect(() => {
    const timer = setTimeout(() => {
      triggerCalculation();
    }, 400);
    return () => clearTimeout(timer);
  }, [triggerCalculation]);

  const handleSelectPreset = (preset: PresetRoute) => {
    setSelectedPresetId(preset.id);
    setOrigin(preset.origin);
    setDestination(preset.destination);
    setOriginQuery(preset.origin.name);
    setDestQuery(preset.destination.name);
    setActiveDropdown(null);
  };

  const handleSwapLocations = () => {
    const prevOrigin = { ...origin };
    const prevDest = { ...destination };
    setOrigin(prevDest);
    setDestination(prevOrigin);
    setOriginQuery(prevDest.name);
    setDestQuery(prevOrigin.name);
    setSelectedPresetId('');
  };

  const handleSelectCity = (type: 'origin' | 'destination', hub: LocationHub) => {
    // A place without valid coordinates is never a trip endpoint (no 0,0 or default point).
    if (!isValidLatLng(hub)) return;
    const point = {
      latitude: hub.latitude,
      longitude: hub.longitude,
      name: hub.name,
    };
    if (type === 'origin') {
      setOrigin(point);
      setOriginQuery(hub.name);
    } else {
      setDestination(point);
      setDestQuery(hub.name);
    }
    setActiveDropdown(null);
    setSelectedPresetId('');
  };

  const handleOriginKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && originResults.length > 0) {
      e.preventDefault();
      handleSelectCity('origin', originResults[0]);
    }
  };

  const handleDestKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && destResults.length > 0) {
      e.preventDefault();
      handleSelectCity('destination', destResults[0]);
    }
  };

  const handleOriginBlur = () => {
    setTimeout(() => {
      if (originQuery && originQuery.trim() !== origin.name && originResults.length > 0) {
        handleSelectCity('origin', originResults[0]);
      }
    }, 250);
  };

  const handleDestBlur = () => {
    setTimeout(() => {
      if (destQuery && destQuery.trim() !== destination.name && destResults.length > 0) {
        handleSelectCity('destination', destResults[0]);
      }
    }, 250);
  };

  const handleSelectPoint = (
    type: 'origin' | 'destination',
    coords: { latitude: number; longitude: number; name: string }
  ) => {
    // Map clicks are not wrapped by Leaflet (a panned world copy can give |longitude| > 180), so a
    // clicked point is validated like a search result before it becomes a trip endpoint.
    if (!isValidLatLng(coords)) return;
    setSelectedPresetId(''); // unselect preset button since custom point is chosen
    if (type === 'origin') {
      setOrigin(coords);
      setOriginQuery(coords.name);
    } else {
      setDestination(coords);
      setDestQuery(coords.name);
    }
  };

  const handleClearIntent = () => {
    router.push('/routes/planner');
    setSelectedPresetId('mumbai-pune');
    setOrigin(PRESET_ROUTES[0].origin);
    setDestination(PRESET_ROUTES[0].destination);
    setOriginQuery(PRESET_ROUTES[0].origin.name);
    setDestQuery(PRESET_ROUTES[0].destination.name);
    setActiveDropdown(null);
  };

  const plan = planMutation.data;
  const needsChargeEstimate = estimatedChargingNeeded(plan);

  // Charging comes from the canonical section only (DEC-051, DEC-054), never from legacy `chargingStops`.
  // The planner sends the selected stored vehicle and the user's own inputs, so its inputs are confirmed.
  const chargingUiState = useMemo(
    () =>
      plan
        ? deriveChargingUiState({
            charging: plan.charging,
            energyAssessment: plan.energyAssessment,
            planningPolicy: plan.planningPolicy,
            vehicleInputsConfirmed: true,
          })
        : null,
    [plan],
  );

  // What the backend actually used (DEC-051): thresholds and their provenance are read back, never assumed.
  const resolvedPolicy = plan ? resolvedPolicyDisplay(plan.planningPolicy) : null;
  const resolvedReserve = resolvedPolicy?.minimumArrivalSocPercent ?? null;
  // Slider position only: before any response the architecture default is shown, labelled "System default".
  const reserveSliderValue =
    reserveOverride ?? resolvedReserve?.value ?? ARCHITECTURE_POLICY_DEFAULTS.minimumArrivalSocPercent;

  const toggleConnector = (connector: ConnectorType) =>
    setSelectedConnectors((current) =>
      current.includes(connector) ? current.filter((c) => c !== connector) : [...current, connector],
    );

  const focusConnectorInput = () => {
    connectorFieldsetRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    connectorFieldsetRef.current?.querySelector('input')?.focus();
  };

  // Links exist only for a real trip session from the setup wizard; never a placeholder trip id.
  const itineraryHref = plannerItineraryHref(intentSessionId, origin, destination);
  const liveHref = plan ? plannerLiveHref(intentSessionId, origin, destination, plan) : null;

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12">
      {/* Header with Antigravity Glassmorphism and High Contrast */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 pb-5 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-azure-50 text-azure-600 border border-azure-200/60 shadow-xs">
              <Navigation className="w-5 h-5" />
            </div>
            <h1 className="font-display text-[clamp(1.75rem,3vw,2.6rem)] font-semibold tracking-tight leading-tight text-slate-900">
              Route and range
            </h1>
          </div>
          <p className="text-xs sm:text-sm text-slate-600 font-medium mt-1.5 max-w-2xl">
            Explore how temperature, elevation and driving conditions affect your estimated range.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => triggerCalculation()}
            disabled={planMutation.isPending}
            className="flex min-h-12 items-center gap-2 rounded-control bg-action px-5 py-3 text-sm font-semibold text-white shadow-raised transition duration-300 ease-standard hover:bg-action-pressed active:scale-[0.98] disabled:opacity-50"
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
        <div className="flex flex-col items-start justify-between gap-4 rounded-panel border border-slate-200 bg-surface p-5 shadow-raised md:flex-row md:items-center">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-pill bg-azure-500/10 px-2.5 py-1 text-xs font-semibold text-azure-700">
                <Sparkles className="w-3 h-3" />
                Active trip plan
              </span>
              <span className="text-xs font-bold text-slate-700">
                {intentData.modeHeadline}
              </span>
            </div>

            <h2 className="flex flex-wrap items-center gap-2 font-display text-base font-semibold text-slate-900 sm:text-lg">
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
              className="flex min-h-12 items-center gap-1.5 rounded-control border border-slate-200 bg-surface px-4 py-2.5 text-sm font-semibold text-slate-900 transition duration-300 ease-standard hover:bg-slate-100 active:scale-[0.98]"
            >
              <span>Edit trip plan</span>
            </Link>
            <button
              onClick={handleClearIntent}
              className="flex min-h-12 items-center gap-1.5 rounded-control bg-action px-4 py-2.5 text-sm font-semibold text-white transition duration-300 ease-standard hover:bg-action-pressed active:scale-[0.98]"
              title="Switch to default preset routes"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Presets</span>
            </button>
          </div>
        </div>
      )}

      {/* Dynamic Location Search & Journey Corridor Bar */}
      <div className="p-4 sm:p-6 rounded-3xl bg-surface/95 backdrop-blur-xl border border-slate-200/90 shadow-soft-float space-y-4 relative">
        {/* Click outside overlay to dismiss dropdowns */}
        {activeDropdown && (
          <div
            className="fixed inset-0 z-40"
            onClick={() => setActiveDropdown(null)}
          />
        )}

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <div className="p-1.5 rounded-xl bg-azure-50 text-azure-600 border border-azure-200/50">
              <Search className="w-4 h-4" />
            </div>
            <span className="text-xs font-black uppercase tracking-wider text-slate-800">
              Journey Origin & Destination
            </span>
          </div>
          <span className="text-[11px] text-slate-500 font-medium">
            Search any Indian city or click points directly on the interactive map
          </span>
        </div>

        {/* Input Rows: Origin, Swap, Destination */}
        <div className="grid grid-cols-1 md:grid-cols-[1fr,auto,1fr] items-center gap-3 relative z-40">
          {/* Origin Search */}
          <div className="relative">
            <label htmlFor="range-start" className="text-xs font-semibold text-emerald-700 block mb-1">
              Starting Location (Origin)
            </label>
            <div className="relative flex items-center">
              <MapPin className="w-4 h-4 text-emerald-600 absolute left-3.5 pointer-events-none" />
              <input
                type="text"
                id="range-start" value={originQuery}
                onChange={(e) => {
                  setOriginQuery(e.target.value);
                  setActiveDropdown('origin');
                }}
                onFocus={() => setActiveDropdown('origin')}
                onKeyDown={handleOriginKeyDown}
                onBlur={handleOriginBlur}
                placeholder="Search any Indian city, airport, landmark (e.g. Kolkata, Mumbai)..."
                className="w-full h-12 pl-10 pr-9 rounded-control bg-surface border border-slate-200 text-base sm:text-sm font-semibold text-slate-900 focus-visible:ring-2 focus-visible:ring-azure-500 focus:border-emerald-500 focus:bg-surface transition shadow-xs"
              />
              {originQuery && (
                <button
                  type="button"
                  aria-label="Clear origin"
                  onClick={() => {
                    setOriginQuery('');
                    setActiveDropdown('origin');
                  }}
                  className="absolute right-3 p-1 text-slate-400 hover:text-slate-600"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Origin Autocomplete Dropdown */}
            {activeDropdown === 'origin' && (
              <div className="absolute z-50 left-0 right-0 mt-2 bg-surface/95 backdrop-blur-xl border border-slate-200 rounded-2xl shadow-xl overflow-hidden max-h-60 overflow-y-auto">
                <div className="p-2 text-[10px] font-extrabold uppercase tracking-wider text-slate-400 border-b border-slate-100 flex items-center justify-between">
                  <span>Select Starting Point</span>
                  {isSearchingOrigin && <span className="text-emerald-600 animate-pulse text-[9px]">Searching...</span>}
                </div>
                {originResults.length > 0 ? (
                  originResults.map((hub) => (
                    <button
                      key={`origin-${hub.name}-${hub.latitude}`}
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        handleSelectCity('origin', hub);
                      }}
                      className="w-full px-3.5 py-2.5 text-left text-xs font-bold text-slate-800 hover:bg-emerald-50 hover:text-emerald-900 flex items-center justify-between transition-colors min-h-[44px]"
                    >
                      <span className="flex items-center gap-2">
                        <MapPin className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span className="truncate">{hub.name}</span>
                      </span>
                      <span className="text-[10px] text-slate-400 font-medium shrink-0 ml-2">
                        {hub.isGeocoded ? '📍 Pinpoint' : hub.state}
                      </span>
                    </button>
                  ))
                ) : (
                  <div className="p-3 text-xs text-slate-400 text-center">
                    Type location name and press Enter to pinpoint
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Swap Button */}
          <div className="flex justify-center md:pt-4">
            <button
              type="button"
              onClick={handleSwapLocations}
              title="Swap Origin and Destination"
              className="h-11 w-11 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-700 border-2 border-slate-900/10 flex items-center justify-center shadow-sm active:scale-95 transition"
            >
              <ArrowLeftRight className="w-4 h-4" />
            </button>
          </div>

          {/* Destination Search */}
          <div className="relative">
            <label htmlFor="range-end" className="text-xs font-semibold text-azure-700 block mb-1">
              Destination Location
            </label>
            <div className="relative flex items-center">
              <Flag className="w-4 h-4 text-azure-600 absolute left-3.5 pointer-events-none" />
              <input
                type="text"
                id="range-end" value={destQuery}
                onChange={(e) => {
                  setDestQuery(e.target.value);
                  setActiveDropdown('destination');
                }}
                onFocus={() => setActiveDropdown('destination')}
                onKeyDown={handleDestKeyDown}
                onBlur={handleDestBlur}
                placeholder="Search destination city (e.g. Goa, Pune, Agra)..."
                className="w-full h-12 pl-10 pr-9 rounded-control bg-surface border border-slate-200 text-base sm:text-sm font-semibold text-slate-900 focus-visible:ring-2 focus-visible:ring-azure-500 focus:border-azure-500 focus:bg-surface transition shadow-xs"
              />
              {destQuery && (
                <button
                  type="button"
                  aria-label="Clear destination"
                  onClick={() => {
                    setDestQuery('');
                    setActiveDropdown('destination');
                  }}
                  className="absolute right-3 p-1 text-slate-400 hover:text-slate-600"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Destination Autocomplete Dropdown */}
            {activeDropdown === 'destination' && (
              <div className="absolute z-50 left-0 right-0 mt-2 bg-surface/95 backdrop-blur-xl border border-slate-200 rounded-2xl shadow-xl overflow-hidden max-h-60 overflow-y-auto">
                <div className="p-2 text-[10px] font-extrabold uppercase tracking-wider text-slate-400 border-b border-slate-100 flex items-center justify-between">
                  <span>Select Destination Point</span>
                  {isSearchingDest && <span className="text-azure-600 animate-pulse text-[9px]">Searching...</span>}
                </div>
                {destResults.length > 0 ? (
                  destResults.map((hub) => (
                    <button
                      key={`dest-${hub.name}-${hub.latitude}`}
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        handleSelectCity('destination', hub);
                      }}
                      className="w-full px-3.5 py-2.5 text-left text-xs font-bold text-slate-800 hover:bg-azure-50 hover:text-azure-900 flex items-center justify-between transition-colors min-h-[44px]"
                    >
                      <span className="flex items-center gap-2">
                        <Flag className="w-3.5 h-3.5 text-azure-600 shrink-0" />
                        <span className="truncate">{hub.name}</span>
                      </span>
                      <span className="text-[10px] text-slate-400 font-medium shrink-0 ml-2">
                        {hub.isGeocoded ? '📍 Pinpoint' : hub.state}
                      </span>
                    </button>
                  ))
                ) : (
                  <div className="p-3 text-xs text-slate-400 text-center">
                    Type location name and press Enter to pinpoint
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Quick Corridor Pills (Relegated to sleek shortcut pills) */}
        <div className="pt-2 border-t border-slate-100 flex items-center gap-2 overflow-x-auto scrollbar-none">
          <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 shrink-0 flex items-center gap-1">
            <Zap className="w-3 h-3 text-amber-500" /> Quick Corridors:
          </span>
          {PRESET_ROUTES.map((preset) => {
            const isSelected = selectedPresetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => handleSelectPreset(preset)}
                className={`px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap shrink-0 transition ${
                  isSelected
                    ? 'bg-azure-600 text-white shadow-sm ring-2 ring-azure-400/50'
                    : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200'
                }`}
              >
                {preset.name.replace(' → ', ' ➔ ')}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Grid: Parameters on Left, Map & Visualizations on Right */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Parameters Configuration Panel (Left 4 cols) */}
        <div className="lg:col-span-4 space-y-5">
          <div className="bg-obsidian/70 backdrop-blur-xl border border-slate-800 rounded-2xl p-5 shadow-2xl space-y-5">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-2 border-b border-slate-800/80 pb-3">
              <Car className="w-4 h-4 text-emerald-400" />
              Vehicle & Environmental Parameters
            </h2>

            {/* Vehicle Selector */}
            <div className="space-y-1.5">
              <label htmlFor="range-vehicle" className="text-xs font-semibold text-slate-300 flex items-center justify-between">
                <span>Active Electric Vehicle</span>
                <span className="text-[10px] text-emerald-400 font-normal">
                  {(() => {
                    const kwh = intentData?.intent.evParams?.batteryCapacityKwh ?? activeVehicle?.batteryCapacityKwh ?? typedCapacityKwh;
                    return kwh === null || kwh === undefined ? 'Capacity not set' : `${Number(kwh)} kWh Pack`;
                  })()}
                </span>
              </label>
              <select
                id="range-vehicle" value={selectedVehicleId}
                onChange={(e) => {
                  setSelectedVehicleId(e.target.value);
                  // Connectors were stated for the previous vehicle; they are not carried over.
                  setSelectedConnectors([]);
                }}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 text-xs text-slate-200 focus-visible:ring-2 focus-visible:ring-azure-500 focus:border-emerald-500 transition-colors"
              >
                <option value="">Enter my battery facts</option>
                {vehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.make} {v.model} ({Number(v.batteryCapacityKwh)} kWh)
                  </option>
                ))}
              </select>
              {selectedVehicleId === '' && (
                <div className="grid grid-cols-2 gap-2 pt-1" data-testid="planner-typed-facts">
                  <label className="text-[10px] text-slate-400 space-y-1">
                    <span>Battery capacity (kWh)</span>
                    <input
                      type="number"
                      inputMode="decimal"
                      min={1}
                      placeholder="e.g. 40.5"
                      value={typedCapacityKwh ?? ''}
                      onChange={(e) => setTypedCapacityKwh(parsePositiveInput(e.target.value))}
                      className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2 py-1.5 text-xs text-slate-200"
                    />
                  </label>
                  <label className="text-[10px] text-slate-400 space-y-1">
                    <span>Consumption (kWh/km, optional)</span>
                    <input
                      type="number"
                      inputMode="decimal"
                      min={0.01}
                      step={0.005}
                      placeholder="blank = planning estimate"
                      value={typedConsumptionKwhKm ?? ''}
                      onChange={(e) => setTypedConsumptionKwhKm(parsePositiveInput(e.target.value))}
                      className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2 py-1.5 text-xs text-slate-200"
                    />
                  </label>
                </div>
              )}
            </div>

            {/* Vehicle connectors: explicit user input only (DEC-052); none selected = unknown */}
            <fieldset ref={connectorFieldsetRef} data-testid="planner-connector-input" className="space-y-1.5">
              <legend className="text-xs font-semibold text-slate-300">Connectors your vehicle supports (optional)</legend>
              <div className="flex flex-wrap gap-2 pt-1">
                {CONNECTOR_TYPES.map((connector) => (
                  <label
                    key={connector}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-800 bg-slate-950 text-[11px] text-slate-200 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={selectedConnectors.includes(connector)}
                      onChange={() => toggleConnector(connector)}
                      className="accent-emerald-500"
                    />
                    {CONNECTOR_LABELS[connector]}
                  </label>
                ))}
              </div>
              <p className="text-[10px] text-slate-500">
                {selectedConnectors.length === 0
                  ? 'None selected: charger compatibility stays unknown and no stop can be confirmed.'
                  : 'Used only for this plan; not saved to your vehicle.'}
              </p>
            </fieldset>

            {/* Starting SOC Slider */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-300 flex items-center gap-1.5">
                  <Battery className="w-3.5 h-3.5 text-emerald-400" /> Starting Battery SOC
                </span>
                <span
                  className={`font-black px-2 py-0.5 rounded text-[11px] ${
                    currentSocPercent === null
                      ? 'bg-slate-700/40 text-slate-300'
                      : currentSocPercent < 25
                      ? 'bg-rose-500/20 text-rose-300'
                      : currentSocPercent < 50
                      ? 'bg-amber-500/20 text-amber-300'
                      : 'bg-emerald-500/20 text-emerald-300'
                  }`}
                >
                  {currentSocPercent === null ? 'Not entered' : `${currentSocPercent}%`}
                </span>
              </div>
              {/* Typed for this trip: no starting value, and a saved vehicle's stored SOC is never used. */}
              <input
                type="number"
                inputMode="decimal"
                min={0}
                max={100}
                placeholder="Current battery %, e.g. 72"
                value={currentSocPercent ?? ''}
                onChange={(e) => setCurrentSocPercent(parseSocInput(e.target.value))}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-200"
                aria-label="Current battery percentage" data-testid="planner-soc-input"
              />
            </div>

            {/* Ambient Temperature Slider */}
            <div className="space-y-2 rounded-control border border-slate-200 bg-surface p-3 text-sm text-slate-700">
              <p>The displayed temperature, cabin and payload settings start as estimates. Adjust them to match this trip before calculating.</p>
              <label className="flex min-h-[48px] items-center gap-3">
                <input type="checkbox" checked={conditionsConfirmed} onChange={(event) => setConditionsConfirmed(event.target.checked)} className="h-5 w-5 accent-azure-600" />
                Use these conditions for my estimate
              </label>
            </div>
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
                aria-label="Outside temperature in Celsius" value={ambientTemperatureC}
                onChange={(e) => setAmbientTemperatureC(Number(e.target.value))}
                className="w-full h-1.5 bg-obsidian-panel rounded-lg appearance-none cursor-pointer accent-cyan-500"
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
                  role="switch"
                  aria-label="Active climate control"
                  aria-checked={hvacActive}
                  onClick={() => setHvacActive(!hvacActive)}
                  className={`w-11 h-6 flex items-center rounded-full p-1 transition-colors ${
                    hvacActive ? 'bg-emerald-500' : 'bg-obsidian-panel'
                  }`}
                >
                  <div
                    className={`bg-surface w-4 h-4 rounded-full shadow-md transform transition-transform ${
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
                    aria-label="Cabin temperature in Celsius" value={targetCabinTempC}
                    onChange={(e) => setTargetCabinTempC(Number(e.target.value))}
                    className="w-full h-1.5 bg-obsidian-panel rounded-lg appearance-none cursor-pointer accent-azure-500"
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
                aria-label="Payload in kilograms" value={payloadKg}
                onChange={(e) => setPayloadKg(Number(e.target.value))}
                className="w-full h-1.5 bg-obsidian-panel rounded-lg appearance-none cursor-pointer accent-amber-500"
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
                {/* The resolved value and its source come from the response's planningPolicy. */}
                <span data-testid="planner-reserve-resolved" className="font-bold text-purple-400 text-[11px]">
                  {resolvedReserve
                    ? `${resolvedReserve.value}% · ${resolvedReserve.sourceLabel}`
                    : reserveOverride !== null
                      ? `${reserveOverride}% · Your choice`
                      : 'System default'}
                  {planMutation.isPending && ' · updating'}
                </span>
              </div>
              <input
                type="range"
                min="5"
                max="30"
                step="5"
                value={reserveSliderValue}
                aria-label="Minimum arrival battery reserve"
                onChange={(e) => setReserveOverride(Number(e.target.value))}
                className="w-full h-1.5 bg-obsidian-panel rounded-lg appearance-none cursor-pointer accent-purple-500"
              />
              {reserveOverride !== null && (
                <button
                  type="button"
                  data-testid="planner-reserve-use-default"
                  onClick={() => setReserveOverride(null)}
                  className="text-[10px] font-semibold text-purple-300 hover:text-purple-200 underline"
                >
                  Use default
                </button>
              )}
              <div className="flex justify-between text-[10px] text-slate-500">
                <span>5% Aggressive</span>
                {/* A scale mark only: the reserve in use is the resolved planningPolicy value above. */}
                <span>15%</span>
                <span>30% Conservative</span>
              </div>
            </div>
          </div>
        </div>

        {/* Visualizations Panel (Right 8 cols) */}
        <div className="lg:col-span-8 space-y-6">
          {/* R1-G5 (D5): no plan without the traveler's own facts; nothing is defaulted. */}
          {plannerMissing.length > 0 && (
            <div
              role="status"
              data-testid="planner-facts-missing"
              className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-sm"
            >
              <div className="font-bold">Battery facts needed</div>
              <p className="mt-0.5">
                {plannerMissing.includes('batteryCapacityKwh')
                  ? EV_FACTS_REQUIRED
                  : SOC_REQUIRED}
              </p>
            </div>
          )}

          {/* Route failure state: no route is drawn or estimated when routing fails */}
          {planMutation.isError && !planMutation.isPending && (
            <div
              role="alert"
              data-testid="route-plan-error"
              className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-900 flex items-start gap-3"
            >
              <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
              <div className="text-sm">
                <div className="font-bold">Route unavailable</div>
                <p className="mt-0.5 text-rose-800">{routeErrorMessage(planMutation.error)}</p>
              </div>
            </div>
          )}

          {/* Quick Stats Banner */}
          {plan && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-4 rounded-2xl bg-surface border border-slate-200/90 shadow-soft-float">
                <div className="text-[10px] uppercase font-bold text-slate-600 flex items-center gap-1">
                  <Navigation className="w-3 h-3 text-azure-600" /> Total Distance
                </div>
                <div className="text-xl font-black text-slate-900 mt-1">
                  {plan.totalDistanceKm} <span className="text-xs font-semibold text-slate-600">km</span>
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-surface border border-slate-200/90 shadow-soft-float">
                <div className="text-[10px] uppercase font-bold text-slate-600 flex items-center gap-1">
                  <Zap className="w-3 h-3 text-emerald-600" /> Net Energy
                </div>
                <div className="text-xl font-black text-slate-900 mt-1">
                  {plan.netEnergyConsumedKwh} <span className="text-xs font-semibold text-slate-600">kWh</span>
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-surface border border-slate-200/90 shadow-soft-float">
                <div className="text-[10px] uppercase font-bold text-slate-600 flex items-center gap-1">
                  <Battery className="w-3 h-3 text-purple-600" /> Arrival SOC
                </div>
                {terrainModelled(plan) ? (
                  <div
                    className={`text-xl font-black mt-1 flex items-center gap-1.5 ${
                      plan.projectedArrivalSocPercent < plan.planningPolicy.minimumArrivalSocPercent.value
                        ? 'text-rose-600'
                        : 'text-slate-900'
                    }`}
                  >
                    {plan.projectedArrivalSocPercent < plan.planningPolicy.minimumArrivalSocPercent.value && (
                      <AlertTriangle className="w-4 h-4 text-rose-500 animate-pulse shrink-0" />
                    )}
                    <span>{plan.projectedArrivalSocPercent}%</span>
                  </div>
                ) : (
                  <div className="mt-1" data-testid="arrival-soc-terrain-not-modelled">
                    <div className="text-xl font-black text-slate-500 flex items-center gap-1.5">
                      <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />
                      <span>~{plan.projectedArrivalSocPercent}%</span>
                    </div>
                    <div className="text-[10px] font-semibold text-amber-700">Terrain not modelled: unreliable</div>
                  </div>
                )}
              </div>

              <div className="p-4 rounded-2xl bg-surface border border-slate-200/90 shadow-soft-float">
                <div className="text-[10px] uppercase font-bold text-slate-600 flex items-center gap-1">
                  <TrendingDown className="w-3 h-3 text-cyan-600" /> Max Climb
                </div>
                {plan.elevationProfile ? (
                  <div className="text-xl font-black text-slate-900 mt-1">
                    +{plan.elevationProfile.totalElevationGainMeters}{' '}
                    <span className="text-xs font-semibold text-slate-600">m</span>
                  </div>
                ) : (
                  <div className="text-sm font-bold text-slate-500 mt-1" title="Elevation data unavailable; energy excludes terrain">
                    Unavailable
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Charging decision could not be made: never present it as "no charging needed" */}
          {plan && chargingRequirement(plan) === 'UNKNOWN' && (
            <div
              role="status"
              data-testid="charging-requirement-unknown"
              className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 flex items-start gap-3"
            >
              <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div className="text-sm">
                <div className="font-bold">{needsChargeEstimate ? 'Plan for charging based on this estimate' : 'Charging need not confirmed'}</div>
                <p className="mt-0.5 text-amber-800">
                  Elevation data was unavailable, so climbs and regeneration are not in this battery estimate. Do not
                  assume the trip can be completed without a charging stop.
                  {chargingUiState?.kind === 'STOPS_PLANNED' && ' The stops shown come from the same terrain-blind estimate.'}
                </p>
              </div>
            </div>
          )}

          {/* Interactive Active Corridor & Pin Drop Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 p-4 bg-surface border border-slate-200/90 rounded-2xl shadow-soft-float">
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
                <span className="h-3 w-3 rounded-full bg-azure-600"></span>
                <div>
                  <span className="text-[10px] uppercase font-extrabold text-slate-400 block">Destination</span>
                  <span className="font-bold text-slate-800 line-clamp-1">{destination.name || `${destination.latitude.toFixed(4)}, ${destination.longitude.toFixed(4)}`}</span>
                </div>
              </div>
            </div>

            <button
              onClick={triggerCalculation}
              disabled={planMutation.isPending}
              className="px-4 py-2 rounded-xl bg-action hover:bg-action-pressed text-white font-bold text-xs flex items-center gap-1.5 shadow-sm transition disabled:opacity-50"
            >
              <Navigation className="w-3.5 h-3.5" />
              <span>{planMutation.isPending ? 'Simulating...' : 'Recalculate Route'}</span>
            </button>
          </div>

          {/* Interactive Map Canvas */}
          <div className="relative rounded-3xl overflow-hidden border border-slate-200/90 shadow-soft-float bg-obsidian">
            <DynamicRouteMap
              origin={origin}
              destination={destination}
              routeCoordinates={plan?.routePolylineGeoJson.coordinates}
              chargingStops={chargingUiState?.kind === 'STOPS_PLANNED' ? plan?.chargingStops : undefined}
              chargingCandidates={chargingUiState?.kind === 'COMPATIBILITY_UNKNOWN' ? chargingUiState.candidates : undefined}
              arrivalSocPercent={plan?.projectedArrivalSocPercent}
              onSelectPoint={handleSelectPoint}
            />
          </div>

          {/* Canonical charging result: every state, including REQUIRED without a stop */}
          {chargingUiState && <ChargingPlanCard state={chargingUiState} needsChargeEstimate={needsChargeEstimate} onEnterConnectors={focusConnectorInput} />}

          {/* Women Safety & Highway Scam Radar */}
          <SafetyRadarBadge origin={origin} destination={destination} />

          {/* Authentic Highway Dhabas, Scenic Spots & Stays Along Corridor */}
          <DiscoveryPanel origin={origin} destination={destination} />

          {/* Phase 4: Unified AI Multi-Day Itinerary Callout */}
          {plan && (
            <div className="p-5 sm:p-6 rounded-3xl bg-gradient-to-br from-slate-950 via-obsidian to-emerald-950 border border-emerald-500/30 text-white shadow-xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-5">
              <div className="space-y-1.5 max-w-xl">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/30 text-emerald-300 text-xs font-bold">
                  <Sparkles className="w-3.5 h-3.5" />
                  Day-by-day itinerary
                </div>
                <h3 className="text-base sm:text-lg font-black text-white">
                  Turn this route into a trip plan
                </h3>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Builds a day-by-day schedule around this route and its charging plan, with places from the data
                  SafarAI holds. Weather and place details appear only when a source reports them.
                </p>
              </div>

              {itineraryHref ? (
                <Link
                  href={itineraryHref}
                  className="inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 font-extrabold text-xs sm:text-sm shadow-lg shadow-emerald-500/25 active:scale-95 transition shrink-0 w-full sm:w-auto"
                >
                  <Calendar className="w-4 h-4" />
                  <span>Open Multi-Day AI Itinerary</span>
                </Link>
              ) : (
                <div className="shrink-0 w-full sm:w-auto sm:max-w-[220px] space-y-1.5">
                  <button
                    type="button"
                    disabled
                    title={PLANNER_SESSION_REQUIRED}
                    className="w-full inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-2xl bg-obsidian-panel text-slate-400 font-extrabold text-xs sm:text-sm border border-slate-700 opacity-60 cursor-not-allowed"
                  >
                    <Calendar className="w-4 h-4" />
                    <span>Itinerary not available</span>
                  </button>
                  <p className="text-[11px] text-slate-400" data-testid="planner-itinerary-unavailable">
                    {PLANNER_SESSION_REQUIRED}
                  </p>
                </div>
              )}
            </div>
          )}

          {/* Synchronized Elevation & SOC Degradation Profile Chart */}
          {plan && (
            <ElevationSocChart
              waypoints={plan.waypoints}
              safetyMarginPercent={plan.planningPolicy.minimumArrivalSocPercent.value}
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
            <div className="p-4 bg-obsidian/80 backdrop-blur-xl border border-slate-800 rounded-2xl flex flex-col sm:flex-row items-center justify-between gap-4">
              <div>
                <div className="text-xs font-bold text-slate-200">
                  Journey plan ready for navigation
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5" data-testid="planner-save-unavailable">
                  Saving a plan is not available yet: SafarAI cannot store a planned trip, and a plan is never recorded as a completed trip.
                </div>
              </div>

              <div className="flex items-center gap-3 w-full sm:w-auto">
                <button
                  type="button"
                  disabled
                  title="Saving plans is not available yet"
                  className="flex-1 sm:flex-initial flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-obsidian-panel text-slate-400 font-semibold text-xs border border-slate-700 opacity-50 cursor-not-allowed"
                >
                  <BookmarkPlus className="w-4 h-4" />
                  Save Plan (not available yet)
                </button>

                {liveHref ? (
                  <Link
                    href={liveHref}
                    className="flex-1 sm:flex-initial flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-600 to-emerald-600 hover:from-cyan-500 hover:to-emerald-500 text-white font-black text-xs shadow-lg shadow-cyan-600/25 transition active:scale-95"
                  >
                    <Navigation className="w-4 h-4" />
                    Start Live Navigation ➔
                  </Link>
                ) : (
                  <button
                    type="button"
                    disabled
                    title={PLANNER_SESSION_REQUIRED}
                    data-testid="planner-live-unavailable"
                    className="flex-1 sm:flex-initial flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-obsidian-panel text-slate-400 font-semibold text-xs border border-slate-700 opacity-50 cursor-not-allowed"
                  >
                    <Navigation className="w-4 h-4" />
                    Live navigation (needs a trip session)
                  </button>
                )}
              </div>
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
