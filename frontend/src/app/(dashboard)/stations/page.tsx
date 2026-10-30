'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { ChargingStationDto, ConnectorType } from '@safarai/types';
import { apiClient } from '@/lib/api-client';
import { StationCard } from '@/components/station/StationCard';
import { StationCardSkeleton } from '@/components/ui/skeletons/StationCardSkeleton';
import { StationFilterBar } from '@/components/station/StationFilterBar';
import { DynamicStationMap } from '@/components/map/DynamicStationMap';
import Link from 'next/link';
import { Zap, MapPin, Navigation } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { PlaceSearchField } from '@/components/wizard/PlaceSearchField';
import { NO_VERIFIED_CHARGING_DATA, isReportedAvailable } from '@/lib/station-availability';
import { parseLastPlannedTrip } from '@/lib/dashboard';
import { isValidLatLng } from '@/lib/place-coordinates';
import { deviceLocationMessage, requestDeviceLocation } from '@/lib/device-location';
import { EMPTY_PLACE, resolvePlace, type PlaceDraft } from '@/lib/place-selection';

/**
 * The search centre for the station query, and where it came from. There is no default centre: until the
 * traveler shares a location, chooses a place or has planned a trip, nothing is searched.
 */
type SearchCentre =
  | { source: 'LAST_TRIP'; lat: number; lng: number; label: string }
  | { source: 'DEVICE'; lat: number; lng: number }
  | { source: 'PLACE'; lat: number; lng: number; label: string };

function centreLabel(centre: SearchCentre): string {
  if (centre.source === 'DEVICE') return 'Your device location';
  if (centre.source === 'LAST_TRIP') return `Start of your last planned trip (${centre.label})`;
  return centre.label;
}

/**
 * Charging station list (R0 containment).
 *
 * Shows only stations returned by the SafarAI API. There is no client-side fallback: when the API returns
 * nothing or fails, the page says so. Availability is read from the canonical `availability` section.
 */
