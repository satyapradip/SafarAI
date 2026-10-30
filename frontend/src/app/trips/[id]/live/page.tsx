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

import { CoPilotTurnByTurn } from '@/components/copilot/CoPilotTurnByTurn';
import { QuickSOSButton } from '@/components/copilot/QuickSOSButton';
import { AIAssistantDrawer } from '@/components/copilot/AIAssistantDrawer';
import { TripExpenseTracker } from '@/components/copilot/TripExpenseTracker';
import { DynamicRouteMap } from '@/components/map/DynamicRouteMap';
import { LIVE_TELEMETRY_NOT_CONNECTED, formatPlannedDuration, speedFromDevice } from '@/lib/live-trip';
import type { DeviceLocationFix } from '@/lib/emergency';

import {
  ArrowLeft,
  Sparkles,
  Wallet,
  Moon,
  Sun,
  Crosshair,
  MapPinOff,
  BatteryWarning,
  Gauge,
  LocateFixed,
  LocateOff,
} from 'lucide-react';

// No fallback route or maneuvers exist: without a provider route the HUD shows "route unavailable"
// (DEC-048). A placeholder line or instruction would look like real navigation.
//
// R0: there is no simulator and no assumed battery level, pack size, range, power draw, speed, position,
// route progress or ETA. Live vehicle telemetry is not connected. The only live input is the device's own
// location (and speed when the device reports it), used only when the traveler turns it on.

