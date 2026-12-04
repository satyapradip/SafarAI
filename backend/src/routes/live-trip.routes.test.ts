import { describe, it, expect, vi, afterEach, beforeAll, beforeEach } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import type { Express } from 'express';
import { createApp } from '../app.js';
import { config } from '../config/index.js';
import { prisma } from '../db/prisma.js';
import { liveTripService } from '../services/live-trip.service.js';
import { isPostTripMetricsWritable } from '../services/carbon-analytics.service.js';
import { AppError } from '../middleware/error.middleware.js';

vi.mock('../db/redis.js', () => {
  const store = new Map<string, string>();
  return {
    redis: {
      store,
      get: async (key: string) => store.get(key) ?? null,
      set: async (key: string, value: string) => {
        store.set(key, value);
        return 'OK';
      },
      del: async (key: string) => (store.delete(key) ? 1 : 0),
      exists: async (key: string) => (store.has(key) ? 1 : 0),
      isConnected: false,
    },
  };
});

/**
 * Live Trip REST contract (DEC-068): authentication, strict request validation, ownership from the token only,
 * status codes, no coordinate echo in errors, and `/complete` no longer acting on unfinished trips. The service
 * is stubbed here; its logic is covered by services/live-trip.service.test.ts.
 */

const USER_A = 'aaaaaaaa-0000-4000-8000-00000000000a';
const USER_B = 'bbbbbbbb-0000-4000-8000-00000000000b';
const TRIP = 'a1a1a1a1-0000-4000-8000-0000000000a1';
const PLAN = 'intent_11111111-1111-4111-8111-111111111111';
const auth = (sub: string) =>
  `Bearer ${jwt.sign({ sub, email: `${sub}@test.invalid`, role: 'TRAVELER', fleetId: null }, config.JWT_SECRET, { expiresIn: '5m' })}`;

const liveDto = { id: TRIP, status: 'PLANNED', stateVersion: 0 };
const okFix = { latitude: 18.6, longitude: 73.7, accuracyM: 12, recordedAt: '2026-11-02T10:00:00.000Z' };

let app: Express;
beforeAll(() => {
  app = createApp();
});

let start: ReturnType<typeof vi.spyOn>;
let transition: ReturnType<typeof vi.spyOn>;
let location: ReturnType<typeof vi.spyOn>;
let getLive: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  start = vi.spyOn(liveTripService, 'startFromPlan').mockResolvedValue({ trip: liveDto, created: true } as never);
  transition = vi.spyOn(liveTripService, 'transition').mockResolvedValue({ trip: liveDto, replayed: false } as never);
  location = vi.spyOn(liveTripService, 'recordLocation').mockResolvedValue({ accepted: true, reason: null, lastLocation: null } as never);
  getLive = vi.spyOn(liveTripService, 'getLive').mockResolvedValue(liveDto as never);
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe('authentication', () => {
  it.each([
    ['post', '/api/v1/trips/live'],
    ['get', `/api/v1/trips/${TRIP}/live`],
    ['post', `/api/v1/trips/${TRIP}/transition`],
    ['post', `/api/v1/trips/${TRIP}/location`],
  ] as const)('%s %s requires a signed-in user', async (method, path) => {
    const res = await request(app)[method](path).send({});
    expect(res.status).toBe(401);
    expect(start).not.toHaveBeenCalled();
    expect(transition).not.toHaveBeenCalled();
    expect(location).not.toHaveBeenCalled();
    expect(getLive).not.toHaveBeenCalled();
  });

  it('GET /trips/:id/live reads with the token user and is not cached', async () => {
    const res = await request(app).get(`/api/v1/trips/${TRIP}/live`).set('Authorization', auth(USER_A));
    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(getLive).toHaveBeenCalledWith(USER_A, TRIP);
  });
});

describe('POST /trips/live', () => {
  it('201 when created, 200 when the plan already has the caller’s trip', async () => {
    const created = await request(app).post('/api/v1/trips/live').set('Authorization', auth(USER_A)).send({ intentSessionId: PLAN });
    expect(created.status).toBe(201);
    start.mockResolvedValueOnce({ trip: liveDto, created: false } as never);
    const repeat = await request(app).post('/api/v1/trips/live').set('Authorization', auth(USER_A)).send({ intentSessionId: PLAN });
    expect(repeat.status).toBe(200);
    expect(start).toHaveBeenCalledWith(expect.objectContaining({ sub: USER_A }), { intentSessionId: PLAN });
  });

  it('rejects a body user id (strict schema) and a malformed plan id with 400', async () => {
    const withUser = await request(app)
      .post('/api/v1/trips/live')
      .set('Authorization', auth(USER_A))
      .send({ intentSessionId: PLAN, userId: USER_B });
    expect(withUser.status).toBe(400);
    const badId = await request(app).post('/api/v1/trips/live').set('Authorization', auth(USER_A)).send({ intentSessionId: 'demo' });
    expect(badId.status).toBe(400);
    expect(start).not.toHaveBeenCalled();
  });
});

