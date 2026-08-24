'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { io, Socket } from 'socket.io-client';
import { ChargingStationDto, ConnectorType } from '@safarai/types';
import { apiClient } from '@/lib/api-client';
import { StationCard } from '@/components/station/StationCard';
import { StationFilterBar } from '@/components/station/StationFilterBar';
import { DynamicStationMap } from '@/components/map/DynamicStationMap';
import { Zap, MapPin, Radio, AlertCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';

export default function StationsPage() {
  const [stations, setStations] = useState<ChargingStationDto[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters State
  const [search, setSearch] = useState('');
  const [selectedConnectors, setSelectedConnectors] = useState<ConnectorType[]>([]);
  const [minPowerKw, setMinPowerKw] = useState<number | undefined>(undefined);
  const [availableOnly, setAvailableOnly] = useState(false);
  const [sortBy, setSortBy] = useState<'distance' | 'power' | 'tariff' | 'rating'>('distance');

  // Selected Station State
  const [selectedStationId, setSelectedStationId] = useState<string | null>(null);

  // Fetch initial stations
  const fetchStations = async () => {
    try {
      setIsLoading(true);
      setError(null);

      // Pass user's default coordinates (Mumbai) for distance sorting
      const params = new URLSearchParams();
      params.append('latitude', '19.0760');
      params.append('longitude', '72.8777');
      params.append('radiusKm', '150');

      if (minPowerKw) params.append('minPowerKw', minPowerKw.toString());
      if (availableOnly) params.append('availableOnly', 'true');

      const res = await apiClient<{ success: boolean; data: ChargingStationDto[] }>(
        `/stations?${params.toString()}`
      );
      setStations(res.data || []);
      if (res.data && res.data.length > 0 && !selectedStationId) {
        setSelectedStationId(res.data[0].id);
      }
    } catch (err: any) {
      console.error('Failed to load charging stations:', err);
      setError(err.message || 'Unable to connect to charging station network');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchStations();
  }, [minPowerKw, availableOnly]);

  // Setup Real-Time Socket.io Occupancy Listener
  useEffect(() => {
    const socketUrl = process.env.NEXT_PUBLIC_SOCKET_URL || 'http://localhost:5000';
    const socket: Socket = io(socketUrl, {
      transports: ['websocket', 'polling'],
    });

    socket.on('connect', () => {
      socket.emit('join_room', 'stations');
    });

    socket.on(
      'station:occupancy_changed',
      (payload: { stationId: string; availableSlots: number; status: string }) => {
        setStations((prev) =>
          prev.map((st) =>
            st.id === payload.stationId
              ? {
                  ...st,
                  availableSlots: payload.availableSlots,
                  status: payload.status as any,
                }
              : st
          )
        );
      }
    );

    return () => {
      socket.disconnect();
    };
  }, []);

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
        if (minPowerKw && st.maxPowerKw < minPowerKw) {
          return false;
        }

        // Available Only
        if (availableOnly && (st.availableSlots === 0 || st.status !== 'ACTIVE')) {
          return false;
        }

        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'distance') {
          return (a.distanceMeters ?? 0) - (b.distanceMeters ?? 0);
        }
        if (sortBy === 'power') {
          return b.maxPowerKw - a.maxPowerKw;
        }
        if (sortBy === 'tariff') {
          return a.tariffPerKwh - b.tariffPerKwh;
        }
        if (sortBy === 'rating') {
          return (b.averageRating ?? 0) - (a.averageRating ?? 0);
        }
        return 0;
      });
  }, [stations, search, selectedConnectors, minPowerKw, availableOnly, sortBy]);

  return (
    <div className="space-y-6 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
      {/* Top Section Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full bg-azure-50 text-azure-700 text-[11px] font-extrabold uppercase tracking-wider mb-2 border border-azure-100">
            <Radio className="w-3.5 h-3.5 text-emerald-500 animate-pulse" />
            <span>Live PostGIS Spatial Radar & Socket.io Stream</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 font-display">
            Fast Charging Station Locator
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Discover verified hyperchargers with guaranteed 30-minute slot locks and real-time bay availability.
          </p>
        </div>

        {/* Live Metrics Summary */}
        <div className="flex items-center space-x-3 shrink-0">
          <div className="px-4 py-2 rounded-2xl bg-white border border-slate-100 shadow-sm flex items-center space-x-2">
            <Zap className="w-4 h-4 text-emerald-500" />
            <div className="text-left">
              <div className="text-xs font-extrabold text-slate-900">
                {stations.reduce((acc, s) => acc + s.availableSlots, 0)} Free Bays
              </div>
              <div className="text-[10px] text-slate-400 font-semibold uppercase">Across Network</div>
            </div>
          </div>

          <div className="px-4 py-2 rounded-2xl bg-white border border-slate-100 shadow-sm flex items-center space-x-2">
            <MapPin className="w-4 h-4 text-azure-600" />
            <div className="text-left">
              <div className="text-xs font-extrabold text-slate-900">{stations.length} Active Hubs</div>
              <div className="text-[10px] text-slate-400 font-semibold uppercase">In Corridor</div>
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
          <div className="flex items-center justify-between text-xs font-bold text-slate-500 px-1">
            <span>Showing {filteredStations.length} of {stations.length} Fast Charging Stations</span>
            {filteredStations.length > 0 && (
              <span className="text-azure-600 font-extrabold">Sorted by {sortBy.toUpperCase()}</span>
            )}
          </div>

          {isLoading && (
            <div className="space-y-4">
              {[1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="rounded-3xl bg-white p-6 shadow-sm border border-slate-100 animate-pulse h-48"
                />
              ))}
            </div>
          )}

          {!isLoading && error && (
            <div className="p-6 rounded-3xl bg-rose-50 border border-rose-200 text-rose-800 text-center space-y-3">
              <AlertCircle className="w-8 h-8 text-rose-500 mx-auto" />
              <div className="font-extrabold text-sm">{error}</div>
              <Button onClick={fetchStations} variant="outline" size="sm" className="rounded-xl">
                Retry Connection
              </Button>
            </div>
          )}

          {!isLoading && !error && filteredStations.length === 0 && (
            <div className="p-10 rounded-3xl bg-white border border-slate-100 text-center space-y-3 shadow-sm">
              <Zap className="w-10 h-10 text-slate-300 mx-auto" />
              <h4 className="text-base font-extrabold text-slate-800">No charging stations match your filters</h4>
              <p className="text-xs text-slate-500 max-w-sm mx-auto">
                Try widening your power threshold or plug standards to discover nearby charging hubs.
              </p>
              <Button onClick={handleResetFilters} variant="outline" size="sm" className="rounded-xl">
                Reset All Filters
              </Button>
            </div>
          )}

          {!isLoading &&
            !error &&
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
          />
        </div>
      </div>
    </div>
  );
}
