import { describe, it, expect, vi, afterEach, beforeAll, beforeEach } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import type { Express } from 'express';
import { createApp } from '../app.js';
import { config } from '../config/index.js';
import { prisma } from '../db/prisma.js';
import { stationRepository, type StationRow } from '../repositories/index.js';
import { stationService } from '../services/station.service.js';
import { weatherService } from '../services/weather.service.js';
import { INTERNAL_ERROR_MESSAGE } from '../middleware/error.middleware.js';

// Hermetic: no Redis connection from importing the app. Vitest hoists vi.mock above the imports.
vi.mock('../db/redis.js', () => ({
  redis: { get: async () => null, set: async () => 'OK', del: async () => 0, exists: async () => 0, isConnected: false },
}));

// R1-E: request validation, error sanitization, station error paths and data integrity, through the routes.

const USER_A = 'aaaaaaaa-0000-4000-8000-00000000000a';
const USER_B = 'bbbbbbbb-0000-4000-8000-00000000000b';
const STATION = '5a5a5a5a-0000-4000-8000-000000000005';
const VEH_A = 'a0a0a0a0-0000-4000-8000-0000000000a1';
const VEH_B = 'b0b0b0b0-0000-4000-8000-0000000000b1';
const TRIP_A = 'a1a1a1a1-0000-4000-8000-0000000000a1';
const BOOKING = 'c0c0c0c0-0000-4000-8000-0000000000c1';
const asA = `Bearer ${jwt.sign({ sub: USER_A, role: 'TRAVELER' }, config.JWT_SECRET, { expiresIn: '5m' })}`;

/** An internal failure text of the kind that must never reach a client. */
const INTERNAL_TEXT =
  'PrismaClientKnownRequestError: Invalid `prisma.chargingStation.findUnique()` invocation in E:\\SafarAI\\backend\\src\\x.ts:12 — SELECT * FROM charging_stations; postgresql://admin:s3cret@db.internal:5432/safarai';
const LEAK_PATTERN = /prisma|postgresql|SELECT|s3cret|\.ts:\d+|E:\\\\|invocation|stack/i;

let app: Express;
beforeAll(() => {
  app = createApp();
});
afterEach(() => {
  vi.restoreAllMocks();
});

// ---- Error sanitization --------------------------------------------------------------------------------

describe('R1-E: errors never leak internals', () => {
  it('an unhandled internal error returns only the generic message, in any environment', async () => {
    expect(config.NODE_ENV).not.toBe('production'); // the old handler leaked err.message outside production
    vi.spyOn(stationService, 'getStationById').mockRejectedValue(new Error(INTERNAL_TEXT));

    const res = await request(app).get(`/api/v1/stations/${STATION}`);

    expect(res.status).toBe(500);
    expect(res.body.error).toMatchObject({ code: 'INTERNAL_SERVER_ERROR', message: INTERNAL_ERROR_MESSAGE });
    expect(JSON.stringify(res.body)).not.toMatch(LEAK_PATTERN);
  });

  it('a database failure on station detail is a generic 500, not "not found" and not a station', async () => {
    vi.spyOn(stationRepository, 'findById').mockRejectedValue(new Error(INTERNAL_TEXT));

    const res = await request(app).get(`/api/v1/stations/${STATION}`);

    expect(res.status).toBe(500);
    expect(res.body.success).toBe(false);
    expect(res.body.data).toBeUndefined();
    expect(JSON.stringify(res.body)).not.toMatch(LEAK_PATTERN);
  });

  it('malformed JSON is a 400 validation error without parser internals or the raw body', async () => {
    const res = await request(app)
      .post('/api/v1/routes/calculate')
      .set('Content-Type', 'application/json')
      .send('{"origin": {"latitude": 1, SECRET_TOKEN');

    expect(res.status).toBe(400);
    expect(res.body.error).toMatchObject({ code: 'VALIDATION_ERROR', message: 'Request body is not valid JSON' });
    expect(JSON.stringify(res.body)).not.toMatch(/SECRET_TOKEN|Unexpected token|position|SyntaxError/);
  });

  it('an oversized body is 413 PAYLOAD_TOO_LARGE', async () => {
    const res = await request(app)
      .post('/api/v1/routes/calculate')
      .set('Content-Type', 'application/json')
      .send(JSON.stringify({ pad: 'x'.repeat(1_200_000) }));

    expect(res.status).toBe(413);
    expect(res.body.error).toMatchObject({ code: 'PAYLOAD_TOO_LARGE', message: 'Request body is too large' });
  });
});