describe('POST /trips/:id/transition', () => {
  it('passes the token user, the trip id and the validated body to the service', async () => {
    const res = await request(app)
      .post(`/api/v1/trips/${TRIP}/transition`)
      .set('Authorization', auth(USER_A))
      .send({ to: 'ACTIVE', expectedVersion: 0 });
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ trip: liveDto, replayed: false });
    expect(transition).toHaveBeenCalledWith(USER_A, TRIP, { to: 'ACTIVE', expectedVersion: 0 });
  });

  it.each([
    [{ to: 'PLANNING', expectedVersion: 0 }],
    [{ to: 'DRAFT', expectedVersion: 0 }],
    [{ to: 'ACTIVE' }],
    [{ to: 'ACTIVE', expectedVersion: -1 }],
    [{ to: 'ACTIVE', expectedVersion: 1.5 }],
    [{ to: 'ACTIVE', expectedVersion: 0, userId: USER_B }],
  ])('rejects %j with 400', async (body) => {
    const res = await request(app).post(`/api/v1/trips/${TRIP}/transition`).set('Authorization', auth(USER_A)).send(body);
    expect(res.status).toBe(400);
    expect(transition).not.toHaveBeenCalled();
  });

  it('passes a service 409 through unchanged', async () => {
    transition.mockRejectedValueOnce(new AppError('STALE_STATE_VERSION', 409, 'stale', { status: 'ACTIVE', stateVersion: 3 }));
    const res = await request(app)
      .post(`/api/v1/trips/${TRIP}/transition`)
      .set('Authorization', auth(USER_A))
      .send({ to: 'PAUSED', expectedVersion: 1 });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('STALE_STATE_VERSION');
  });
});

describe('POST /trips/:id/location', () => {
  it('accepts a valid fix for the token user', async () => {
    const res = await request(app).post(`/api/v1/trips/${TRIP}/location`).set('Authorization', auth(USER_A)).send(okFix);
    expect(res.status).toBe(200);
    expect(location).toHaveBeenCalledWith(USER_A, TRIP, okFix);
  });

  it.each([
    [{ ...okFix, latitude: 91.123456 }],
    [{ ...okFix, longitude: -180.5 }],
    [{ ...okFix, accuracyM: 0 }],
    [{ ...okFix, accuracyM: 5000 }],
    [{ ...okFix, recordedAt: 'yesterday' }],
    [{ latitude: 18.6, longitude: 73.7, accuracyM: 12 }],
    [{ ...okFix, userId: USER_B }],
    [{ ...okFix, latitude: '18.6' }],
  ])('rejects %j with 400 and does not echo coordinates', async (body) => {
    const res = await request(app).post(`/api/v1/trips/${TRIP}/location`).set('Authorization', auth(USER_A)).send(body);
    expect(res.status).toBe(400);
    expect(JSON.stringify(res.body)).not.toContain('91.123456');
    expect(JSON.stringify(res.body)).not.toContain('73.7');
    expect(location).not.toHaveBeenCalled();
  });
});

describe('POST /trips/:id/complete no longer completes an unfinished trip', () => {
  const row = (status: string, sourceIntentId: string | null = PLAN) => ({
    id: TRIP,
    userId: USER_A,
    status,
    sourceIntentId,
    startLocationName: 'Pune',
    endLocationName: 'Mumbai',
  });

  it.each(['PLANNED', 'ACTIVE', 'PAUSED', 'CANCELLED'])('a %s trip is 409 TRIP_NOT_COMPLETED and nothing is written', async (status) => {
    vi.spyOn(prisma.trip, 'findFirst').mockResolvedValue(row(status) as never);
    const update = vi.spyOn(prisma.trip, 'update').mockResolvedValue({} as never);
    const res = await request(app)
      .post(`/api/v1/trips/${TRIP}/complete`)
      .set('Authorization', auth(USER_A))
      .send({ distanceKm: 150, durationMinutes: 180 });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('TRIP_NOT_COMPLETED');
    expect(update).not.toHaveBeenCalled();
  });

  it('a COMPLETED trip still records its post-trip metrics', async () => {
    vi.spyOn(prisma.trip, 'findFirst').mockResolvedValue(row('COMPLETED') as never);
    vi.spyOn(prisma.tripExpense, 'findMany').mockResolvedValue([]);
    const update = vi.spyOn(prisma.trip, 'update').mockResolvedValue({} as never);
    vi.spyOn(prisma, '$queryRaw').mockResolvedValue([{ id: TRIP }]);
    vi.spyOn(prisma, '$transaction').mockImplementation((async (run: (tx: typeof prisma) => Promise<unknown>) => run(prisma)) as never);
    const res = await request(app)
      .post(`/api/v1/trips/${TRIP}/complete`)
      .set('Authorization', auth(USER_A))
      .send({ distanceKm: 150, durationMinutes: 180 });
    expect(res.status).toBe(200);
    expect(update).toHaveBeenCalledTimes(1);
  });

  it('legacy logs (DRAFT default, no plan link) stay writable; lifecycle DRAFT rows do not', () => {
    expect(isPostTripMetricsWritable({ status: 'DRAFT', sourceIntentId: null })).toBe(true);
    expect(isPostTripMetricsWritable({ status: 'DRAFT', sourceIntentId: PLAN })).toBe(false);
    expect(isPostTripMetricsWritable({ status: 'COMPLETED' })).toBe(true);
    expect(isPostTripMetricsWritable({ status: 'ACTIVE' })).toBe(false);
  });
});