export default function LiveTripHudPage() {
  const params = useParams();
  const searchParams = useSearchParams();
  const tripId = params.id as string;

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

  // Auto-Center Tracking State
  const [autoCenterMap, setAutoCenterMap] = useState(true);

  // Device location: off until the traveler turns it on; null until the device returns a real fix.
  const [deviceLocationOn, setDeviceLocationOn] = useState(false);
  const [deviceFix, setDeviceFix] = useState<{
    latitude: number;
    longitude: number;
    accuracyM: number | null;
    speedKmh: number | null;
    /** When the device measured this position (ms since epoch); null when not reported. */
    timestamp: number | null;
  } | null>(null);
  const [deviceLocationError, setDeviceLocationError] = useState<string | null>(null);
  const currentLocation = deviceFix ? { latitude: deviceFix.latitude, longitude: deviceFix.longitude } : null;
  // The SOS control shows the fix's accuracy and age; a fix stops updating when the device loses it.
  const sosLocationFix: DeviceLocationFix | null = deviceFix
    ? {
        latitude: deviceFix.latitude,
        longitude: deviceFix.longitude,
        accuracyMeters: deviceFix.accuracyM,
        timestamp: deviceFix.timestamp,
      }
    : null;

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
  // A failed load (missing trip, another account's trip, server unreachable) is kept as an error, not turned
  // into an empty itinerary that would read as "no route from the routing provider".
  const { data: itinerary, isError: tripUnavailable } = useQuery<TripItineraryResponse>({
    queryKey: ['itinerary', tripId, effectiveOriginLat, effectiveOriginLng, effectiveDestLat, effectiveDestLng],
    queryFn: async () => {
      const res = await apiClient<TripItineraryResponse>(tripApiUrl);
      const itineraryData = (res as typeof res & { data?: typeof res })?.data || res;
      return itineraryData;
    },
    enabled: Boolean(tripId),
  });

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

  // Trip names only when known; nothing is substituted for a missing name.
  const originName = itinerary?.originName || effectiveOriginName || undefined;
  const destinationName = itinerary?.destinationName || effectiveDestName || undefined;
  const corridorTitle = originName && destinationName ? `${originName} ➔ ${destinationName}` : 'Trip route';

  // The device position is not matched to the route, so the current step, route progress and remaining
  // time are unknown. No step is shown as "current".
  const turnByTurnMessage = maneuvers.length > 0
    ? `Turn-by-turn guidance is not available: live position matching is not connected. The planned route has ${maneuvers.length} steps.`
    : undefined;

  // The provider's planned total duration, not a live ETA ('—' when unknown).
  const plannedDuration = formatPlannedDuration(routeAvailable ? itinerary?.totalDurationMinutes : null);

  // Road grade needs real elevation, which the itinerary does not carry. A grade derived from latitude
  // changes would be invented terrain, so it is shown as unavailable.
  const elevationGrade = 'Unavailable';

  // Weather from itinerary
  const weatherDisplay = itinerary?.weatherOverview
    ? itinerary.weatherOverview.split('.')[0].replace(/\(.*?\)/, '').trim().substring(0, 15)
    : '—';

  // ================= DEVICE LOCATION (OPT-IN, REAL FIXES ONLY) =================
  useEffect(() => {
    if (!deviceLocationOn) return;
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setDeviceLocationError('Device location is not available in this browser.');
      return;
    }

    setDeviceLocationError(null);
    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        setDeviceFix({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          accuracyM: Number.isFinite(pos.coords.accuracy) ? Math.round(pos.coords.accuracy) : null,
          // Speed only when the device reports it; it is never derived, modelled or assumed.
          speedKmh: speedFromDevice(pos.coords.speed),
          timestamp: Number.isFinite(pos.timestamp) ? pos.timestamp : null,
        });
      },
      (err) => {
        setDeviceLocationError(
          err.code === err.PERMISSION_DENIED ? 'Location permission was denied.' : 'The device could not determine its location.'
        );
      },
      { enableHighAccuracy: true, maximumAge: 1000, timeout: 10000 }
    );

    return () => navigator.geolocation.clearWatch(watchId);
  }, [deviceLocationOn]);

  const toggleDeviceLocation = () => {
    if (deviceLocationOn) {
      setDeviceLocationOn(false);
      setDeviceFix(null);
      setDeviceLocationError(null);
    } else {
      setDeviceLocationOn(true);
    }
  };

  // DOCS/PAGES.md §6.7: no empty cockpit when there is no trip to drive.
  if (tripUnavailable) {
    return (
      <main className="min-h-screen bg-[#030712] text-slate-100 flex items-center justify-center px-4 py-12">
        <div className="max-w-md w-full rounded-3xl bg-slate-900 border border-slate-800 p-8 text-center space-y-4" role="status" data-testid="live-trip-unavailable">
          <MapPinOff className="h-8 w-8 text-rose-400 mx-auto" />
          <h1 className="text-lg font-black text-white">Live trip unavailable</h1>
          <p className="text-sm text-slate-300">
            This trip could not be loaded, so there is nothing to navigate. It may not exist, it may belong to another
            account, or the server may be unreachable.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            <Link href={`/trips/${tripId}`} className="inline-flex items-center gap-1.5 text-sm font-black text-sky-300 hover:text-sky-200">
              <ArrowLeft className="w-4 h-4" />
              <span>Back to trip</span>
            </Link>
            <Link href="/trips/plan" className="text-sm font-black text-sky-300 hover:text-sky-200">
              Plan a trip
            </Link>
          </div>
          <p className="text-xs text-slate-400">
            In an emergency, call <a href="tel:112" className="font-black text-rose-300 underline">112</a>. SafarAI does not dispatch help.
          </p>
        </div>
      </main>
    );
  }

  const hudCanvasBg = highContrastMode ? 'bg-[#030712] text-slate-100' : 'bg-slate-950 text-slate-100';

  return (
    <div className={`min-h-screen ${hudCanvasBg} flex flex-col font-sans transition-colors duration-300 select-none overflow-x-hidden`}>
      {/* ================= TOP STATUS BAR ================= */}
      <header className="px-4 py-3 border-b border-slate-800/80 bg-black/60 backdrop-blur-xl flex items-center justify-between gap-3 sticky top-0 z-40">
        <div className="flex items-center gap-3">
          <Link
            href={`/trips/${tripId}`}
            className="p-2 rounded-xl bg-slate-900 border border-slate-800 hover:bg-slate-800 text-slate-300 hover:text-white transition"
            title="Exit live trip"
          >
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-sm sm:text-base font-black tracking-tight text-white">
                SafarAI live trip
              </h1>
            </div>
            <p className="text-[11px] text-slate-400 truncate max-w-[200px] sm:max-w-xs">
              {corridorTitle}
            </p>
          </div>
        </div>

        {/* SOS Button (no battery level is passed: telemetry is not connected) */}
        <div className="flex items-center gap-2 sm:gap-3">
          <QuickSOSButton currentLocation={sosLocationFix} tripId={tripId} />
        </div>
      </header>

      {/* ================= MAIN DASHBOARD BODY ================= */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-3 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 items-start">
        {/* LEFT COLUMN: Turn-By-Turn Navigation + Telemetry HUD (7 cols) */}
        <div className="lg:col-span-7 space-y-4">
          {/* Turn-By-Turn Banner: no step is shown as current without position matching */}
          <CoPilotTurnByTurn
            currentManeuver={null}
            nextManeuver={null}
            highContrastMode={highContrastMode}
            unavailableMessage={turnByTurnMessage}
          />

          {/* Vehicle telemetry: not connected. Nothing is estimated in its place. */}
          <div
            className="rounded-3xl border border-slate-800 bg-black/90 p-4 sm:p-6 space-y-4"
            data-testid="live-telemetry-not-connected"
          >
            <div className="flex items-start gap-3">
              <BatteryWarning className="h-6 w-6 text-slate-400 shrink-0" />
              <div>
                <p className="text-sm font-black text-slate-100">{LIVE_TELEMETRY_NOT_CONNECTED}</p>
                <p className="text-xs text-slate-400 mt-1">
                  Battery level, range and power draw are not shown because no vehicle data source is connected.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-center text-xs font-mono">
              <div className="p-3 rounded-2xl bg-slate-900/80 border border-slate-800">
                <div className="text-slate-500 text-[10px] uppercase">Battery</div>
                <div className="text-base font-bold text-slate-300">Not connected</div>
              </div>
              <div className="p-3 rounded-2xl bg-slate-900/80 border border-slate-800">
                <div className="text-slate-500 text-[10px] uppercase flex items-center justify-center gap-1">
                  <Gauge className="h-3 w-3" /> Speed (device)
                </div>
                <div className="text-base font-bold text-slate-300">
                  {deviceFix?.speedKmh != null ? `${deviceFix.speedKmh} km/h` : '—'}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: Interactive Live Corridor Map (5 cols) */}
        <div className="lg:col-span-5 space-y-4">
          <div className="rounded-3xl border border-slate-800 bg-black/80 overflow-hidden shadow-2xl relative h-[340px] sm:h-[450px]">
            {/* Live Map Header */}
            <div className="absolute top-3 left-3 right-3 z-[1000] flex items-center justify-between pointer-events-none">
              <span className="px-3 py-1 rounded-full bg-slate-950/90 border border-slate-700 text-xs font-mono font-bold text-cyan-300 shadow-xl pointer-events-auto">
                {deviceFix
                  ? `📍 ${deviceFix.latitude.toFixed(4)}°, ${deviceFix.longitude.toFixed(4)}° (device)`
                  : 'Location not shared'}
              </span>
              <div className="flex items-center gap-1.5 pointer-events-auto">
                {deviceFix && (
                  <button
                    type="button"
                    onClick={() => setAutoCenterMap(!autoCenterMap)}
                    className={`px-2.5 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 shadow-xl transition-all ${
                      autoCenterMap
                        ? 'bg-cyan-500/20 border-cyan-500 text-cyan-300 shadow-[0_0_15px_rgba(6,182,212,0.4)]'
                        : 'bg-slate-950/90 border-slate-700 text-slate-400 hover:text-white'
                    }`}
                    title="Keep the map centred on the device location"
                  >
                    <Crosshair className={`h-3.5 w-3.5 ${autoCenterMap ? 'text-cyan-400' : 'text-slate-400'}`} />
                    <span className="text-[11px] font-mono">{autoCenterMap ? 'Following' : 'Follow'}</span>
                  </button>
                )}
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
                  followVehicle={autoCenterMap && Boolean(deviceFix)}
                  activeItineraryItem={
                    deviceFix
                      ? { latitude: deviceFix.latitude, longitude: deviceFix.longitude, title: '📍 Device location' }
                      : null
                  }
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
              <div className="text-slate-500 text-[10px] uppercase">Planned Drive Time</div>
              <div className="text-base font-bold text-emerald-400">{plannedDuration}</div>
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
          {/* Device location control (opt-in) */}
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={toggleDeviceLocation}
              className={`p-2.5 rounded-xl border font-bold text-xs flex items-center gap-1.5 transition ${
                deviceLocationOn
                  ? 'bg-emerald-600/20 border-emerald-500 text-emerald-300'
                  : 'bg-slate-900 border-slate-700 text-slate-200'
              }`}
              data-testid="device-location-toggle"
            >
              {deviceLocationOn ? <LocateFixed className="h-4 w-4" /> : <LocateOff className="h-4 w-4" />}
              <span className="hidden sm:inline">{deviceLocationOn ? 'Stop Device Location' : 'Use Device Location'}</span>
            </button>
            <span className="text-[11px] text-slate-400 font-mono truncate">
              {deviceLocationError
                ? deviceLocationError
                : deviceLocationOn
                ? deviceFix
                  ? `Device location${deviceFix.accuracyM !== null ? ` ±${deviceFix.accuracyM} m` : ''}`
                  : 'Waiting for device location...'
                : 'Device location off'}
            </span>
          </div>

          {/* Drawer Triggers */}
          <div className="flex items-center gap-2">
            {/* AI Assistant Drawer Trigger */}
            <button
              type="button"
              onClick={() => setIsAssistantOpen(true)}
              className="px-3.5 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-bold text-xs sm:text-sm flex items-center gap-2 shadow-[0_0_20px_rgba(6,182,212,0.4)] transition"
            >
              <Sparkles className="h-4 w-4 text-cyan-200" />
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

          </div>
        </div>
      </footer>

      {/* ================= DRAWERS ================= */}
      <AIAssistantDrawer
        isOpen={isAssistantOpen}
        onClose={() => setIsAssistantOpen(false)}
        currentLocation={currentLocation}
        vehicleMode="EV"
        tripId={tripId}
        originName={originName}
        destinationName={destinationName}
        speedKmh={deviceFix?.speedKmh ?? undefined}
      />

      <TripExpenseTracker
        isOpen={isWalletOpen}
        onClose={() => setIsWalletOpen(false)}
        tripId={tripId}
      />
    </div>
  );
}
