import { describe, it, expect, vi, afterEach, beforeAll } from 'vitest';
import request from 'supertest';
import type { Express } from 'express';
import { createApp } from '../app.js';
import { stationRepository, type StationRow } from '../repositories/index.js';
import { SPATIAL_CANDIDATE_CAP, stationService } from '../services/station.service.js';
import { BadRequestError } from '../middleware/error.middleware.js';

// Hermetic: no Redis connection from importing the app. Vitest hoists vi.mock above the imports.
vi.mock('../db/redis.js', () => ({
  redis: { get: async () => null, set: async () => 'OK', del: async () => 0, exists: async () => 0, isConnected: false },
}));

// Charging Stations phase: GET /stations search semantics. A name search works without a location; a
// distance search needs a full location and runs in PostGIS (`findWithinRadius`); a request with neither
// is rejected. Stations here are deterministic fixtures, NOT real station data.

let app: Express;
beforeAll(() => {
  app = createApp();
});
afterEach(() => {
  vi.restoreAllMocks();
});

const ID = (n: number) => `${String(n).repeat(8)}-0000-4000-8000-00000000000${n}`;

function stationRow(id: string, overrides: Partial<Record<string, unknown>> = {}): StationRow {
  const created = new Date('2026-01-01T00:00:00.000Z');
  const updated = new Date('2026-10-30T00:00:00.000Z');
  return {
    id,
    adminUserId: null,
    provider: null,
    providerStationId: null,
    name: `Fixture ${id.slice(0, 4)}`,
    networkName: 'Fixture Net',
    address: 'test fixture',
    latitude: 18.5,
    longitude: 73.8,
    location: null,
    maxPowerKw: null,
    status: 'ACTIVE',
    bookingCapability: 'UNKNOWN',
    sourceType: 'USER_REPORTED',
    sourceName: 'QA-FIXTURE',
    fetchedAt: created,
    sourceUpdatedAt: null,
    lastVerifiedAt: null,
    expiresAt: null,
    reliabilityScore: null,
    createdAt: created,
    updatedAt: updated,
    connectors: [],
    availabilities: [],
    reviews: [],
    ...overrides,
  } as unknown as StationRow;
}

const get = (query: Record<string, string>) => request(app).get('/api/v1/stations').query(query);

describe('GET /stations: query validation', () => {
  it.each([
    ['neither a location nor a search', {}],
    ['a latitude without a longitude', { latitude: '18.5', search: 'Fixture' }],
    ['a longitude without a latitude', { longitude: '73.8' }],
    ['a radius without a location', { radiusKm: '10', search: 'Fixture' }],
    ['a one-character search', { search: 'a' }],
    ['a blank search', { search: '   ' }],
    ['an over-long search', { search: 'x'.repeat(101) }],
    ['a limit above the maximum', { search: 'Fixture', limit: '101' }],
    ['a zero limit', { search: 'Fixture', limit: '0' }],
    ['a radius above 500 km', { latitude: '18.5', longitude: '73.8', radiusKm: '501' }],
    ['a latitude above 90', { latitude: '90.1', longitude: '73.8' }],
    ['a latitude below -90', { latitude: '-90.1', longitude: '73.8' }],
    ['a longitude above 180', { latitude: '18.5', longitude: '180.1' }],
    ['a longitude below -180', { latitude: '18.5', longitude: '-180.1' }],
    ['non-numeric latitude', { latitude: 'NaN', longitude: '73.8' }],
  ])('rejects %s with 400 before any query', async (_name, query) => {
    const findMany = vi.spyOn(stationRepository, 'findMany');
    const radius = vi.spyOn(stationRepository, 'findWithinRadius');

    const res = await get(query as Record<string, string>);

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(findMany).not.toHaveBeenCalled();
    expect(radius).not.toHaveBeenCalled();
  });
});

