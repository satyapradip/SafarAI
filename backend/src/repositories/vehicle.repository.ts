import type { PrismaClient, Prisma } from '@prisma/client';
import { prisma as defaultPrisma } from '../db/prisma.js';

/** Every read/write is scoped by `userId` so ownership is enforced at the persistence boundary. */
export class VehicleRepository {
  constructor(private readonly db: PrismaClient = defaultPrisma) {}

  listForUser(userId: string) {
    return this.db.vehicle.findMany({ where: { userId }, orderBy: { createdAt: 'desc' } });
  }

  findOwned(id: string, userId: string) {
    return this.db.vehicle.findFirst({ where: { id, userId } });
  }

  create(data: Prisma.VehicleUncheckedCreateInput) {
    return this.db.vehicle.create({ data });
  }

  async updateOwned(id: string, userId: string, data: Prisma.VehicleUpdateInput) {
    const { count } = await this.db.vehicle.updateMany({ where: { id, userId }, data });
    return count === 0 ? null : this.findOwned(id, userId);
  }

  async deleteOwned(id: string, userId: string): Promise<boolean> {
    const { count } = await this.db.vehicle.deleteMany({ where: { id, userId } });
    return count > 0;
  }
}

export const vehicleRepository = new VehicleRepository();
