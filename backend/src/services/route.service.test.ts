import { describe, it, expect, vi, afterEach } from 'vitest';
import { routePlanRequestSchema } from '@safarai/types';
import { routeService } from './route.service.js';
import { prisma } from '../db/prisma.js';
import { ResilientRoutingProvider, type ResilientRouteOutput } from '../domain/routing/resilient-routing-provider.js';
import { CorridorFinder } from '../domain/routing/corridor-finder.js';
import { RangePredictor } from '../domain/prediction/range-predictor.js';
import { AppError } from '../middleware/error.middleware.js';
import { stationRepository } from '../repositories/index.js';
import { canonicalRoute } from '../providers/routing/__fixtures__/routing.js';

const base = {
  origin: { latitude: 19.07, longitude: 72.87 },
  destination: { latitude: 18.52, longitude: 73.85 },
  ambientTemperatureC: 28,
  hvacActive: true,
  payloadKg: 150,
};

const plan = (extra: Record<string, unknown> = {}) =>
  routeService.planRoute(routePlanRequestSchema.parse({ ...base, ...extra }));

afterEach(() => {
  vi.restoreAllMocks();
});

describe('RouteService never plans on assumed vehicle facts', () => {
  it('rejects a request with neither a vehicle nor explicit vehicle facts, naming what is missing', async () => {
    const route = vi.spyOn(ResilientRoutingProvider, 'getRouteWithElevations');

    await expect(plan()).rejects.toMatchObject({ code: 'BAD_REQUEST', statusCode: 400 });
    await expect(plan()).rejects.toThrow(/batteryCapacityKwh, baseConsumptionKwhKm, currentSocPercent/);
    expect(route).not.toHaveBeenCalled();
  });

  it('rejects partially specified vehicle facts', async () => {
    await expect(plan({ batteryCapacityKwh: 40 })).rejects.toThrow(/baseConsumptionKwhKm, currentSocPercent/);
  });

  it('does not swallow a failed vehicle lookup', async () => {
    vi.spyOn(prisma.vehicle, 'findUnique').mockRejectedValue(new Error('db down'));
    const route = vi.spyOn(ResilientRoutingProvider, 'getRouteWithElevations');

    await expect(plan({ vehicleId: '00000000-0000-4000-8000-000000000001' })).rejects.toMatchObject({
      code: 'VEHICLES_UNAVAILABLE',
      statusCode: 503,
    });
    expect(route).not.toHaveBeenCalled();
  });

  it('returns 404 for an unknown vehicle instead of continuing with request values', async () => {
    vi.spyOn(prisma.vehicle, 'findUnique').mockResolvedValue(null);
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

  it('rejects a stored vehicle whose facts are invalid instead of estimating with them', async () => {
    vi.spyOn(prisma.vehicle, 'findUnique').mockResolvedValue({
      usableCapacityKwh: 38,
      batteryCapacityKwh: 40.5,
      baseConsumptionKwhKm: 0,
      currentSocPercent: 80,
      preferredConnector: 'CCS2',
    } as never);
    vi.spyOn(ResilientRoutingProvider, 'getRouteWithElevations').mockResolvedValue(routeOutput([[10, 600]]));
    const stops = vi.spyOn(CorridorFinder, 'findChargingStops').mockResolvedValue({ outcome: 'NOT_REQUIRED' });

    await expect(plan({ vehicleId: '00000000-0000-4000-8000-000000000001' })).rejects.toMatchObject({
      code: 'BAD_REQUEST',
      statusCode: 400,
      details: { issues: [{ field: 'baseConsumptionKwhKm', message: 'must be greater than 0' }] },
    });
    expect(stops).not.toHaveBeenCalled();
  });

  it('marks elevation unavailable instead of inventing terrain', async () => {
    vi.spyOn(ResilientRoutingProvider, 'getRouteWithElevations').mockResolvedValue(routeOutput(null));
    vi.spyOn(CorridorFinder, 'findChargingStops').mockResolvedValue({ outcome: 'NOT_REQUIRED' });
    const result = await plan(vehicleFacts);
    expect(result.elevationProfile).toBeNull();
    expect(result.breakdown.elevationNetEnergyKwh).toBeNull();
    expect(result.breakdown.regenerativeRecoveryKwh).toBeNull();
    expect(result.waypoints.every((w) => w.elevationMeters === null)).toBe(true);
    // The terrain-blind estimate is above the reserve, but that is not a confirmed no-stop result.
    expect(result.energyAssessment).toEqual({ terrain: 'NOT_MODELLED', chargingRequirement: 'UNKNOWN' });
    expect(result.isChargingRequired).toBeNull();
  });
});

describe('RouteService charging integration', () => {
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

  // Low enough that the modelled 90 km climb breaches the 15% reserve: charging is REQUIRED.
  const lowSocFacts = { ...vehicleFacts, currentSocPercent: 30 };
  const stationQueries = () => ({
    corridor: vi.spyOn(stationRepository, 'findIdsAlongCorridor'),
    byIds: vi.spyOn(stationRepository, 'findManyByIds'),
    all: vi.spyOn(stationRepository, 'findMany'),
  });

  it('does not query stations or fail when compatibility is unknown, keeping the requirement visible', async () => {
    vi.spyOn(ResilientRoutingProvider, 'getRouteWithElevations').mockResolvedValue(routeOutput());
    const queries = stationQueries();
    queries.corridor.mockRejectedValue(new Error('db down'));
    queries.all.mockRejectedValue(new Error('db down'));
    const planner = vi.spyOn(CorridorFinder, 'findChargingStops');

    const result = await plan(lowSocFacts);

    expect(result.energyAssessment).toEqual({ terrain: 'MODELLED', chargingRequirement: 'REQUIRED' });
    expect(result.isChargingRequired).toBe(true);
    expect(result.chargingStops).toEqual([]);
    expect(planner).not.toHaveBeenCalled();
    expect(queries.corridor).not.toHaveBeenCalled();
    expect(queries.all).not.toHaveBeenCalled();
  });

  it('keeps an UNKNOWN energy assessment UNKNOWN: neither a charging requirement nor a station failure', async () => {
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
    expect(result.chargingStops).toEqual([]);
    expect(queries.corridor).not.toHaveBeenCalled();
  });

  it("does not treat a stored vehicle's preferred connector (DB default CCS2) as compatibility", async () => {
    vi.spyOn(prisma.vehicle, 'findUnique').mockResolvedValue({
      usableCapacityKwh: 38,
      batteryCapacityKwh: 40.5,
      baseConsumptionKwhKm: 0.15,
      currentSocPercent: 30,
      preferredConnector: 'CCS2',
    } as never);
    vi.spyOn(ResilientRoutingProvider, 'getRouteWithElevations').mockResolvedValue(routeOutput());
    const planner = vi.spyOn(CorridorFinder, 'findChargingStops');
    const queries = stationQueries();

    const result = await plan({ vehicleId: '00000000-0000-4000-8000-000000000001' });

    expect(result.isChargingRequired).toBe(true);
    expect(result.chargingStops).toEqual([]);
    expect(planner).not.toHaveBeenCalled();
    expect(queries.corridor).not.toHaveBeenCalled();
  });

  // Known compatibility does not exist yet (Step 3.3), and RouteService always passes UNKNOWN. These
  // tests force the gate open; the planner then still receives UNKNOWN compatibility. Layers:
  // - a failed station query is UNAVAILABLE before compatibility matters, so the 503 is real here;
  // - a successful query with UNKNOWN compatibility yields candidates only (tested here);
  // - a successful EMPTY query with KNOWN compatibility is NO_COMPATIBLE_REACHABLE_STATION, proven in
  //   corridor-finder.test.ts ("distinguishes a successful empty station query from a failed one");
  //   here only the service's mapping of that result is tested, through the planner seam.
  describe('once stops can be recommended', () => {
    it('propagates a failed station query as 503 CHARGER_DATA_UNAVAILABLE', async () => {
      vi.spyOn(CorridorFinder, 'canRecommendStops').mockReturnValue(true);
      vi.spyOn(ResilientRoutingProvider, 'getRouteWithElevations').mockResolvedValue(routeOutput());
      const queries = stationQueries();
      queries.corridor.mockRejectedValue(new Error('db down'));

      await expect(plan(lowSocFacts)).rejects.toMatchObject({ code: 'CHARGER_DATA_UNAVAILABLE', statusCode: 503 });
      expect(queries.corridor).toHaveBeenCalledTimes(1);
      expect(queries.all).not.toHaveBeenCalled();
    });

    it('with UNKNOWN compatibility, a successful station query yields candidates only, never stops', async () => {
      vi.spyOn(CorridorFinder, 'canRecommendStops').mockReturnValue(true);
      vi.spyOn(ResilientRoutingProvider, 'getRouteWithElevations').mockResolvedValue(routeOutput());
      const planner = vi.spyOn(CorridorFinder, 'findChargingStops');
      const queries = stationQueries();
      queries.corridor.mockResolvedValue([]);
      queries.byIds.mockResolvedValue([]);

      const result = await plan(lowSocFacts);

      expect(planner).toHaveBeenCalledWith(
        expect.objectContaining({ vehicleCompatibility: { status: 'UNKNOWN', reason: 'NO_CONNECTOR_DATA' } })
      );
      expect(await planner.mock.results[0].value).toMatchObject({
        outcome: 'COMPATIBILITY_UNKNOWN',
        candidates: [],
      });
      expect(result.chargingStops).toEqual([]);
      expect(result.isChargingRequired).toBe(true);
      expect(queries.corridor).toHaveBeenCalledTimes(1);
    });

    it('maps a known-compatibility empty result to no stops with the requirement kept, not to a failure', async () => {
      vi.spyOn(CorridorFinder, 'canRecommendStops').mockReturnValue(true);
      vi.spyOn(ResilientRoutingProvider, 'getRouteWithElevations').mockResolvedValue(routeOutput());
      // What CorridorFinder returns for a successful, empty station query with KNOWN compatibility.
      vi.spyOn(CorridorFinder, 'findChargingStops').mockResolvedValue({
        outcome: 'NO_COMPATIBLE_REACHABLE_STATION',
        rejected: {
          incompatibleConnector: 0,
          unreachableWithReserve: 0,
          missingPowerData: 0,
          missingTariffData: 0,
          missingConnectorData: 0,
        },
      });

      const result = await plan(lowSocFacts);

      expect(result.chargingStops).toEqual([]);
      // The empty list never stands for "no charging needed": the deterministic requirement stays.
      expect(result.isChargingRequired).toBe(true);
      expect(result.energyAssessment).toEqual({ terrain: 'MODELLED', chargingRequirement: 'REQUIRED' });
    });

    it('does not query stations when the energy profile never breaches the reserve', async () => {
      vi.spyOn(CorridorFinder, 'canRecommendStops').mockReturnValue(true);
      vi.spyOn(ResilientRoutingProvider, 'getRouteWithElevations').mockResolvedValue(routeOutput());
      const queries = stationQueries();
      queries.corridor.mockRejectedValue(new Error('db down'));

      const result = await plan(vehicleFacts);

      expect(result.isChargingRequired).toBe(false);
      expect(result.chargingStops).toEqual([]);
      expect(queries.corridor).not.toHaveBeenCalled();
    });
  });
});
