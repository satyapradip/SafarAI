import { prisma } from '../db/prisma.js';
import { NotFoundError } from '../middleware/error.middleware.js';

export class VehicleService {
  /**
   * Lists vehicles accessible to a user.
   * If driver has vehicles, returns their garage.
   * If user is fleet manager, returns all vehicles in fleet.
   */
  public async getVehiclesForUser(userId: string, userRole: string, fleetId?: string | null) {
    if (userRole === 'FLEET_MANAGER' && fleetId) {
      return prisma.vehicle.findMany({
        where: { fleetId },
        orderBy: { createdAt: 'desc' },
      });
    }

    const userVehicles = await prisma.vehicle.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
    });

    // If user has no vehicles assigned yet, return standard seeded demo vehicles so planner is immediately functional
    if (userVehicles.length === 0) {
      return prisma.vehicle.findMany({
        take: 5,
        orderBy: { createdAt: 'asc' },
      });
    }

    return userVehicles;
  }

  /**
   * Retrieves specific vehicle details by ID
   */
  public async getVehicleById(vehicleId: string) {
    const vehicle = await prisma.vehicle.findUnique({
      where: { id: vehicleId },
    });

    if (!vehicle) {
      throw new NotFoundError(`Vehicle with ID ${vehicleId}`);
    }

    return vehicle;
  }
}

export const vehicleService = new VehicleService();
