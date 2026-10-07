import { describe, it, expect } from 'vitest';
import { Prisma } from '@prisma/client';
import { prisma } from '../db/prisma.js';
import { stationRepository } from './station.repository.js';

/**
 * Requires a PostgreSQL + PostGIS database with migration 0001 applied.
 * Gated on an explicit opt-in so it can never run against an unintended (e.g. shared/cloud) database:
 *   SAFARAI_INTEGRATION_DB=1 DATABASE_URL=<disposable test db> pnpm --filter @safarai/backend test
 * When the opt-in is absent the suite is SKIPPED and reported as BLOCKED - it is not a pass.
 */
const optedIn = process.env.SAFARAI_INTEGRATION_DB === '1';
if (!optedIn) {
  console.warn(
    '[BLOCKED] station.repository.integration: set SAFARAI_INTEGRATION_DB=1 with a disposable PostGIS database. Skipped, not passed.',
  );
}

describe.skipIf(!optedIn)('StationRepository against PostGIS', () => {
  it('derives geography(Point,4326) from lat/lng via trigger and finds it by radius', async () => {
    const created = await stationRepository.create({
      name: 'IT fixture',
      networkName: 'IT',
      address: 'IT',
      latitude: 12.9716,
      longitude: 77.5946,
      sourceType: 'USER_REPORTED',
      sourceName: 'integration-test',
      connectors: [{ connectorType: 'CCS2' }],
    });
    try {
      const [{ ok }] = await prisma.$queryRaw<{ ok: boolean }[]>(
        Prisma.sql`SELECT location IS NOT NULL AS ok FROM charging_stations WHERE id = ${created.id}::uuid`,
      );
      expect(ok).toBe(true);

      const near = await stationRepository.findWithinRadius(12.9717, 77.5947, 500);
      expect(near.map((h) => h.id)).toContain(created.id);
      const far = await stationRepository.findWithinRadius(28.61, 77.2, 500);
      expect(far.map((h) => h.id)).not.toContain(created.id);
    } finally {
      await prisma.chargingStation.delete({ where: { id: created.id } });
    }
  });

  it('has GiST indexes on the spatial columns', async () => {
    const rows = await prisma.$queryRaw<{ tablename: string }[]>(
      Prisma.sql`SELECT tablename FROM pg_indexes WHERE indexdef ILIKE '%USING gist%' AND tablename IN ('charging_stations','places','routes')`,
    );
    expect(rows.map((r) => r.tablename).sort()).toEqual(['charging_stations', 'places', 'routes']);
  });
});
