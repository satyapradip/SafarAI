'use client';
import type {DiscoveryItem} from '@safarai/types';

import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import Link from 'next/link';
import { ChargingStationDto, ConnectorType, MIN_STATION_SEARCH_LENGTH } from '@safarai/types';
import { CalendarClock, MapPin, Navigation, Zap } from 'lucide-react';
import { apiClient } from '@/lib/api-client';
import { StationCard } from '@/components/station/StationCard';
import { StationCardSkeleton } from '@/components/ui/skeletons/StationCardSkeleton';
import { DiscoveryPanel, SuggestStation } from '@/components/station/DiscoveryPanel';
import { StationFilterBar } from '@/components/station/StationFilterBar';
import { DynamicStationMap } from '@/components/map/DynamicStationMap';
import { Button, ButtonLink } from '@/components/ui/button';
import { CHARGING_HOLDS_PATH } from '@/lib/charging-holds';
import { useAuth } from '@/providers/AuthProvider';
import { PageHeader } from '@/components/ui/page-header';
import { Notice } from '@/components/ui/notice';
import { EmptyState, ErrorState } from '@/components/ui/empty-state';
import { PlaceSearchField } from '@/components/wizard/PlaceSearchField';
import { NO_VERIFIED_CHARGING_DATA, isReportedAvailable } from '@/lib/station-availability';
import {
  STATION_SEARCH_RADIUS_KM,
  buildStationSearchQuery,
  normaliseStationSearch,
  sortStations,
  type StationSort,
} from '@/lib/station-display';
import { parseLastPlannedTrip } from '@/lib/dashboard';
import { isValidLatLng } from '@/lib/place-coordinates';
import { deviceLocationMessage, requestDeviceLocation } from '@/lib/device-location';
import { EMPTY_PLACE, resolvePlace, type PlaceDraft } from '@/lib/place-selection';

/**
 * The search centre for a distance search, and where it came from. There is no default centre: until the
 * traveler shares a location, chooses a place or has planned a trip, no distance search runs. A name
 * search does not need one.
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
 * Charging station search (Charging Stations phase).
 *
 * Shows only stations returned by the SafarAI API; there is no client-side fallback. Every filter is sent to
 * the API. A name search works without a location; a distance search needs one. Availability is read from
 * the canonical `availability` section; the listed status is not live status.
 */
