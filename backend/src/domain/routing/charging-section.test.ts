import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  chargingCandidateSchema,
  chargingConsistencyIssues,
  chargingPlanSchema,
  chargingSectionSchema,
  chargingStopSchema,
  legacyChargingStopsFromSection,
  resolvePlanningPolicy,
  type PlanningPolicy,
  type RouteWaypoint,
  type StationAvailabilityDto,
  type VehicleConnectorCompatibility,
} from '@safarai/types';
import { stationRepository, type StationRow } from '../../repositories/index.js';
import { RangePredictor, type RouteStepInput } from '../prediction/range-predictor.js';
import { CorridorFinder, type CorridorStation } from './corridor-finder.js';
import { planChargingSection, toChargingAvailability, toChargingPlan, chargingSectionNotApplicable } from './charging-section.js';

// Deterministic test fixtures (NOT real station data).
const NOW = new Date('2026-10-13T10:00:00.000Z');
const LAT = 18;
const lonAtKm = (km: number) => 73 + km / 100;
const CAPACITY_KWH = 50;
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

const KNOWN: VehicleConnectorCompatibility = { status: 'KNOWN', supportedConnectors: ['CCS2'], source: 'VEHICLE_PROFILE' };
const UNKNOWN: VehicleConnectorCompatibility = { status: 'UNKNOWN', reason: 'NO_CONNECTOR_DATA' };

function policy(request: Record<string, number> = {}): PlanningPolicy {
  const resolution = resolvePlanningPolicy(request);
  if (!resolution.ok) throw new Error('fixture policy is invalid');
  return resolution.policy;
}

const unknownAvailability: StationAvailabilityDto = {
  state: 'UNKNOWN',
  availableCount: null,
  totalCount: null,
  freshness: 'UNKNOWN',
  provenance: null,
};

function station(n: number, km: number, overrides: Partial<CorridorStation> = {}): CorridorStation {
  return {
    id: uuid(n),
    name: `Fixture ${n}`,
    networkName: 'Fixture Net',
    latitude: LAT,
    longitude: lonAtKm(km),
    connectorTypes: ['CCS2'],
    connectors: [{ connectorType: 'CCS2', sourceType: 'USER_REPORTED' }],
    lastVerifiedAt: null,
    expiresAt: null,
    maxPowerKw: 60,
    availability: unknownAvailability,
    bookingCapability: 'UNKNOWN',
    provenance: {
      sourceType: 'USER_REPORTED',
      sourceName: 'unit-test-fixture',
      sourceRecordId: null,
      fetchedAt: NOW.toISOString(),
      observedAt: null,
      expiresAt: null,
      confidence: null,
    },
    ...overrides,
  };
}

/** A database row for `s`. `verified` = OCPI connectors with a current verification (test-only trust). */
function row(s: CorridorStation, verified = false): StationRow {
  return {
    id: s.id,
    adminUserId: null,
    provider: null,
    providerStationId: null,
    name: s.name,
    networkName: s.networkName,
    address: 'test fixture',
    latitude: s.latitude,
    longitude: s.longitude,
    location: null,
    maxPowerKw: s.maxPowerKw,
    status: 'ACTIVE',
    bookingCapability: 'UNKNOWN',
    sourceType: 'USER_REPORTED',
    sourceName: 'unit-test-fixture',
    fetchedAt: NOW,
    sourceUpdatedAt: null,
    lastVerifiedAt: verified ? new Date('2026-10-01T00:00:00.000Z') : null,
    expiresAt: verified ? new Date('2026-11-01T00:00:00.000Z') : null,
    reliabilityScore: null,
    createdAt: NOW,
    updatedAt: NOW,
    connectors: s.connectorTypes.map((connectorType, i) => ({
      id: uuid(1000 + i),
      stationId: s.id,
      connectorType,
      powerKw: s.maxPowerKw,
      // A tariff without currency: never carried into the canonical plan.
      tariffPerKwh: 20,
      quantity: null,
      sourceType: verified ? 'OCPI' : 'USER_REPORTED',
      sourceName: 'unit-test-fixture',
      fetchedAt: NOW,
      sourceUpdatedAt: null,
      createdAt: NOW,
      updatedAt: NOW,
    })),
    availabilities: [],
    reviews: [],
  } as unknown as StationRow;
}

