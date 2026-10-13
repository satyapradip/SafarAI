/**
 * Test fixtures for the canonical TripPlan contracts. All values are TEST DATA, not real-world
 * facts. Fixtures are mutually consistent so a full plan validates; tests mutate copies.
 */
import { resolvePlanningPolicy } from '../index.js';

export const NOW = '2026-10-10T08:00:00.000Z';
export const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

export const prov = (sourceName = 'test-provider') => ({
  sourceType: 'COMMERCIAL_API' as const,
  sourceName,
  fetchedAt: NOW,
  observedAt: NOW,
});

// ---------- Route (10 km test route) ----------

export const routeResult = () => ({
  provider: 'TEST_ROUTER',
  providerRouteId: 'r-1',
  servedFrom: 'LIVE' as const,
  profile: null,
  geometry: {
    type: 'LineString' as const,
    coordinates: [
      [77.0, 12.0],
      [77.05, 12.03],
      [77.1, 12.06],
    ] as [number, number][],
  },
  bounds: [77.0, 12.0, 77.1, 12.06] as [number, number, number, number],
  distanceMeters: 10_000,
  durationSeconds: 900,
  legs: [
    {
      distanceMeters: 10_000,
      durationSeconds: 900,
      steps: [
        {
          distanceMeters: 0,
          durationSeconds: 0,
          location: [77.0, 12.0] as [number, number],
          maneuver: { type: 'DEPART' as const, modifier: null },
          instruction: 'Head north',
          roadName: 'Test Road',
        },
        {
          distanceMeters: 10_000,
          durationSeconds: 900,
          location: [77.1, 12.06] as [number, number],
          maneuver: { type: 'UNKNOWN' as const, modifier: null },
          instruction: null,
          roadName: null,
        },
      ],
    },
  ],
  provenance: prov('test-router'),
});

// ---------- Energy ----------

const est = (value: number, lower: number | null = null, upper: number | null = null) => ({ value, lower, upper });

export const energyResult = () => ({
  engine: { name: 'RangePredictor', version: 'test' },
  inputs: {
    usableCapacityKwh: { value: 38, source: 'VEHICLE_PROFILE' as const },
    baseConsumptionKwhPerKm: { value: 0.15, source: 'VEHICLE_PROFILE' as const },
    startingSoc: { percent: 80, source: 'USER_ENTERED' as const, observedAt: null },
    payload: { status: 'NOT_MODELLED' as const },
    ambientTemperature: { status: 'NOT_MODELLED' as const },
    hvac: { status: 'NOT_MODELLED' as const },
    elevation: { freshness: 'UNAVAILABLE' as const, value: null, provenance: null, reason: 'PROVIDER_FAILED' as const },
  },
  assumptions: [{ code: 'ELEVATION_NOT_MODELLED', description: 'No elevation data; flat terrain not assumed, bounds widened.', value: null }],
  energyKwh: est(1.6, 1.4, 2.0),
  arrivalSocPercent: est(76, 74, 77),
  minimumSoc: { percent: est(76, 74, 77), atDistanceMeters: 10_000 },
  estimatedRangeMeters: est(200_000, 180_000, 220_000),
  socProfile: [
    { distanceMeters: 0, socPercent: est(80) },
    { distanceMeters: 10_000, socPercent: est(76, 74, 77) },
  ],
  segments: [{ fromMeters: 0, toMeters: 10_000, energyKwh: 1.6 }],
  breakdown: {
    aerodynamicKwh: 0.5,
    rollingResistanceKwh: 1.0,
    elevationNetKwh: 0,
    regenerativeRecoveryKwh: 0,
    hvacAuxiliaryKwh: 0.1,
  },
  belowMinimumReserve: false,
  confidence: 0.6,
  confidenceReason: 'Elevation unavailable',
});

// ---------- Charging ----------

export const availabilityUnknown = () => ({
  state: 'UNKNOWN' as const,
  availableCount: null,
  totalCount: null,
  freshness: 'UNKNOWN' as const,
  provenance: null,
});

