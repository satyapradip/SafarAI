import { describe, it, expect, vi } from 'vitest';
import type { PrismaClient } from '@prisma/client';
import { StationRepository } from './station.repository.js';

// Unit tests: Prisma is stubbed at the boundary. They verify query shape and parameterisation only.
// Real PostGIS behaviour is covered by station.repository.integration.test.ts (needs a database).
type SqlLike = { values: unknown[]; sql?: string; strings?: string[] };
const sqlText = (q: SqlLike) => q.sql ?? q.strings?.join('?') ?? '';

describe('StationRepository (stubbed Prisma)', () => {
  it('passes spatial inputs as bound parameters, never interpolated into SQL text', async () => {
    const queryRaw = vi.fn().mockResolvedValue([]);
    const repo = new StationRepository({ $queryRaw: queryRaw } as unknown as PrismaClient);

    await repo.findWithinRadius(12.97, 77.59, 5000, 10);

    const q = queryRaw.mock.calls[0][0] as SqlLike;
    expect(q.values).toEqual([77.59, 12.97, 77.59, 12.97, 5000, 10]);
    expect(sqlText(q)).toContain('ST_DWithin');
    expect(sqlText(q)).not.toContain('12.97');
  });

  it('corridor query binds the GeoJSON and buffer as parameters and limits to ACTIVE stations', async () => {
    const queryRaw = vi.fn().mockResolvedValue([{ id: 'a' }]);
    const repo = new StationRepository({ $queryRaw: queryRaw } as unknown as PrismaClient);
    const geo = JSON.stringify({ type: 'LineString', coordinates: [[77, 12], [78, 13]] });

    const hits = await repo.findIdsAlongCorridor(geo, 25000);

    const q = queryRaw.mock.calls[0][0] as SqlLike;
    expect(q.values).toEqual([geo, 25000]);
    expect(sqlText(q)).toContain("status = 'ACTIVE'");
    expect(hits).toEqual([{ id: 'a' }]);
  });

  it('records an operator-reported slot count as an UNKNOWN-state observation, not live availability', async () => {
    const stationCreate = vi.fn().mockResolvedValue({ id: 's1' });
    const availCreate = vi.fn().mockResolvedValue({});
    const tx = {
      chargingStation: { create: stationCreate, findUniqueOrThrow: vi.fn().mockResolvedValue({ id: 's1' }) },
      stationAvailability: { create: availCreate },
    };
    const db = { $transaction: (fn: (t: typeof tx) => unknown) => fn(tx) } as unknown as PrismaClient;

    await new StationRepository(db).create({
      name: 'n',
      networkName: 'x',
      address: 'a',
      latitude: 1,
      longitude: 2,
      sourceType: 'USER_REPORTED',
      sourceName: 'test',
      connectors: [{ connectorType: 'CCS2' }],
      reportedTotalSlots: 6,
    });

    expect(availCreate.mock.calls[0][0].data).toMatchObject({ state: 'UNKNOWN', totalCount: 6 });
    expect(availCreate.mock.calls[0][0].data.availableCount).toBeUndefined();
    const conn = stationCreate.mock.calls[0][0].data.connectors.create[0];
    expect(conn).toMatchObject({ connectorType: 'CCS2', powerKw: null, tariffPerKwh: null });
  });
});
