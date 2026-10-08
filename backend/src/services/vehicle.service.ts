import { prisma } from '../db/prisma.js';
import { NotFoundError, ServiceUnavailableError } from '../middleware/error.middleware.js';

export class VehicleService {
  /**
   * Lists vehicles accessible to a user or public visitor.
   * If driver has vehicles, returns their garage.
   * If user is fleet manager, returns all vehicles in fleet.
   * If unauthenticated, returns standard available EV models.
   */
  public async getVehiclesForUser(userId?: string, userRole?: string, fleetId?: string | null) {
    try {
      if (userRole === 'FLEET_MANAGER' && fleetId) {
        return await prisma.vehicle.findMany({
          where: { fleetId },
          orderBy: { createdAt: 'desc' },
        });
      }

      if (userId) {
        const userVehicles = await prisma.vehicle.findMany({
          where: { userId },
          orderBy: { createdAt: 'desc' },
        });

        if (userVehicles.length > 0) {
          return userVehicles;
        }
      }

      // If user has no vehicles assigned yet or is guest, return standard seeded vehicles
      const dbVehicles = await prisma.vehicle.findMany({
        take: 10,
        orderBy: { createdAt: 'asc' },
      });

      if (dbVehicles.length > 0) {
        return dbVehicles;
      }
    } catch {
      // A database failure is reported as unavailable. No vehicle records are ever invented.
      throw new ServiceUnavailableError('VEHICLES_UNAVAILABLE', 'Vehicle data is temporarily unavailable');
    }

    // No stored vehicles: an honest empty list.
    return [];
  }

  /**
   * Retrieves specific vehicle details by ID
   */
  public async getVehicleById(vehicleId: string) {
    try {
      const vehicle = await prisma.vehicle.findUnique({
        where: { id: vehicleId },
      });

      if (vehicle) {
        return vehicle;
      }
    } catch {
      throw new ServiceUnavailableError('VEHICLES_UNAVAILABLE', 'Vehicle data is temporarily unavailable');
    }

    throw new NotFoundError(`Vehicle with ID ${vehicleId}`);
  }
}

export const vehicleService = new VehicleService();
