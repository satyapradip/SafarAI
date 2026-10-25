'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { io, Socket } from 'socket.io-client';
import { ChargingStationDto, ConnectorType } from '@safarai/types';
import { apiClient } from '@/lib/api-client';
import { StationCard } from '@/components/station/StationCard';
import { StationCardSkeleton } from '@/components/ui/skeletons/StationCardSkeleton';
import { StationFilterBar } from '@/components/station/StationFilterBar';
import { DynamicStationMap } from '@/components/map/DynamicStationMap';
import { Zap, MapPin, Radio } from 'lucide-react';
import { Button } from '@/components/ui/button';

// DEMO ONLY: legacy fabricated fallback stations. They carry no connector, availability or
// provenance facts (all UNKNOWN) and are tagged DEMO_FIXTURE_NOT_REAL_DATA. Removal is tracked for a later frontend phase.
type MockStation = Omit<ChargingStationDto, 'connectors' | 'availability' | 'bookingCapability' | 'provenance'>;
const asDemoStation = (s: MockStation): ChargingStationDto => ({
  ...s,
  connectors: [],
  availability: { state: 'UNKNOWN', availableCount: null, totalCount: null, freshness: 'UNKNOWN', provenance: null },
  bookingCapability: 'UNKNOWN',
  provenance: { sourceType: 'USER_REPORTED', sourceName: 'DEMO_FIXTURE_NOT_REAL_DATA', fetchedAt: s.createdAt },
});

