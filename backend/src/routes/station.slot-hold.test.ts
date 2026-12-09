import { describe, it, expect, vi, afterEach, beforeAll } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Express } from 'express';
import { createApp } from '../app.js';
import { config } from '../config/index.js';
import { prisma } from '../db/prisma.js';
import { stationRepository, type StationRow } from '../repositories/index.js';

// Hermetic: no Redis connection from importing the app. Vitest hoists vi.mock above the imports.
vi.mock('../db/redis.js', () => ({
  redis: { get: async () => null, set: async () => 'OK', del: async () => 0, exists: async () => 0, isConnected: false },
}));

// R1-G3 (D4): a slot hold is a SafarAI database record, never a charger reservation. A hold this request
// records is LOCAL_HOLD / operatorConfirmed false; a stored record of unknown origin is UNKNOWN / null.

const USER_A = 'aaaaaaaa-0000-4000-8000-00000000000a';
const USER_B = 'bbbbbbbb-0000-4000-8000-00000000000b';
const asB = `Bearer ${jwt.sign({ sub: USER_B, role: 'TRAVELER' }, config.JWT_SECRET, { expiresIn: '5m' })}`;
const STATION = '5a5a5a5a-0000-4000-8000-000000000005';
const VEH_A = 'a0a0a0a0-0000-4000-8000-0000000000a1';
const BOOKING = 'c0c0c0c0-0000-4000-8000-0000000000c1';
const asA = `Bearer ${jwt.sign({ sub: USER_A, role: 'TRAVELER' }, config.JWT_SECRET, { expiresIn: '5m' })}`;
const RESERVATION_CLAIM = /reservation (is )?confirmed|confirmed reservation|reserved for you|guaranteed|operatorConfirmed":true/i;

let app: Express;
beforeAll(() => {
  app = createApp();
});
afterEach(() => {
  vi.restoreAllMocks();
});

/** A deterministic station (NOT real station data) with known power and tariff and a fresh observation. */
function stationRow(status = 'ACTIVE'): StationRow {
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
    maxPowerKw: 50,
    status,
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
    connectors: [{ id: 'c1', stationId: STATION, connectorType: 'CCS2', powerKw: 50, tariffPerKwh: 18, createdAt: now, updatedAt: now }],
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

function holdTransaction(existing: { vehicleId: string; slotStartTime: Date; slotEndTime: Date }[] = []) {
  vi.spyOn(stationRepository, 'lockForUpdate').mockResolvedValue(true);
  const create = vi.fn(async (args: { data: Record<string, unknown> }) => ({
    ...args.data,
    id: BOOKING,
    createdAt: new Date(),
    updatedAt: new Date(),
    station: { name: 'Fixture Station' },
    vehicle: { make: 'Tata', model: 'Nexon EV' },
  }));
  const tx = {
    vehicle: { findFirst: vi.fn(async () => ({ id: VEH_A, userId: USER_A })) },
    chargingSession: { findMany: vi.fn(async () => existing), create },
  };
  vi.spyOn(prisma, '$transaction').mockImplementation((async (fn: (t: typeof tx) => unknown) => fn(tx)) as never);
  return create;
}

const slotStartTime = () => new Date(Date.now() + 60 * 60 * 1000).toISOString();

describe('station calendar in India', () => {
  it.each(['2027-01-09', '2027-01-08T20:00:00Z'])('returns the same 36 half-hours for %s regardless of server timezone', async date => {
    vi.spyOn(stationRepository, 'findById').mockResolvedValue(stationRow());
    vi.spyOn(prisma.chargingSession, 'findMany').mockResolvedValue([]);
    const response = await request(app).get(`/api/v1/stations/${STATION}/slots`).query({date});
    expect(response.status).toBe(200);
    expect(response.body.data.date).toBe('2027-01-09');
    expect(response.body.data.slots).toHaveLength(36);
    expect(response.body.data.slots[0].startTime).toBe('2027-01-09T00:30:00.000Z');
    expect(response.body.data.slots.at(-1).endTime).toBe('2027-01-09T18:30:00.000Z');
  });
});

describe('POST /stations/:id/book records a LOCAL_HOLD, never a reservation', () => {
  it('rejects a repeated vehicle and interval under the station lock even when another bay is available', async () => {
    const start = new Date(slotStartTime());
    vi.spyOn(stationRepository, 'findById').mockResolvedValue(stationRow());
    const create = holdTransaction([{ vehicleId: VEH_A, slotStartTime: start, slotEndTime: new Date(+start + 1800000) }]);
    const response = await request(app).post(`/api/v1/stations/${STATION}/book`).set('Authorization', asA)
      .send({ vehicleId: VEH_A, slotStartTime: start.toISOString(), durationMinutes: '30' });
    expect(response.status).toBe(409);
    expect(create).not.toHaveBeenCalled();
  });

  it('the response is a local hold that no operator confirmed; BOOKED is kept for compatibility', async () => {
    vi.spyOn(stationRepository, 'findById').mockResolvedValue(stationRow());
    holdTransaction();

    const res = await request(app).post(`/api/v1/stations/${STATION}/book`).set('Authorization', asA).send({ vehicleId: VEH_A, slotStartTime: slotStartTime() });

    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ holdKind: 'LOCAL_HOLD', operatorConfirmed: false, status: 'BOOKED' });
    expect(JSON.stringify(res.body)).not.toMatch(RESERVATION_CLAIM);
  });

  it('a hold stores and returns no delivered energy or cost, even when power and tariff are known', async () => {
    vi.spyOn(stationRepository, 'findById').mockResolvedValue(stationRow());
    const create = holdTransaction();

    const res = await request(app).post(`/api/v1/stations/${STATION}/book`).set('Authorization', asA).send({ vehicleId: VEH_A, slotStartTime: slotStartTime() });

    expect(create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ energyDeliveredKwh: null, totalCost: null }) }));
    expect(res.body.data.energyDeliveredKwh).toBeNull();
    expect(res.body.data.totalCost).toBeNull();
  });

  it('an inactive station refuses the hold without reservation wording', async () => {
    vi.spyOn(stationRepository, 'findById').mockResolvedValue(stationRow('MAINTENANCE'));
    const create = holdTransaction();

    const res = await request(app).post(`/api/v1/stations/${STATION}/book`).set('Authorization', asA).send({ vehicleId: VEH_A, slotStartTime: slotStartTime() });

    expect(res.status).toBe(409);
    expect(res.body.error.message).toMatch(/slot hold cannot be recorded/);
    expect(res.body.error.message).not.toMatch(/reservation/i);
    expect(create).not.toHaveBeenCalled();
  });
});