describe('GET /stations: name search without a location', () => {
  it('filters and limits in the database, never runs a radius query, and returns no distance', async () => {
    const findMany = vi.spyOn(stationRepository, 'findMany').mockResolvedValue([stationRow(ID(1))]);
    const radius = vi.spyOn(stationRepository, 'findWithinRadius');

    const res = await get({ search: '  Fixture  ', limit: '5' });

    expect(res.status).toBe(200);
    expect(radius).not.toHaveBeenCalled();
    const [where, options] = findMany.mock.calls[0];
    expect(options).toEqual({ take: 5 });
    // The trimmed text is matched against name, network and address.
    expect(JSON.stringify(where)).toContain('"contains":"Fixture"');
    expect(res.body.data[0]).not.toHaveProperty('distanceMeters');
  });

  it('uses the default limit of 50', async () => {
    const findMany = vi.spyOn(stationRepository, 'findMany').mockResolvedValue([]);

    await get({ search: 'Fixture' });

    expect(findMany.mock.calls[0][1]).toEqual({ take: 50 });
  });

  it('sends connector, power, tariff and status filters to the database', async () => {
    const findMany = vi.spyOn(stationRepository, 'findMany').mockResolvedValue([]);

    await get({ search: 'Fixture', connectorTypes: 'CCS2', minPowerKw: '50', maxTariff: '20', status: 'ACTIVE' });

    const where = findMany.mock.calls[0][0] as Record<string, unknown>;
    expect(where.status).toBe('ACTIVE');
    // A 120 kW CHAdeMO connector cannot qualify a station's 7 kW CCS2 connector for this search.
    expect(where.connectors).toEqual({ some: { powerKw: { gte: 50 }, tariffPerKwh: { lte: 20 }, connectorType: { in: ['CCS2'] } } });
  });

  it('keeps a power-only search available to stations with a reported station maximum', async () => {
    const findMany = vi.spyOn(stationRepository, 'findMany').mockResolvedValue([]);
    await get({ search: 'Fixture', minPowerKw: '50' });
    expect(findMany.mock.calls[0][0]).toMatchObject({ maxPowerKw: { gte: 50 } });
  });
});

describe('GET /stations: location search (PostGIS)', () => {
  it('asks the database for stations within the radius and returns the nearest first with straight-line distance', async () => {
    const radius = vi.spyOn(stationRepository, 'findWithinRadius').mockResolvedValue([
      { id: ID(2), distanceMeters: 1200.4 },
      { id: ID(1), distanceMeters: 5000.6 },
      { id: ID(3), distanceMeters: 9000 },
    ]);
    const ids = vi.spyOn(stationRepository, 'findIdsWhere').mockResolvedValue([ID(1), ID(3), ID(2)]);
    // The database returns rows in its own order; the service orders them by distance.
    const byIds = vi
      .spyOn(stationRepository, 'findManyByIds')
      .mockResolvedValue([stationRow(ID(1)), stationRow(ID(2))]);
    const findMany = vi.spyOn(stationRepository, 'findMany');

    const res = await get({ latitude: '18.5', longitude: '73.8', radiusKm: '10', limit: '2' });

    expect(res.status).toBe(200);
    expect(radius).toHaveBeenCalledWith(18.5, 73.8, 10_000, SPATIAL_CANDIDATE_CAP);
    // Filters are a database condition scoped to the ids inside the radius.
    expect(JSON.stringify(ids.mock.calls[0][0])).toContain(ID(3));
    // Only the nearest `limit` stations are loaded.
    expect(byIds).toHaveBeenCalledWith([ID(2), ID(1)]);
    expect(findMany).not.toHaveBeenCalled();
    expect(res.body.data.map((s: { id: string }) => s.id)).toEqual([ID(2), ID(1)]);
    expect(res.body.data.map((s: { distanceMeters: number }) => s.distanceMeters)).toEqual([1200, 5001]);
  });

  it('uses a 25 km radius when none is sent', async () => {
    const radius = vi.spyOn(stationRepository, 'findWithinRadius').mockResolvedValue([]);

    const res = await get({ latitude: '18.5', longitude: '73.8' });

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual([]);
    expect(radius).toHaveBeenCalledWith(18.5, 73.8, 25_000, SPATIAL_CANDIDATE_CAP);
  });

  it('loads nothing more when no station is inside the radius', async () => {
    vi.spyOn(stationRepository, 'findWithinRadius').mockResolvedValue([]);
    const ids = vi.spyOn(stationRepository, 'findIdsWhere');
    const byIds = vi.spyOn(stationRepository, 'findManyByIds');

    await get({ latitude: '18.5', longitude: '73.8' });

    expect(ids).not.toHaveBeenCalled();
    expect(byIds).not.toHaveBeenCalled();
  });

  it('applies "available only" after the freshness rule, nearest first', async () => {
    vi.spyOn(stationRepository, 'findWithinRadius').mockResolvedValue([
      { id: ID(1), distanceMeters: 3000 },
      { id: ID(2), distanceMeters: 1000 },
    ]);
    const now = new Date();
    const obs = (id: string, state: string) => [
      {
        id: `obs-${id}`, stationId: id, connectorId: null, state, availableCount: 1, totalCount: 2,
        sourceType: 'OCPI', sourceName: 'fixture-cpo', sourceRecordId: null, fetchedAt: now, observedAt: now,
        expiresAt: null, confidence: null, rawPayloadHash: null,
      },
    ];
    const findMany = vi
      .spyOn(stationRepository, 'findMany')
      .mockResolvedValue([
        stationRow(ID(1), { availabilities: obs(ID(1), 'AVAILABLE') }),
        stationRow(ID(2), { availabilities: obs(ID(2), 'OCCUPIED') }),
      ]);

    const res = await get({ latitude: '18.5', longitude: '73.8', availableOnly: 'true' });

    expect(res.status).toBe(200);
    expect(JSON.stringify(findMany.mock.calls[0][0])).toContain('"state":"AVAILABLE"');
    expect(res.body.data.map((s: { id: string }) => s.id)).toEqual([ID(1)]);
  });
});