const stationFields = (n: number) => ({
  stationId: uuid(100 + n),
  stationName: `Test Station ${n}`,
  networkName: 'Test Network',
  location: { latitude: 12.03, longitude: 77.05 },
  routeDistanceMeters: 5_000 * n,
  distanceFromRouteMeters: 300,
  // Road detour UNKNOWN (DEC-052): null, never 0.
  detourDistanceMeters: null,
  detourDurationSeconds: null,
  stationConnectorTypes: ['TYPE2', 'CCS2'] as ('TYPE2' | 'CCS2')[],
  stationPowerKw: 60,
  tariff: null,
  availability: availabilityUnknown(),
  bookingCapability: 'UNKNOWN' as const,
  // Arrival SOC 60 minus the baseline minimum arrival SOC 15.
  reachability: { reachableWithReserve: true as const, arrivalMarginPercent: 45 },
  arrivalSocPercent: est(60, 55, 64),
  rankingReasons: ['REACHABLE', 'LOW_DETOUR'],
  provenance: { ...prov('test-registry'), sourceType: 'OPEN_CHARGE_MAP' as const },
});

export const chargingStop = (n = 1) => ({
  ...stationFields(n),
  compatibility: 'COMPATIBLE' as const,
  connectorType: 'CCS2' as const,
  sequence: n,
  departureSocPercent: 70,
  estimatedChargeSeconds: est(600, 500, 900),
  effectivePowerKw: null,
  estimatedCost: null,
});

/** A candidate while the vehicle's connectors are unknown (DEC-052): never a confirmed stop. */
export const chargingCandidate = (n = 1) => ({
  ...stationFields(n),
  compatibility: 'UNKNOWN' as const,
  connectorEvidence: 'VEHICLE_CONNECTORS_UNKNOWN' as const,
  stopEligibility: {
    confirmed: false as const,
    reasons: ['VEHICLE_CONNECTORS_UNKNOWN', 'ACCESS_ROUTE_UNVERIFIED'] as ('VEHICLE_CONNECTORS_UNKNOWN' | 'ACCESS_ROUTE_UNVERIFIED')[],
  },
});

export const rejected = () => ({ incompatibleConnector: 0, unreachableWithReserve: 0, missingPowerData: 0, missingConnectorData: 0 });

export const knownCompat = () => ({
  status: 'KNOWN' as const,
  supportedConnectors: ['CCS2', 'TYPE2'] as ('CCS2' | 'TYPE2')[],
  source: 'VEHICLE_PROFILE' as const,
});
export const unknownCompat = () => ({ status: 'UNKNOWN' as const, reason: 'NO_CONNECTOR_DATA' as const });

export const stopsPlanned = () => ({
  outcome: 'STOPS_PLANNED' as const,
  vehicleCompatibility: knownCompat(),
  stops: [chargingStop(1)],
  finalArrivalSocPercent: est(65, 60, 68),
  rejected: rejected(),
});

// ---------- Context ----------

export const corridorPlace = (n: number, type: 'HOTEL' | 'VIEWPOINT' | 'CAFE') => ({
  place: {
    id: uuid(200 + n),
    provider: 'TEST_PLACES',
    providerPlaceId: `p-${n}`,
    name: `Test Place ${n}`,
    category: type,
    address: null,
    location: { latitude: 12.04, longitude: 77.06 },
    provenance: prov('test-places'),
  },
  routeDistanceMeters: 6_000,
  detourDistanceMeters: null,
  rating: { freshness: 'UNKNOWN' as const, value: null, provenance: null },
});

export const weatherCheckpoint = (id = 'wx-1') => ({
  id,
  routeDistanceMeters: 5_000,
  forecast: {
    latitude: 12.03,
    longitude: 77.05,
    forecastFor: NOW,
    temperatureC: 24,
    precipitationMm: null,
    precipitationProbabilityPercent: 80,
    windSpeedKmh: null,
    conditionCode: 'RAIN',
    freshness: 'FRESH' as const,
    provenance: prov('test-weather'),
  },
});

export const advisory = () => ({
  id: 'adv-1',
  title: 'Test advisory',
  description: 'Test description',
  severity: 'MODERATE' as const,
  location: null,
  routeDistanceMeters: 4_000,
  provenance: prov('test-safety'),
});

// ---------- Itinerary ----------