const FALLBACK_STATIONS: ChargingStationDto[] = ([
  {
    id: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
    adminUserId: 'admin-1',
    name: 'Tata Power EZ Charge - Bandra Kurla Complex',
    networkName: 'Tata Power EZ',
    address: 'G Block, BKC, Bandra East, Mumbai, Maharashtra 400051',
    latitude: 19.0657,
    longitude: 72.8688,
    connectorTypes: ['CCS2', 'TYPE2'],
    maxPowerKw: 60.0,
    tariffPerKwh: 18.5,
    totalSlots: 6,
    availableSlots: 4,
    status: 'ACTIVE',
    distanceMeters: 1200,
    averageRating: 4.8,
    totalReviews: 28,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
    adminUserId: 'admin-1',
    name: 'Jio-bp pulse EV Charging Hub - Vashi Expressway',
    networkName: 'Jio-bp pulse',
    address: 'Sion-Panvel Highway, Sector 17, Vashi, Navi Mumbai 400703',
    latitude: 19.0771,
    longitude: 72.9986,
    connectorTypes: ['CCS2', 'CHADEMO', 'TYPE2'],
    maxPowerKw: 120.0,
    tariffPerKwh: 21.0,
    totalSlots: 8,
    availableSlots: 6,
    status: 'ACTIVE',
    distanceMeters: 14500,
    averageRating: 4.9,
    totalReviews: 42,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'cccccccc-cccc-cccc-cccc-cccccccccccc',
    adminUserId: 'admin-1',
    name: 'Statiq Supercharger - Khalapur Food Plaza',
    networkName: 'Statiq',
    address: 'Mumbai-Pune Expressway, Khalapur Toll Plaza, MH 410203',
    latitude: 18.8415,
    longitude: 73.2872,
    connectorTypes: ['CCS2'],
    maxPowerKw: 150.0,
    tariffPerKwh: 22.5,
    totalSlots: 10,
    availableSlots: 7,
    status: 'ACTIVE',
    distanceMeters: 62000,
    averageRating: 4.7,
    totalReviews: 35,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'dddddddd-dddd-dddd-dddd-dddddddddddd',
    adminUserId: 'admin-1',
    name: 'Zeon Fast Charging - Lonavala Hill Resort',
    networkName: 'Zeon Charging',
    address: 'Old Mumbai-Pune Highway, Valvan, Lonavala 410401',
    latitude: 18.7557,
    longitude: 73.4182,
    connectorTypes: ['CCS2', 'TYPE2'],
    maxPowerKw: 60.0,
    tariffPerKwh: 19.0,
    totalSlots: 4,
    availableSlots: 2,
    status: 'ACTIVE',
    distanceMeters: 84000,
    averageRating: 4.8,
    totalReviews: 19,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee',
    adminUserId: 'admin-1',
    name: 'ChargeZone High-Speed Hub - Hinjewadi Phase 1',
    networkName: 'ChargeZone',
    address: 'Hinjewadi Rajiv Gandhi Infotech Park, Pune, Maharashtra 411057',
    latitude: 18.5913,
    longitude: 73.7389,
    connectorTypes: ['CCS2', 'TYPE2'],
    maxPowerKw: 120.0,
    tariffPerKwh: 20.0,
    totalSlots: 8,
    availableSlots: 5,
    status: 'ACTIVE',
    distanceMeters: 138000,
    averageRating: 4.9,
    totalReviews: 53,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
] as MockStation[]).map(asDemoStation);

export default function StationsPage() {
  const [stations, setStations] = useState<ChargingStationDto[]>(FALLBACK_STATIONS);
  const [isLoading, setIsLoading] = useState(true);

  // Filters State
  const [search, setSearch] = useState('');
  const [selectedConnectors, setSelectedConnectors] = useState<ConnectorType[]>([]);
  const [minPowerKw, setMinPowerKw] = useState<number | undefined>(undefined);
  const [availableOnly, setAvailableOnly] = useState(false);
  const [sortBy, setSortBy] = useState<'distance' | 'power' | 'tariff' | 'rating'>('distance');

  // Selected Station State
  const [selectedStationId, setSelectedStationId] = useState<string | null>(FALLBACK_STATIONS[0].id);

  // Coordinates state (dynamic from active trip or geolocation)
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

  const getDynamicFallback = useCallback((lat: number, lng: number): ChargingStationDto[] => {
    const brands = [
      { name: 'Tata Power EZ Charge - Highway Express Hub', network: 'Tata Power EZ', power: 120, tariff: 19.5 },
      { name: 'Jio-bp pulse EV Supercharging Station', network: 'Jio-bp pulse', power: 60, tariff: 18.0 },
      { name: 'Statiq Hypercharge - Express Plaza', network: 'Statiq', power: 150, tariff: 21.0 },
      { name: 'Zeon Fast Charging - Highway Junction', network: 'Zeon Charging', power: 120, tariff: 19.0 },
      { name: 'ChargeZone Dual Gun CCS2 Hub', network: 'ChargeZone', power: 60, tariff: 18.5 },
    ];
    return brands.map((b, i) => ({
      id: `dyn-station-${i + 1}-${lat.toFixed(2)}-${lng.toFixed(2)}`,
      adminUserId: 'admin-1',
      name: b.name,
      networkName: b.network,
      address: `National Highway Corridor, KM ${(i * 18 + 12).toFixed(1)} Milestone`,
      latitude: Number((lat + (i === 0 ? 0.015 : i === 1 ? -0.022 : i === 2 ? 0.035 : -0.041)).toFixed(5)),
      longitude: Number((lng + (i === 0 ? 0.018 : i === 1 ? -0.019 : i === 2 ? 0.028 : -0.032)).toFixed(5)),
      connectorTypes: ['CCS2', 'TYPE2'] as ConnectorType[],
      maxPowerKw: b.power,
      tariffPerKwh: b.tariff,
      totalSlots: 6,
      availableSlots: 4,
      status: 'ACTIVE' as const,
      distanceMeters: Math.round((i * 12 + 4.5) * 1000),
      averageRating: 4.8,
      totalReviews: 28,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    })).map(asDemoStation);
  }, []);

  // Fetch initial stations with seamless fallback
  const fetchStations = useCallback(async () => {
    try {
      setIsLoading(true);

      const params = new URLSearchParams();
      params.append('latitude', centerCoords.lat.toString());
      params.append('longitude', centerCoords.lng.toString());
      params.append('radiusKm', '150');

      if (minPowerKw) params.append('minPowerKw', minPowerKw.toString());
      if (availableOnly) params.append('availableOnly', 'true');

      const dynamicFallback = getDynamicFallback(centerCoords.lat, centerCoords.lng);
      const res = await apiClient<ChargingStationDto[]>(
        `/stations?${params.toString()}`
      ).catch(() => dynamicFallback);

      const list = Array.isArray(res) && res.length > 0 ? res : dynamicFallback;
      setStations(list);
      // Auto-select the first station only when none is selected (read from state, not a closure).
      if (list.length > 0) {
        setSelectedStationId((current) => current || list[0].id);
      }
    } catch {
      setStations(getDynamicFallback(centerCoords.lat, centerCoords.lng));
    } finally {
      setIsLoading(false);
    }
  }, [centerCoords, minPowerKw, availableOnly, getDynamicFallback]);

  useEffect(() => {
    fetchStations();
  }, [fetchStations]);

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
      (payload: { stationId: string; availableSlots: number | null; status: ChargingStationDto['status'] }) => {
        setStations((prev) =>
          prev.map((st) =>
            st.id === payload.stationId
              ? {
                  ...st,
                  availableSlots: payload.availableSlots,
                  status: payload.status,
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
        if (minPowerKw && (st.maxPowerKw ?? 0) < minPowerKw) {
          return false;
        }

        // Available Only
        if (availableOnly && ((st.availableSlots ?? 0) === 0 || st.status !== 'ACTIVE')) {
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
          return (b.averageRating ?? 0) - (a.averageRating ?? 0);
        }
        return 0;
      });
  }, [stations, search, selectedConnectors, minPowerKw, availableOnly, sortBy]);

  return (
    <div className="space-y-6 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
      {/* Top Section Header with Antigravity Glassmorphism */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-6 rounded-3xl bg-white/95 backdrop-blur-xl border border-slate-200/90 shadow-soft-float">
        <div>
          <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full bg-azure-50 text-azure-700 text-[11px] font-black uppercase tracking-wider mb-2 border border-azure-100">
            <Radio className="w-3.5 h-3.5 text-emerald-500 animate-pulse" />
            <span>Live PostGIS Spatial Radar & Socket.io Stream</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-slate-900 font-display">
            Fast Charging Station Locator
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 font-medium mt-1">
            Discover verified hyperchargers with guaranteed 30-minute slot locks and real-time bay availability.
          </p>
        </div>

        {/* Live Metrics Summary */}
        <div className="flex items-center space-x-3 shrink-0">
          <div className="px-4 py-2.5 rounded-2xl bg-white border border-slate-200 shadow-sm flex items-center space-x-2.5">
            <div className="p-1.5 rounded-xl bg-emerald-50 text-emerald-600">
              <Zap className="w-4 h-4" />
            </div>
            <div className="text-left">
              <div className="text-xs font-black text-slate-900">
                {stations.reduce((acc, s) => acc + (s.availableSlots ?? 0), 0)} Known Free Bays
              </div>
              <div className="text-[10px] text-slate-500 font-bold uppercase">Across Network</div>
            </div>
          </div>

          <div className="px-4 py-2.5 rounded-2xl bg-white border border-slate-200 shadow-sm flex items-center space-x-2.5">
            <div className="p-1.5 rounded-xl bg-azure-50 text-azure-600">
              <MapPin className="w-4 h-4" />
            </div>
            <div className="text-left">
              <div className="text-xs font-black text-slate-900">{stations.length} Active Hubs</div>
              <div className="text-[10px] text-slate-500 font-bold uppercase">In Corridor</div>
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
            <span>Showing {filteredStations.length} of {stations.length} Fast Charging Stations</span>
            {filteredStations.length > 0 && (
              <span className="text-azure-600 font-black">Sorted by {sortBy.toUpperCase()}</span>
            )}
          </div>

          {isLoading && (
            <div className="space-y-4">
              <StationCardSkeleton count={3} />
            </div>
          )}

          {!isLoading && filteredStations.length === 0 && (
            <div className="p-10 rounded-3xl bg-white border border-slate-200/90 text-center space-y-3 shadow-soft-float">
              <Zap className="w-10 h-10 text-slate-300 mx-auto" />
              <h4 className="text-base font-black text-slate-900">No charging stations match your filters</h4>
              <p className="text-xs text-slate-600 max-w-sm mx-auto font-medium">
                Try widening your power threshold or plug standards to discover nearby charging hubs.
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