describe('GET /stations/bookings/my: stored records of unknown origin stay UNKNOWN', () => {
  const stored = (status: string, energy: number | null, cost: number | null) => ({
    id: `${BOOKING.slice(0, -1)}${status.length}`,
    stationId: STATION,
    userId: USER_A,
    vehicleId: VEH_A,
    slotStartTime: new Date('2026-09-01T10:00:00Z'),
    slotEndTime: new Date('2026-09-01T10:30:00Z'),
    energyDeliveredKwh: energy,
    totalCost: cost,
    status,
    createdAt: new Date('2026-09-01T09:00:00Z'),
    updatedAt: new Date('2026-09-01T09:00:00Z'),
    station: { name: 'Fixture Station' },
    vehicle: { make: 'Tata', model: 'Nexon EV' },
  });

  it('requires authentication and scopes history to the authenticated user', async () => {
    const ownRecord = stored('BOOKED', null, null);
    const findMany = vi.spyOn(prisma.chargingSession, 'findMany').mockResolvedValueOnce([ownRecord] as never)
      .mockResolvedValueOnce([]);

    const guest = await request(app).get('/api/v1/stations/bookings/my');
    expect(guest.status).toBe(401);
    expect(guest.headers['cache-control']).toBe('private, no-store');
    expect(findMany).not.toHaveBeenCalled();

    const owner = await request(app).get('/api/v1/stations/bookings/my').set('Authorization', asA);
    const otherUser = await request(app).get('/api/v1/stations/bookings/my').set('Authorization', asB).query({ userId: USER_A });
    expect(owner.status).toBe(200);
    expect(owner.headers['cache-control']).toBe('private, no-store');
    expect(owner.body.data).toMatchObject([{ id: ownRecord.id, userId: USER_A }]);
    expect(otherUser.status).toBe(200);
    expect(otherUser.body.data).toEqual([]);
    expect(findMany).toHaveBeenNthCalledWith(1, expect.objectContaining({ where: { userId: USER_A } }));
    expect(findMany).toHaveBeenNthCalledWith(2, expect.objectContaining({ where: { userId: USER_B } }));
  });

  it('disables caching on a history lookup error', async () => {
    vi.spyOn(prisma.chargingSession, 'findMany').mockRejectedValue(new Error('fixture read failure'));
    const res = await request(app).get('/api/v1/stations/bookings/my').set('Authorization', asA);
    expect(res.status).toBe(500);
    expect(res.headers['cache-control']).toBe('private, no-store');
  });

  it('no stored record is asserted to be a local hold or a reservation', async () => {
    vi.spyOn(prisma.chargingSession, 'findMany').mockResolvedValue([
      stored('BOOKED', 21.25, 382.5), // a historical row: earlier code stored an estimate as "delivered"
      stored('CANCELLED', null, null),
      stored('COMPLETED', 30, 540),
    ] as never);

    const res = await request(app).get('/api/v1/stations/bookings/my').set('Authorization', asA);

    expect(res.status).toBe(200);
    for (const row of res.body.data) {
      expect(row).toMatchObject({ holdKind: 'UNKNOWN', operatorConfirmed: null });
    }
    expect(JSON.stringify(res.body)).not.toMatch(/LOCAL_HOLD|operatorConfirmed":(true|false)/);
  });

  it('delivered energy and cost are reported only for a COMPLETED session', async () => {
    vi.spyOn(prisma.chargingSession, 'findMany').mockResolvedValue([stored('BOOKED', 21.25, 382.5), stored('COMPLETED', 30, 540)] as never);

    const res = await request(app).get('/api/v1/stations/bookings/my').set('Authorization', asA);
    const [booked, completed] = res.body.data;

    expect(booked).toMatchObject({ status: 'BOOKED', energyDeliveredKwh: null, totalCost: null });
    expect(completed).toMatchObject({ status: 'COMPLETED', energyDeliveredKwh: 30, totalCost: 540 });
  });
});

describe('DELETE /stations/bookings/:id cancels a hold in SafarAI only', () => {
  it('rejects guest, malformed, and other-account cancellations', async () => {
    const lock = vi.fn().mockResolvedValue([]);
    const executeUpdate = vi.fn();
    const tx = { $queryRaw: lock, $executeRaw: executeUpdate };
    const transact = vi.spyOn(prisma, '$transaction').mockImplementation((async (op: (t: typeof tx) => unknown) => op(tx)) as never);
    const endpoint = `/api/v1/stations/bookings/${BOOKING}`;

    expect((await request(app).delete(endpoint)).status).toBe(401);
    expect((await request(app).delete('/api/v1/stations/bookings/invalid').set('Authorization', asA)).status).toBe(404);
    expect(transact).not.toHaveBeenCalled();

    expect((await request(app).delete(endpoint).set('Authorization', asB)).status).toBe(404);
    expect(lock).toHaveBeenCalledTimes(1);
    expect(lock).toHaveBeenCalledWith(expect.arrayContaining([expect.stringContaining('user_id')]), BOOKING, USER_B);
    expect(executeUpdate).not.toHaveBeenCalled();
  });

  it('the owner cancels; the message says no operator was contacted and never calls it a reservation', async () => {
    const decisionNow = '2026-12-06T10:00:00.000001Z';
    const executeUpdate = vi.fn().mockResolvedValue(1);
    const tx = {
      $queryRaw: vi.fn().mockResolvedValueOnce([{ id: BOOKING }]).mockResolvedValueOnce([{ decisionNow }]),
      $executeRaw: executeUpdate,
    };
    vi.spyOn(prisma, '$transaction').mockImplementation((async (op: (t: typeof tx) => unknown) => op(tx)) as never);
    vi.spyOn(prisma.chargingSession, 'findFirst').mockResolvedValue({
      stationId: STATION,
      station: { status: 'ACTIVE' },
    } as never);

    const res = await request(app).delete(`/api/v1/stations/bookings/${BOOKING}`).set('Authorization', asA);

    expect(res.status).toBe(200);
    expect(executeUpdate).toHaveBeenCalledWith(
      expect.arrayContaining([expect.stringContaining('AND slot_start_time > ')]),
      decisionNow, BOOKING, USER_A, decisionNow,
    );
    expect(res.body.data.message).toBe('Slot hold cancelled in SafarAI. No charging operator was contacted.');
    expect(res.body.data.message).not.toMatch(/reservation/i);
  });
});

describe('source guard: station service (R1-G3)', () => {
  const src = readFileSync(fileURLToPath(new URL('../services/station.service.ts', import.meta.url)), 'utf8');

  it('never stores an estimate as delivered energy and never speaks of a reservation outcome', () => {
    expect(src).not.toMatch(/energyDeliveredKwh: estimatedEnergyKwh/);
    expect(src).not.toMatch(/reservation successfully|cannot accept reservations|booked locally/);
    expect(src).not.toMatch(/operatorConfirmed: true/);
  });
});
