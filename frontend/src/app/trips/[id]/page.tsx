'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@/lib/api-client';
import { ITINERARY_DEMO_NOTICE, safetyScoreLabel } from '@/lib/corridor-sources';
import {
  NO_TRIP_SELECTED,
  TripPlanUnavailableError,
  requireEvItineraryFacts,
  intentLoadFailure,
  parseStoredTrip,
  resolveTripEndpoints,
} from '@/lib/trip-session';
import {
  TripItineraryResponse,
  ItineraryItemDto,
  TripIntentResponse,
  itineraryChargingUiState,
  itineraryDaysForDisplay,
} from '@safarai/types';
import { DayTimeline } from '@/components/itinerary/DayTimeline';
import { DynamicRouteMap } from '@/components/map/DynamicRouteMap';
import { ChargingPlanCard } from '@/components/route/ChargingPlanCard';
import { TripItinerarySkeleton } from '@/components/ui/skeletons/TripItinerarySkeleton';
import {
  ArrowLeft,
  Sparkles,
  Car,
  Shield,
  IndianRupee,
  Share2,
  Navigation,
  CloudSun,
  Loader2,
  MapPin,
  AlertTriangle,
} from 'lucide-react';
import { shareOrCopyLink, shareOutcomeMessage } from '@/lib/share-link';

/**
 * DEC-054 (Option A), DEC-055: whether the itinerary's vehicle and energy inputs are confirmed comes
 * from the backend's charging notice (`itineraryChargingUiState`, `itineraryDaysForDisplay`), never
 * from a page constant, narrative text or legacy charging fields. The itinerary's energy run uses
 * assumed vehicle consumption and driving conditions, so its notice says unconfirmed: the charging
 * card shows VEHICLE_INPUTS_UNCONFIRMED and CHARGING_STOP items are left out of the timeline and the
 * map. A missing or inconsistent notice (an older cached itinerary) is unconfirmed too.
 */