/** Serves `rows` from the corridor station query (once). */
function serve(rows: StationRow[]) {
  vi.spyOn(stationRepository, 'findIdsAlongCorridor').mockResolvedValueOnce(rows.map((r) => ({ id: r.id })));
  vi.spyOn(stationRepository, 'findManyByIds').mockResolvedValueOnce(rows);
}
/** Serves `rows` from every corridor station query. */
function serveAlways(rows: StationRow[]) {
  vi.spyOn(stationRepository, 'findIdsAlongCorridor').mockResolvedValue(rows.map((r) => ({ id: r.id })));
  vi.spyOn(stationRepository, 'findManyByIds').mockResolvedValue(rows);
}
/** Test-only verification (a stand-in for a future verified data source and access check). */
const TRUSTED = { connectorTrust: { trustedSources: ['OCPI' as const] }, accessVerifier: () => 'VERIFIED' as const, now: NOW };

/** Flat 10 kWh steps of 50 km (0.4 %/km on 50 kWh) from `departureSoc`. */
function planner(steps: number, departureSoc = 80) {
  const waypoints: RouteWaypoint[] = Array.from({ length: steps }, (_, i) => ({
    latitude: LAT,
    longitude: lonAtKm(50 * (i + 1)),
    elevationMeters: 0,
    distanceFromStartKm: 50 * (i + 1),
    estimatedSocPercent: 0,
    speedKmh: 80,
  }));
  return {
    waypoints,
    coordinates: [[73, LAT] as [number, number], ...waypoints.map((w): [number, number] => [w.longitude, w.latitude])],
    stepNetEnergyKwh: waypoints.map(() => 10),
    stepRegenerationKwh: waypoints.map(() => 0),
    departureSocPercent: departureSoc,
    usableBatteryCapacityKwh: CAPACITY_KWH,
  };
}

const REQUIRED = { terrain: 'MODELLED', chargingRequirement: 'REQUIRED' } as const;
const NOT_REQUIRED = { terrain: 'MODELLED', chargingRequirement: 'NOT_REQUIRED' } as const;
const UNDECIDED = { terrain: 'NOT_MODELLED', chargingRequirement: 'UNKNOWN' } as const;

