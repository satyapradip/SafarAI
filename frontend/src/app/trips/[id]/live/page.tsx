'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@/lib/api-client';
import {
  TripItineraryResponse,
  TurnByTurnManeuverDto,
} from '@safarai/types';

import { TelemetryGauge } from '@/components/copilot/TelemetryGauge';
import { CoPilotTurnByTurn } from '@/components/copilot/CoPilotTurnByTurn';
import { QuickSOSButton } from '@/components/copilot/QuickSOSButton';
import { AIAssistantDrawer } from '@/components/copilot/AIAssistantDrawer';
import { TripExpenseTracker } from '@/components/copilot/TripExpenseTracker';
import { DynamicRouteMap } from '@/components/map/DynamicRouteMap';

import {
  ArrowLeft,
  Play,
  Pause,
  RotateCcw,
  Radio,
  Sparkles,
  Wallet,
  Zap,
  Moon,
  Sun,
  Volume2,
  VolumeX,
  Crosshair,
  Award,
  MapPinOff,
} from 'lucide-react';
import { soundCues } from '@/lib/sound-cues';

// No fallback route or maneuvers exist: without a provider route the HUD shows "route unavailable"
// (DEC-048). A placeholder line or instruction would look like real navigation.

export default function LiveTripHudPage() {
  const params = useParams();
  const searchParams = useSearchParams();
  const tripId = (params.id as string) || 'demo-trip';

  // Read origin/destination from query params (passed from Route Planner or Itinerary)
  const qOriginLat = searchParams.get('originLat');
  const qOriginLng = searchParams.get('originLng');
  const qDestLat = searchParams.get('destLat');
  const qDestLng = searchParams.get('destLng');
  const qOriginName = searchParams.get('originName');
  const qDestName = searchParams.get('destName');

  // Active stored trip fallback from localStorage if query params are omitted
  const [activeStoredTrip, setActiveStoredTrip] = useState<{
    originName?: string;
    destinationName?: string;
    originCoords?: [number, number];
    destCoords?: [number, number];
  } | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const stored = localStorage.getItem('safarai_last_active_trip');
      if (stored) {
        setActiveStoredTrip(JSON.parse(stored));
      }
    } catch {
      // Storage unavailable or a malformed stored trip: no stored trip context.
    }
  }, []);

  const effectiveOriginLat = qOriginLat || (activeStoredTrip?.originCoords ? String(activeStoredTrip.originCoords[0]) : null);
  const effectiveOriginLng = qOriginLng || (activeStoredTrip?.originCoords ? String(activeStoredTrip.originCoords[1]) : null);
  const effectiveDestLat = qDestLat || (activeStoredTrip?.destCoords ? String(activeStoredTrip.destCoords[0]) : null);
  const effectiveDestLng = qDestLng || (activeStoredTrip?.destCoords ? String(activeStoredTrip.destCoords[1]) : null);
  const effectiveOriginName = qOriginName || activeStoredTrip?.originName || '';
  const effectiveDestName = qDestName || activeStoredTrip?.destinationName || '';

  // HUD and UI state
  const [highContrastMode, setHighContrastMode] = useState(true);
  const [isAssistantOpen, setIsAssistantOpen] = useState(false);
  const [isWalletOpen, setIsWalletOpen] = useState(false);

  // Mode: 'SIMULATOR' | 'DEVICE_GPS'
  const [gpsMode, setGpsMode] = useState<'SIMULATOR' | 'DEVICE_GPS'>('SIMULATOR');

  // Simulation controls
  const [isPlaying, setIsPlaying] = useState(true);
  const [simSpeedMultiplier, setSimSpeedMultiplier] = useState<1 | 2 | 5 | 10>(2);
  const [currentCoordIndex, setCurrentCoordIndex] = useState(0);

  // Audio and Auto-Center Tracking State
  const [isAudioMuted, setIsAudioMuted] = useState(false);
  const [autoCenterMap, setAutoCenterMap] = useState(true);
  const lastAlertTimeRef = React.useRef<{ overspeed: number; lowBattery: boolean }>({ overspeed: 0, lowBattery: false });

  // Live Vehicle Telemetry (initial values, overridden once itinerary loads)
  const [speedKmh, setSpeedKmh] = useState(0);
  const [socPercent, setSocPercent] = useState(85);
  const [powerDrawKw, setPowerDrawKw] = useState(0);
  const [isRegenActive, setIsRegenActive] = useState(false);
  const [currentLocation, setCurrentLocation] = useState<{ latitude: number; longitude: number }>({
    latitude: effectiveOriginLat ? Number(effectiveOriginLat) : 19.0657,
    longitude: effectiveOriginLng ? Number(effectiveOriginLng) : 72.8688,
  });

  // Keep initial location synced if stored active trip loads after mount
  useEffect(() => {
    if (effectiveOriginLat && effectiveOriginLng && !qOriginLat) {
      setCurrentLocation({
        latitude: Number(effectiveOriginLat),
        longitude: Number(effectiveOriginLng),
      });
    }
  }, [effectiveOriginLat, effectiveOriginLng, qOriginLat]);

  const toggleAudio = () => {
    const next = !isAudioMuted;
    setIsAudioMuted(next);
    soundCues.setMuted(next);
    if (!next) {
      soundCues.playClick();
    }
  };

  // Build API URL with query params to pass origin/dest to backend
  const tripApiUrl = useMemo(() => {
    const base = `/trips/${tripId}`;
    if (effectiveOriginLat && effectiveOriginLng && effectiveDestLat && effectiveDestLng) {
      const params = new URLSearchParams();
      params.set('originLat', effectiveOriginLat);
      params.set('originLng', effectiveOriginLng);
      params.set('destLat', effectiveDestLat);
      params.set('destLng', effectiveDestLng);
      if (effectiveOriginName) params.set('originName', effectiveOriginName);
      if (effectiveDestName) params.set('destName', effectiveDestName);
      return `${base}?${params.toString()}`;
    }
    return base;
  }, [tripId, effectiveOriginLat, effectiveOriginLng, effectiveDestLat, effectiveDestLng, effectiveOriginName, effectiveDestName]);

  // Fetch Itinerary with dynamic route data
  const { data: itinerary } = useQuery<TripItineraryResponse>({
    queryKey: ['itinerary', tripId, effectiveOriginLat, effectiveOriginLng, effectiveDestLat, effectiveDestLng],
    queryFn: async () => {
      try {
        const res = await apiClient<TripItineraryResponse>(tripApiUrl);
        const itineraryData = (res as typeof res & { data?: typeof res })?.data || res;
        return itineraryData;
      } catch {
        return null as unknown as TripItineraryResponse;
      }
    },
    enabled: Boolean(tripId),
  });

  // Initialize SOC and location from itinerary once loaded
  const [hasInitialized, setHasInitialized] = useState(false);
  useEffect(() => {
    if (!itinerary || hasInitialized) return;
    if (itinerary.startingSocPercent !== undefined) {
      setSocPercent(itinerary.startingSocPercent);
    }
    if (itinerary.routeGeometry?.coordinates?.length > 0) {
      const firstCoord = itinerary.routeGeometry.coordinates[0];
      setCurrentLocation({ longitude: firstCoord[0], latitude: firstCoord[1] });
    }
    setHasInitialized(true);
  }, [itinerary, hasInitialized]);

  // Route geometry from the provider route only; empty = route unavailable
  const routeCoords: [number, number][] = useMemo(() => {
    if (itinerary?.routeGeometry?.coordinates && Array.isArray(itinerary.routeGeometry.coordinates) && itinerary.routeGeometry.coordinates.length > 1) {
      return itinerary.routeGeometry.coordinates as [number, number][];
    }
    return [];
  }, [itinerary]);
  const routeAvailable = routeCoords.length > 1;

  // Turn-by-turn maneuvers from the provider route only; empty = no guidance available
  const maneuvers: TurnByTurnManeuverDto[] = useMemo(() => {
    if (itinerary?.turnByTurnManeuvers && Array.isArray(itinerary.turnByTurnManeuvers)) {
      return itinerary.turnByTurnManeuvers;
    }
    return [];
  }, [itinerary]);

  // Dynamic origin/destination names from itinerary
  const originName = itinerary?.originName || effectiveOriginName || 'Origin';
  const destinationName = itinerary?.destinationName || effectiveDestName || 'Destination';
  const corridorTitle = `${originName} ➔ ${destinationName}`;

  // Find current/next maneuver based on simulation progress
  const maneuverIndex = useMemo(() => {
    if (maneuvers.length === 0 || routeCoords.length === 0) return 0;
    // Map coord progress to maneuver progress
    const progress = currentCoordIndex / Math.max(routeCoords.length - 1, 1);
    return Math.min(Math.floor(progress * maneuvers.length), maneuvers.length - 1);
  }, [currentCoordIndex, maneuvers.length, routeCoords.length]);

  const currentManeuver = maneuvers.length > 0 ? maneuvers[maneuverIndex] : null;
  const nextManeuver = maneuverIndex + 1 < maneuvers.length ? maneuvers[maneuverIndex + 1] : null;

  // Estimated range calculation (40.5 kWh battery, ~0.145 kWh/km)
  const estimatedRangeKm = Math.round((socPercent / 100) * 40.5 * 0.92 / 0.145);

  // Progress percentage along the route
  const progressPercent = Math.min(
    Math.round((currentCoordIndex / Math.max(routeCoords.length - 1, 1)) * 100),
    100
  );

  // Dynamic ETA based on remaining distance and the provider's total duration ('—' when unknown)
  const dynamicEta = useMemo(() => {
    const totalMinutes = itinerary?.totalDurationMinutes;
    if (!routeAvailable || !totalMinutes) return '—';
    const remainingMinutes = Math.round(totalMinutes * (1 - progressPercent / 100));
    if (remainingMinutes <= 0) return 'Arrived';
    if (remainingMinutes >= 60) {
      const h = Math.floor(remainingMinutes / 60);
      const m = remainingMinutes % 60;
      return `${h}h ${m}m`;
    }
    return `${remainingMinutes} mins`;
  }, [itinerary?.totalDurationMinutes, progressPercent, routeAvailable]);

  // Road grade needs real elevation, which the itinerary does not carry. A grade derived from latitude
  // changes would be invented terrain, so it is shown as unavailable.
  const elevationGrade = 'Unavailable';

  // Haversine distance calculator between two GPS coordinates (in km)
  const calculateDistanceKm = (lat1: number, lon1: number, lat2: number, lon2: number): number => {
    const R = 6371; // Earth radius in km
    const dLat = ((lat2 - lat1) * Math.PI) / 180;
    const dLon = ((lon2 - lon1) * Math.PI) / 180;
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos((lat1 * Math.PI) / 180) *
        Math.cos((lat2 * Math.PI) / 180) *
        Math.sin(dLon / 2) *
        Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  };

  // Weather from itinerary
  const weatherDisplay = itinerary?.weatherOverview
    ? itinerary.weatherOverview.split('.')[0].replace(/\(.*?\)/, '').trim().substring(0, 15)
    : '—';

  // Last GPS position timestamp for device hardware velocity calculation
  const lastGpsPosRef = React.useRef<{ lat: number; lng: number; time: number } | null>(null);

  // ================= SIMULATOR LOOP (PHYSICS-BASED, DETERMINISTIC) =================
  useEffect(() => {
    // The simulator replays the provider route; with no route there is nothing to replay.
    if (gpsMode !== 'SIMULATOR' || !isPlaying || routeCoords.length < 2) return;

    const intervalMs = 1500 / simSpeedMultiplier;
    const timer = setInterval(() => {
      setCurrentCoordIndex((prev) => {
        const next = prev + 1;
        if (next >= routeCoords.length) {
          return 0; // Loop route
        }

        const prevPoint = routeCoords[prev];
        const nextPoint = routeCoords[next];
        setCurrentLocation({
          longitude: nextPoint[0],
          latitude: nextPoint[1],
        });

        // 1. Calculate segment distance
        const segDistKm = calculateDistanceKm(prevPoint[1], prevPoint[0], nextPoint[1], nextPoint[0]);

        // 2. Identify road maneuver context
        const progress = next / Math.max(routeCoords.length - 1, 1);
        const mIdx = Math.min(Math.floor(progress * maneuvers.length), maneuvers.length - 1);
        const activeManeuver = maneuvers[mIdx];
        const isTurning = activeManeuver && ['LEFT', 'RIGHT', 'U_TURN', 'ROUNDABOUT'].includes(activeManeuver.maneuverType);

        // 3. Deterministic speed profile based on road class and curvature
        const baseSpeedLimit = activeManeuver?.speedLimitKmh || (isTurning ? 35 : 85);
        let targetSpeed = isTurning ? Math.min(35, baseSpeedLimit) : baseSpeedLimit;

        // 4. Deterministic slope/grade physics from coordinate trajectory
        const latDelta = nextPoint[1] - prevPoint[1];
        const isDescending = latDelta < -0.008;
        const isClimbing = latDelta > 0.008;

        if (isDescending) {
          targetSpeed = Math.min(targetSpeed + 5, 100);
        } else if (isClimbing) {
          targetSpeed = Math.max(targetSpeed - 10, 45);
        }
        setSpeedKmh(Math.round(targetSpeed));

        // 5. Deterministic EV Power Draw & Regenerative Braking
        // On descents: kinetic regeneration engages (-8 to -16 kW)
        // On climbs: high power draw (+24 to +36 kW)
        // On level highway: aerodynamic load curve (P ~ v^2)
        let powerDraw = 0;
        let regen = false;

        if (isDescending) {
          regen = true;
          powerDraw = -14.2;
        } else if (isClimbing) {
          regen = false;
          powerDraw = 28.5 + (targetSpeed / 100) * 10;
        } else {
          regen = false;
          // Aerodynamic + rolling resistance curve
          powerDraw = 11.2 + Math.pow(targetSpeed / 100, 2) * 14.8;
        }

        setIsRegenActive(regen);
        setPowerDrawKw(Math.round(powerDraw * 10) / 10);

        // 6. Realistic SOC delta per simulation tick (40.5 kWh battery pack)
        setSocPercent((soc) => {
          if (regen) {
            return Math.min(soc + 0.03 * simSpeedMultiplier, 100);
          }
          // Energy consumed = (powerDraw kW * time hours) / 40.5 kWh * 100
          const timeHours = (intervalMs / 1000 / 3600) * (targetSpeed > 0 ? (segDistKm / Math.max(targetSpeed, 30)) * 60 : 1);
          const socDelta = (powerDraw * timeHours / 40.5) * 100 * simSpeedMultiplier;
          return Math.max(soc - Math.max(socDelta, 0.08 * simSpeedMultiplier), 5);
        });

        return next;
      });
    }, intervalMs);

    return () => clearInterval(timer);
  }, [gpsMode, isPlaying, simSpeedMultiplier, routeCoords, maneuvers]);

  // ================= DEVICE GPS MODE (REAL HARDWARE VELOCITY) =================
  useEffect(() => {
    if (gpsMode !== 'DEVICE_GPS' || typeof navigator === 'undefined' || !navigator.geolocation) {
      return;
    }

    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const now = Date.now();
        const currentLat = pos.coords.latitude;
        const currentLng = pos.coords.longitude;

        setCurrentLocation({
          latitude: currentLat,
          longitude: currentLng,
        });

        // Compute speed: prioritize hardware GPS velocity, fallback to timestamp/coordinate delta
        let calculatedSpeedKmh = 0;
        if (pos.coords.speed !== null && !isNaN(pos.coords.speed) && pos.coords.speed >= 0) {
          calculatedSpeedKmh = Math.round(pos.coords.speed * 3.6); // m/s to km/h
        } else if (lastGpsPosRef.current) {
          const dtSec = (now - lastGpsPosRef.current.time) / 1000;
          if (dtSec > 0.8) {
            const distKm = calculateDistanceKm(
              lastGpsPosRef.current.lat,
              lastGpsPosRef.current.lng,
              currentLat,
              currentLng
            );
            calculatedSpeedKmh = Math.round((distKm / dtSec) * 3600);
          }
        }

        lastGpsPosRef.current = { lat: currentLat, lng: currentLng, time: now };
        setSpeedKmh(Math.min(calculatedSpeedKmh, 160));

        // Estimate power draw dynamically based on real hardware speed
        if (calculatedSpeedKmh > 0) {
          const power = 10.5 + Math.pow(calculatedSpeedKmh / 100, 2) * 15.0;
          setPowerDrawKw(Math.round(power * 10) / 10);
          setIsRegenActive(false);
        } else {
          setPowerDrawKw(1.2); // Idle HVAC load
          setIsRegenActive(false);
        }
      },
      (err) => {
        console.warn('Device Geolocation telemetry error:', err.message);
      },
      { enableHighAccuracy: true, maximumAge: 1000, timeout: 10000 }
    );

    return () => navigator.geolocation.clearWatch(watchId);
  }, [gpsMode]);

  // ================= AUDIO NOTIFICATION HOOKS =================
  // Audio chime trigger on maneuver transition
  useEffect(() => {
    if (currentCoordIndex > 0) {
      soundCues.playManeuverChime();
    }
  }, [currentCoordIndex]);

  // Audio warning on overspeed (> speed limit)
  useEffect(() => {
    const limit = currentManeuver?.speedLimitKmh || 100;
    const now = Date.now();
    if (speedKmh > limit && now - lastAlertTimeRef.current.overspeed > 8000) {
      lastAlertTimeRef.current.overspeed = now;
      soundCues.playOverspeedWarning();
    }
  }, [speedKmh, currentManeuver]);

  // Audio alert on critical battery (< 15% SOC)
  useEffect(() => {
    if (socPercent < 15 && !lastAlertTimeRef.current.lowBattery) {
      lastAlertTimeRef.current.lowBattery = true;
      soundCues.playLowBatteryAlert();
    } else if (socPercent >= 15) {
      lastAlertTimeRef.current.lowBattery = false;
    }
  }, [socPercent]);

  const handleChargerReroute = () => {
    // 1-Click Reroute handler
    alert('Routing locked to nearest DC Fast Charger along corridor.');
    setSocPercent(85); // Simulated fast charge refill
  };

  const hudCanvasBg = highContrastMode ? 'bg-[#030712] text-slate-100' : 'bg-slate-950 text-slate-100';

  return (
    <div className={`min-h-screen ${hudCanvasBg} flex flex-col font-sans transition-colors duration-300 select-none overflow-x-hidden`}>
      {/* ================= TOP STATUS BAR ================= */}
      <header className="px-4 py-3 border-b border-slate-800/80 bg-black/60 backdrop-blur-xl flex items-center justify-between gap-3 sticky top-0 z-40">
        <div className="flex items-center gap-3">
          <Link
            href={`/trips/${tripId}`}
            className="p-2 rounded-xl bg-slate-900 border border-slate-800 hover:bg-slate-800 text-slate-300 hover:text-white transition"
            title="Exit Live HUD"
          >
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <div>
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-500 animate-ping" />
              <h1 className="text-sm sm:text-base font-black tracking-tight text-white">
                SafarAI LIVE HUD
              </h1>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-950 border border-emerald-500/50 text-emerald-300 font-mono font-bold">
                {progressPercent}% COMPLETE
              </span>
            </div>
            <p className="text-[11px] text-slate-400 truncate max-w-[200px] sm:max-w-xs">
              {corridorTitle}
            </p>
          </div>
        </div>

        {/* GPS Mode Selector + SOS Button */}
        <div className="flex items-center gap-2 sm:gap-3">
          {/* GPS Mode Toggle */}
          <div className="hidden sm:flex items-center rounded-xl bg-slate-900 border border-slate-800 p-0.5 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setGpsMode('SIMULATOR')}
              className={`px-3 py-1 rounded-lg transition ${
                gpsMode === 'SIMULATOR'
                  ? 'bg-cyan-600 text-white font-bold shadow'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              🎮 Sim
            </button>
            <button
              type="button"
              onClick={() => setGpsMode('DEVICE_GPS')}
              className={`px-3 py-1 rounded-lg transition ${
                gpsMode === 'DEVICE_GPS'
                  ? 'bg-emerald-600 text-white font-bold shadow'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              🛰️ GPS
            </button>
          </div>

          {/* Audio Chime Mute/Unmute Toggle */}
          <button
            type="button"
            onClick={toggleAudio}
            className="p-2.5 rounded-xl bg-slate-900 border border-slate-800 text-slate-300 hover:text-white transition shadow-sm active:scale-95"
            title={isAudioMuted ? 'Unmute In-Cabin Audio Chimes' : 'Mute In-Cabin Audio Chimes'}
            aria-label="Toggle In-Cabin Audio Cues"
          >
            {isAudioMuted ? (
              <VolumeX className="h-4 w-4 text-slate-500" />
            ) : (
              <Volume2 className="h-4 w-4 text-cyan-400 animate-pulse" />
            )}
          </button>

          {/* Quick SOS Hold Button */}
          <QuickSOSButton
            currentLocation={currentLocation}
            currentSocPercent={socPercent}
            tripId={tripId}
          />
        </div>
      </header>

      {/* Progress Line across corridor */}
      <div className="w-full bg-slate-900 h-1">
        <div
          className="h-full bg-gradient-to-r from-cyan-500 to-emerald-400 transition-all duration-300 shadow-[0_0_10px_rgba(6,182,212,0.8)]"
          style={{ width: `${progressPercent}%` }}
        />
      </div>

      {/* ================= MAIN DASHBOARD BODY ================= */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-3 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 items-start">
        {/* LEFT COLUMN: Turn-By-Turn Navigation + Telemetry HUD (7 cols) */}
        <div className="lg:col-span-7 space-y-4">
          {/* Turn-By-Turn Banner */}
          <CoPilotTurnByTurn
            currentManeuver={currentManeuver}
            nextManeuver={nextManeuver}
            highContrastMode={highContrastMode}
          />

          {/* Radial Telemetry Gauges */}
          <TelemetryGauge
            speedKmh={speedKmh}
            speedLimitKmh={currentManeuver?.speedLimitKmh || 100}
            socPercent={socPercent}
            powerDrawKw={powerDrawKw}
            isRegenActive={isRegenActive}
            estimatedRangeKm={estimatedRangeKm}
            vehicleMode="EV"
            highContrastMode={highContrastMode}
          />

          {/* Dynamic Low-Battery Emergency Reroute Callout */}
          {socPercent < 15 && (
            <div className="rounded-2xl border-2 border-amber-500 bg-amber-950/80 p-4 shadow-[0_0_30px_rgba(245,158,11,0.4)] flex flex-col sm:flex-row items-center justify-between gap-3 animate-pulse">
              <div className="flex items-center gap-3">
                <div className="flex items-center justify-center w-10 h-10 rounded-xl bg-amber-600 text-white font-bold">
                  <Zap className="h-6 w-6" />
                </div>
                <div>
                  <div className="text-sm font-black text-amber-200">
                    LOW BATTERY WARNING ({Math.round(socPercent)}% SOC)
                  </div>
                  <div className="text-xs text-amber-300/80">
                    Nearest DC Fast Charger along {corridorTitle} corridor
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={handleChargerReroute}
                className="w-full sm:w-auto px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-black text-xs uppercase tracking-wider transition shadow-lg"
              >
                1-Click Reroute Charger
              </button>
            </div>
          )}

          {/* Journey Completion ESG Callout Banner */}
          {progressPercent >= 90 && (
            <div className="rounded-2xl border-2 border-emerald-500 bg-emerald-950/80 p-4 shadow-[0_0_30px_rgba(16,185,129,0.4)] flex flex-col sm:flex-row items-center justify-between gap-3 animate-pulse">
              <div className="flex items-center gap-3">
                <div className="flex items-center justify-center w-10 h-10 rounded-xl bg-emerald-600 text-white font-bold shrink-0">
                  <Award className="h-6 w-6 text-emerald-200" />
                </div>
                <div>
                  <div className="text-sm font-black text-emerald-200">
                    {progressPercent === 100 ? 'DESTINATION REACHED!' : 'APPROACHING DESTINATION (90%+)'}
                  </div>
                  <div className="text-xs text-emerald-300/80">
                    Ready to view your official ESG Carbon Certificate & Journey Memory
                  </div>
                </div>
              </div>
              <Link
                href={`/trips/${tripId}/summary`}
                className="w-full sm:w-auto px-4 py-2 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-black text-xs uppercase tracking-wider transition shadow-lg text-center"
              >
                View ESG Summary ➔
              </Link>
            </div>
          )}
        </div>

        {/* RIGHT COLUMN: Interactive Live Corridor Map (5 cols) */}
        <div className="lg:col-span-5 space-y-4">
          <div className="rounded-3xl border border-slate-800 bg-black/80 overflow-hidden shadow-2xl relative h-[340px] sm:h-[450px]">
            {/* Live Map Header */}
            <div className="absolute top-3 left-3 right-3 z-[1000] flex items-center justify-between pointer-events-none">
              <span className="px-3 py-1 rounded-full bg-slate-950/90 border border-slate-700 text-xs font-mono font-bold text-cyan-300 shadow-xl pointer-events-auto">
                📍 {currentLocation.latitude.toFixed(4)}°N, {currentLocation.longitude.toFixed(4)}°E
              </span>
              <div className="flex items-center gap-1.5 pointer-events-auto">
                <button
                  type="button"
                  onClick={() => setAutoCenterMap(!autoCenterMap)}
                  className={`px-2.5 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 shadow-xl transition-all ${
                    autoCenterMap
                      ? 'bg-cyan-500/20 border-cyan-500 text-cyan-300 shadow-[0_0_15px_rgba(6,182,212,0.4)]'
                      : 'bg-slate-950/90 border-slate-700 text-slate-400 hover:text-white'
                  }`}
                  title="Toggle Vehicle Auto-Tracking on Map"
                >
                  <Crosshair className={`h-3.5 w-3.5 ${autoCenterMap ? 'text-cyan-400' : 'text-slate-400'}`} />
                  <span className="text-[11px] font-mono">{autoCenterMap ? 'Tracking' : 'Follow'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setHighContrastMode(!highContrastMode)}
                  className="p-2 rounded-xl bg-slate-950/90 border border-slate-700 text-slate-300 hover:text-white shadow-xl"
                  title="Toggle High Contrast HUD"
                >
                  {highContrastMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {/* Dynamic Leaflet Map */}
            <div className="w-full h-full">
              {routeAvailable ? (
                <DynamicRouteMap
                  routeCoordinates={routeCoords}
                  followVehicle={autoCenterMap}
                  activeItineraryItem={{
                    latitude: currentLocation.latitude,
                    longitude: currentLocation.longitude,
                    title: '🚗 Current Vehicle Position',
                  }}
                />
              ) : (
                <div
                  className="w-full h-full min-h-[320px] flex flex-col items-center justify-center gap-2 p-6 text-center text-slate-400"
                  data-testid="route-unavailable"
                  role="status"
                >
                  <MapPinOff className="h-8 w-8 text-rose-400" />
                  <p className="text-sm font-bold text-slate-200">Route unavailable</p>
                  <p className="text-xs max-w-xs">
                    No routing provider returned a route for this trip, so no navigation is shown. Try again later
                    or re-plan the trip.
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Quick HUD Metrics Strip */}
          <div className="grid grid-cols-3 gap-2.5 text-center text-xs font-mono">
            <div className="p-3 rounded-2xl bg-slate-900/80 border border-slate-800">
              <div className="text-slate-500 text-[10px] uppercase">Grade</div>
              <div className="text-base font-bold text-cyan-400">
                {elevationGrade}
              </div>
            </div>
            <div className="p-3 rounded-2xl bg-slate-900/80 border border-slate-800">
              <div className="text-slate-500 text-[10px] uppercase">Est. Arrival</div>
              <div className="text-base font-bold text-emerald-400">{dynamicEta}</div>
            </div>
            <div className="p-3 rounded-2xl bg-slate-900/80 border border-slate-800">
              <div className="text-slate-500 text-[10px] uppercase">Weather</div>
              <div className="text-base font-bold text-slate-200">{weatherDisplay}</div>
            </div>
          </div>
        </div>
      </main>

      {/* ================= BOTTOM ACTION BAR ================= */}
      <footer className="sticky bottom-0 z-40 p-3 sm:p-4 border-t border-slate-800/80 bg-black/85 backdrop-blur-2xl">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-3">
          {/* Simulation Controls (Visible in Simulator Mode) */}
          {gpsMode === 'SIMULATOR' ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setIsPlaying(!isPlaying)}
                className={`p-2.5 rounded-xl border font-bold text-xs flex items-center gap-1.5 transition ${
                  isPlaying
                    ? 'bg-amber-600/30 border-amber-500 text-amber-300'
                    : 'bg-emerald-600 text-white border-emerald-400'
                }`}
              >
                {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                <span className="hidden sm:inline">{isPlaying ? 'Pause' : 'Resume'}</span>
              </button>

              {/* Multiplier Pills */}
              <div className="flex items-center rounded-xl bg-slate-900 border border-slate-800 p-0.5 text-xs font-mono">
                {([1, 2, 5, 10] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setSimSpeedMultiplier(m)}
                    className={`px-2 py-1 rounded-lg transition ${
                      simSpeedMultiplier === m
                        ? 'bg-cyan-600 text-white font-bold'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {m}x
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => {
                  setCurrentCoordIndex(0);
                  setSocPercent(itinerary?.startingSocPercent ?? 85);
                }}
                className="p-2 rounded-xl bg-slate-900 border border-slate-800 text-slate-400 hover:text-white"
                title="Reset simulation"
              >
                <RotateCcw className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2 text-xs text-emerald-400 font-mono">
              <Radio className="h-4 w-4 animate-pulse" />
              <span>Real-Time Device GPS Stream Active</span>
            </div>
          )}

          {/* Drawer Triggers */}
          <div className="flex items-center gap-2">
            {/* AI Assistant Drawer Trigger */}
            <button
              type="button"
              onClick={() => setIsAssistantOpen(true)}
              className="px-3.5 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-bold text-xs sm:text-sm flex items-center gap-2 shadow-[0_0_20px_rgba(6,182,212,0.4)] transition"
            >
              <Sparkles className="h-4 w-4 animate-spin text-cyan-200" />
              <span>CoPilot AI</span>
            </button>

            {/* Trip Expense Wallet Trigger */}
            <button
              type="button"
              onClick={() => setIsWalletOpen(true)}
              className="px-3.5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs sm:text-sm flex items-center gap-2 shadow-[0_0_20px_rgba(16,185,129,0.3)] transition"
            >
              <Wallet className="h-4 w-4" />
              <span className="hidden sm:inline">Trip Wallet</span>
            </button>

            {/* Finish & ESG Summary Link */}
            <Link
              href={`/trips/${tripId}/summary?distanceKm=${itinerary?.totalDistanceKm || 164}&originName=${encodeURIComponent(originName)}&destName=${encodeURIComponent(destinationName)}&vehicleMode=${itinerary?.mode || 'EV'}`}
              className="px-3 sm:px-3.5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-bold text-xs sm:text-sm flex items-center gap-1.5 shadow-[0_0_20px_rgba(16,185,129,0.4)] transition active:scale-95"
              title="Finish drive and view ESG carbon analytics"
            >
              <Award className="h-4 w-4 text-emerald-200" />
              <span className="hidden sm:inline">Finish & Summary</span>
              <span className="sm:hidden">Summary</span>
            </Link>
          </div>
        </div>
      </footer>

      {/* ================= DRAWERS ================= */}
      <AIAssistantDrawer
        isOpen={isAssistantOpen}
        onClose={() => setIsAssistantOpen(false)}
        currentLocation={currentLocation}
        currentSocPercent={socPercent}
        vehicleMode="EV"
        tripId={tripId}
        originName={originName}
        destinationName={destinationName}
        corridorName={corridorTitle}
        speedKmh={speedKmh}
        onActionTriggered={(action) => {
          if (action === 'REROUTE_CHARGER') handleChargerReroute();
        }}
      />

      <TripExpenseTracker
        isOpen={isWalletOpen}
        onClose={() => setIsWalletOpen(false)}
        tripId={tripId}
      />
    </div>
  );
}
