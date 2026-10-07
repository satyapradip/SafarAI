import type { PrismaClient, Prisma } from '@prisma/client';
import { prisma as defaultPrisma } from '../db/prisma.js';

/** Every read/write is scoped by `userId` so ownership is enforced at the persistence boundary. */
export class TripRepository {
  constructor(private readonly db: PrismaClient = defaultPrisma) {}

  listForUser(userId: string, opts: { skip?: number; take?: number } = {}) {
    return this.db.trip.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      skip: opts.skip,
      take: opts.take,
    });
  }

  findOwned(id: string, userId: string) {
    return this.db.trip.findFirst({ where: { id, userId } });
  }

  create(data: Prisma.TripUncheckedCreateInput) {
    return this.db.trip.create({ data });
  }
}

export const tripRepository = new TripRepository();