// ---- Station validation and error paths ------------------------------------------------------------

/** A deterministic station row (NOT real station data) with a fresh observation of 4 bays. */
function stationRow(): StationRow {
  const now = new Date();
  return {
    id: STATION,
    adminUserId: null,
    provider: null,
    providerStationId: null,
    name: 'Fixture Station',
    networkName: 'Fixture Net',
    address: 'test fixture',
    latitude: 12.9,
    longitude: 77.5,
    location: null,
    maxPowerKw: null,
    status: 'ACTIVE',
    bookingCapability: 'UNKNOWN',
    sourceType: 'USER_REPORTED',
    sourceName: 'unit-test-fixture',
    fetchedAt: now,
    sourceUpdatedAt: null,
    lastVerifiedAt: null,
    expiresAt: null,
    reliabilityScore: null,
    createdAt: now,
    updatedAt: now,
    connectors: [],
    availabilities: [
      {
        id: 'obs1',
        stationId: STATION,
        connectorId: null,
        state: 'AVAILABLE',
        availableCount: 4,
        totalCount: 4,
        sourceType: 'OCPI',
        sourceName: 'fixture-cpo',
        sourceRecordId: null,
        fetchedAt: now,
        observedAt: now,
        expiresAt: null,
        confidence: null,
        rawPayloadHash: null,
      },
    ],
    reviews: [],
  } as unknown as StationRow;
}

describe('R1-E: station identifiers and queries are validated before any query', () => {
  it.each([
    ['station detail', '/api/v1/stations/not-a-uuid'],
    ['station slots', '/api/v1/stations/not-a-uuid/slots'],
    ['injection-shaped id', "/api/v1/stations/1'%20OR%20'1'='1"],
  ])('a malformed id on %s is 404 without a query', async (_label, path) => {
    const findById = vi.spyOn(stationRepository, 'findById');

    const res = await request(app).get(path);

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
    expect(findById).not.toHaveBeenCalled();
  });

  it.each(['garbage', '2026-13-45', 'tomorrow'])('an invalid slot date %j is 400, never silently "today"', async (date) => {
    const findById = vi.spyOn(stationRepository, 'findById');

    const res = await request(app).get(`/api/v1/stations/${STATION}/slots`).query({ date });

    expect(res.status).toBe(400);
    expect(findById).not.toHaveBeenCalled();
  });

  it('cancelling another user\'s booking is 404 (not 403), and nothing is changed', async () => {
    const lock = vi.fn().mockResolvedValue([]);
    const executeUpdate = vi.fn();
    const tx = { $queryRaw: lock, $executeRaw: executeUpdate };
    vi.spyOn(prisma, '$transaction').mockImplementation((async (op: (t: typeof tx) => unknown) => op(tx)) as never);

    const other = await request(app).delete(`/api/v1/stations/bookings/${BOOKING}`).set('Authorization', asA);
    const malformed = await request(app).delete('/api/v1/stations/bookings/not-a-uuid').set('Authorization', asA);

    expect(other.status).toBe(404);
    expect(malformed.status).toBe(404);
    expect(lock).toHaveBeenCalledTimes(1);
    expect(lock).toHaveBeenCalledWith(expect.arrayContaining([expect.stringContaining('user_id')]), BOOKING, USER_A);
    expect(executeUpdate).not.toHaveBeenCalled();
  });

  it('a slot hold cannot attach another user\'s vehicle; only the caller\'s own vehicle is used', async () => {
    vi.spyOn(stationRepository, 'lockForUpdate').mockResolvedValue(true);
    vi.spyOn(stationRepository, 'findById').mockResolvedValue(stationRow());
    const vehicles = [
      { id: VEH_A, userId: USER_A, make: 'Tata', model: 'Nexon EV' },
      { id: VEH_B, userId: USER_B, make: 'MG', model: 'ZS EV' },
    ];
    const create = vi.fn(async (args: { data: Record<string, unknown> }) => ({
      ...args.data,
      id: BOOKING,
      createdAt: new Date(),
      updatedAt: new Date(),
      station: { name: 'Fixture Station' },
      vehicle: vehicles.find((v) => v.id === args.data.vehicleId),
    }));
    const tx = {
      vehicle: {
        findFirst: vi.fn(async (args: { where: { id: string; userId: string } }) =>
          vehicles.find((v) => v.id === args.where.id && v.userId === args.where.userId) ?? null
        ),
      },
      chargingSession: { findMany: vi.fn(async () => []), create },
    };
    vi.spyOn(prisma, '$transaction').mockImplementation((async (fn: (t: typeof tx) => unknown) => fn(tx)) as never);
    const slotStartTime = new Date(Date.now() + 60 * 60 * 1000).toISOString();

    const other = await request(app).post(`/api/v1/stations/${STATION}/book`).set('Authorization', asA).send({ vehicleId: VEH_B, slotStartTime });
    expect(other.status).toBe(404);
    expect(other.body.error.code).toBe('NOT_FOUND');
    expect(create).not.toHaveBeenCalled();

    const own = await request(app).post(`/api/v1/stations/${STATION}/book`).set('Authorization', asA).send({ vehicleId: VEH_A, slotStartTime });
    expect(own.status).toBe(201);
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ vehicleId: VEH_A, userId: USER_A }) }));
    // Unknown estimates stay UNKNOWN: the station has no power or tariff on record.
    expect(own.body.data.energyDeliveredKwh).toBeNull();
    expect(own.body.data.totalCost).toBeNull();
  });
});