export const itinerary = () => ({
  generatedBy: { source: 'AI' as const, provider: 'test-llm', model: 'test-model', promptVersion: 'v1' },
  title: 'Test trip',
  days: [
    {
      dayNumber: 1,
      date: '2026-10-10',
      summary: 'Short test drive',
      items: [
        { id: 'i1', kind: 'DEPART' as const, ref: { type: 'ORIGIN' as const }, title: 'Leave', description: null, reason: null, warningRefs: [], weatherAlternative: null },
        {
          id: 'i2',
          kind: 'DRIVE' as const,
          ref: { type: 'ROUTE_SEGMENT' as const, fromMeters: 0, toMeters: 5_000 },
          title: 'Drive',
          description: null,
          reason: null,
          warningRefs: [{ type: 'SAFETY_ADVISORY' as const, advisoryId: 'adv-1' }],
          weatherAlternative: null,
        },
        {
          id: 'i3',
          kind: 'CHARGING_STOP' as const,
          ref: { type: 'CHARGING_STOP' as const, stationId: uuid(101) },
          title: 'Charge',
          description: null,
          reason: 'Keeps arrival above reserve',
          warningRefs: [],
          weatherAlternative: null,
        },
        {
          id: 'i4',
          kind: 'PLACE_VISIT' as const,
          ref: { type: 'PLACE' as const, placeId: uuid(203) },
          title: 'Cafe instead of viewpoint',
          description: null,
          reason: 'Rain likely',
          warningRefs: [{ type: 'WEATHER_CHECKPOINT' as const, checkpointId: 'wx-1' }],
          weatherAlternative: { originalPlaceId: uuid(202), reason: 'Forecast: 80% precipitation', weatherCheckpointId: 'wx-1' },
        },
        { id: 'i5', kind: 'OVERNIGHT' as const, ref: { type: 'PLACE' as const, placeId: uuid(201) }, title: 'Stay', description: null, reason: null, warningRefs: [], weatherAlternative: null },
      ],
    },
    {
      dayNumber: 2,
      date: '2026-10-11',
      summary: null,
      items: [
        {
          id: 'i6',
          kind: 'DRIVE' as const,
          ref: { type: 'ROUTE_SEGMENT' as const, fromMeters: 5_000, toMeters: 10_000 },
          title: 'Drive on',
          description: null,
          reason: null,
          warningRefs: [],
          weatherAlternative: null,
        },
        { id: 'i7', kind: 'ARRIVE' as const, ref: { type: 'DESTINATION' as const }, title: 'Arrive', description: null, reason: null, warningRefs: [], weatherAlternative: null },
      ],
    },
  ],
});

// ---------- Full plan ----------

const ready = <T>(data: T) => ({ status: 'READY' as const, data, completedAt: NOW });

/** The baseline policy (all thresholds SYSTEM_DEFAULT). */
export const baselinePolicy = () => {
  const resolved = resolvePlanningPolicy();
  if (!resolved.ok) throw new Error('baseline planning policy must resolve');
  return resolved.policy;
};

export const evVehicle = () => ({
  vehicleId: uuid(50),
  label: 'Test EV',
  batteryCapacityKwh: { value: 40, source: 'VEHICLE_PROFILE' as const },
  usableCapacityKwh: { value: 38, source: 'VEHICLE_PROFILE' as const },
  baseConsumptionKwhPerKm: { value: 0.15, source: 'VEHICLE_PROFILE' as const },
  connectorCompatibility: knownCompat(),
  maxDcChargeKw: null,
  maxAcChargeKw: null,
});

export const fullPlan = () => ({
  schemaVersion: 1 as const,
  planId: uuid(1),
  tripId: null,
  generatedAt: NOW,
  intent: {
    mode: 'EV' as const,
    origin: { name: 'Test Origin', latitude: 12.0, longitude: 77.0 },
    destination: { name: 'Test Destination', latitude: 12.06, longitude: 77.1 },
    startDate: '2026-10-10',
    durationDays: 2,
    travelerCount: 2,
  },
  vehicle: evVehicle(),
  policy: baselinePolicy(),
  route: ready(routeResult()),
  energy: ready(energyResult()),
  charging: ready(stopsPlanned()),
  places: ready({ places: [corridorPlace(1, 'HOTEL'), corridorPlace(2, 'VIEWPOINT'), corridorPlace(3, 'CAFE')] }),
  weather: ready({ checkpoints: [weatherCheckpoint()], unavailableCheckpointCount: 0 }),
  safety: ready({ advisories: [advisory()] }),
  itinerary: ready(itinerary()),
  warnings: [],
});