function TripItineraryContent() {
  const params = useParams();
  const searchParams = useSearchParams();
  const tripId = params.id as string;
  const intentSessionId = searchParams.get('intentSession');

  const originLat = searchParams.get('originLat');
  const originLng = searchParams.get('originLng');
  const destLat = searchParams.get('destLat');
  const destLng = searchParams.get('destLng');
  const originName = searchParams.get('originName');
  const destName = searchParams.get('destName');
  const modeParam = searchParams.get('mode');

  // Mobile View Tab: 'timeline' | 'map'
  const [mobileTab, setMobileTab] = useState<'timeline' | 'map'>('timeline');

  // Result of the last Share action (copy fallback or failure); null when nothing needs saying.
  const [shareMessage, setShareMessage] = useState<string | null>(null);
  const [isSharing, setIsSharing] = useState(false);

  // Active highlighted waypoint on the map
  const [activeItem, setActiveItem] = useState<ItineraryItemDto | null>(null);

  // Fetch or generate the itinerary
  const { data: itinerary, isLoading, error } = useQuery({
    queryKey: ['itinerary', tripId, intentSessionId, originLat, originLng, destLat, destLng],
    queryFn: async () => {
      // R1-F: endpoints come only from the intent session, the URL or the trip stored on this device.
      // There is no default corridor.
      let storedTrip: ReturnType<typeof parseStoredTrip> = null;
      if (typeof window !== 'undefined') {
        try {
          storedTrip = parseStoredTrip(localStorage.getItem('safarai_last_active_trip'));
        } catch {
          // Storage unavailable: no stored fallback endpoints.
        }
      }
      const endpoints = resolveTripEndpoints(
        { originName, originLat, originLng, destName, destLat, destLng },
        storedTrip
      );

      // 1. If intentSessionId exists, hydrate intent first or plan directly
      const payload: Record<string, unknown> = {
        intentSessionId: intentSessionId || undefined,
        origin: endpoints?.origin,
        destination: endpoints?.destination,
        mode: modeParam || 'EV',
        durationDays: 2,
        travelerCount: 2,
        budgetTier: 'BALANCED',
        dietaryPreferences: ['PURE_VEG'],
        interests: ['NATURE', 'FOOD'],
        // R1-G5 (D5): no default vehicle facts. An EV trip uses only the intent's own facts (below).
      };

      if (!intentSessionId && !endpoints) {
        throw new TripPlanUnavailableError('NO_TRIP_SELECTED', NO_TRIP_SELECTED);
      }

      if (intentSessionId) {
        // An expired or inaccessible session is reported, never replaced by other values (R1-F).
        let intentData: TripIntentResponse;
        try {
          intentData = await apiClient<TripIntentResponse>(`/trips/intent/${intentSessionId}`);
        } catch (err) {
          throw intentLoadFailure(err);
        }
        if (intentData && intentData.intent) {
          payload.origin = intentData.intent.origin;
          payload.destination = intentData.intent.destination;
          payload.mode = intentData.intent.mode;
          payload.durationDays = intentData.intent.durationDays;
          payload.travelerCount = intentData.intent.travelerCount;
          payload.budgetTier = intentData.intent.budgetTier;
          payload.dietaryPreferences = intentData.intent.dietaryPreferences;
          payload.interests = intentData.intent.interests;
          if (intentData.intent.evParams) {
            payload.batteryCapacityKwh = intentData.intent.evParams.batteryCapacityKwh;
            payload.startingSocPercent = intentData.intent.evParams.startingSocPercent;
          }
        }
      }

      // An EV itinerary is requested only with the traveler's own facts; otherwise nothing is planned.
      if (payload.mode === 'EV') {
        Object.assign(
          payload,
          requireEvItineraryFacts({
            batteryCapacityKwh: payload.batteryCapacityKwh as number | undefined,
            startingSocPercent: payload.startingSocPercent as number | undefined,
          })
        );
      }

      return await apiClient<TripItineraryResponse>('/itinerary/plan', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },
    staleTime: 5 * 60 * 1000,
  });

  // Persist active trip route in localStorage once loaded to keep all UI dynamic
  useEffect(() => {
    if (!itinerary || typeof window === 'undefined') return;
    try {
      const orig = itinerary.routeGeometry?.coordinates?.[0];
      const dest = itinerary.routeGeometry?.coordinates?.[itinerary.routeGeometry.coordinates.length - 1];
      if (orig && dest) {
        localStorage.setItem(
          'safarai_last_active_trip',
          JSON.stringify({
            originName: itinerary.originName || originName || 'Origin',
            destinationName: itinerary.destinationName || destName || 'Destination',
            originCoords: [orig[1], orig[0]], // [lat, lng]
            destCoords: [dest[1], dest[0]], // [lat, lng]
            corridorName: `${itinerary.originName || originName || 'Origin'} ➔ ${itinerary.destinationName || destName || 'Destination'}`,
            tripId,
            totalDistanceKm: itinerary.totalDistanceKm,
            totalDurationMinutes: itinerary.totalDurationMinutes,
            mode: itinerary.mode,
          })
        );
        window.dispatchEvent(new Event('safarai_active_trip_updated'));
      }
    } catch {
      // Best-effort: storage may be full or blocked; the itinerary page is unaffected.
    }
  }, [itinerary, originName, destName, tripId]);

  // Days as shown on this page: without charging stops unless the notice confirms the inputs (DEC-054, DEC-055).
  const visibleDays = React.useMemo(() => {
    if (!itinerary?.days) return [];
    return itineraryDaysForDisplay(itinerary);
  }, [itinerary]);

  // Extract all itinerary stops across all days for the map
  const mapItineraryStops = React.useMemo(() => {
    return visibleDays.flatMap((day) =>
      day.items.map((item) => ({
        id: item.id,
        latitude: item.coordinates.latitude,
        longitude: item.coordinates.longitude,
        title: item.title,
        type: item.type,
        isSwapped: item.isSwapped,
        timeSlot: item.timeSlot,
        locationName: item.locationName,
      }))
    );
  }, [visibleDays]);

  if (isLoading) {
    return <TripItinerarySkeleton />;
  }

  if (error || !itinerary) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center p-6 text-center">
        <div className="w-14 h-14 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mb-4">
          <ArrowLeft className="w-6 h-6" />
        </div>
        <h2 className="text-xl font-bold text-slate-900 mb-2">Unable to Load Itinerary</h2>
        <p className="text-sm text-slate-500 mb-6">
          {(error as Error)?.message || 'Could not retrieve multi-day trip schedule. Please try again.'}
        </p>
        {error instanceof TripPlanUnavailableError && (
          <Link
            href={error.reason === 'SIGN_IN_REQUIRED' ? '/login' : '/trips/plan'}
            className="mb-3 px-5 py-2.5 rounded-xl bg-azure-600 text-white text-sm font-medium hover:bg-azure-700 transition-colors"
            data-testid="trip-plan-recovery"
          >
            {error.reason === 'SIGN_IN_REQUIRED' ? 'Sign in' : 'Start a new trip plan'}
          </Link>
        )}
        <Link
          href="/routes/planner"
          className="px-5 py-2.5 rounded-xl bg-slate-900 text-white text-sm font-medium hover:bg-slate-800 transition-colors"
        >
          Return to Route Planner
        </Link>
      </div>
    );
  }

  const originCoords = itinerary.routeGeometry?.coordinates?.[0];
  const destCoords = itinerary.routeGeometry?.coordinates?.[itinerary.routeGeometry.coordinates.length - 1];

  const liveUrl = originCoords && destCoords
    ? `/trips/${tripId}/live?originLat=${originCoords[1]}&originLng=${originCoords[0]}&destLat=${destCoords[1]}&destLng=${destCoords[0]}&originName=${encodeURIComponent(itinerary.originName || originName || '')}&destName=${encodeURIComponent(itinerary.destinationName || destName || '')}`
    : `/trips/${tripId}/live`;

  // No link to the post-trip summary: completed trips are not recorded, so that page is always unavailable.

  const handleShare = async () => {
    setIsSharing(true);
    setShareMessage(null);
    const outcome = await shareOrCopyLink({ title: itinerary.title, url: window.location.href }, navigator);
    setShareMessage(shareOutcomeMessage(outcome));
    setIsSharing(false);
  };

  // B5's charging UI state over the canonical section; the notice decides input confirmation (DEC-055).
  const chargingUiState = itineraryChargingUiState(itinerary);

  return (
    <div className="text-slate-900 pb-16">
      {/* Trip toolbar, sticky under the app shell header */}
      <header className="sticky top-16 z-30 bg-surface border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              href="/routes/planner"
              className="p-2 rounded-xl text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors"
              title="Back to Route Planner"
            >
              <ArrowLeft className="w-5 h-5" />
            </Link>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-bold tracking-wider uppercase text-emerald-600">
                  {itinerary.mode === 'EV' ? '⚡ Electric Odyssey' : '🚗 Scenic Explorer'}
                </span>
                <span className="text-slate-300">•</span>
                <span className="text-xs font-semibold text-slate-500">
                  {itinerary.totalDays} Days • {itinerary.totalDistanceKm} km
                </span>
              </div>
              <h1 className="text-base sm:text-lg font-black text-slate-900 truncate">
                {itinerary.title}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span role="status" aria-live="polite" className="sr-only sm:not-sr-only text-xs text-slate-600" data-testid="share-status">
              {shareMessage}
            </span>
            <button
              type="button"
              onClick={handleShare}
              disabled={isSharing}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60 focus:outline-none focus-visible:ring-2 focus-visible:ring-azure-500 focus-visible:ring-offset-2 transition-colors"
            >
              {isSharing ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <Share2 className="w-4 h-4" aria-hidden="true" />}
              Share
            </button>
            <Link
              href={liveUrl}
              className="inline-flex items-center gap-2 px-4 py-2 min-h-[40px] rounded-xl bg-azure-600 hover:bg-azure-700 text-white text-xs sm:text-sm font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-azure-500 focus-visible:ring-offset-2 transition-colors"
            >
              <Navigation className="w-4 h-4" aria-hidden="true" />
              <span>Start live trip</span>
            </Link>
          </div>
        </div>
      </header>

      {/* Main Container */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-6">
        {/* EV energy estimate without terrain: SOC values and the charging decision are unconfirmed.
            A missing assessment (older itinerary) is treated the same way. */}
        {itinerary.mode === 'EV' && itinerary.energyAssessment?.terrain !== 'MODELLED' && (
          <div
            role="status"
            data-testid="itinerary-terrain-not-modelled"
            className="mb-6 p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 flex items-start gap-3"
          >
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div className="text-sm">
              <div className="font-bold">Battery estimates exclude terrain</div>
              <p className="mt-0.5 text-amber-800">
                Elevation data was unavailable, so the SOC values below leave out climbs and regeneration and the
                need for a charging stop is not confirmed. Do not assume the trip can be completed without charging.
              </p>
            </div>
          </div>
        )}

        {itinerary.mode === 'EV' && (
          <div className="mb-6">
            <ChargingPlanCard state={chargingUiState} plannerHref="/routes/planner" />
          </div>
        )}

        {/* R1-G4 (D1): corridor stops and advisories from demo seed data are labelled as such. */}
        {itinerary.corridorDataOrigin === 'DEMO_SEED' && (
          <div
            className="mb-6 p-3 rounded-2xl bg-amber-50 border border-amber-200 text-xs font-bold text-amber-800"
            data-testid="itinerary-demo-notice"
          >
            {ITINERARY_DEMO_NOTICE}
          </div>
        )}

        {/* Quick Trip Intelligence Stats Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5 mb-6">
          <div className="rounded-2xl bg-white border border-slate-200/90 p-4 shadow-xs">
            <span className="text-xs font-medium text-slate-500 block mb-1">Total Highway Distance</span>
            <div className="flex items-center gap-1.5 text-lg font-bold text-slate-900">
              <Car className="w-4 h-4 text-emerald-600" />
              {itinerary.totalDistanceKm} km
            </div>
          </div>

          <div className="rounded-2xl bg-white border border-slate-200/90 p-4 shadow-xs">
            <span className="text-xs font-medium text-slate-500 block mb-1">Corridor Safety Score</span>
            <div className="flex items-center gap-1.5 text-lg font-bold text-slate-900">
              <Shield className="w-4 h-4 text-blue-600" />
              {/* R1-G4 (D1): no safety source, so no corridor safety score. */}
              {safetyScoreLabel(itinerary.safetyScore)}
            </div>
          </div>

          <div className="rounded-2xl bg-white border border-slate-200/90 p-4 shadow-xs">
            <span className="text-xs font-medium text-slate-500 block mb-1">Weather Outlook</span>
            <div className="flex items-center gap-1.5 text-xs sm:text-sm font-bold text-slate-800 line-clamp-1">
              <CloudSun className="w-4 h-4 text-amber-500 shrink-0" />
              {itinerary.weatherOverview.split('.')[0]}
            </div>
          </div>

          <div className="rounded-2xl bg-white border border-slate-200/90 p-4 shadow-xs">
            <span className="text-xs font-medium text-slate-500 block mb-1">Estimated Trip Budget</span>
            <div className="flex items-center gap-1.5 text-lg font-bold text-emerald-700">
              <IndianRupee className="w-4 h-4" />
              ₹{itinerary.totalEstimatedCost}
            </div>
          </div>
        </div>

        {/* Mobile View Mode Switcher (Visible only on small screens) */}
        <div className="sm:hidden flex items-center justify-center p-1 bg-slate-200/80 rounded-xl mb-5">
          <button
            type="button"
            onClick={() => setMobileTab('timeline')}
            className={`flex-1 py-2 rounded-lg text-xs font-bold transition-all ${
              mobileTab === 'timeline'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            🗓️ Multi-Day Timeline
          </button>
          <button
            type="button"
            onClick={() => setMobileTab('map')}
            className={`flex-1 py-2 rounded-lg text-xs font-bold transition-all ${
              mobileTab === 'map'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            🗺️ Interactive Route Map
          </button>
        </div>

        {/* 2-Column Responsive Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Column: Multi-Day Timeline Schedule */}
          <div className={`lg:col-span-7 ${mobileTab === 'map' ? 'hidden sm:block' : 'block'}`}>
            <DayTimeline
              days={visibleDays}
              activeItemId={activeItem?.id}
              onSelectItem={(item) => {
                setActiveItem(item);
                // On mobile, if item is selected, user can toggle to map to view it
              }}
            />
          </div>

          {/* Right Column: Synchronized Leaflet Route Map & Weather Card */}
          <div className={`lg:col-span-5 space-y-5 lg:sticky lg:top-20 ${mobileTab === 'timeline' ? 'hidden sm:block' : 'block'}`}>
            {/* Map Container Card */}
            <div className="rounded-3xl overflow-hidden border border-slate-200 shadow-md bg-white">
              <div className="p-4 border-b border-slate-100 flex items-center justify-between">
                <div>
                  <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
                    <MapPin className="w-4 h-4 text-emerald-600" />
                    Synchronized Route Corridor
                  </h3>
                  <p className="text-xs text-slate-500">
                    {activeItem ? `Focused on: ${activeItem.title}` : 'Click any stop on the timeline to inspect'}
                  </p>
                </div>
                {activeItem && (
                  <button
                    type="button"
                    onClick={() => setActiveItem(null)}
                    className="text-xs text-slate-400 hover:text-slate-600 font-medium"
                  >
                    Reset Zoom
                  </button>
                )}
              </div>

              <div className="h-[420px] sm:h-[480px] w-full relative">
                <DynamicRouteMap
                  origin={{
                    latitude: originCoords[1],
                    longitude: originCoords[0],
                    name: visibleDays[0]?.items[0]?.locationName || 'Origin',
                  }}
                  destination={{
                    latitude: destCoords[1],
                    longitude: destCoords[0],
                    name: visibleDays[visibleDays.length - 1]?.items.slice(-1)[0]?.locationName || 'Destination',
                  }}
                  routeCoordinates={itinerary.routeGeometry.coordinates}
                  itineraryStops={mapItineraryStops}
                  activeItineraryItem={
                    activeItem
                      ? {
                          latitude: activeItem.coordinates.latitude,
                          longitude: activeItem.coordinates.longitude,
                          title: activeItem.title,
                        }
                      : null
                  }
                />
              </div>
            </div>

            {/* Weather & Dynamic Reordering Information Card */}
            <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">
                <CloudSun className="w-4 h-4 text-amber-500" />
                Adaptive Weather Engine
              </div>
              <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                {itinerary.weatherOverview}
              </p>
              <div className="mt-3 pt-3 border-t border-slate-100 flex items-center gap-2 text-xs text-slate-500">
                <Sparkles className="w-4 h-4 text-emerald-500 shrink-0" />
                <span>Weather is shown only when forecast data is available for this corridor.</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function TripItineraryPage() {
  return (
    <React.Suspense
      fallback={
        <div className="min-h-[60vh] flex items-center justify-center" role="status" aria-label="Loading trip">
          <Loader2 className="w-8 h-8 text-azure-600 animate-spin" aria-hidden="true" />
        </div>
      }
    >
      <TripItineraryContent />
    </React.Suspense>
  );
}