export default function StationsPage() {
  const [stations, setStations] = useState<ChargingStationDto[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);

  // Filters State
  const [search, setSearch] = useState('');
  const [selectedConnectors, setSelectedConnectors] = useState<ConnectorType[]>([]);
  const [minPowerKw, setMinPowerKw] = useState<number | undefined>(undefined);
  const [availableOnly, setAvailableOnly] = useState(false);
  const [sortBy, setSortBy] = useState<'distance' | 'power' | 'tariff' | 'rating'>('distance');

  // Selected Station State
  const [selectedStationId, setSelectedStationId] = useState<string | null>(null);

  // Search centre for the API query. It is a query parameter only, stated on the page with its source,
  // and null until one exists (no default location).
  const [centre, setCentre] = useState<SearchCentre | null>(null);
  const [isLocating, setIsLocating] = useState(false);
  const [locationMessage, setLocationMessage] = useState<string | null>(null);
  const [showPlaceSearch, setShowPlaceSearch] = useState(false);
  const [placeDraft, setPlaceDraft] = useState<PlaceDraft>(EMPTY_PLACE);

  // Device location only after the traveler taps "Use my location" (never on page load).
  const handleUseMyLocation = async () => {
    setIsLocating(true);
    setLocationMessage(null);
    const result = await requestDeviceLocation(navigator.geolocation, { timeout: 10000, maximumAge: 60000 });
    if (result.ok) {
      setCentre({ source: 'DEVICE', lat: result.location.latitude, lng: result.location.longitude });
      setShowPlaceSearch(false);
    } else {
      setLocationMessage(deviceLocationMessage(result.reason));
    }
    setIsLocating(false);
  };

  // A place chosen from search results (validated coordinates) becomes the centre.
  const handlePlaceChange = (draft: PlaceDraft) => {
    setPlaceDraft(draft);
    const place = resolvePlace(draft);
    if (place) {
      setCentre({ source: 'PLACE', lat: place.latitude, lng: place.longitude, label: place.name });
      setShowPlaceSearch(false);
      setLocationMessage(null);
    }
  };

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const trip = parseLastPlannedTrip(localStorage.getItem('safarai_last_active_trip'));
      const origin = trip?.originCoords ? { latitude: trip.originCoords[0], longitude: trip.originCoords[1] } : null;
      if (trip && isValidLatLng(origin)) {
        setCentre({ source: 'LAST_TRIP', lat: origin.latitude, lng: origin.longitude, label: trip.originName });
      }
    } catch {
      // Storage unavailable or a malformed stored trip: no centre until the traveler chooses one.
    }
    // No automatic location request: the traveler can choose "Use my location".
  }, []);

  // Fetch stations from the API only. Empty or failed results are shown as such, never filled in.
  const fetchStations = useCallback(async () => {
    if (!centre) return;
    try {
      setIsLoading(true);
      setLoadFailed(false);

      const params = new URLSearchParams();
      params.append('latitude', centre.lat.toString());
      params.append('longitude', centre.lng.toString());
      params.append('radiusKm', '150');

      if (minPowerKw) params.append('minPowerKw', minPowerKw.toString());
      if (availableOnly) params.append('availableOnly', 'true');

      const res = await apiClient<ChargingStationDto[]>(
        `/stations?${params.toString()}`
      );

      const list = Array.isArray(res) ? res : [];
      setStations(list);
      // Auto-select the first station only when none is selected (read from state, not a closure).
      if (list.length > 0) {
        setSelectedStationId((current) => current || list[0].id);
      }
    } catch {
      setStations([]);
      setLoadFailed(true);
    } finally {
      setIsLoading(false);
    }
  }, [centre, minPowerKw, availableOnly]);

  useEffect(() => {
    fetchStations();
  }, [fetchStations]);

  // No realtime occupancy listener: availability is read from the REST response's canonical section
  // (REST state is authoritative over realtime state, CLAUDE.md non-negotiable 5).

  const handleToggleConnector = (connector: ConnectorType) => {
    setSelectedConnectors((prev) =>
      prev.includes(connector) ? prev.filter((c) => c !== connector) : [...prev, connector]
    );
  };

  const handleResetFilters = () => {
    setSearch('');
    setSelectedConnectors([]);
    setMinPowerKw(undefined);
    setAvailableOnly(false);
    setSortBy('distance');
  };

  // Filter and sort stations locally for instantaneous response
  const filteredStations = useMemo(() => {
    return stations
      .filter((st) => {
        // Search filter
        if (search.trim()) {
          const q = search.toLowerCase().trim();
          const matchName = st.name.toLowerCase().includes(q);
          const matchNetwork = st.networkName.toLowerCase().includes(q);
          const matchAddress = st.address.toLowerCase().includes(q);
          if (!matchName && !matchNetwork && !matchAddress) return false;
        }

        // Connector filter
        if (selectedConnectors.length > 0) {
          const hasConnector = selectedConnectors.some((c) => st.connectorTypes.includes(c));
          if (!hasConnector) return false;
        }

        // Min Power filter
        if (minPowerKw && (st.maxPowerKw ?? 0) < minPowerKw) {
          return false;
        }

        // Available Only
        if (availableOnly && (!isReportedAvailable(st.availability) || st.status !== 'ACTIVE')) {
          return false;
        }

        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'distance') {
          return (a.distanceMeters ?? 0) - (b.distanceMeters ?? 0);
        }
        if (sortBy === 'power') {
          return (b.maxPowerKw ?? 0) - (a.maxPowerKw ?? 0);
        }
        if (sortBy === 'tariff') {
          // UNKNOWN tariffs sort last
          if (a.tariffPerKwh === null) return b.tariffPerKwh === null ? 0 : 1;
          if (b.tariffPerKwh === null) return -1;
          return a.tariffPerKwh - b.tariffPerKwh;
        }
        if (sortBy === 'rating') {
          // Unrated stations sort last; a missing rating is not treated as zero stars.
          if (a.averageRating == null) return b.averageRating == null ? 0 : 1;
          if (b.averageRating == null) return -1;
          return b.averageRating - a.averageRating;
        }
        return 0;
      });
  }, [stations, search, selectedConnectors, minPowerKw, availableOnly, sortBy]);

  return (
    <div className="space-y-6 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
      {/* Top Section Header with Antigravity Glassmorphism */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-6 rounded-3xl bg-white/95 backdrop-blur-xl border border-slate-200/90 shadow-soft-float">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-slate-900 font-display">
            Charging Stations
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 font-medium mt-1">
            Stations known to SafarAI within 150 km of the location you choose. Availability is shown only when a source
            reports it.
          </p>
        </div>

        {/* Result count: stations returned by the API, nothing derived. Shown only after a search has a
            location; before that no search has run, so a "0" would read as a result. */}
        {centre && !isLoading && (
        <div className="flex items-center space-x-3 shrink-0" data-testid="stations-result-count">
          <div className="px-4 py-2.5 rounded-2xl bg-white border border-slate-200 shadow-sm flex items-center space-x-2.5">
            <div className="p-1.5 rounded-xl bg-azure-50 text-azure-600">
              <MapPin className="w-4 h-4" />
            </div>
            <div className="text-left">
              <div className="text-xs font-black text-slate-900">{stations.length} Stations</div>
              <div className="text-[10px] text-slate-500 font-bold uppercase">Returned by SafarAI</div>
            </div>
          </div>
        </div>
        )}
      </div>

      {/* Search location: none by default. Stated with its source; set only by the traveler's choice
          (device location on request, a place chosen from search) or the last planned trip's start. */}
      <section
        aria-labelledby="stations-search-location"
        className={centre ? 'flex flex-wrap items-center gap-3 text-sm' : 'rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 space-y-4'}
        data-testid={centre ? 'stations-search-centre' : 'stations-no-search-location'}
      >
        {centre ? (
          <p id="stations-search-location" className="text-slate-600">
            Searching near: <span className="font-medium text-slate-900">{centreLabel(centre)}</span>
          </p>
        ) : (
          <div>
            <h2 id="stations-search-location" className="text-lg font-semibold font-display text-slate-900">
              Choose where to look for chargers
            </h2>
            <p className="mt-1 text-sm text-slate-600 max-w-xl">
              SafarAI searches within 150 km of a location you choose. Share your device location, search for a
              place, or plan a trip to search around its start.
            </p>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3">
          {centre?.source !== 'DEVICE' && (
            <button
              type="button"
              onClick={handleUseMyLocation}
              disabled={isLocating}
              className="inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-xl border border-slate-200 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60 focus:outline-none focus-visible:ring-2 focus-visible:ring-azure-500 focus-visible:ring-offset-2"
            >
              <MapPin className="w-4 h-4" aria-hidden="true" />
              {isLocating ? 'Locating…' : 'Use my location'}
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowPlaceSearch((v) => !v)}
            aria-expanded={showPlaceSearch}
            aria-controls="stations-place-search"
            className="inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-xl border border-slate-200 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-azure-500 focus-visible:ring-offset-2"
          >
            {centre ? 'Choose another location' : 'Choose a location'}
          </button>
          {!centre && (
            <Link
              href="/trips/plan"
              className="inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-xl bg-azure-600 text-sm font-semibold text-white hover:bg-azure-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-azure-500 focus-visible:ring-offset-2"
            >
              <Navigation className="w-4 h-4" aria-hidden="true" />
              Plan a trip
            </Link>
          )}
        </div>

        {showPlaceSearch && (
          <div id="stations-place-search" className="w-full max-w-md">
            <PlaceSearchField
              label="Search location"
              placeholder="City, town or landmark"
              draft={placeDraft}
              onChange={handlePlaceChange}
              error={null}
              showError={false}
            />
          </div>
        )}

        {locationMessage && (
          <p role="alert" className="w-full text-sm text-amber-700">
            {locationMessage}
          </p>
        )}
      </section>

      {centre && (
        <>
      {/* Interactive Filter Bar */}
      <StationFilterBar
        search={search}
        onSearchChange={setSearch}
        selectedConnectors={selectedConnectors}
        onToggleConnector={handleToggleConnector}
        minPowerKw={minPowerKw}
        onMinPowerChange={setMinPowerKw}
        availableOnly={availableOnly}
        onToggleAvailableOnly={() => setAvailableOnly((v) => !v)}
        sortBy={sortBy}
        onSortChange={setSortBy}
        onReset={handleResetFilters}
        totalResults={filteredStations.length}
      />

      {/* Split View Layout: Left Station Cards List + Right Sticky Leaflet Map */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Station Cards List */}
        <div className="lg:col-span-6 space-y-4">
          <div className="flex items-center justify-between text-xs font-bold text-slate-600 px-1">
            <span>Showing {filteredStations.length} of {stations.length} Charging Stations</span>
            {filteredStations.length > 0 && (
              <span className="text-azure-600 font-black">Sorted by {sortBy.toUpperCase()}</span>
            )}
          </div>

          {isLoading && (
            <div className="space-y-4">
              <StationCardSkeleton count={3} />
            </div>
          )}

          {!isLoading && stations.length === 0 && (
            <div
              className="p-10 rounded-3xl bg-white border border-slate-200/90 text-center space-y-3 shadow-soft-float"
              role="status"
              data-testid="stations-no-verified-data"
            >
              <Zap className="w-10 h-10 text-slate-300 mx-auto" />
              <h4 className="text-base font-black text-slate-900">{NO_VERIFIED_CHARGING_DATA}</h4>
              <p className="text-xs text-slate-600 max-w-sm mx-auto font-medium">
                {loadFailed
                  ? 'Charging stations could not be loaded. Nothing is shown in their place.'
                  : 'SafarAI has no charging station records for this area yet.'}
              </p>
              {loadFailed && (
                <Button onClick={fetchStations} variant="outline" size="sm" className="rounded-xl">
                  Try Again
                </Button>
              )}
            </div>
          )}

          {!isLoading && stations.length > 0 && filteredStations.length === 0 && (
            <div className="p-10 rounded-3xl bg-white border border-slate-200/90 text-center space-y-3 shadow-soft-float">
              <Zap className="w-10 h-10 text-slate-300 mx-auto" />
              <h4 className="text-base font-black text-slate-900">No charging stations match your filters</h4>
              <p className="text-xs text-slate-600 max-w-sm mx-auto font-medium">
                Try a lower power threshold or different plug types.
              </p>
              <Button onClick={handleResetFilters} variant="outline" size="sm" className="rounded-xl">
                Reset All Filters
              </Button>
            </div>
          )}

          {!isLoading &&
            filteredStations.map((station) => (
              <StationCard
                key={station.id}
                station={station}
                isSelected={station.id === selectedStationId}
                onSelect={(st) => setSelectedStationId(st.id)}
              />
            ))}
        </div>

        {/* Right Column: Sticky Interactive Leaflet Map */}
        <div className="lg:col-span-6 lg:sticky lg:top-24 h-[650px]">
          <DynamicStationMap
            stations={filteredStations}
            selectedStationId={selectedStationId}
            onSelectStation={(st) => setSelectedStationId(st.id)}
            center={[centre.lat, centre.lng]}
          />
        </div>
      </div>
        </>
      )}
    </div>
  );
}
