'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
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
} from 'lucide-react';
import { soundCues } from '@/lib/sound-cues';

// Default scenic Mumbai -> Pune expressway route waypoints for fallback simulation
const DEFAULT_ROUTE_COORDS: [number, number][] = [
  [72.8688, 19.0657], // Mumbai BKC
  [72.9342, 19.0521], // Chembur
  [73.0182, 19.0330], // Vashi Toll
  [73.1025, 19.0182], // CBD Belapur
  [73.1812, 18.9950], // Panvel Expressway Start
  [73.2845, 18.8920], // Khalapur Toll (KM 32)
  [73.3752, 18.7845], // Khandala Ghat
  [73.4072, 18.7557], // Lonavala Bypass
  [73.5350, 18.7180], // Kamshet
  [73.6520, 18.6820], // Talegaon Toll
  [73.7389, 18.5913], // Pune Hinjewadi
];

const DEFAULT_MANEUVERS: TurnByTurnManeuverDto[] = [
  {
    instruction: 'Continue on Mumbai-Pune Expressway (NH 48)',
    maneuverType: 'STRAIGHT',
    distanceMeters: 2400,
    roadName: 'Mumbai-Pune Expressway',
    speedLimitKmh: 100,
  },
  {
    instruction: 'Caution: Steep curves ahead in Khandala Ghat',
    maneuverType: 'TURN_RIGHT',
    distanceMeters: 850,
    roadName: 'Bhor Ghat Section',
    speedLimitKmh: 50,
  },
  {
    instruction: 'Tata Power 60kW DC Fast Charger at Lonavala Food Mall',
    maneuverType: 'CHARGING_AHEAD',
    distanceMeters: 3200,
    roadName: 'Lonavala Rest Stop',
  },
  {
    instruction: 'Pass through Talegaon Toll Plaza • FASTag Lanes 3-6',
    maneuverType: 'TOLL_AHEAD',
    distanceMeters: 5100,
    roadName: 'Talegaon Toll Plaza',
    speedLimitKmh: 40,
  },
  {
    instruction: 'Take left exit toward Hinjewadi IT Park Phase 1',
    maneuverType: 'EXIT_RAMP',
    distanceMeters: 1200,
    roadName: 'Hinjewadi Flyover',
    speedLimitKmh: 60,
  },
];

