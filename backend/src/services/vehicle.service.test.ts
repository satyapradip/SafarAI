import { describe, it, expect, vi, afterEach } from 'vitest';
import { vehicleService } from './vehicle.service.js';
import { prisma } from '../db/prisma.js';

const USER_ID = '00000000-0000-4000-8000-0000000000aa';
const VEHICLE_ID = '00000000-0000-4000-8000-000000000001';
const driver = { sub: USER_ID, role: 'TRAVELER' as const };

afterEach(() => {
  vi.restoreAllMocks();
});

describe('VehicleService never invents vehicles', () => {
  it('reports VEHICLES_UNAVAILABLE (503) when the database fails while listing', async () => {
    vi.spyOn(prisma.vehicle, 'findMany').mockRejectedValue(new Error('db down'));

    await expect(vehicleService.getVehiclesForUser(driver)).rejects.toMatchObject({
      code: 'VEHICLES_UNAVAILABLE',
      statusCode: 503,
    });
  });

  it('returns an honest empty list when the user has no vehicles', async () => {
    const findMany = vi.spyOn(prisma.vehicle, 'findMany').mockResolvedValue([]);

    expect(await vehicleService.getVehiclesForUser(driver)).toEqual([]);
    expect(findMany).toHaveBeenCalledWith({ where: { userId: USER_ID }, orderBy: { createdAt: 'desc' } });
  });

  it('returns an empty list for a guest without querying stored vehicles (R1)', async () => {
    const findMany = vi.spyOn(prisma.vehicle, 'findMany');

    expect(await vehicleService.getVehiclesForUser(undefined)).toEqual([]);
    expect(findMany).not.toHaveBeenCalled();
  });

  it('reports VEHICLES_UNAVAILABLE (503) when the database fails on lookup by id', async () => {
    vi.spyOn(prisma.vehicle, 'findFirst').mockRejectedValue(new Error('db down'));

    await expect(vehicleService.getAccessibleVehicle(VEHICLE_ID, driver, 'READ')).rejects.toMatchObject({
      code: 'VEHICLES_UNAVAILABLE',
      statusCode: 503,
    });
  });

  it('returns 404 for an unknown or unowned id instead of a built-in vehicle', async () => {
    const findFirst = vi.spyOn(prisma.vehicle, 'findFirst').mockResolvedValue(null);

    await expect(vehicleService.getAccessibleVehicle(VEHICLE_ID, driver, 'READ')).rejects.toMatchObject({
      code: 'NOT_FOUND',
      statusCode: 404,
    });
    // The lookup is scoped to the caller: the id alone never selects a row (R1).
    expect(findFirst).toHaveBeenCalledWith({ where: { AND: [{ id: VEHICLE_ID }, { userId: USER_ID }] } });
  });

  it('does not consult fleet membership for a write, even for a fleet manager', async () => {
    const findUser = vi.spyOn(prisma.user, 'findUnique');
    const findFirst = vi.spyOn(prisma.vehicle, 'findFirst').mockResolvedValue(null);

    await expect(
      vehicleService.getAccessibleVehicle(VEHICLE_ID, { sub: USER_ID, role: 'FLEET_MANAGER' }, 'WRITE')
    ).rejects.toMatchObject({ statusCode: 404 });
    expect(findUser).not.toHaveBeenCalled();
    expect(findFirst).toHaveBeenCalledWith({ where: { AND: [{ id: VEHICLE_ID }, { userId: USER_ID }] } });
  });
});
