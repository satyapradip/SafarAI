import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  ARCHITECTURE_POLICY_DEFAULTS,
  chargingConsistencyIssues,
  chargingPlanSchema,
  legacyChargingStopsFromSection,
  resolvePlanningPolicy,
  routePlanRequestSchema,
  type ChargingSection,
} from '@safarai/types';
import { RouteService, routeService, resolveRoutePolicy, type RoutePolicyParams } from './route.service.js';
import { prisma } from '../db/prisma.js';
import { ResilientRoutingProvider, type ResilientRouteOutput } from '../domain/routing/resilient-routing-provider.js';
import { CorridorFinder } from '../domain/routing/corridor-finder.js';
import { planChargingSection } from '../domain/routing/charging-section.js';
import { RangePredictor } from '../domain/prediction/range-predictor.js';
import { AppError, BadRequestError } from '../middleware/error.middleware.js';
import { stationRepository } from '../repositories/index.js';
import { canonicalRoute } from '../providers/routing/__fixtures__/routing.js';

// The section builder runs for real unless a test substitutes its result (the service seam).
vi.mock('../domain/routing/charging-section.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../domain/routing/charging-section.js')>();
  return { ...actual, planChargingSection: vi.fn(actual.planChargingSection) };
});

const base = {
  origin: { latitude: 19.07, longitude: 72.87 },
  destination: { latitude: 18.52, longitude: 73.85 },
  ambientTemperatureC: 28,
  hvacActive: true,
  // Active HVAC has no default setpoint (DEC-051): the caller sends it.
  targetCabinTempC: 22,
  payloadKg: 150,
};

// The authenticated caller. A stored vehicle is looked up only within the caller's access (R1-B).
const OWNER = { sub: '00000000-0000-4000-8000-0000000000aa', role: 'TRAVELER' as const };

const plan = (extra: Record<string, unknown> = {}, service: RouteService = routeService) =>
  service.planRoute(routePlanRequestSchema.parse({ ...base, ...extra }), OWNER);

afterEach(() => {
  vi.restoreAllMocks();
});

