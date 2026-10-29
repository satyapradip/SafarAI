import { Prisma, type PrismaClient } from '@prisma/client';
import { prisma as defaultPrisma } from '../db/prisma.js';
import type { SpatialHit } from './station.repository.js';

export class PlaceRepository {
  constructor(private readonly db: PrismaClient = defaultPrisma) {}

  findById(id: string) {
    return this.db.place.findUnique({ where: { id } });
  }

  upsertByProvider(data: Prisma.PlaceUncheckedCreateInput) {
    const { provider, providerPlaceId, ...rest } = data;
    return this.db.place.upsert({
      where: { provider_providerPlaceId: { provider, providerPlaceId } },
      create: data,
      update: rest,
    });
  }

  /** Places within `radiusMeters` of a point, nearest first (parameterised PostGIS, GiST-backed). */
  findWithinRadius(latitude: number, longitude: number, radiusMeters: number, limit = 100): Promise<SpatialHit[]> {
    return this.db.$queryRaw<SpatialHit[]>(Prisma.sql`
      SELECT id::text AS id,
             ST_Distance(location, ST_SetSRID(ST_MakePoint(${longitude}, ${latitude}), 4326)::geography)::float8 AS "distanceMeters"
      FROM places
      WHERE ST_DWithin(location, ST_SetSRID(ST_MakePoint(${longitude}, ${latitude}), 4326)::geography, ${radiusMeters})
      ORDER BY "distanceMeters" ASC
      LIMIT ${limit}
    `);
  }
}

export const placeRepository = new PlaceRepository();
