import { describe, it, expect, vi, afterEach } from 'vitest';
import { routePlanRequestSchema } from '@safarai/types';
import { routeService } from './route.service.js';
import { prisma } from '../db/prisma.js';
import { ResilientRoutingProvider } from '../domain/routing/resilient-routing-provider.js';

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
      .mockRejectedValue(Object.assign(new Error('stop'), { code: 'ROUTE_UNAVAILABLE' }));

    await expect(
      plan({ batteryCapacityKwh: 40, baseConsumptionKwhKm: 0.15, currentSocPercent: 80 }),
    ).rejects.toMatchObject({ code: 'ROUTE_UNAVAILABLE' });
    expect(route).toHaveBeenCalledTimes(1);
  });
});
