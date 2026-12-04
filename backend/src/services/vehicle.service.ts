import type { Prisma } from '@prisma/client';
import { z } from 'zod';
import type { CreateVehicleRequest, TokenPayload, UpdateVehicleRequest } from '@safarai/types';
import { prisma } from '../db/prisma.js';
import { ConflictError, NotFoundError, ServiceUnavailableError } from '../middleware/error.middleware.js';
import { vehicleRepository } from '../repositories/vehicle.repository.js';

/** What the caller wants to do with a vehicle. Only the owner may write. */
export type VehicleAccess = 'READ' | 'WRITE';

/** The authenticated caller, as verified by the access token. */
export type VehicleActor = Pick<TokenPayload, 'sub' | 'role'>;

const vehicleIdSchema = z.string().uuid();

const vehiclesUnavailable = () =>
  new ServiceUnavailableError('VEHICLES_UNAVAILABLE', 'Vehicle data is temporarily unavailable');

/**
 * The fleet a caller manages, read from the database. The token's role and fleetId claims are never
 * trusted for fleet access: they can be stale (removed from the fleet) or were never verified.
 * null when the caller does not manage a fleet.
 */
export async function findManagedFleetId(actor: VehicleActor): Promise<string | null> {
  if (actor.role !== 'FLEET_MANAGER') return null;
  try {
    const user = await prisma.user.findUnique({
      where: { id: actor.sub },
      select: { role: true, fleetId: true },
    });
    return user?.role === 'FLEET_MANAGER' && user.fleetId ? user.fleetId : null;
  } catch {
    // A failed membership check never grants fleet access.
    throw vehiclesUnavailable();
  }
}

/**
 * The vehicles a caller may access (R1): the vehicles they own, plus, for READ only, the vehicles of the
 * fleet they manage.
 */
async function vehicleAccessFilter(actor: VehicleActor, access: VehicleAccess): Promise<Prisma.VehicleWhereInput> {
  const fleetId = access === 'READ' ? await findManagedFleetId(actor) : null;
  return fleetId ? { OR: [{ userId: actor.sub }, { fleetId }] } : { userId: actor.sub };
}

/**
 * The single authorization lookup for one vehicle: the row only if `actor` may access it, otherwise null.
 * A malformed id is null without a query. A database failure is VEHICLES_UNAVAILABLE (503), never
 * treated as "not found" or as access.
 */
export async function findAccessibleVehicle(vehicleId: string, actor: VehicleActor, access: VehicleAccess) {
  if (!vehicleIdSchema.safeParse(vehicleId).success) return null;
  const filter = await vehicleAccessFilter(actor, access);
  try {
    return await prisma.vehicle.findFirst({ where: { AND: [{ id: vehicleId }, filter] } });
  } catch {
    throw vehiclesUnavailable();
  }
}

export class VehicleService {
  async createVehicle(actor: VehicleActor, data: CreateVehicleRequest) {
    try {
      return await vehicleRepository.create({ ...data, userId: actor.sub });
    } catch {
      throw vehiclesUnavailable();
    }
  }

  async updateVehicle(actor: VehicleActor, id: string, data: UpdateVehicleRequest) {
    if (!vehicleIdSchema.safeParse(id).success) throw new NotFoundError('Vehicle');
    const vehicle = await vehicleRepository.updateOwned(id, actor.sub, data).catch(() => { throw vehiclesUnavailable(); });
    if (!vehicle) throw new NotFoundError('Vehicle');
    return vehicle;
  }

  async deleteVehicle(actor: VehicleActor, id: string): Promise<void> {
    if (!vehicleIdSchema.safeParse(id).success) throw new NotFoundError('Vehicle');
    const result = await vehicleRepository.deleteOwned(id, actor.sub).catch(() => { throw vehiclesUnavailable(); });
    if (result === 'NOT_FOUND') throw new NotFoundError('Vehicle');
    if (result === 'IN_USE') throw new ConflictError('This vehicle has associated activity and cannot be deleted.');
  }

  /**
   * Lists the vehicles the caller may see (R1): their own, plus their fleet's when the database confirms
   * they manage it. A guest gets an empty list. Other users' vehicles are never returned (the previous
   * fallback listed the first stored vehicles of any owner).
   */
  public async getVehiclesForUser(actor?: VehicleActor) {
    if (!actor) return [];
    const filter = await vehicleAccessFilter(actor, 'READ');
    try {
      return await prisma.vehicle.findMany({
        where: filter,
        orderBy: { createdAt: 'desc' },
      });
    } catch {
      // A database failure is reported as unavailable. No vehicle records are ever invented.
      throw vehiclesUnavailable();
    }
  }

  /**
   * A vehicle the caller may access. A vehicle that does not exist and one the caller may not access
   * both answer 404, so vehicle ids cannot be probed.
   */
  public async getAccessibleVehicle(vehicleId: string, actor: VehicleActor, access: VehicleAccess) {
    const vehicle = await findAccessibleVehicle(vehicleId, actor, access);
    if (!vehicle) {
      throw new NotFoundError('Vehicle');
    }
    return vehicle;
  }
}

export const vehicleService = new VehicleService();