export default function LiveTripHudPage() {
  const params = useParams();
  const tripId = (params.id as string) || 'demo-trip';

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

  // Live Vehicle Telemetry
  const [speedKmh, setSpeedKmh] = useState(88);
  const [socPercent, setSocPercent] = useState(68);
  const [powerDrawKw, setPowerDrawKw] = useState(24.5);
  const [isRegenActive, setIsRegenActive] = useState(false);
  const [currentLocation, setCurrentLocation] = useState<{ latitude: number; longitude: number }>({
    latitude: 19.0657,
    longitude: 72.8688,
  });

  const toggleAudio = () => {
    const next = !isAudioMuted;
    setIsAudioMuted(next);
    soundCues.setMuted(next);
    if (!next) {
      soundCues.playClick();
    }
  };

  // Fetch Itinerary if real trip exists
  const { data: itinerary } = useQuery<TripItineraryResponse>({
    queryKey: ['itinerary', tripId],
    queryFn: async () => {
      try {
        const res = await apiClient<TripItineraryResponse>(
          `/trips/${tripId}`
        );
        const itineraryData = (res as any)?.data || res;
        return itineraryData;
      } catch {
        return null as unknown as TripItineraryResponse;
      }
    },
    enabled: Boolean(tripId),
  });

  // Extract route coordinates
  const routeCoords: [number, number][] = useMemo(() => {
    if (itinerary?.routeGeometry?.coordinates && Array.isArray(itinerary.routeGeometry.coordinates)) {
      return itinerary.routeGeometry.coordinates as [number, number][];
    }
    return DEFAULT_ROUTE_COORDS;
  }, [itinerary]);

  // Turn-by-turn maneuvers
  const maneuvers: TurnByTurnManeuverDto[] = useMemo(() => {
    return DEFAULT_MANEUVERS;
  }, []);

  const currentManeuver = maneuvers[Math.min(currentCoordIndex % maneuvers.length, maneuvers.length - 1)];
  const nextManeuver = maneuvers[(currentCoordIndex + 1) % maneuvers.length];

  // Estimated range calculation (40.5 kWh battery, ~0.145 kWh/km)
  const estimatedRangeKm = Math.round((socPercent / 100) * 40.5 * 0.92 / 0.145);

  // Progress percentage along the route
  const progressPercent = Math.min(
    Math.round((currentCoordIndex / Math.max(routeCoords.length - 1, 1)) * 100),
    100
  );

  // ================= SIMULATOR LOOP =================
  useEffect(() => {
    if (gpsMode !== 'SIMULATOR' || !isPlaying) return;

    const intervalMs = 1500 / simSpeedMultiplier;
    const timer = setInterval(() => {
      setCurrentCoordIndex((prev) => {
        const next = prev + 1;
        if (next >= routeCoords.length) {
          return 0; // Loop or finish
        }

        const nextPoint = routeCoords[next];
        setCurrentLocation({
          longitude: nextPoint[0],
          latitude: nextPoint[1],
        });

        // Dynamic speed variation (Ghat vs Expressway)
        const isGhat = next >= 5 && next <= 7;
        const targetSpeed = isGhat
          ? 45 + Math.floor(Math.random() * 15)
          : 85 + Math.floor(Math.random() * 25);
        setSpeedKmh(targetSpeed);

        // Regenerative braking on downhill ghats
        const regen = isGhat && Math.random() > 0.4;
        setIsRegenActive(regen);
        setPowerDrawKw(regen ? -12.4 : 18.5 + (targetSpeed / 100) * 15);

        // Deplete SOC gradually (or recharge during regen)
        setSocPercent((soc) => {
          if (regen) return Math.min(soc + 0.05, 100);
          return Math.max(soc - 0.15 * simSpeedMultiplier, 8);
        });

        return next;
      });
    }, intervalMs);

    return () => clearInterval(timer);
  }, [gpsMode, isPlaying, simSpeedMultiplier, routeCoords]);

  // ================= DEVICE GPS MODE =================
  useEffect(() => {
    if (gpsMode !== 'DEVICE_GPS' || typeof navigator === 'undefined' || !navigator.geolocation) {
      return;
    }

    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        setCurrentLocation({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
        });
        if (pos.coords.speed !== null && !isNaN(pos.coords.speed)) {
          setSpeedKmh(Math.round(pos.coords.speed * 3.6)); // m/s to km/h
        }
      },
      (err) => {
        console.warn('Device Geolocation error:', err.message);
      },
      { enableHighAccuracy: true, maximumAge: 1000 }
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
    alert('Routing locked to nearest Tata Power 60kW DC Fast Charger (2.4 km ahead).');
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
              Mumbai ➔ Pune Expressway Corridor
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
                    Tata Power 60kW DC Charger available 2.4 km ahead at Food Mall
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
              <DynamicRouteMap
                routeCoordinates={routeCoords}
                followVehicle={autoCenterMap}
                activeItineraryItem={{
                  latitude: currentLocation.latitude,
                  longitude: currentLocation.longitude,
                  title: '🚗 Current Vehicle Position',
                }}
              />
            </div>
          </div>

          {/* Quick HUD Metrics Strip */}
          <div className="grid grid-cols-3 gap-2.5 text-center text-xs font-mono">
            <div className="p-3 rounded-2xl bg-slate-900/80 border border-slate-800">
              <div className="text-slate-500 text-[10px] uppercase">Ghat Grade</div>
              <div className="text-base font-bold text-cyan-400">
                {currentCoordIndex >= 5 && currentCoordIndex <= 7 ? '-4.2% Descent' : '+0.5% Level'}
              </div>
            </div>
            <div className="p-3 rounded-2xl bg-slate-900/80 border border-slate-800">
              <div className="text-slate-500 text-[10px] uppercase">Est. Arrival</div>
              <div className="text-base font-bold text-emerald-400">42 mins</div>
            </div>
            <div className="p-3 rounded-2xl bg-slate-900/80 border border-slate-800">
              <div className="text-slate-500 text-[10px] uppercase">Weather</div>
              <div className="text-base font-bold text-slate-200">27°C Clear</div>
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
                  setSocPercent(85);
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
              href={`/trips/${tripId}/summary`}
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
        originName="Mumbai BKC"
        destinationName="Pune Hinjewadi"
        corridorName="Mumbai-Pune Expressway (NH 48) & Bhor Ghat"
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