describe('charging section (DEC-051)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  describe('availability is never assumed', () => {
    const observedProvenance = {
      sourceType: 'OCPI' as const,
      sourceName: 'fixture-feed',
      sourceRecordId: 'obs-1',
      fetchedAt: NOW.toISOString(),
      observedAt: NOW.toISOString(),
      expiresAt: null,
      confidence: 0.9,
      rawPayloadHash: null,
    };

    it('keeps no observation as UNKNOWN', () => {
      expect(toChargingAvailability(unknownAvailability)).toEqual(unknownAvailability);
    });

    it('keeps a FRESH observation as observed', () => {
      const fresh: StationAvailabilityDto = { state: 'AVAILABLE', availableCount: 2, totalCount: 4, freshness: 'FRESH', provenance: observedProvenance };
      expect(toChargingAvailability(fresh)).toEqual(fresh);
    });

    it('downgrades an EXPIRED observation to UNKNOWN, keeping its provenance', () => {
      const expired: StationAvailabilityDto = { state: 'UNKNOWN', availableCount: null, totalCount: 4, freshness: 'EXPIRED', provenance: observedProvenance };
      expect(toChargingAvailability(expired)).toMatchObject({ state: 'UNKNOWN', availableCount: null, freshness: 'EXPIRED' });
    });

    it('downgrades a claimed state with UNKNOWN freshness to UNKNOWN', () => {
      const claimed: StationAvailabilityDto = { state: 'AVAILABLE', availableCount: 2, totalCount: 4, freshness: 'UNKNOWN', provenance: observedProvenance };
      expect(toChargingAvailability(claimed)).toMatchObject({ state: 'UNKNOWN', availableCount: null });
    });

    it('downgrades a FRESH observation that breaks the contract (AVAILABLE with zero free)', () => {
      const broken: StationAvailabilityDto = { state: 'AVAILABLE', availableCount: 0, totalCount: 4, freshness: 'FRESH', provenance: observedProvenance };
      expect(toChargingAvailability(broken)).toMatchObject({ state: 'UNKNOWN', availableCount: null, freshness: 'FRESH' });
    });
  });

  describe('mapping the planner result', () => {
    const stopFor = (s: CorridorStation & { maxPowerKw: number }, arrival: number, target = 70) => ({
      station: s,
      connectorType: 'CCS2' as const,
      sequence: 1,
      routeDistanceKm: 150,
      distanceFromRouteKm: 0.4,
      arrivalSocPercent: arrival,
      departureSocPercent: target,
      chargeTime: CorridorFinder.estimateChargeTime({
        arrivalSocPercent: arrival,
        targetSocPercent: target,
        usableCapacityKwh: CAPACITY_KWH,
        stationPowerKw: s.maxPowerKw,
      }),
    });
    const noneRejected = { incompatibleConnector: 0, unreachableWithReserve: 0, missingPowerData: 0, missingConnectorData: 0 };

    it('maps a stop without inventing tariff, cost, detour time, effective power or availability', () => {
      const s = station(1, 150) as CorridorStation & { maxPowerKw: number };
      const plan = toChargingPlan(
        { outcome: 'STOPS_PLANNED', stops: [stopFor(s, 20.04)], finalArrivalSocPercent: 30, rejected: noneRejected },
        policy(),
        KNOWN
      );
      const parsed = chargingPlanSchema.parse(plan);
      if (parsed.outcome !== 'STOPS_PLANNED') throw new Error('expected STOPS_PLANNED');
      const stop = parsed.stops[0];

      expect(stop).toMatchObject({
        stationId: uuid(1),
        compatibility: 'COMPATIBLE',
        connectorType: 'CCS2',
        departureSocPercent: 70,
        routeDistanceMeters: 150000,
        // A geometric estimate, never a detour: the road detour stays UNKNOWN (null).
        distanceFromRouteMeters: 400,
        detourDistanceMeters: null,
        detourDurationSeconds: null,
        tariff: null,
        estimatedCost: null,
        effectivePowerKw: null,
        availability: { state: 'UNKNOWN', availableCount: null, freshness: 'UNKNOWN', provenance: null },
      });
      // Unrounded: 20.04 is not shown as 20.0, and the margin is computed from the same value.
      expect(stop.arrivalSocPercent).toEqual({ value: 20.04, lower: null, upper: null });
      expect(stop.reachability.arrivalMarginPercent).toBeCloseTo(5.04, 12);
      expect(stop.rankingReasons).toContain('CHARGE_TIME_ASSUMES_STATION_POWER');
    });

    it('reports charge time as an interval: the physical minimum, an estimate, and no known upper bound', () => {
      const s = station(1, 150) as CorridorStation & { maxPowerKw: number };
      const parsed = chargingPlanSchema.parse(
        toChargingPlan(
          { outcome: 'STOPS_PLANNED', stops: [stopFor(s, 20)], finalArrivalSocPercent: 30, rejected: noneRejected },
          policy(),
          KNOWN
        )
      );
      if (parsed.outcome !== 'STOPS_PLANNED') throw new Error('expected STOPS_PLANNED');
      const time = parsed.stops[0].estimatedChargeSeconds;

      // 20% -> 70% of 50 kWh = 25 kWh; at 60 kW at least 25 min.
      expect(time.lower).toBeCloseTo(25 * 60, 6);
      expect(time.value).toBeGreaterThan(time.lower as number);
      expect(time.upper).toBeNull();
      expect(chargingStopSchema.safeParse(parsed.stops[0]).success).toBe(true);
    });

    it('maps candidates as compatibility UNKNOWN, with unknown power and connectors kept unknown', () => {
      const sparse = station(2, 125, { connectorTypes: [], maxPowerKw: null });
      const parsed = chargingPlanSchema.parse(
        toChargingPlan(
          {
            outcome: 'COMPATIBILITY_UNKNOWN',
            candidates: [
              {
                station: sparse,
                routeDistanceKm: 125,
                distanceFromRouteKm: 0,
                arrivalSocPercent: 30,
                connectorEvidence: 'VEHICLE_CONNECTORS_UNKNOWN',
                reasons: ['VEHICLE_CONNECTORS_UNKNOWN', 'ACCESS_ROUTE_UNVERIFIED'],
              },
            ],
            rejected: noneRejected,
          },
          policy(),
          UNKNOWN
        )
      );
      if (parsed.outcome !== 'COMPATIBILITY_UNKNOWN') throw new Error('expected COMPATIBILITY_UNKNOWN');
      const candidate = parsed.candidates[0];
      expect(chargingCandidateSchema.safeParse(candidate).success).toBe(true);
      expect(candidate).toMatchObject({ compatibility: 'UNKNOWN', stationConnectorTypes: [], stationPowerKw: null, tariff: null });
      expect(candidate).not.toHaveProperty('connectorType');
      expect(candidate).not.toHaveProperty('estimatedChargeSeconds');
    });

    it('produces a valid plan for every outcome', () => {
      const p = policy();
      const s = station(1, 150) as CorridorStation & { maxPowerKw: number };
      const outcomes = [
        toChargingPlan({ outcome: 'NOT_REQUIRED' }, p, KNOWN),
        toChargingPlan({ outcome: 'NOT_REQUIRED' }, p, UNKNOWN),
        toChargingPlan({ outcome: 'NO_COMPATIBLE_REACHABLE_STATION', rejected: noneRejected }, p, KNOWN),
        toChargingPlan({ outcome: 'COMPATIBILITY_UNKNOWN', candidates: [], rejected: noneRejected }, p, UNKNOWN),
        toChargingPlan(
          { outcome: 'STOPS_PLANNED', stops: [stopFor(s, 20)], finalArrivalSocPercent: 30, rejected: noneRejected },
          p,
          KNOWN
        ),
      ];
      for (const plan of outcomes) expect(chargingPlanSchema.safeParse(plan).success).toBe(true);
    });
  });

  describe('planChargingSection', () => {
    it('is UNAVAILABLE on the ENERGY dependency when terrain is not modelled, without querying stations', async () => {
      const findMany = vi.spyOn(stationRepository, 'findIdsAlongCorridor');
      const section = await planChargingSection({ energyAssessment: UNDECIDED, policy: policy(), vehicleCompatibility: UNKNOWN, planner: planner(5) });

      expect(section).toEqual({
        status: 'UNAVAILABLE',
        reason: { code: 'DEPENDENCY_UNAVAILABLE', message: expect.any(String), dependsOn: 'ENERGY' },
      });
      expect(findMany).not.toHaveBeenCalled();
    });

    it('is READY NOT_REQUIRED without a station query when the reserve is never breached', async () => {
      const findMany = vi.spyOn(stationRepository, 'findIdsAlongCorridor');
      const section = await planChargingSection({ energyAssessment: NOT_REQUIRED, policy: policy(), vehicleCompatibility: UNKNOWN, planner: planner(3), now: NOW });

      expect(section).toEqual({
        status: 'READY',
        data: { outcome: 'NOT_REQUIRED', vehicleCompatibility: UNKNOWN },
        completedAt: NOW.toISOString(),
      });
      expect(findMany).not.toHaveBeenCalled();
    });

    it('is FAILED (retryable) when the station query was attempted and failed', async () => {
      vi.spyOn(stationRepository, 'findIdsAlongCorridor').mockRejectedValueOnce(new Error('db down'));
      const section = await planChargingSection({ energyAssessment: REQUIRED, policy: policy(), vehicleCompatibility: UNKNOWN, planner: planner(5) });

      expect(section).toEqual({
        status: 'FAILED',
        error: { code: 'CHARGER_DATA_UNAVAILABLE', message: expect.any(String), retryable: true },
      });
    });

    it('distinguishes a successful empty query (READY, no candidates, nothing rejected) from a failed one', async () => {
      serve([]);
      const section = await planChargingSection({ energyAssessment: REQUIRED, policy: policy(), vehicleCompatibility: UNKNOWN, planner: planner(5), now: NOW });

      expect(section).toEqual({
        status: 'READY',
        completedAt: NOW.toISOString(),
        data: {
          outcome: 'COMPATIBILITY_UNKNOWN',
          vehicleCompatibility: UNKNOWN,
          candidates: [],
          rejected: { incompatibleConnector: 0, unreachableWithReserve: 0, missingPowerData: 0, missingConnectorData: 0 },
        },
      });
    });

    it('lists candidates and never stops while compatibility is unknown', async () => {
      serve([row(station(1, 125)), row(station(2, 230))]);
      const section = await planChargingSection({ energyAssessment: REQUIRED, policy: policy(), vehicleCompatibility: UNKNOWN, planner: planner(5), now: NOW });

      expect(chargingSectionSchema.safeParse(section).success).toBe(true);
      if (section.status !== 'READY' || section.data.outcome !== 'COMPATIBILITY_UNKNOWN') throw new Error('expected candidates');
      expect(section.data.candidates.map((c) => c.stationId)).toEqual([uuid(1)]);
      expect(section.data.rejected.unreachableWithReserve).toBe(1);
      expect(section.data.rejected.incompatibleConnector).toBe(0);
      expect(legacyChargingStopsFromSection(section)).toEqual([]);
    });

    it('plans stops with the policy target and reserve when compatibility is known', async () => {
      serve([row(station(1, 150), true)]);
      const p = policy({ minimumArrivalSocPercent: 18 });
      const section = await planChargingSection({
        energyAssessment: REQUIRED,
        policy: p,
        vehicleCompatibility: KNOWN,
        planner: { ...planner(5), verification: TRUSTED },
        now: NOW,
      });

      if (section.status !== 'READY' || section.data.outcome !== 'STOPS_PLANNED') throw new Error('expected stops');
      const stop = section.data.stops[0];
      expect(stop.departureSocPercent).toBe(70);
      expect(stop.arrivalSocPercent.value).toBeCloseTo(20, 9);
      expect(stop.reachability.arrivalMarginPercent).toBeCloseTo(2, 9);
      // Tariff exists in the record but has no currency: cost stays UNKNOWN.
      expect(stop.tariff).toBeNull();
      expect(stop.estimatedCost).toBeNull();
      expect(chargingConsistencyIssues({ planningPolicy: p, energyAssessment: REQUIRED, charging: section })).toEqual([]);
      expect(legacyChargingStopsFromSection(section)).toEqual([
        expect.objectContaining({ stationId: uuid(1), targetSocPercent: 70, tariffPerKwh: null, estimatedCost: null }),
      ]);
    });

    it('fails as ENGINE_ERROR, never NOT_REQUIRED, when the assessment says REQUIRED but the planner finds no breach', async () => {
      const section = await planChargingSection({ energyAssessment: REQUIRED, policy: policy(), vehicleCompatibility: KNOWN, planner: planner(3) });
      expect(section).toEqual({ status: 'FAILED', error: { code: 'ENGINE_ERROR', message: expect.any(String), retryable: false } });
    });

    it('fails as ENGINE_ERROR when the assessment says NOT_REQUIRED but the planner finds a breach', async () => {
      serve([]);
      const section = await planChargingSection({ energyAssessment: NOT_REQUIRED, policy: policy(), vehicleCompatibility: KNOWN, planner: planner(5) });
      expect(section).toMatchObject({ status: 'FAILED', error: { code: 'ENGINE_ERROR' } });
    });

    it('fails as ENGINE_ERROR when station data breaks the canonical contract, instead of emitting it', async () => {
      const broken = station(1, 125, { id: 'not-a-uuid' });
      serve([row(broken)]);
      const section = await planChargingSection({ energyAssessment: REQUIRED, policy: policy(), vehicleCompatibility: UNKNOWN, planner: planner(5) });
      expect(section).toMatchObject({ status: 'FAILED', error: { code: 'ENGINE_ERROR', retryable: false } });
    });

    it('is NOT_APPLICABLE for a non-EV trip', () => {
      expect(chargingSectionNotApplicable()).toEqual({ status: 'NOT_APPLICABLE', reason: { code: 'NON_EV_MODE' } });
    });
  });

  describe('reserve boundary: the energy assessment and the planner agree (Q6)', () => {
    /** Flat steps with elevation (terrain modelled), so the requirement is decided. */
    const flatSteps: RouteStepInput[] = Array.from({ length: 4 }, (_, i) => ({
      distanceKm: 50,
      durationMinutes: 40,
      averageSpeedKmh: 75,
      startElevationMeters: 100,
      endElevationMeters: 100,
      startCoordinate: [lonAtKm(50 * i), LAT],
      endCoordinate: [lonAtKm(50 * (i + 1)), LAT],
    }));
    const base = {
      usableBatteryCapacityKwh: 60,
      baseConsumptionKwhKm: 0.15,
      ambientTemperatureC: 25,
      hvacActive: false,
      payloadKg: 150,
      steps: flatSteps,
      safetyMarginPercent: 15,
    };
    /** The departure SOC whose unrounded arrival SOC is `arrival` on these steps (no regeneration on flat steps). */
    const departureFor = (arrival: number) => {
      const probe = RangePredictor.simulateRoute({ ...base, currentSocPercent: 100 });
      const consumedPercent = (probe.stepNetEnergyKwh.reduce((a, b) => a + b, 0) / base.usableBatteryCapacityKwh) * 100;
      return arrival + consumedPercent;
    };

    async function both(arrival: number) {
      const simulation = RangePredictor.simulateRoute({ ...base, currentSocPercent: departureFor(arrival) });
      serveAlways([]);
      const section = await planChargingSection({
        energyAssessment: simulation.energyAssessment,
        policy: policy(),
        vehicleCompatibility: UNKNOWN,
        planner: {
          // The route geometry the steps follow.
          coordinates: [flatSteps[0].startCoordinate, ...flatSteps.map((s) => s.endCoordinate)],
          waypoints: simulation.waypoints,
          stepNetEnergyKwh: simulation.stepNetEnergyKwh,
          stepRegenerationKwh: simulation.stepRegenerationKwh,
          departureSocPercent: simulation.departureSocPercent,
          usableBatteryCapacityKwh: base.usableBatteryCapacityKwh,
        },
      });
      return { simulation, section };
    }

    it('treats an unrounded arrival of 14.96% as below a 15% reserve, although it displays as 15.0%', async () => {
      const { simulation, section } = await both(14.96);

      expect(simulation.projectedArrivalSocPercent).toBe(15);
      expect(simulation.belowReserveEstimate).toBe(true);
      expect(simulation.energyAssessment.chargingRequirement).toBe('REQUIRED');
      // The planner agrees: it queried stations (none here) instead of reporting NOT_REQUIRED.
      expect(section).toMatchObject({ status: 'READY', data: { outcome: 'COMPATIBILITY_UNKNOWN', candidates: [] } });
    });

    it('treats an unrounded arrival of 15.04% as not below a 15% reserve, in both', async () => {
      const findMany = vi.spyOn(stationRepository, 'findIdsAlongCorridor');
      const { simulation, section } = await both(15.04);

      expect(simulation.projectedArrivalSocPercent).toBe(15);
      expect(simulation.belowReserveEstimate).toBe(false);
      expect(simulation.energyAssessment.chargingRequirement).toBe('NOT_REQUIRED');
      expect(section).toMatchObject({ status: 'READY', data: { outcome: 'NOT_REQUIRED' } });
      expect(findMany).not.toHaveBeenCalled();
    });
  });
});

