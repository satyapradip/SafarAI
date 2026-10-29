import type { PrismaClient, Prisma } from '@prisma/client';
import { prisma as defaultPrisma } from '../db/prisma.js';

export class RouteRepository {
  constructor(private readonly db: PrismaClient = defaultPrisma) {}

  /** Routes of a trip, only if the trip belongs to `userId`. */
  listForOwnedTrip(tripId: string, userId: string) {
    return this.db.route.findMany({
      where: { tripId, trip: { userId } },
      orderBy: { createdAt: 'desc' },
    });
  }

  create(data: Prisma.RouteUncheckedCreateInput) {
    return this.db.route.create({ data });
  }
}

export const routeRepository = new RouteRepository();