export default function StationsPage() {
  const [discovery,setDiscovery]=useState<DiscoveryItem[]>([]);
  const { user } = useAuth();
  const [stations, setStations] = useState<ChargingStationDto[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);

  // Filters (all sent to the API)
  const [searchText, setSearchText] = useState('');
  const [submittedSearch, setSubmittedSearch] = useState('');
  const [searchError, setSearchError] = useState<string | null>(null);
  const [selectedConnectors, setSelectedConnectors] = useState<ConnectorType[]>([]);
  const [minPowerKw, setMinPowerKw] = useState<number | undefined>(undefined);
  const [availableOnly, setAvailableOnly] = useState(false);
  const [sortBy, setSortBy] = useState<StationSort>('distance');

  const [selectedStationId, setSelectedStationId] = useState<string | null>(null);

  // Search centre: a query parameter only, stated on the page with its source, null until one exists.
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

  const handleClearLocation = () => {
    setCentre(null);
    setPlaceDraft(EMPTY_PLACE);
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

  const handleSearchSubmit = () => {
    const text = normaliseStationSearch(searchText);
    if (text.length > 0 && text.length < MIN_STATION_SEARCH_LENGTH) {
      setSearchError(`Enter at least ${MIN_STATION_SEARCH_LENGTH} characters.`);
      return;
    }
    setSearchError(null);
    setSubmittedSearch(text);
  };

  // The API query for the current location, name and filters; not ok when there is nothing to search.
  const request = useMemo(
    () =>
      buildStationSearchQuery({
        centre: centre ? { lat: centre.lat, lng: centre.lng } : null,
        search: submittedSearch,
        connectors: selectedConnectors,
        minPowerKw,
        availableOnly,
      }),
    [centre, submittedSearch, selectedConnectors, minPowerKw, availableOnly]
  );

  // Each request gets a sequence number; only the latest one may update the list, so a slow response for an
  // earlier location, name or filter can never replace the results for the current one.
  const requestSeq = useRef(0);

  // Fetch stations from the API only. Empty or failed results are shown as such, never filled in.
  const fetchStations = useCallback(async () => {
    if (!request.ok) {
      // Nothing to search (no location and no name): back to the start state.
      requestSeq.current += 1;
      setStations([]);
      setHasSearched(false);
      setLoadFailed(false);
      setIsLoading(false);
      return;
    }
    const seq = ++requestSeq.current;
    try {
      setIsLoading(true);
      setLoadFailed(false);

      const res = await apiClient<ChargingStationDto[]>(`/stations?${request.query}`);

      if (seq !== requestSeq.current) return;
      let list = Array.isArray(res) ? res : [];
      // The API applies "available only"; the REST result is re-checked with the same rule.
      if (availableOnly) list = list.filter((st) => isReportedAvailable(st.availability));
      setStations(list);
      setHasSearched(true);
      setSelectedStationId((current) => (current && list.some((s) => s.id === current) ? current : list[0]?.id ?? null));
    } catch {
      if (seq !== requestSeq.current) return;
      setStations([]);
      setHasSearched(true);
      setLoadFailed(true);
    } finally {
      if (seq === requestSeq.current) setIsLoading(false);
    }
  }, [request, availableOnly]);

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
    setSearchText('');
    setSubmittedSearch('');
    setSearchError(null);
    setSelectedConnectors([]);
    setMinPowerKw(undefined);
    setAvailableOnly(false);
    setSortBy('distance');
  };

  // Distance only exists on a location search; otherwise the list is ordered by name.
  const effectiveSort: StationSort = sortBy === 'distance' && !centre ? 'name' : sortBy;
  const sortedStations = useMemo(() => sortStations(stations, effectiveSort), [stations, effectiveSort]);
  const limitReached = request.ok && stations.length >= request.limit;

  // Map centre: the search location, otherwise the selected (or first) result's recorded coordinates.
  const mapStation = sortedStations.find((s) => s.id === selectedStationId) ?? sortedStations[0];
  const mapCentre: [number, number] | null = centre
    ? [centre.lat, centre.lng]
    : mapStation && isValidLatLng({ latitude: mapStation.latitude, longitude: mapStation.longitude })
    ? [mapStation.latitude, mapStation.longitude]
    : null;

  const searchSummary = request.ok
    ? [
        submittedSearch ? `matching “${submittedSearch}”` : null,
        centre ? `within ${STATION_SEARCH_RADIUS_KM} km (straight-line) of ${centreLabel(centre)}` : null,
      ]
        .filter(Boolean)
        .join(', ')
    : null;

  return (
    <div className="space-y-6">
      {/* Result count: stations returned by the API, nothing derived. Shown only after a search has run;
          before that a "0" would read as a result. */}
      <PageHeader
        eyebrow="Explore"
        title="Charging stations"
        description={`Search SafarAI's station records by name, or near a location you choose (within ${STATION_SEARCH_RADIUS_KM} km, straight-line). Availability is shown only when a source reports it.`}
        actions={(
          <>
            {user && (
              <ButtonLink id="open-charging-holds" href={CHARGING_HOLDS_PATH} variant="secondary">
                <CalendarClock className="h-4 w-4" aria-hidden="true" />
                My charging holds
              </ButtonLink>
            )}
            {hasSearched && !isLoading && (
              <div className="flex items-center gap-2.5 rounded-control border border-slate-200 bg-surface px-4 py-2.5" data-testid="stations-result-count">
                <MapPin className="h-4 w-4 text-azure-600" aria-hidden="true" />
                <div className="text-left">
                  <div className="text-sm font-semibold text-slate-900">{stations.length} saved stations</div>
                  <div className="text-xs text-slate-600">Returned by SafarAI</div>
                </div>
              </div>
            )}
          </>
        )}
      />

      {/* Search location: none by default. Stated with its source; set only by the traveler's choice
          (device location on request, a place chosen from search) or the last planned trip's start. */}
      <section
        aria-labelledby="stations-search-location"
        className={centre ? 'flex flex-wrap items-center gap-3 text-sm' : 'rounded-card border border-slate-200 bg-surface p-5 sm:p-6 space-y-4'}
        data-testid={centre ? 'stations-search-centre' : 'stations-no-search-location'}
      >
        {centre ? (
          <p id="stations-search-location" className="text-slate-700">
            Searching near: <span className="font-medium text-slate-900">{centreLabel(centre)}</span>
          </p>
        ) : (
          <div>
            <h2 id="stations-search-location" className="font-display text-lg font-semibold text-slate-900">
              Search by name, or choose where to look
            </h2>
            <p className="mt-1 max-w-xl text-sm text-slate-700">
              Type a station, network or address below; no location is needed. To find stations near a place,
              share your device location, search for a place, or plan a trip to search around its start.
            </p>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3">
          {centre?.source !== 'DEVICE' && (
            <Button variant="secondary" size="md" onClick={handleUseMyLocation} disabled={isLocating}>
              <MapPin className="h-4 w-4" aria-hidden="true" />
              {isLocating ? 'Locating…' : 'Use my location'}
            </Button>
          )}
          <Button
            variant="secondary"
            size="md"
            onClick={() => setShowPlaceSearch((v) => !v)}
            aria-expanded={showPlaceSearch}
            aria-controls="stations-place-search"
          >
            {centre ? 'Choose another location' : 'Choose a location'}
          </Button>
          {centre && (
            <Button variant="ghost" size="md" onClick={handleClearLocation}>
              Search by name only
            </Button>
          )}
          {!centre && (
            <Link
              href="/trips/plan"
              className="inline-flex h-10 items-center gap-1.5 rounded-control bg-action px-4 text-sm font-semibold text-white hover:bg-action-pressed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-azure-500 focus-visible:ring-offset-2"
            >
              <Navigation className="h-4 w-4" aria-hidden="true" />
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

      {centre && <DiscoveryPanel onResults={setDiscovery} origin={{latitude:centre.lat,longitude:centre.lng}} connectors={selectedConnectors}/>}
      {user && <SuggestStation/>}
      <h2 className="font-display text-lg font-semibold">SafarAI station directory</h2>
      <StationFilterBar
        searchText={searchText}
        onSearchTextChange={setSearchText}
        onSearchSubmit={handleSearchSubmit}
        searchError={searchError}
        selectedConnectors={selectedConnectors}
        onToggleConnector={handleToggleConnector}
        minPowerKw={minPowerKw}
        onMinPowerChange={setMinPowerKw}
        availableOnly={availableOnly}
        onToggleAvailableOnly={() => setAvailableOnly((v) => !v)}
        sortBy={effectiveSort}
        onSortChange={setSortBy}
        canSortByDistance={centre !== null}
        onReset={handleResetFilters}
      />

      <Notice tone="info" title="What these station records can and cannot tell you" data-testid="stations-data-limits">
        A listed status is SafarAI&apos;s record, not live operating status. Availability appears only when a source
        reports it; most stations have none. User-reported and test records are not verified. SafarAI cannot
        reserve a charger.
      </Notice>

      {!request.ok ? null : (
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-6" aria-live="polite" aria-busy={isLoading}>
            {searchSummary && !isLoading && hasSearched && (
              <p className="px-1 text-sm text-slate-700" data-testid="stations-search-summary">
                {stations.length} {stations.length === 1 ? 'station' : 'stations'} {searchSummary}
                {stations.length > 1 && <>, sorted by {effectiveSort === 'distance' ? 'nearest' : effectiveSort}</>}
              </p>
            )}

            {isLoading && <StationCardSkeleton count={3} />}

            {!isLoading && loadFailed && (
              <ErrorState
                title="Charging stations could not be loaded"
                description="Nothing is shown in their place. Check your connection and try again."
                actions={
                  <Button onClick={fetchStations} variant="secondary" size="md">
                    Try again
                  </Button>
                }
                data-testid="stations-load-failed"
              />
            )}

            {!isLoading && !loadFailed && hasSearched && stations.length === 0 && (
              <EmptyState
                icon={<Zap className="h-8 w-8" />}
                title={NO_VERIFIED_CHARGING_DATA}
                description="No saved directory matches. Check nearby listings above or try another name or fewer filters."
                actions={
                  <Button onClick={handleResetFilters} variant="secondary" size="md">
                    Clear filters
                  </Button>
                }
                data-testid="stations-no-verified-data"
              />
            )}

            {!isLoading && limitReached && (
              <Notice tone="warning" data-testid="stations-limit-reached">
                Showing the first {request.ok ? request.limit : stations.length} results. Narrow the search with a
                name or filters to see others.
              </Notice>
            )}

            {!isLoading &&
              sortedStations.map((station) => (
                <StationCard
                  key={station.id}
                  station={station}
                  isSelected={station.id === selectedStationId}
                  onSelect={(st) => setSelectedStationId(st.id)}
                />
              ))}
          </div>

          {mapCentre && (sortedStations.length > 0 || discovery.length > 0) && (
            <div className="self-start lg:sticky lg:top-24 lg:col-span-6">
              <DynamicStationMap discovery={discovery}
                stations={sortedStations}
                selectedStationId={selectedStationId}
                onSelectStation={(st) => setSelectedStationId(st.id)}
                center={mapCentre}
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
