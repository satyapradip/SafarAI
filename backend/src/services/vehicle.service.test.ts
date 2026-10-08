import { describe, it, expect, vi, afterEach } from 'vitest';
import { vehicleService } from './vehicle.service.js';
import { prisma } from '../db/prisma.js';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('VehicleService never invents vehicles', () => {
  it('reports VEHICLES_UNAVAILABLE (503) when the database fails while listing', async () => {
    vi.spyOn(prisma.vehicle, 'findMany').mockRejectedValue(new Error('db down'));

    await expect(vehicleService.getVehiclesForUser('user-1')).rejects.toMatchObject({
      code: 'VEHICLES_UNAVAILABLE',
      statusCode: 503,
    });
  });

  it('returns an honest empty list when no vehicles are stored', async () => {
    vi.spyOn(prisma.vehicle, 'findMany').mockResolvedValue([]);

    expect(await vehicleService.getVehiclesForUser('user-1')).toEqual([]);
  });

  it('reports VEHICLES_UNAVAILABLE (503) when the database fails on lookup by id', async () => {
    vi.spyOn(prisma.vehicle, 'findUnique').mockRejectedValue(new Error('db down'));

    await expect(vehicleService.getVehicleById('veh-nexon-ev-default')).rejects.toMatchObject({
      code: 'VEHICLES_UNAVAILABLE',
      statusCode: 503,
    });
  });

  it('returns 404 for an unknown id instead of a built-in vehicle', async () => {
    vi.spyOn(prisma.vehicle, 'findUnique').mockResolvedValue(null);

    await expect(vehicleService.getVehicleById('veh-nexon-ev-default')).rejects.toMatchObject({
      code: 'NOT_FOUND',
      statusCode: 404,
    });
  });
});
