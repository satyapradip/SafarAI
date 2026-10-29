'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { ChargingStationDto, ConnectorType } from '@safarai/types';
import { apiClient } from '@/lib/api-client';
import { StationCard } from '@/components/station/StationCard';
import { StationCardSkeleton } from '@/components/ui/skeletons/StationCardSkeleton';
import { StationFilterBar } from '@/components/station/StationFilterBar';
import { DynamicStationMap } from '@/components/map/DynamicStationMap';
import { Zap, MapPin } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { NO_VERIFIED_CHARGING_DATA, isReportedAvailable } from '@/lib/station-availability';

/**
 * Charging station list (R0 containment).
 *
 * Shows only stations returned by the SafarAI API. There is no client-side fallback: when the API returns
 * nothing or fails, the page says so. Availability is read from the canonical `availability` section.
 */
export default function StationsPage() {
  const [stations, setStations] = useState<ChargingStationDto[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);

  // Filters State
  const [search, setSearch] = useState('');
  const [selectedConnectors, setSelectedConnectors] = useState<ConnectorType[]>([]);
  const [minPowerKw, setMinPowerKw] = useState<number | undefined>(undefined);
  const [availableOnly, setAvailableOnly] = useState(false);
  const [sortBy, setSortBy] = useState<'distance' | 'power' | 'tariff' | 'rating'>('distance');

  // Selected Station State
  const [selectedStationId, setSelectedStationId] = useState<string | null>(null);

  // Search centre for the API query (last planned trip origin or geolocation). It is a query parameter
  // only and is never presented as the traveler's position.
  const [centerCoords, setCenterCoords] = useState<{ lat: number; lng: number }>({
    lat: 19.076,
    lng: 72.8777,
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const stored = localStorage.getItem('safarai_last_active_trip');
      if (stored) {
        const parsed = JSON.parse(stored);
        if (parsed.originCoords && Array.isArray(parsed.originCoords)) {
          setCenterCoords({
            lat: parsed.originCoords[0],
            lng: parsed.originCoords[1],
          });
        } else if (parsed.originLat && parsed.originLng) {
          setCenterCoords({
            lat: Number(parsed.originLat),
            lng: Number(parsed.originLng),
          });
        }
      }
    } catch {
      // Storage unavailable or a malformed stored trip: keep the default map centre.
    }

    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setCenterCoords({
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
          });
        },
        () => {},
        { timeout: 4000, maximumAge: 60000 }
      );
    }
  }, []);

  // Fetch stations from the API only. Empty or failed results are shown as such, never filled in.
  const fetchStations = useCallback(async () => {
    try {
      setIsLoading(true);
      setLoadFailed(false);

      const params = new URLSearchParams();
      params.append('latitude', centerCoords.lat.toString());
      params.append('longitude', centerCoords.lng.toString());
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
  }, [centerCoords, minPowerKw, availableOnly]);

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
            Stations known to SafarAI within 150 km of the map centre. Availability is shown only when a source
            reports it.
          </p>
        </div>

        {/* Result count: stations returned by the API, nothing derived */}
        <div className="flex items-center space-x-3 shrink-0">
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
      </div>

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
            center={[centerCoords.lat, centerCoords.lng]}
          />
        </div>
      </div>
    </div>
  );
}