describe('RouteService never plans on assumed vehicle facts', () => {
  it('rejects a request with neither a vehicle nor explicit vehicle facts, naming what is missing', async () => {
    const route = vi.spyOn(ResilientRoutingProvider, 'getRouteWithElevations');

    await expect(plan()).rejects.toMatchObject({
      code: 'BAD_REQUEST',
      statusCode: 400,
      details: { reason: 'EV_INPUT_REQUIRED', missing: ['batteryCapacityKwh', 'currentSocPercent'] },
    });
    await expect(plan()).rejects.toThrow(/missing: batteryCapacityKwh, currentSocPercent$/);
    expect(route).not.toHaveBeenCalled();
  });

  it('rejects partially specified vehicle facts: the starting SOC is always required', async () => {
    await expect(plan({ batteryCapacityKwh: 40 })).rejects.toMatchObject({
      statusCode: 400,
      details: { reason: 'EV_INPUT_REQUIRED', missing: ['currentSocPercent'] },
    });
  });

  it('does not swallow a failed vehicle lookup', async () => {
    vi.spyOn(prisma.vehicle, 'findFirst').mockRejectedValue(new Error('db down'));
    const route = vi.spyOn(ResilientRoutingProvider, 'getRouteWithElevations');

    await expect(plan({ vehicleId: '00000000-0000-4000-8000-000000000001' })).rejects.toMatchObject({
      code: 'VEHICLES_UNAVAILABLE',
      statusCode: 503,
    });
    expect(route).not.toHaveBeenCalled();
  });

  it('returns 404 for an unknown vehicle instead of continuing with request values', async () => {
    vi.spyOn(prisma.vehicle, 'findFirst').mockResolvedValue(null);
    const route = vi.spyOn(ResilientRoutingProvider, 'getRouteWithElevations');

    await expect(
      plan({
        vehicleId: '00000000-0000-4000-8000-000000000001',
        batteryCapacityKwh: 40,
        baseConsumptionKwhKm: 0.15,
        currentSocPercent: 80,
      }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND', statusCode: 404 });
    expect(route).not.toHaveBeenCalled();
  });

  it('proceeds to routing only when explicit vehicle facts are supplied', async () => {
    const route = vi
      .spyOn(ResilientRoutingProvider, 'getRouteWithElevations')
      .mockRejectedValue(new AppError('ROUTE_PROVIDER_UNAVAILABLE', 503, 'stop'));

    await expect(
      plan({ batteryCapacityKwh: 40, baseConsumptionKwhKm: 0.15, currentSocPercent: 80 }),
    ).rejects.toMatchObject({ code: 'ROUTE_PROVIDER_UNAVAILABLE', statusCode: 503 });
    expect(route).toHaveBeenCalledTimes(1);
  });
});

describe('RouteService route facts', () => {
  const vehicleFacts = { batteryCapacityKwh: 40, baseConsumptionKwhKm: 0.15, currentSocPercent: 80 };
  const routeOutput = (elevations: [number, number][] | null): ResilientRouteOutput => {
    const route = canonicalRoute({ distanceMeters: 150_123, durationSeconds: 9_030 });
    return {
      route,
      totalDistanceKm: 150.12,
      totalDurationMinutes: 151,
      coordinates: route.geometry.coordinates,
      // Deliberately shorter than the provider route: step sums must never be reported as the route.
      steps: [
        {
          distanceKm: 90,
          durationMinutes: 80,
          averageSpeedKmh: 67.5,
          startElevationMeters: elevations ? elevations[0][0] : null,
          endElevationMeters: elevations ? elevations[0][1] : null,
          startCoordinate: [72.8688, 19.0657],
          endCoordinate: [73.3, 18.8],
        },
      ],
      elevationAvailable: elevations !== null,
      tierUsed: 'LIVE_API',
    };
  };

  it('reports the provider distance and duration, not energy-step sums', async () => {
    vi.spyOn(ResilientRoutingProvider, 'getRouteWithElevations').mockResolvedValue(routeOutput([[10, 600]]));
    vi.spyOn(CorridorFinder, 'findChargingStops').mockResolvedValue({ outcome: 'NOT_REQUIRED' });
    const result = await plan(vehicleFacts);
    expect(result.totalDistanceKm).toBe(150.12);
    expect(result.totalDurationMinutes).toBe(151);
    expect(result.elevationProfile).toMatchObject({ totalElevationGainMeters: 590, maxElevationMeters: 600 });
    expect(result.breakdown.elevationNetEnergyKwh).not.toBeNull();
    expect(result.energyAssessment).toEqual({ terrain: 'MODELLED', chargingRequirement: 'NOT_REQUIRED' });
    expect(result.isChargingRequired).toBe(false);
  });

  it('rejects invalid energy inputs with a 400 instead of an estimate or a charging decision', async () => {
    const valid = routeOutput([[10, 600]]);
    vi.spyOn(ResilientRoutingProvider, 'getRouteWithElevations').mockResolvedValue({
      ...valid,
      steps: [{ ...valid.steps[0], durationMinutes: -5 }],
    });
    const stops = vi.spyOn(CorridorFinder, 'findChargingStops').mockResolvedValue({ outcome: 'NOT_REQUIRED' });

    const error = await plan(vehicleFacts).catch((e: unknown) => e);
    expect(error).toMatchObject({ code: 'BAD_REQUEST', statusCode: 400 });
    expect((error as AppError).details).toEqual({
      issues: [{ field: 'steps.0.durationMinutes', message: 'must not be negative' }],
    });
    expect(stops).not.toHaveBeenCalled();
  });

  it('does not turn an unrelated energy-model failure into a 400', async () => {
    vi.spyOn(ResilientRoutingProvider, 'getRouteWithElevations').mockResolvedValue(routeOutput([[10, 600]]));
    const failure = new Error('model bug');
    vi.spyOn(RangePredictor, 'simulateRoute').mockImplementation(() => {
      throw failure;
    });

    await expect(plan(vehicleFacts)).rejects.toBe(failure);
  });

  // R1-G5 (D5): this test previously asserted that a stored consumption of 0 was rejected. Stored SOC
  // (schema default 80), consumption (schema default 0.150) and usable capacity (unknown origin) are no
  // longer used at all: only the stored rated capacity is, with the usable share as a labelled assumption.
  it('uses only the stored rated capacity; stored SOC, consumption and usable capacity never reach the plan', async () => {
    vi.spyOn(prisma.vehicle, 'findFirst').mockResolvedValue({
      usableCapacityKwh: 38,
      batteryCapacityKwh: 40.5,
      baseConsumptionKwhKm: 0,
      currentSocPercent: 80,
      preferredConnector: 'CCS2',
    } as never);
    vi.spyOn(ResilientRoutingProvider, 'getRouteWithElevations').mockResolvedValue(routeOutput([[10, 600]]));
    vi.spyOn(CorridorFinder, 'findChargingStops').mockResolvedValue({ outcome: 'NOT_REQUIRED' });

    const result = await plan({ vehicleId: '00000000-0000-4000-8000-000000000001', currentSocPercent: 55 });

    expect(result.vehicleInputs).toEqual({
      startingSocPercent: { value: 55, source: 'USER_PROVIDED' },
      ratedCapacityKwh: { value: 40.5, source: 'SAVED_VEHICLE' },
      usableCapacityKwh: { value: 37.26, source: 'PLANNING_ASSUMPTION', usableFraction: 0.92 },
      consumptionKwhPerKm: { value: 0.145, source: 'PLANNING_ESTIMATE' },
    });
    expect(result.departureSocPercent).toBe(55);
  });

  it('a saved vehicle without an explicit starting SOC is refused, never planned at the stored 80 %', async () => {
    vi.spyOn(prisma.vehicle, 'findFirst').mockResolvedValue({
      usableCapacityKwh: 38,
      batteryCapacityKwh: 40.5,
      baseConsumptionKwhKm: 0.15,
      currentSocPercent: 80,
      preferredConnector: 'CCS2',
    } as never);
    const route = vi.spyOn(ResilientRoutingProvider, 'getRouteWithElevations');

    await expect(plan({ vehicleId: '00000000-0000-4000-8000-000000000001' })).rejects.toMatchObject({
      statusCode: 400,
      details: { reason: 'EV_INPUT_REQUIRED', missing: ['currentSocPercent'] },
    });
    expect(route).not.toHaveBeenCalled();
  });

  it('explicit facts are USER_PROVIDED; an explicit capacity wins over a saved vehicle\'s', async () => {
    vi.spyOn(ResilientRoutingProvider, 'getRouteWithElevations').mockResolvedValue(routeOutput([[10, 600]]));
    vi.spyOn(CorridorFinder, 'findChargingStops').mockResolvedValue({ outcome: 'NOT_REQUIRED' });

    const explicit = await plan(vehicleFacts);
    expect(explicit.vehicleInputs.ratedCapacityKwh.source).toBe('USER_PROVIDED');
    expect(explicit.vehicleInputs.consumptionKwhPerKm.source).toBe('USER_PROVIDED');
    expect(explicit.vehicleInputs.usableCapacityKwh.source).toBe('PLANNING_ASSUMPTION');

    vi.spyOn(prisma.vehicle, 'findFirst').mockResolvedValue({ batteryCapacityKwh: 40.5 } as never);
    const both = await plan({ vehicleId: '00000000-0000-4000-8000-000000000001', batteryCapacityKwh: 60, currentSocPercent: 70 });
    expect(both.vehicleInputs.ratedCapacityKwh).toEqual({ value: 60, source: 'USER_PROVIDED' });
  });

  it('without a consumption the generic estimate is used and labelled PLANNING_ESTIMATE', async () => {
    vi.spyOn(ResilientRoutingProvider, 'getRouteWithElevations').mockResolvedValue(routeOutput([[10, 600]]));
    vi.spyOn(CorridorFinder, 'findChargingStops').mockResolvedValue({ outcome: 'NOT_REQUIRED' });

    const result = await plan({ batteryCapacityKwh: 40, currentSocPercent: 80 });

    expect(result.vehicleInputs.consumptionKwhPerKm).toEqual({ value: 0.145, source: 'PLANNING_ESTIMATE' });
  });

  it('marks elevation unavailable instead of inventing terrain', async () => {
    vi.spyOn(ResilientRoutingProvider, 'getRouteWithElevations').mockResolvedValue(routeOutput(null));
    vi.spyOn(CorridorFinder, 'findChargingStops').mockResolvedValue({ outcome: 'NOT_REQUIRED' });
    const result = await plan(vehicleFacts);
    expect(result.elevationProfile).toBeNull();
    expect(result.breakdown.elevationNetEnergyKwh).toBeNull();
    expect(result.breakdown.regenerativeRecoveryKwh).toBeNull();
    expect(result.waypoints.every((w) => w.elevationMeters === null)).toBe(true);
    expect(result.belowReserveEstimate).toBe(false);
    // The terrain-blind estimate is above the reserve, but that is not a confirmed no-stop result.
    expect(result.energyAssessment).toEqual({ terrain: 'NOT_MODELLED', chargingRequirement: 'UNKNOWN' });
    expect(result.isChargingRequired).toBeNull();
  });
});

describe('RouteService charging integration (DEC-051)', () => {
  const vehicleFacts = { batteryCapacityKwh: 40, baseConsumptionKwhKm: 0.15, currentSocPercent: 80 };
  const routeOutput = (): ResilientRouteOutput => {
    const route = canonicalRoute({ distanceMeters: 150_123, durationSeconds: 9_030 });
    return {
      route,
      totalDistanceKm: 150.12,
      totalDurationMinutes: 151,
      coordinates: route.geometry.coordinates,
      steps: [
        {
          distanceKm: 90,
          durationMinutes: 80,
          averageSpeedKmh: 67.5,
          startElevationMeters: 10,
          endElevationMeters: 600,
          startCoordinate: [72.8688, 19.0657],
          endCoordinate: [73.3, 18.8],
        },
      ],
      elevationAvailable: true,
      tierUsed: 'LIVE_API',
    };
  };
  const noneRejected = { incompatibleConnector: 0, unreachableWithReserve: 0, missingPowerData: 0, missingConnectorData: 0 };
  const UNKNOWN_COMPATIBILITY = { status: 'UNKNOWN', reason: 'NO_CONNECTOR_DATA' };

  // Low enough that the modelled 90 km climb breaches the 15% reserve: charging is REQUIRED.
  const lowSocFacts = { ...vehicleFacts, currentSocPercent: 30 };
  const stationQueries = () => ({
    corridor: vi.spyOn(stationRepository, 'findIdsAlongCorridor'),
    byIds: vi.spyOn(stationRepository, 'findManyByIds'),
    all: vi.spyOn(stationRepository, 'findMany'),
  });
  const consistent = (result: Awaited<ReturnType<typeof plan>>) =>
    expect(
      chargingConsistencyIssues({
        planningPolicy: result.planningPolicy,
        energyAssessment: result.energyAssessment,
        charging: result.charging,
        chargingStops: result.chargingStops,
      }),
    ).toEqual([]);

  it('queries stations under unknown compatibility and lists candidates, never stops', async () => {
    vi.spyOn(ResilientRoutingProvider, 'getRouteWithElevations').mockResolvedValue(routeOutput());
    const queries = stationQueries();
    queries.corridor.mockResolvedValue([]);
    queries.byIds.mockResolvedValue([]);
    const planner = vi.spyOn(CorridorFinder, 'findChargingStops');

    const result = await plan(lowSocFacts);

    expect(planner).toHaveBeenCalledWith(
      expect.objectContaining({
        vehicleCompatibility: UNKNOWN_COMPATIBILITY,
        safetyMarginPercent: 15,
        chargingTargetSocPercent: 70,
      }),
    );
    expect(queries.corridor).toHaveBeenCalledTimes(1);
    // A successful, empty query: READY with no candidates and nothing rejected (not a failure, and not
    // a statement about compatibility).
    expect(result.charging).toMatchObject({
      status: 'READY',
      data: { outcome: 'COMPATIBILITY_UNKNOWN', vehicleCompatibility: UNKNOWN_COMPATIBILITY, candidates: [], rejected: noneRejected },
    });
    expect(result.chargingStops).toEqual([]);
    expect(result.isChargingRequired).toBe(true);
    consistent(result);
  });

  it('keeps the route and energy results with HTTP-200 semantics when the station query fails', async () => {
    vi.spyOn(ResilientRoutingProvider, 'getRouteWithElevations').mockResolvedValue(routeOutput());
    const queries = stationQueries();
    queries.corridor.mockRejectedValue(new Error('db down'));

    const result = await plan(lowSocFacts);

    expect(result.charging).toEqual({
      status: 'FAILED',
      error: { code: 'CHARGER_DATA_UNAVAILABLE', message: expect.any(String), retryable: true },
    });
    expect(result.chargingStops).toEqual([]);
    expect(result.totalDistanceKm).toBe(150.12);
    expect(result.energyAssessment).toEqual({ terrain: 'MODELLED', chargingRequirement: 'REQUIRED' });
    expect(result.isChargingRequired).toBe(true);
    expect(queries.all).not.toHaveBeenCalled();
    consistent(result);
  });

  it('is UNAVAILABLE on the energy dependency, without a station query, when terrain is not modelled', async () => {
    vi.spyOn(ResilientRoutingProvider, 'getRouteWithElevations').mockResolvedValue({
      ...routeOutput(),
      steps: routeOutput().steps.map((st) => ({ ...st, startElevationMeters: null, endElevationMeters: null })),
      elevationAvailable: false,
    });
    const queries = stationQueries();
    queries.corridor.mockRejectedValue(new Error('db down'));

    const result = await plan(lowSocFacts);

    expect(result.energyAssessment).toEqual({ terrain: 'NOT_MODELLED', chargingRequirement: 'UNKNOWN' });
    expect(result.isChargingRequired).toBeNull();
    expect(result.belowReserveEstimate).toBe(true);
    expect(result.charging).toEqual({
      status: 'UNAVAILABLE',
      reason: { code: 'DEPENDENCY_UNAVAILABLE', message: expect.any(String), dependsOn: 'ENERGY' },
    });
    expect(result.chargingStops).toEqual([]);
    expect(queries.corridor).not.toHaveBeenCalled();
    consistent(result);
  });

  it('passes connectors the caller states as KNOWN, USER_ENTERED compatibility, and still confirms no stop by default', async () => {
    vi.spyOn(ResilientRoutingProvider, 'getRouteWithElevations').mockResolvedValue(routeOutput());
    const queries = stationQueries();
    queries.corridor.mockResolvedValue([]);
    queries.byIds.mockResolvedValue([]);
    const planner = vi.spyOn(CorridorFinder, 'findChargingStops');
    const known = { status: 'KNOWN', supportedConnectors: ['CCS2', 'TYPE2'], source: 'USER_ENTERED' };

    const result = await plan({ ...lowSocFacts, supportedConnectors: ['CCS2', 'TYPE2'] });

    expect(planner).toHaveBeenCalledWith(expect.objectContaining({ vehicleCompatibility: known }));
    // No verification is injected in production: no confirmed stop is possible.
    expect(planner.mock.calls[0][0].verification).toBeUndefined();
    // A successful empty query with known connectors: no reachable station.
    expect(result.charging).toMatchObject({
      status: 'READY',
      data: { outcome: 'NO_COMPATIBLE_REACHABLE_STATION', vehicleCompatibility: known, rejected: noneRejected },
    });
    expect(result.chargingStops).toEqual([]);
    consistent(result);
  });

  it('uses stated connectors with a stored vehicle, never its preferred connector', async () => {
    vi.spyOn(prisma.vehicle, 'findFirst').mockResolvedValue({
      usableCapacityKwh: 38,
      batteryCapacityKwh: 40.5,
      baseConsumptionKwhKm: 0.15,
      currentSocPercent: 30,
      preferredConnector: 'CCS2',
    } as never);
    vi.spyOn(ResilientRoutingProvider, 'getRouteWithElevations').mockResolvedValue(routeOutput());
    const queries = stationQueries();
    queries.corridor.mockResolvedValue([]);
    queries.byIds.mockResolvedValue([]);
    const planner = vi.spyOn(CorridorFinder, 'findChargingStops');

    await plan({ vehicleId: '00000000-0000-4000-8000-000000000001', currentSocPercent: 30, supportedConnectors: ['CHADEMO'] });

    expect(planner).toHaveBeenCalledWith(
      expect.objectContaining({ vehicleCompatibility: { status: 'KNOWN', supportedConnectors: ['CHADEMO'], source: 'USER_ENTERED' } }),
    );
  });

  it("does not treat a stored vehicle's preferred connector (DB default CCS2) as compatibility", async () => {
    vi.spyOn(prisma.vehicle, 'findFirst').mockResolvedValue({
      usableCapacityKwh: 38,
      batteryCapacityKwh: 40.5,
      baseConsumptionKwhKm: 0.15,
      currentSocPercent: 30,
      preferredConnector: 'CCS2',
    } as never);
    vi.spyOn(ResilientRoutingProvider, 'getRouteWithElevations').mockResolvedValue(routeOutput());
    const queries = stationQueries();
    queries.corridor.mockResolvedValue([]);
    queries.byIds.mockResolvedValue([]);
    const planner = vi.spyOn(CorridorFinder, 'findChargingStops');

    const result = await plan({ vehicleId: '00000000-0000-4000-8000-000000000001', currentSocPercent: 30 });

    expect(planner).toHaveBeenCalledWith(expect.objectContaining({ vehicleCompatibility: UNKNOWN_COMPATIBILITY }));
    expect(result.charging).toMatchObject({ status: 'READY', data: { outcome: 'COMPATIBILITY_UNKNOWN' } });
    expect(result.chargingStops).toEqual([]);
  });

  it('is READY NOT_REQUIRED without a station query when the energy profile never breaches the reserve', async () => {
    vi.spyOn(ResilientRoutingProvider, 'getRouteWithElevations').mockResolvedValue(routeOutput());
    const queries = stationQueries();
    queries.corridor.mockRejectedValue(new Error('db down'));

    const result = await plan(vehicleFacts);

    expect(result.isChargingRequired).toBe(false);
    expect(result.charging).toMatchObject({ status: 'READY', data: { outcome: 'NOT_REQUIRED' } });
    expect(result.chargingStops).toEqual([]);
    expect(queries.corridor).not.toHaveBeenCalled();
    consistent(result);
  });

  it('never emits stops while compatibility is unknown, even if the planner returned some', async () => {
    vi.spyOn(ResilientRoutingProvider, 'getRouteWithElevations').mockResolvedValue(routeOutput());
    // A defect seam: stops with UNKNOWN compatibility break the canonical contract and are refused.
    vi.spyOn(CorridorFinder, 'findChargingStops').mockResolvedValue({
      outcome: 'STOPS_PLANNED',
      stops: [],
      finalArrivalSocPercent: 40,
      rejected: noneRejected,
    });

    const result = await plan(lowSocFacts);

    expect(result.charging).toMatchObject({ status: 'FAILED', error: { code: 'ENGINE_ERROR', retryable: false } });
    expect(result.chargingStops).toEqual([]);
  });

  describe('legacy view and consistency guard (charging section seam)', () => {
    const policy = (() => {
      const r = resolvePlanningPolicy({ hvacActive: true, targetCabinTempC: 22 });
      if (!r.ok) throw new Error('fixture policy');
      return r.policy;
    })();
    const stopsPlanned = (departureSocPercent: number): ChargingSection => ({
      status: 'READY',
      completedAt: '2026-10-13T10:00:00.000Z',
      data: chargingPlanSchema.parse({
        outcome: 'STOPS_PLANNED',
        vehicleCompatibility: { status: 'KNOWN', supportedConnectors: ['CCS2'], source: 'VEHICLE_PROFILE' },
        stops: [
          {
            stationId: '00000000-0000-4000-8000-000000000001',
            stationName: 'Fixture 1',
            networkName: 'Fixture Net',
            location: { latitude: 18.9, longitude: 73.1 },
            routeDistanceMeters: 60_000,
            distanceFromRouteMeters: 1_240,
            // Road detour UNKNOWN (DEC-052): null, never 0.
            detourDistanceMeters: null,
            detourDurationSeconds: null,
            stationConnectorTypes: ['CCS2'],
            stationPowerKw: 60,
            tariff: null,
            availability: { state: 'UNKNOWN', availableCount: null, totalCount: null, freshness: 'UNKNOWN', provenance: null },
            bookingCapability: 'UNKNOWN',
            reachability: { reachableWithReserve: true, arrivalMarginPercent: 5.04 },
            arrivalSocPercent: { value: 20.04, lower: null, upper: null },
            rankingReasons: ['REACHABLE_WITH_RESERVE'],
            provenance: { sourceType: 'USER_REPORTED', sourceName: 'fixture', fetchedAt: '2026-10-13T10:00:00.000Z' },
            compatibility: 'COMPATIBLE',
            connectorType: 'CCS2',
            sequence: 1,
            departureSocPercent,
            estimatedChargeSeconds: { value: 2500, lower: 2000, upper: null },
            effectivePowerKw: null,
            estimatedCost: null,
          },
        ],
        finalArrivalSocPercent: { value: 40, lower: null, upper: null },
        rejected: noneRejected,
      }),
    });

    it('derives chargingStops from STOPS_PLANNED only, with unknown tariff and cost as null', async () => {
      vi.spyOn(ResilientRoutingProvider, 'getRouteWithElevations').mockResolvedValue(routeOutput());
      vi.mocked(planChargingSection).mockResolvedValueOnce(stopsPlanned(70));

      const result = await plan(lowSocFacts);

      expect(result.chargingStops).toEqual(legacyChargingStopsFromSection(result.charging));
      expect(result.chargingStops).toEqual([
        {
          stationId: '00000000-0000-4000-8000-000000000001',
          stationName: 'Fixture 1',
          networkName: 'Fixture Net',
          latitude: 18.9,
          longitude: 73.1,
          detourDistanceKm: null,
          arrivalSocPercent: 20,
          targetSocPercent: 70,
          estimatedChargeMinutes: 42,
          chargerPowerKw: 60,
          connectorType: 'CCS2',
          tariffPerKwh: null,
          estimatedCost: null,
        },
      ]);
      expect(result.planningPolicy).toEqual(policy);
    });

    it('refuses a charging section that contradicts the resolved policy instead of returning it', async () => {
      vi.spyOn(ResilientRoutingProvider, 'getRouteWithElevations').mockResolvedValue(routeOutput());
      vi.mocked(planChargingSection).mockResolvedValueOnce(stopsPlanned(80));

      await expect(plan(lowSocFacts)).rejects.toThrow(/charging target/);
    });
  });
});

describe('RouteService planning policy (DEC-051)', () => {
  const lowSocFacts = { batteryCapacityKwh: 40, baseConsumptionKwhKm: 0.15, currentSocPercent: 30 };
  const routeOutput = (): ResilientRouteOutput => {
    const route = canonicalRoute({ distanceMeters: 150_123, durationSeconds: 9_030 });
    return {
      route,
      totalDistanceKm: 150.12,
      totalDurationMinutes: 151,
      coordinates: route.geometry.coordinates,
      steps: [
        {
          distanceKm: 90,
          durationMinutes: 80,
          averageSpeedKmh: 67.5,
          startElevationMeters: 10,
          endElevationMeters: 600,
          startCoordinate: [72.8688, 19.0657],
          endCoordinate: [73.3, 18.8],
        },
      ],
      elevationAvailable: true,
      tierUsed: 'LIVE_API',
    };
  };
  const withRoute = () => {
    vi.spyOn(ResilientRoutingProvider, 'getRouteWithElevations').mockResolvedValue(routeOutput());
    vi.spyOn(stationRepository, 'findIdsAlongCorridor').mockResolvedValue([]);
    vi.spyOn(stationRepository, 'findManyByIds').mockResolvedValue([]);
    return {
      simulate: vi.spyOn(RangePredictor, 'simulateRoute'),
      planner: vi.spyOn(CorridorFinder, 'findChargingStops'),
    };
  };

  it('records an omitted reserve as the SYSTEM_DEFAULT and uses it everywhere', async () => {
    const { simulate, planner } = withRoute();

    const result = await plan(lowSocFacts);

    expect(result.planningPolicy).toMatchObject({
      minimumArrivalSocPercent: { value: 15, source: 'SYSTEM_DEFAULT' },
      targetArrivalSocPercent: { value: 20, source: 'SYSTEM_DEFAULT' },
      chargingTargetSocPercent: { value: 70, source: 'SYSTEM_DEFAULT' },
      hvacActive: { value: true, source: 'USER_SELECTED' },
      targetCabinTempC: { value: 22, source: 'USER_SELECTED' },
    });
    expect(simulate).toHaveBeenCalledWith(expect.objectContaining({ safetyMarginPercent: 15 }));
    expect(planner).toHaveBeenCalledWith(expect.objectContaining({ safetyMarginPercent: 15, chargingTargetSocPercent: 70 }));
  });

  it('records a sent reserve as USER_SELECTED even when it equals the default', async () => {
    withRoute();
    const result = await plan({ ...lowSocFacts, safetyMarginPercent: 15 });
    expect(result.planningPolicy.minimumArrivalSocPercent).toEqual({ value: 15, source: 'USER_SELECTED' });
    expect(result.planningPolicy.targetArrivalSocPercent).toEqual({ value: 20, source: 'SYSTEM_DEFAULT' });
  });

  it.each([25, 30])('accepts a %i%% reserve above the default target arrival SOC, taking it as the target', async (reserve) => {
    const { simulate, planner } = withRoute();

    const result = await plan({ ...lowSocFacts, safetyMarginPercent: reserve });

    expect(result.planningPolicy.minimumArrivalSocPercent).toEqual({ value: reserve, source: 'USER_SELECTED' });
    expect(result.planningPolicy.targetArrivalSocPercent).toEqual({ value: reserve, source: 'USER_SELECTED' });
    expect(simulate).toHaveBeenCalledWith(expect.objectContaining({ safetyMarginPercent: reserve }));
    expect(planner).toHaveBeenCalledWith(expect.objectContaining({ safetyMarginPercent: reserve }));
  });

  it('rejects an explicit target arrival SOC below the reserve with a 400', async () => {
    const route = vi.spyOn(ResilientRoutingProvider, 'getRouteWithElevations');
    await expect(plan({ ...lowSocFacts, safetyMarginPercent: 25, targetArrivalSocPercent: 20 })).rejects.toMatchObject({
      code: 'BAD_REQUEST',
      statusCode: 400,
    });
    expect(route).not.toHaveBeenCalled();
  });

  it('rejects active HVAC without a cabin temperature (no default) with a 400', async () => {
    const route = vi.spyOn(ResilientRoutingProvider, 'getRouteWithElevations');
    await expect(plan({ ...lowSocFacts, targetCabinTempC: undefined })).rejects.toMatchObject({
      code: 'BAD_REQUEST',
      statusCode: 400,
    });
    expect(route).not.toHaveBeenCalled();
  });

  it('plans without a cabin temperature when HVAC is off, recording none', async () => {
    withRoute();
    const result = await plan({ ...lowSocFacts, hvacActive: false, targetCabinTempC: undefined });
    expect(result.planningPolicy.hvacActive).toEqual({ value: false, source: 'USER_SELECTED' });
    expect(result.planningPolicy.targetCabinTempC).toBeNull();
  });

  it('takes the charging target from the configured defaults', async () => {
    const { planner } = withRoute();
    const service = new RouteService({ minimumArrivalSocPercent: 15, targetArrivalSocPercent: 20, chargingTargetSocPercent: 60 });

    const result = await plan(lowSocFacts, service);

    expect(result.planningPolicy.chargingTargetSocPercent).toEqual({ value: 60, source: 'SYSTEM_DEFAULT' });
    expect(planner).toHaveBeenCalledWith(expect.objectContaining({ chargingTargetSocPercent: 60 }));
  });
});

describe('resolveRoutePolicy regression tests (DEC-051)', () => {
  const defaults = ARCHITECTURE_POLICY_DEFAULTS;

  it('resolves user-selected policy when all parameters are supplied', () => {
    const input: RoutePolicyParams = {
      hvacActive: true,
      targetCabinTempC: 22,
      safetyMarginPercent: 25,
      targetArrivalSocPercent: 30,
    };
    const policy = resolveRoutePolicy(input, defaults);
    expect(policy.hvacActive).toEqual({ value: true, source: 'USER_SELECTED' });
    expect(policy.targetCabinTempC).toEqual({ value: 22, source: 'USER_SELECTED' });
    expect(policy.minimumArrivalSocPercent).toEqual({ value: 25, source: 'USER_SELECTED' });
    expect(policy.targetArrivalSocPercent).toEqual({ value: 30, source: 'USER_SELECTED' });
  });

  it('falls back omitted parameters to architecture policy defaults', () => {
    const input: RoutePolicyParams = { hvacActive: false };
    const policy = resolveRoutePolicy(input, defaults);
    expect(policy.hvacActive).toEqual({ value: false, source: 'USER_SELECTED' });
    expect(policy.targetCabinTempC).toBeNull();
    expect(policy.minimumArrivalSocPercent).toEqual({
      value: defaults.minimumArrivalSocPercent,
      source: 'SYSTEM_DEFAULT',
    });
    expect(policy.targetArrivalSocPercent).toEqual({
      value: defaults.targetArrivalSocPercent,
      source: 'SYSTEM_DEFAULT',
    });
  });

  it('promotes safetyMarginPercent to targetArrivalSocPercent when reserve exceeds default target and target was omitted', () => {
    const input: RoutePolicyParams = {
      hvacActive: false,
      safetyMarginPercent: 25, // default target is 20
    };
    const policy = resolveRoutePolicy(input, defaults);
    expect(policy.minimumArrivalSocPercent).toEqual({ value: 25, source: 'USER_SELECTED' });
    expect(policy.targetArrivalSocPercent).toEqual({ value: 25, source: 'USER_SELECTED' });
  });

  it('rejects active HVAC without cabin temperature with BadRequestError (400)', () => {
    const input: RoutePolicyParams = { hvacActive: true };
    try {
      resolveRoutePolicy(input, defaults);
      expect.fail('Expected resolveRoutePolicy to throw BadRequestError');
    } catch (err) {
      expect(err).toBeInstanceOf(BadRequestError);
      expect((err as BadRequestError).statusCode).toBe(400);
      expect((err as BadRequestError).code).toBe('BAD_REQUEST');
    }
  });

  it('accepts partial itinerary driving conditions without route geometry or battery capacity', () => {
    // This is the exact signature shape passed by ai-planning.service.ts
    const conditions = {
      hvacActive: true,
      targetCabinTempC: 23,
      safetyMarginPercent: 18,
    };
    const policy = resolveRoutePolicy(conditions, defaults);
    expect(policy.hvacActive).toEqual({ value: true, source: 'USER_SELECTED' });
    expect(policy.targetCabinTempC).toEqual({ value: 23, source: 'USER_SELECTED' });
    expect(policy.minimumArrivalSocPercent).toEqual({ value: 18, source: 'USER_SELECTED' });
  });
});
