import { afterAll, beforeAll, describe, it, expect } from 'vitest';
import type { PrismaClient } from '@prisma/client';
import { assertIntegrationTarget } from '../db/target-guard.js';
import type { StationRepository, NewStationInput } from './station.repository.js';

/**
 * Requires a PostgreSQL + PostGIS database with migration 0001 applied.
 * Gated on an explicit opt-in so it can never run against an unintended (e.g. shared/cloud) database:
 *   SAFARAI_INTEGRATION_DB=1 DATABASE_URL=<disposable db> DIRECT_URL=<disposable db> pnpm --filter @safarai/backend test
 * A remote disposable Neon branch additionally requires SAFARAI_INTEGRATION_ENDPOINT=<its ep- id> (and must
 * never equal SAFARAI_PHASE1_ENDPOINT). When the opt-in is absent the suite is SKIPPED and reported as BLOCKED.
 *
 * `station.repository.ts` imports `db/prisma.js` -> `config/index.js` (`dotenv.config()`), so repository and
 * Prisma modules are loaded dynamically ONLY AFTER `assertIntegrationTarget(process.env)` passes.
 *
 * Every fixture is tagged sourceName = TEST_SOURCE; afterAll removes all such rows (connectors and
 * availabilities cascade), even if a test fails or times out.
 */
const optedIn = process.env.SAFARAI_INTEGRATION_DB === '1';
if (!optedIn) {
  console.warn(
    '[BLOCKED] station.repository.integration: set SAFARAI_INTEGRATION_DB=1 with a disposable PostGIS database. Skipped, not passed.',
  );
}

const TEST_SOURCE = 'integration-test';
/** Each repository call is one or more round trips to a remote (Neon) database. */
const REMOTE_TIMEOUT_MS = 60_000;

function fixture(overrides: Partial<NewStationInput> = {}): NewStationInput {
  return {
    name: 'IT fixture',
    networkName: 'IT',
    address: 'IT',
    latitude: 12.9716,
    longitude: 77.5946,
    sourceType: 'USER_REPORTED',
    sourceName: TEST_SOURCE,
    connectors: [{ connectorType: 'CCS2' }],
    ...overrides,
  };
}

describe.skipIf(!optedIn)('StationRepository against PostGIS', () => {
  // Cleanup is only allowed after the target guard has passed, so afterAll can never delete from an unguarded DB.
  let guarded = false;
  // Test-owned client: StationRepository.create() opens an interactive transaction (Prisma default 5 s),
  // which expires over a remote Neon round trip. The repository accepts an injected client for this reason.
  let prisma: PrismaClient;
  let PrismaSql: (typeof import('@prisma/client'))['Prisma'];
  let stationRepository: StationRepository;

  // Fail closed BEFORE dynamic import of station.repository / @prisma/client / config (dotenv.config).
  beforeAll(async () => {
    assertIntegrationTarget(process.env);
    const [{ Prisma, PrismaClient: ClientCtor }, { StationRepository: RepoCtor }] = await Promise.all([
      import('@prisma/client'),
      import('./station.repository.js'),
    ]);
    PrismaSql = Prisma;
    prisma = new ClientCtor({ transactionOptions: { maxWait: REMOTE_TIMEOUT_MS, timeout: REMOTE_TIMEOUT_MS } });
    stationRepository = new RepoCtor(prisma);
    guarded = true;
  });

  afterAll(async () => {
    if (!guarded) return;
    await prisma.chargingStation.deleteMany({ where: { sourceName: TEST_SOURCE } });
    // Defensive: connectors/availabilities cascade, but never leave tagged rows behind.
    await prisma.stationConnector.deleteMany({ where: { sourceName: TEST_SOURCE } });
    await prisma.stationAvailability.deleteMany({ where: { sourceName: TEST_SOURCE } });
    await prisma.$disconnect();
  }, REMOTE_TIMEOUT_MS);

  it(
    'derives geography(Point,4326) from lat/lng via trigger and finds it by radius',
    async () => {
      const created = await stationRepository.create(fixture());
      const [{ ok }] = await prisma.$queryRaw<{ ok: boolean }[]>(
        PrismaSql.sql`SELECT location IS NOT NULL AS ok FROM charging_stations WHERE id = ${created.id}::uuid`,
      );
      expect(ok).toBe(true);

      const near = await stationRepository.findWithinRadius(12.9717, 77.5947, 500);
      expect(near.map((h) => h.id)).toContain(created.id);
      const far = await stationRepository.findWithinRadius(28.61, 77.2, 500);
      expect(far.map((h) => h.id)).not.toContain(created.id);
    },
    REMOTE_TIMEOUT_MS,
  );

  it(
    'has GiST indexes on the spatial columns',
    async () => {
      const rows = await prisma.$queryRaw<{ tablename: string }[]>(
        PrismaSql.sql`SELECT tablename FROM pg_indexes WHERE indexdef ILIKE '%USING gist%' AND tablename IN ('charging_stations','places','routes')`,
      );
      expect(rows.map((r) => r.tablename).sort()).toEqual(['charging_stations', 'places', 'routes']);
    },
    REMOTE_TIMEOUT_MS,
  );

  it.each([
    ['latitude above 90', { latitude: 91 }],
    ['latitude below -90', { latitude: -91 }],
    ['longitude above 180', { longitude: 181 }],
    ['longitude below -180', { longitude: -181 }],
  ])(
    'rejects out-of-range coordinates: %s',
    async (label, coords) => {
      const name = `IT reject ${label}`;
      await expect(stationRepository.create(fixture({ ...coords, name }))).rejects.toThrow(/charging_stations_lat_lng_range|check constraint/i);
      const rows = await prisma.chargingStation.count({ where: { sourceName: TEST_SOURCE, name } });
      expect(rows).toBe(0);
    },
    REMOTE_TIMEOUT_MS,
  );

  it.each([
    ['zero', 0],
    ['negative', -22],
  ])(
    'rejects %s connector power_kw and rolls the station back',
    async (label, powerKw) => {
      const name = `IT reject power ${label}`;
      await expect(
        stationRepository.create(fixture({ name, connectors: [{ connectorType: 'CCS2', powerKw }] })),
      ).rejects.toThrow(/station_connectors_values_positive|check constraint/i);
      // create() is one transaction: the rejected connector must not leave an orphan station.
      const rows = await prisma.chargingStation.count({ where: { sourceName: TEST_SOURCE, name } });
      expect(rows).toBe(0);
    },
    REMOTE_TIMEOUT_MS,
  );

  it(
    'rejects available_count greater than total_count but accepts a valid observation',
    async () => {
      const station = await stationRepository.create(fixture());
      const base = {
        stationId: station.id,
        state: 'AVAILABLE' as const,
        sourceType: 'USER_REPORTED' as const,
        sourceName: TEST_SOURCE,
        observedAt: new Date(),
      };
      await expect(
        stationRepository.appendAvailability({ ...base, availableCount: 5, totalCount: 3 }),
      ).rejects.toThrow(/station_availabilities_counts_valid|check constraint/i);
      expect(await prisma.stationAvailability.count({ where: { stationId: station.id } })).toBe(0);

      // Control: a consistent observation is accepted, so the rejection above is the constraint and not the fixture.
      await stationRepository.appendAvailability({ ...base, availableCount: 2, totalCount: 3 });
      expect(await prisma.stationAvailability.count({ where: { stationId: station.id } })).toBe(1);
    },
    REMOTE_TIMEOUT_MS,
  );
});
