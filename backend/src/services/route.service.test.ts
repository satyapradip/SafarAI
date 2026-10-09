import { describe, it, expect, vi, afterEach } from 'vitest';
import { routePlanRequestSchema } from '@safarai/types';
import { routeService } from './route.service.js';
import { prisma } from '../db/prisma.js';
import { ResilientRoutingProvider, type ResilientRouteOutput } from '../domain/routing/resilient-routing-provider.js';
import { CorridorFinder } from '../domain/routing/corridor-finder.js';
import { AppError } from '../middleware/error.middleware.js';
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
    vi.spyOn(CorridorFinder, 'findChargingStops').mockResolvedValue([]);
    const result = await plan(vehicleFacts);
    expect(result.totalDistanceKm).toBe(150.12);
    expect(result.totalDurationMinutes).toBe(151);
    expect(result.elevationProfile).toMatchObject({ totalElevationGainMeters: 590, maxElevationMeters: 600 });
    expect(result.breakdown.elevationNetEnergyKwh).not.toBeNull();
    expect(result.energyAssessment).toEqual({ terrain: 'MODELLED', chargingRequirement: 'NOT_REQUIRED' });
    expect(result.isChargingRequired).toBe(false);
  });

  it('marks elevation unavailable instead of inventing terrain', async () => {
    vi.spyOn(ResilientRoutingProvider, 'getRouteWithElevations').mockResolvedValue(routeOutput(null));
    vi.spyOn(CorridorFinder, 'findChargingStops').mockResolvedValue([]);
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
