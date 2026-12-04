import { Prisma, type PrismaClient } from '@prisma/client';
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
    try {
      return await this.db.vehicle.update({ where: { id, userId }, data });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') return null;
      throw error;
    }
  }

  async deleteOwned(id: string, userId: string): Promise<'DELETED' | 'NOT_FOUND' | 'IN_USE'> {
    return this.db.$transaction(async (tx) => {
      // Foreign-key writes cannot attach a new record between this check and the deletion.
      const owned = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM vehicles WHERE id = ${id}::uuid AND user_id = ${userId}::uuid FOR UPDATE
      `;
      if (owned.length === 0) return 'NOT_FOUND';

      const { count } = await tx.vehicle.deleteMany({ where: {
        id, userId, trips: { none: {} }, chargingSessions: { none: {} },
        batteryHealthLogs: { none: {} }, sosRequests: { none: {} },
      } });
      return count === 0 ? 'IN_USE' : 'DELETED';
    }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted });
  }
}

export const vehicleRepository = new VehicleRepository();