describe('charging section candidates (DEC-052)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('with production defaults, lists a reachable station as an unconfirmed candidate, never a stop', async () => {
    serve([row(station(1, 150), true)]);
    const p = policy();
    const section = await planChargingSection({ energyAssessment: REQUIRED, policy: p, vehicleCompatibility: KNOWN, planner: planner(5), now: NOW });

    expect(chargingSectionSchema.safeParse(section).success).toBe(true);
    if (section.status !== 'READY' || section.data.outcome !== 'COMPATIBILITY_UNKNOWN') throw new Error('expected candidates');
    expect(section.data.vehicleCompatibility).toEqual(KNOWN);
    const [candidate] = section.data.candidates;
    expect(candidate).toMatchObject({
      stationId: uuid(1),
      compatibility: 'UNKNOWN',
      connectorEvidence: 'UNVERIFIED',
      stopEligibility: { confirmed: false, reasons: ['CONNECTOR_DATA_UNVERIFIED', 'ACCESS_ROUTE_UNVERIFIED'] },
      detourDistanceMeters: null,
      detourDurationSeconds: null,
    });
    expect(candidate.distanceFromRouteMeters).toBeLessThan(50);
    expect(candidate).not.toHaveProperty('connectorType');
    expect(legacyChargingStopsFromSection(section)).toEqual([]);
    expect(chargingConsistencyIssues({ planningPolicy: p, energyAssessment: REQUIRED, charging: section, chargingStops: [] })).toEqual([]);
  });

  it('keeps a verified connector match unconfirmed while access is unverified', async () => {
    serve([row(station(1, 150), true)]);
    const section = await planChargingSection({
      energyAssessment: REQUIRED,
      policy: policy(),
      vehicleCompatibility: KNOWN,
      planner: { ...planner(5), verification: { connectorTrust: TRUSTED.connectorTrust, now: NOW } },
      now: NOW,
    });

    expect(section).toMatchObject({
      status: 'READY',
      data: {
        outcome: 'COMPATIBILITY_UNKNOWN',
        candidates: [{ compatibility: 'UNKNOWN', connectorEvidence: 'VERIFIED_MATCH', stopEligibility: { confirmed: false, reasons: ['ACCESS_ROUTE_UNVERIFIED'] } }],
      },
    });
  });

  it('maps a confirmed stop with a geometric distance from the route and an UNKNOWN road detour', async () => {
    serve([row(station(1, 150), true)]);
    const section = await planChargingSection({
      energyAssessment: REQUIRED,
      policy: policy(),
      vehicleCompatibility: KNOWN,
      planner: { ...planner(5), verification: TRUSTED },
      now: NOW,
    });

    if (section.status !== 'READY' || section.data.outcome !== 'STOPS_PLANNED') throw new Error('expected stops');
    const [stop] = section.data.stops;
    expect(stop.detourDistanceMeters).toBeNull();
    expect(stop.distanceFromRouteMeters).toBeLessThan(50);
    expect(legacyChargingStopsFromSection(section)[0].detourDistanceKm).toBeNull();
  });
});