describe('GET /stations: record timestamps stay distinct', () => {
  it('reports lastVerifiedAt only from the verification column, never from updatedAt', async () => {
    const verified = new Date('2026-09-15T10:00:00.000Z');
    vi.spyOn(stationRepository, 'findMany').mockResolvedValue([
      stationRow(ID(1)),
      stationRow(ID(2), { lastVerifiedAt: verified }),
    ]);

    const res = await get({ search: 'Fixture' });

    const [unverified, verifiedStation] = res.body.data;
    expect(unverified.lastVerifiedAt).toBeNull();
    expect(unverified.updatedAt).toBe('2026-10-30T00:00:00.000Z');
    expect(unverified.createdAt).toBe('2026-01-01T00:00:00.000Z');
    expect(unverified.provenance.fetchedAt).toBe('2026-01-01T00:00:00.000Z');
    expect(verifiedStation.lastVerifiedAt).toBe(verified.toISOString());
    // The listed status is passed through as-is; it is not an availability.
    expect(unverified.status).toBe('ACTIVE');
    expect(unverified.availability.state).toBe('UNKNOWN');
  });
});

describe('GET /stations: edge-case reliability and deterministic ordering', () => {
  it.each([
    ['south-west coordinate boundary', '-90', '-180'],
    ['north-east coordinate boundary', '90', '180'],
  ])('accepts %s (%s, %s)', async (_label, latitude, longitude) => {
    const radius = vi.spyOn(stationRepository, 'findWithinRadius').mockResolvedValue([]);

    const res = await get({ latitude, longitude });

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual([]);
    expect(radius).toHaveBeenCalledWith(Number(latitude), Number(longitude), 25_000, SPATIAL_CANDIDATE_CAP);
  });

  it('orders sub-meter distances accurately, deduplicates duplicate hits, and ignores non-finite distances', async () => {
    vi.spyOn(stationRepository, 'findWithinRadius').mockResolvedValue([
      { id: ID(2), distanceMeters: 1200.4 },
      { id: ID(1), distanceMeters: 1200.1 },
      { id: ID(1), distanceMeters: 1500.9 }, // duplicate id with worse distance must not override closer hit
      { id: ID(3), distanceMeters: Number.NaN }, // invalid non-finite distance is ignored
      { id: ID(4), distanceMeters: 1200.1 }, // tie with ID(1) -> ID(1) precedes ID(4) lexicographically
    ]);
    vi.spyOn(stationRepository, 'findIdsWhere').mockResolvedValue([ID(2), ID(1), ID(4)]);
    const byIds = vi.spyOn(stationRepository, 'findManyByIds').mockResolvedValue([
      stationRow(ID(4)),
      stationRow(ID(2)),
      stationRow(ID(1)),
    ]);

    const res = await get({ latitude: '18.5', longitude: '73.8', limit: '3' });

    expect(res.status).toBe(200);
    expect(byIds).toHaveBeenCalledWith([ID(1), ID(4), ID(2)]);
    expect(res.body.data.map((s: { id: string }) => s.id)).toEqual([ID(1), ID(4), ID(2)]);
    expect(res.body.data.map((s: { distanceMeters: number }) => s.distanceMeters)).toEqual([1200, 1200, 1200]);
  });

  it('combines location radius with search text and attribute filters before loading rows', async () => {
    vi.spyOn(stationRepository, 'findWithinRadius').mockResolvedValue([{ id: ID(1), distanceMeters: 800 }]);
    const ids = vi.spyOn(stationRepository, 'findIdsWhere').mockResolvedValue([ID(1)]);
    vi.spyOn(stationRepository, 'findManyByIds').mockResolvedValue([stationRow(ID(1))]);

    const res = await get({
      latitude: '18.5',
      longitude: '73.8',
      search: 'Highway',
      connectorTypes: 'CCS2',
      minPowerKw: '50',
    });

    expect(res.status).toBe(200);
    const whereJson = JSON.stringify(ids.mock.calls[0][0]);
    expect(whereJson).toContain('"Highway"');
    expect(whereJson).toContain('"CCS2"');
    expect(whereJson).toContain('"gte":50');
    expect(whereJson).toContain(ID(1));
  });

  it('bounds name-only availableOnly queries with SPATIAL_CANDIDATE_CAP', async () => {
    const findMany = vi.spyOn(stationRepository, 'findMany').mockResolvedValue([]);

    const res = await get({ search: 'Fixture', availableOnly: 'true' });

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual([]);
    expect(findMany).toHaveBeenCalledWith(expect.any(Object), { take: SPATIAL_CANDIDATE_CAP });
  });

  it('excludes expired and zero-slot AVAILABLE observations during location availableOnly search', async () => {
    vi.spyOn(stationRepository, 'findWithinRadius').mockResolvedValue([
      { id: ID(1), distanceMeters: 500 },
      { id: ID(2), distanceMeters: 1000 },
      { id: ID(3), distanceMeters: 1500 },
    ]);
    const now = new Date();
    const expired = new Date(now.getTime() - 60_000);
    vi.spyOn(stationRepository, 'findMany').mockResolvedValue([
      stationRow(ID(1), {
        availabilities: [
          {
            id: 'obs-1', stationId: ID(1), connectorId: null, state: 'AVAILABLE', availableCount: 0, totalCount: 4,
            sourceType: 'OCPI', sourceName: 'fixture-cpo', sourceRecordId: null, fetchedAt: now, observedAt: now,
            expiresAt: null, confidence: null, rawPayloadHash: null,
          },
        ],
      }),
      stationRow(ID(2), {
        availabilities: [
          {
            id: 'obs-2', stationId: ID(2), connectorId: null, state: 'AVAILABLE', availableCount: 2, totalCount: 4,
            sourceType: 'OCPI', sourceName: 'fixture-cpo', sourceRecordId: null, fetchedAt: now, observedAt: now,
            expiresAt: expired, confidence: null, rawPayloadHash: null,
          },
        ],
      }),
      stationRow(ID(3), {
        availabilities: [
          {
            id: 'obs-3', stationId: ID(3), connectorId: null, state: 'AVAILABLE', availableCount: 1, totalCount: 4,
            sourceType: 'OCPI', sourceName: 'fixture-cpo', sourceRecordId: null, fetchedAt: now, observedAt: now,
            expiresAt: null, confidence: null, rawPayloadHash: null,
          },
        ],
      }),
    ]);

    const res = await get({ latitude: '18.5', longitude: '73.8', availableOnly: 'true' });

    expect(res.status).toBe(200);
    expect(res.body.data.map((s: { id: string }) => s.id)).toEqual([ID(3)]);
  });

  it('fails closed without falling back to findMany when PostGIS radius lookup throws', async () => {
    vi.spyOn(stationRepository, 'findWithinRadius').mockRejectedValue(new Error('postgis failure'));
    const findMany = vi.spyOn(stationRepository, 'findMany');
    const findManyByIds = vi.spyOn(stationRepository, 'findManyByIds');

    const res = await get({ latitude: '18.5', longitude: '73.8' });

    expect(res.status).toBe(500);
    expect(findMany).not.toHaveBeenCalled();
    expect(findManyByIds).not.toHaveBeenCalled();
  });

  it('rejects invalid slot query dates and booking start times with BadRequestError', async () => {
    vi.spyOn(stationRepository, 'findById').mockResolvedValue(stationRow(ID(1)));

    await expect(stationService.getStationSlotAvailability(ID(1), 'not-a-date')).rejects.toBeInstanceOf(BadRequestError);
    await expect(
      stationService.bookSlot('user-1', ID(1), { slotStartTime: 'not-a-date', durationMinutes: 30 }),
    ).rejects.toBeInstanceOf(BadRequestError);
  });
});