// ---- Request validation ------------------------------------------------------------------------------

describe('R1-E: payloads and query strings are validated at runtime', () => {
  it.each([
    ['missing coordinates', {}],
    ['non-numeric coordinates', { originLat: 'abc', originLng: '1', destLat: '1', destLng: '1' }],
    ['empty-string coordinates (not 0)', { originLat: '', originLng: '', destLat: '', destLng: '' }],
    ['out-of-range latitude', { originLat: '91', originLng: '72', destLat: '18', destLng: '73' }],
  ])('corridor weather with %s is 400 and no provider is called', async (_label, query) => {
    const weather = vi.spyOn(weatherService, 'getCorridorWeather');

    const res = await request(app).get('/api/v1/itinerary/weather').query(query);

    expect(res.status).toBe(400);
    expect(weather).not.toHaveBeenCalled();
  });

  it.each([
    ['missing lat/lng', {}],
    ['empty strings', { lat: '', lng: '' }],
    ['out-of-range', { lat: '120', lng: '72' }],
    ['bad soc', { lat: '19', lng: '72', soc: '250' }],
    ['bad mode', { lat: '19', lng: '72', mode: 'ROCKET' }],
  ])('copilot context with %s is 400', async (_label, query) => {
    expect((await request(app).get('/api/v1/copilot/context').query(query)).status).toBe(400);
  });

  it('a copilot query with oversized free text (LLM prompt) is 400', async () => {
    const res = await request(app).post('/api/v1/copilot/query').send({ query: 'hi', routePlanDetails: 'x'.repeat(4001) });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it.each([
    ['cycle counts beyond the database column', { sohPercent: 90, fastChargeCount: 3_000_000_000, totalChargeCycles: 1, avgTemperatureC: 30 }],
    ['exposure hours beyond Decimal(6,1)', { sohPercent: 90, fastChargeCount: 1, totalChargeCycles: 1, avgTemperatureC: 30, highTempExposureHrs: 1e7 }],
    ['SOH above 100', { sohPercent: 140, fastChargeCount: 1, totalChargeCycles: 1, avgTemperatureC: 30 }],
  ])('a battery log with %s is 400 before any database access', async (_label, body) => {
    const findFirst = vi.spyOn(prisma.vehicle, 'findFirst');

    const res = await request(app).post(`/api/v1/battery/vehicle/${VEH_A}/logs`).set('Authorization', asA).send(body);

    expect(res.status).toBe(400);
    expect(findFirst).not.toHaveBeenCalled();
  });

  it('an SOS with an oversized tripId or out-of-range coordinates is 400 and records nothing', async () => {
    expect((await request(app).post('/api/v1/sos').set('Authorization', asA).send({ latitude: 18.7, longitude: 73.3, tripId: 'x'.repeat(101) })).status).toBe(400);
    expect((await request(app).post('/api/v1/sos').set('Authorization', asA).send({ latitude: 95, longitude: 73.3 })).status).toBe(400);
  });
});

// ---- Trip summary and expenses -------------------------------------------------------------------------

describe('R1-E: trip summary and expenses never fabricate or accept unbounded input', () => {
  beforeEach(() => vi.spyOn(prisma.tripExpense, 'findMany').mockResolvedValue([]));
  const ownTrip = () =>
    vi.spyOn(prisma.trip, 'findFirst').mockImplementation((async (args: { where: { id: string; userId: string } }) =>
      args.where.id === TRIP_A && args.where.userId === USER_A
        ? { id: TRIP_A, userId: USER_A, startLocationName: 'Bengaluru', endLocationName: 'Mysuru' }
        : null) as never);

  it('a summary without real distance and duration is 404, never the old Mumbai-Pune default', async () => {
    ownTrip();
    const res = await request(app).get(`/api/v1/trips/${TRIP_A}/summary`).set('Authorization', asA);

    expect(res.status).toBe(404);
    expect(JSON.stringify(res.body)).not.toMatch(/Mumbai|Pune|Khandala|Lonavala|Vashi/);
  });

  it('a summary from real inputs uses the stored trip\'s names and invents no stops', async () => {
    ownTrip();
    const res = await request(app)
      .get(`/api/v1/trips/${TRIP_A}/summary`)
      .query({ distanceKm: '150', durationMinutes: '180' })
      .set('Authorization', asA);

    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ originName: 'Bengaluru', destinationName: 'Mysuru', distanceKm: 150, avgSpeedKmh: 50 });
    expect(res.body.data.milestones.scenicStops).toEqual([]);
    expect(res.body.data.milestones.stopsVisitedCount).toBe(0);
    expect(JSON.stringify(res.body)).not.toMatch(/Mumbai|Pune|Khandala|Lonavala|Vashi/);
  });

  it('a non-numeric summary query is 400, never NaN', async () => {
    ownTrip();
    const res = await request(app).get(`/api/v1/trips/${TRIP_A}/summary`).query({ distanceKm: 'abc', durationMinutes: '10' }).set('Authorization', asA);
    expect(res.status).toBe(400);
  });

  it('a completion with out-of-range values is 400 and writes nothing', async () => {
    ownTrip();
    const update = vi.spyOn(prisma.trip, 'update');

    const res = await request(app)
      .post(`/api/v1/trips/${TRIP_A}/complete`)
      .set('Authorization', asA)
      .send({ distanceKm: 1e9, durationMinutes: 10, scenicStops: Array(51).fill('stop') });

    expect(res.status).toBe(400);
    expect(update).not.toHaveBeenCalled();
  });

  it.each([
    ['too many shares', { shares: Array.from({ length: 51 }, (_, i) => ({ travelerId: `t${i}`, travelerName: 'T', shareAmount: 1 })) }],
    ['an absurd amount', { amount: 1e12 }],
    ['an oversized traveler id', { paidByTravelerId: 'x'.repeat(101) }],
  ])('an expense with %s is 400', async (_label, extra) => {
    ownTrip();
    const res = await request(app)
      .post(`/api/v1/trips/${TRIP_A}/expenses`)
      .set('Authorization', asA)
      .send({
        title: 'Toll',
        amount: 200,
        category: 'TOLL',
        paidByTravelerId: 't1',
        paidByTravelerName: 'Traveler',
        shares: [{ travelerId: 't1', travelerName: 'Traveler', shareAmount: 200 }],
        ...extra,
      });
    expect(res.status).toBe(400);
  });
});
