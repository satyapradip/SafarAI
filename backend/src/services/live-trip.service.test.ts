/* eslint-disable @typescript-eslint/no-explicit-any -- the in-memory Prisma fake evaluates arbitrary where/data shapes */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { Prisma } from '@prisma/client';
import type { TripIntentResponse } from '@safarai/types';

// The service module wires production singletons (Prisma, Redis, Socket.IO); none is used by these tests.
vi.mock('../db/redis.js', () => ({ redis: { get: async () => null, set: async () => 'OK' } }));

import { LiveTripService, type LiveTripDeps } from './live-trip.service.js';
import { AppError } from '../middleware/error.middleware.js';

/**
 * Service-level tests for the Live Trip lifecycle (DEC-068). The fake database below enforces what migration
 * 0003_live_trip enforces in PostgreSQL: the partial unique index (one ACTIVE/PAUSED trip per user), the unique
 * plan link, the "location only while live" CHECK, and conditional UPDATE ... WHERE semantics, with
 * transactions run one at a time. These are mock tests: they prove the service logic, NOT that the migration
 * works on a real database (that needs the QA PostgreSQL run; see AUDIT/LIVE-TRIP-AUDIT.md).
 */

const USER_A = 'aaaaaaaa-0000-4000-8000-00000000000a';
const USER_B = 'bbbbbbbb-0000-4000-8000-00000000000b';
const PLAN_1 = 'intent_11111111-1111-4111-8111-111111111111';
const PLAN_2 = 'intent_22222222-2222-4222-8222-222222222222';
const PLAN_3 = 'intent_33333333-3333-4333-8333-333333333333';
const T0 = new Date('2026-11-02T10:00:00.000Z');

type Row = Record<string, any>;

function uniqueViolation(target: string) {
  return new Prisma.PrismaClientKnownRequestError(`Unique constraint failed on ${target}`, {
    code: 'P2002',
    clientVersion: '5.22.0',
    meta: { target },
  });
}

function matches(row: Row, where: any): boolean {
  if (!where) return true;
  return Object.entries(where).every(([key, cond]: [string, any]) => {
    if (key === 'AND') return (cond as any[]).every((w) => matches(row, w));
    if (key === 'OR') return (cond as any[]).some((w) => matches(row, w));
    if (key === 'NOT') return !matches(row, cond);
    if (cond === null) return row[key] === null || row[key] === undefined;
    if (cond instanceof Date) return row[key]?.getTime?.() === cond.getTime();
    if (typeof cond === 'object') {
      if ('in' in cond) return cond.in.includes(row[key]);
      if ('not' in cond && cond.not === null) return row[key] !== null && row[key] !== undefined;
      if ('lt' in cond) return row[key] !== null && row[key].getTime() < cond.lt.getTime();
      if ('lte' in cond) return row[key] !== null && row[key].getTime() <= cond.lte.getTime();
      throw new Error(`unsupported filter on ${key}`);
    }
    return row[key] === cond;
  });
}

function createFakeDb(clock: () => Date) {
  const rows: Row[] = [];
  let seq = 0;
  let failNext: Error | null = null;

  const assertInvariants = (candidate: Row[]) => {
    const live = candidate.filter((r) => r.status === 'ACTIVE' || r.status === 'PAUSED');
    if (new Set(live.map((r) => r.userId)).size !== live.length) throw uniqueViolation('trips_one_live_trip_per_user');
    const plans = candidate.filter((r) => r.sourceIntentId).map((r) => r.sourceIntentId);
    if (new Set(plans).size !== plans.length) throw uniqueViolation('source_intent_id');
    for (const r of candidate) {
      if (r.lastLatitude !== null && !['ACTIVE', 'PAUSED'].includes(r.status)) {
        throw new Error('CHECK trips_last_location_only_while_live violated');
      }
      if (r.stateVersion < 0) throw new Error('CHECK trips_state_version_nonnegative violated');
    }
  };
  const guard = () => {
    if (failNext) {
      const e = failNext;
      failNext = null;
      throw e;
    }
  };
  const clone = (r: Row | undefined) => (r ? { ...r, vehicle: null } : null);

  const trip = {
    findFirst: vi.fn(async (args: any) => {
      guard();
      return clone(rows.find((r) => matches(r, args.where)));
    }),
    findUnique: vi.fn(async (args: any) => {
      guard();
      return clone(rows.find((r) => matches(r, args.where)));
    }),
    create: vi.fn(async (args: any) => {
      guard();
      const row: Row = {
        id: `c0c0c0c0-0000-4000-8000-${String(++seq).padStart(12, '0')}`,
        vehicleId: null,
        vehicleLabel: null,
        startSocPercent: null,
        sourceIntentId: null,
        status: 'DRAFT',
        stateVersion: 0,
        startedAt: null,
        pausedAt: null,
        endedAt: null,
        lastLatitude: null,
        lastLongitude: null,
        lastAccuracyM: null,
        lastLocationAt: null,
        lastLocationReceivedAt: null,
        distanceKm: null,
        durationMinutes: null,
        createdAt: clock(),
        updatedAt: clock(),
        ...args.data,
      };
      assertInvariants([...rows, row]);
      rows.push(row);
      return clone(row);
    }),
    updateMany: vi.fn(async (args: any) => {
      guard();
      const targets = rows.filter((r) => matches(r, args.where));
      const next = rows.map((r) => {
        if (!targets.includes(r)) return r;
        const updated: Row = { ...r, updatedAt: clock() };
        for (const [k, v] of Object.entries(args.data)) {
          updated[k] = v && typeof v === 'object' && 'increment' in (v as any) ? r[k] + (v as any).increment : v;
        }
        return updated;
      });
      assertInvariants(next);
      rows.splice(0, rows.length, ...next);
      return { count: targets.length };
    }),
  };

  // Transactions run one at a time (a stand-in for row locks): concurrent callers queue.
  let queue: Promise<unknown> = Promise.resolve();
  const $transaction = vi.fn(async (fn: (tx: any) => Promise<unknown>) => {
    const run = queue.then(() => fn({ trip }));
    queue = run.catch(() => undefined);
    return run;
  });

  return {
    rows,
    db: { trip, $transaction } as unknown as LiveTripDeps['db'],
    failNextWith: (e: Error) => {
      failNext = e;
    },
  };
}

const plan = (ownerUserId: string | null, overrides: Partial<TripIntentResponse['intent']> = {}) => ({
  ownerUserId,
  response: {
    sessionId: PLAN_1,
    intent: {
      mode: 'EV',
      origin: { name: 'Pune', latitude: 18.52, longitude: 73.85 },
      destination: { name: 'Mumbai', latitude: 19.07, longitude: 72.87 },
      startDate: '2026-11-15',
      durationDays: 1,
      groupType: 'SOLO',
      travelerCount: 1,
      budgetTier: 'BALANCED',
      dietaryPreferences: ['ANY'],
      interests: ['NATURE'],
      evParams: {
        vehicleModel: 'Tata Nexon EV',
        batteryCapacityKwh: 40.5,
        startingSocPercent: 82,
        targetArrivalSocPercent: 15,
        acComfortLevel: 'NORMAL',
      },
      ...overrides,
    },
    distanceKmEstimated: 150,
    estimatedDriveTimeMinutes: 150,
    modeHeadline: 'x',
    recommendedStopsCount: 1,
    createdAt: T0.toISOString(),
  } as TripIntentResponse,
});

let now: Date;
let fake: ReturnType<typeof createFakeDb>;
let publisher: { tripState: ReturnType<typeof vi.fn>; tripLocation: ReturnType<typeof vi.fn> };
let intents: Map<string, ReturnType<typeof plan>>;
let service: LiveTripService;

const actorA = { sub: USER_A, role: 'TRAVELER' as const };
const actorB = { sub: USER_B, role: 'TRAVELER' as const };

async function expectAppError(p: Promise<unknown>, status: number, code: string) {
  const err = await p.then(
    () => null,
    (e: unknown) => e
  );
  expect(err).toBeInstanceOf(AppError);
  expect((err as AppError).statusCode).toBe(status);
  expect((err as AppError).code).toBe(code);
  return err as AppError;
}

beforeEach(() => {
  now = new Date(T0);
  fake = createFakeDb(() => new Date(now));
  publisher = { tripState: vi.fn(), tripLocation: vi.fn() };
  intents = new Map([
    [PLAN_1, plan(USER_A)],
    [PLAN_2, plan(null, { evParams: undefined, mode: 'PETROL' })],
    [PLAN_3, plan(USER_A)],
  ]);
  service = new LiveTripService({
    db: fake.db,
    now: () => new Date(now),
    publisher,
    // Mirrors findAccessibleIntent: own plans and guest plans; never another user's plan.
    findIntent: async (id, userId) => {
      const p = intents.get(id);
      return p && (p.ownerUserId === null || p.ownerUserId === userId) ? p : null;
    },
    findVehicle: async (id) => {
      if (id === 'a0a0a0a0-0000-4000-8000-0000000000a1') return { id, make: 'Tata', model: 'Punch EV' };
      throw new AppError('NOT_FOUND', 404, 'Vehicle not found');
    },
  });
});

/** Trips used by the location tests start a minute before the current clock, so recent fixes are after the start. */
const STARTED = new Date(T0.getTime() - 60_000);
async function activeTrip(planId = PLAN_1, actor = actorA) {
  const resume = now;
  now = new Date(Math.min(STARTED.getTime(), resume.getTime()));
  const { trip } = await service.startFromPlan(actor, { intentSessionId: planId });
  const { trip: active } = await service.transition(actor.sub, trip.id, { to: 'ACTIVE', expectedVersion: trip.stateVersion });
  now = resume;
  return active;
}

const fix = (overrides: Partial<{ latitude: number; longitude: number; accuracyM: number; recordedAt: string }> = {}) => ({
  latitude: 18.6,
  longitude: 73.7,
  accuracyM: 12.4,
  recordedAt: new Date(now.getTime() - 1000).toISOString(),
  ...overrides,
});

describe('start from plan', () => {
  it('creates a PLANNED trip with unknown metrics, the entered start battery and the typed vehicle label', async () => {
    const { trip, created } = await service.startFromPlan(actorA, { intentSessionId: PLAN_1 });
    expect(created).toBe(true);
    expect(trip).toMatchObject({
      status: 'PLANNED',
      stateVersion: 0,
      allowedTransitions: ['ACTIVE', 'CANCELLED'],
      sourceIntentId: PLAN_1,
      vehicleId: null,
      vehicleLabel: 'Tata Nexon EV',
      startSocPercent: 82,
      startLocationName: 'Pune',
      endLocationName: 'Mumbai',
      lastLocation: null,
      straightLineKmToDestination: null,
      liveBattery: 'UNKNOWN',
    });
    const row = fake.rows[0];
    expect(row.distanceKm).toBeNull();
    expect(row.durationMinutes).toBeNull();
    expect(row.userId).toBe(USER_A);
  });

  it('is idempotent per plan: a repeat returns the same trip and creates nothing', async () => {
    const first = await service.startFromPlan(actorA, { intentSessionId: PLAN_1 });
    const again = await service.startFromPlan(actorA, { intentSessionId: PLAN_1 });
    expect(again.created).toBe(false);
    expect(again.trip.id).toBe(first.trip.id);
    expect(fake.rows).toHaveLength(1);
  });

  it('answers a concurrent duplicate start (unique index wins) with the existing trip', async () => {
    const [a, b] = await Promise.all([
      service.startFromPlan(actorA, { intentSessionId: PLAN_1 }),
      service.startFromPlan(actorA, { intentSessionId: PLAN_1 }),
    ]);
    expect(a.trip.id).toBe(b.trip.id);
    expect([a.created, b.created].sort()).toEqual([false, true]);
    expect(fake.rows).toHaveLength(1);
  });

  it('lets a signed-in user start a guest plan (after signing in), and refuses a second account without revealing the trip', async () => {
    const { trip } = await service.startFromPlan(actorB, { intentSessionId: PLAN_2 });
    expect(trip.startSocPercent).toBeNull(); // a petrol plan has no battery level
    const err = await expectAppError(service.startFromPlan(actorA, { intentSessionId: PLAN_2 }), 409, 'PLAN_ALREADY_STARTED');
    expect(JSON.stringify(err.details ?? null)).not.toContain(trip.id);
  });

  it("refuses another user's plan and a missing plan alike (404)", async () => {
    await expectAppError(service.startFromPlan(actorB, { intentSessionId: PLAN_1 }), 404, 'NOT_FOUND');
    await expectAppError(
      service.startFromPlan(actorA, { intentSessionId: 'intent_99999999-9999-4999-8999-999999999999' }),
      404,
      'NOT_FOUND'
    );
    expect(fake.rows).toHaveLength(0);
  });

  it('links only a saved vehicle the caller owns', async () => {
    const { trip } = await service.startFromPlan(actorA, {
      intentSessionId: PLAN_1,
      vehicleId: 'a0a0a0a0-0000-4000-8000-0000000000a1',
    });
    expect(trip.vehicleId).toBe('a0a0a0a0-0000-4000-8000-0000000000a1');
    await expectAppError(
      service.startFromPlan(actorA, { intentSessionId: PLAN_3, vehicleId: 'b0b0b0b0-0000-4000-8000-0000000000b1' }),
      404,
      'NOT_FOUND'
    );
  });

  it('reports a database failure as 503, never as success', async () => {
    fake.failNextWith(new Error('connection refused'));
    await expectAppError(service.startFromPlan(actorA, { intentSessionId: PLAN_1 }), 503, 'TRIPS_UNAVAILABLE');
  });
});

describe('transitions', () => {
  it('starts a trip: version +1, start time set, event emitted once', async () => {
    const { trip } = await service.startFromPlan(actorA, { intentSessionId: PLAN_1 });
    const { trip: active, replayed } = await service.transition(USER_A, trip.id, { to: 'ACTIVE', expectedVersion: 0 });
    expect(replayed).toBe(false);
    expect(active).toMatchObject({ status: 'ACTIVE', stateVersion: 1, startedAt: T0.toISOString(), allowedTransitions: ['PAUSED', 'COMPLETED'] });
    expect(publisher.tripState).toHaveBeenCalledTimes(1);
    expect(publisher.tripState).toHaveBeenCalledWith(trip.id, expect.objectContaining({ tripId: trip.id, status: 'ACTIVE', stateVersion: 1 }));
  });

  it('rejects a stale version with 409 and changes nothing', async () => {
    const active = await activeTrip();
    const err = await expectAppError(service.transition(USER_A, active.id, { to: 'PAUSED', expectedVersion: 0 }), 409, 'STALE_STATE_VERSION');
    expect(err.details).toMatchObject({ status: 'ACTIVE', stateVersion: 1 });
    expect(fake.rows[0].status).toBe('ACTIVE');
  });

  it('rejects transitions outside ARCHITECTURE §37 (PLANNED→PAUSED, ACTIVE→CANCELLED, from terminal states)', async () => {
    const { trip } = await service.startFromPlan(actorA, { intentSessionId: PLAN_1 });
    await expectAppError(service.transition(USER_A, trip.id, { to: 'PAUSED', expectedVersion: 0 }), 409, 'INVALID_TRIP_TRANSITION');
    const active = await activeTrip(PLAN_3);
    await expectAppError(service.transition(USER_A, active.id, { to: 'CANCELLED', expectedVersion: 1 }), 409, 'INVALID_TRIP_TRANSITION');
    const { trip: done } = await service.transition(USER_A, active.id, { to: 'COMPLETED', expectedVersion: 1 });
    await expectAppError(service.transition(USER_A, done.id, { to: 'ACTIVE', expectedVersion: 2 }), 409, 'INVALID_TRIP_TRANSITION');
  });

  it('answers a repeated request for a transition already applied as a replay: no write, no second event', async () => {
    const active = await activeTrip();
    publisher.tripState.mockClear();
    const updates = fake.db.trip.updateMany as unknown as ReturnType<typeof vi.fn>;
    const before = updates.mock.calls.length;
    const result = await service.transition(USER_A, active.id, { to: 'ACTIVE', expectedVersion: 0 });
    expect(result.replayed).toBe(true);
    expect(result.trip.stateVersion).toBe(1);
    expect(updates.mock.calls.length).toBe(before);
    expect(publisher.tripState).not.toHaveBeenCalled();
  });

  it('two concurrent requests with the same version: exactly one wins, the other is 409', async () => {
    const active = await activeTrip();
    const results = await Promise.allSettled([
      service.transition(USER_A, active.id, { to: 'PAUSED', expectedVersion: 1 }),
      service.transition(USER_A, active.id, { to: 'COMPLETED', expectedVersion: 1 }),
    ]);
    const ok = results.filter((r) => r.status === 'fulfilled');
    const failed = results.filter((r) => r.status === 'rejected') as PromiseRejectedResult[];
    expect(ok).toHaveLength(1);
    expect(failed).toHaveLength(1);
    expect((failed[0].reason as AppError).statusCode).toBe(409);
    expect(fake.rows[0].stateVersion).toBe(2);
  });

  it('allows only one ACTIVE/PAUSED trip per user (409 ACTIVE_TRIP_EXISTS with the own trip id)', async () => {
    const first = await activeTrip(PLAN_1);
    const { trip: second } = await service.startFromPlan(actorA, { intentSessionId: PLAN_3 });
    const err = await expectAppError(service.transition(USER_A, second.id, { to: 'ACTIVE', expectedVersion: 0 }), 409, 'ACTIVE_TRIP_EXISTS');
    expect(err.details).toEqual({ activeTripId: first.id });
    // Pausing does not free the slot.
    await service.transition(USER_A, first.id, { to: 'PAUSED', expectedVersion: 1 });
    await expectAppError(service.transition(USER_A, second.id, { to: 'ACTIVE', expectedVersion: 0 }), 409, 'ACTIVE_TRIP_EXISTS');
  });

  it('maps the database partial-unique violation (the real guard) to ACTIVE_TRIP_EXISTS', async () => {
    const { trip } = await service.startFromPlan(actorA, { intentSessionId: PLAN_1 });
    // Simulate a concurrent start that the application pre-check could not see: the UPDATE hits the index.
    const updates = fake.db.trip.updateMany as unknown as ReturnType<typeof vi.fn>;
    updates.mockImplementationOnce(async () => {
      throw uniqueViolation('trips_one_live_trip_per_user');
    });
    await expectAppError(service.transition(USER_A, trip.id, { to: 'ACTIVE', expectedVersion: 0 }), 409, 'ACTIVE_TRIP_EXISTS');
  });

  it("answers another user's trip and a malformed id with 404", async () => {
    const active = await activeTrip();
    await expectAppError(service.transition(USER_B, active.id, { to: 'PAUSED', expectedVersion: 1 }), 404, 'NOT_FOUND');
    await expectAppError(service.getLive(USER_B, active.id), 404, 'NOT_FOUND');
    await expectAppError(service.getLive(USER_A, 'not-a-uuid'), 404, 'NOT_FOUND');
    expect(fake.rows[0].status).toBe('ACTIVE');
  });

  it('pause keeps the last location; resume keeps the start time', async () => {
    const active = await activeTrip();
    await service.recordLocation(USER_A, active.id, fix());
    now = new Date(T0.getTime() + 60_000);
    const { trip: paused } = await service.transition(USER_A, active.id, { to: 'PAUSED', expectedVersion: 1 });
    expect(paused.lastLocation).not.toBeNull();
    expect(paused.pausedAt).toBe(now.toISOString());
    const { trip: resumed } = await service.transition(USER_A, active.id, { to: 'ACTIVE', expectedVersion: 2 });
    expect(resumed).toMatchObject({ status: 'ACTIVE', pausedAt: null, startedAt: STARTED.toISOString(), stateVersion: 3 });
  });

  it('completing and cancelling clear the stored location and set the end time', async () => {
    const active = await activeTrip();
    await service.recordLocation(USER_A, active.id, fix());
    const { trip: done } = await service.transition(USER_A, active.id, { to: 'COMPLETED', expectedVersion: 1 });
    expect(done.lastLocation).toBeNull();
    expect(done.endedAt).toBe(T0.toISOString());
    expect(fake.rows[0]).toMatchObject({ lastLatitude: null, lastLongitude: null, lastAccuracyM: null, lastLocationAt: null });

    const other = await activeTrip(PLAN_3);
    now = new Date(T0.getTime() + 10_000);
    await service.recordLocation(USER_A, other.id, fix());
    await service.transition(USER_A, other.id, { to: 'PAUSED', expectedVersion: 1 });
    const { trip: cancelled } = await service.transition(USER_A, other.id, { to: 'CANCELLED', expectedVersion: 2 });
    expect(cancelled.lastLocation).toBeNull();
    expect(cancelled.status).toBe('CANCELLED');
  });
});

describe('legacy trip logs are not live trips', () => {
  // A completed log written by POST /trips, or a pre-0002 row that kept the column default DRAFT. ARCHITECTURE
  // section 37 allows DRAFT -> CANCELLED, so without the lifecycle guard a historical log could be relabelled.
  const legacy = (status: string) => ({
    id: 'd0d0d0d0-0000-4000-8000-0000000000d1',
    userId: USER_A,
    status,
    sourceIntentId: null,
    stateVersion: 0,
    distanceKm: 150,
    durationMinutes: 180,
    lastLatitude: null,
    lastLocationAt: null,
    lastLocationReceivedAt: null,
  });

  it.each(['DRAFT', 'COMPLETED'])('a %s legacy log answers 404 on every live endpoint and is never changed', async (status) => {
    fake.rows.push(legacy(status));
    const id = 'd0d0d0d0-0000-4000-8000-0000000000d1';
    await expectAppError(service.getLive(USER_A, id), 404, 'NOT_FOUND');
    await expectAppError(service.transition(USER_A, id, { to: 'CANCELLED', expectedVersion: 0 }), 404, 'NOT_FOUND');
    await expectAppError(service.recordLocation(USER_A, id, fix()), 404, 'NOT_FOUND');
    expect(fake.rows[0]).toMatchObject({ status, stateVersion: 0, distanceKm: 150, durationMinutes: 180 });
    expect(publisher.tripState).not.toHaveBeenCalled();
  });
});

describe('location', () => {
  it('stores only the latest fix, returns the straight-line distance and emits to the trip room', async () => {
    const active = await activeTrip();
    const result = await service.recordLocation(USER_A, active.id, fix());
    expect(result).toMatchObject({ accepted: true, reason: null });
    expect(result.lastLocation).toMatchObject({ latitude: 18.6, longitude: 73.7, accuracyM: 12, receivedAt: T0.toISOString() });
    expect(publisher.tripLocation).toHaveBeenCalledWith(active.id, expect.objectContaining({ tripId: active.id, latitude: 18.6 }));
    const live = await service.getLive(USER_A, active.id);
    expect(live.straightLineKmToDestination).toBeGreaterThan(0);
  });

  it('rejects future timestamps and fixes older than two minutes (422), before touching the database', async () => {
    const active = await activeTrip();
    const finds = fake.db.trip.findFirst as unknown as ReturnType<typeof vi.fn>;
    const before = finds.mock.calls.length;
    await expectAppError(
      service.recordLocation(USER_A, active.id, fix({ recordedAt: new Date(now.getTime() + 60_000).toISOString() })),
      422,
      'LOCATION_IN_FUTURE'
    );
    await expectAppError(
      service.recordLocation(USER_A, active.id, fix({ recordedAt: new Date(now.getTime() - 121_000).toISOString() })),
      422,
      'STALE_LOCATION'
    );
    expect(finds.mock.calls.length).toBe(before);
  });

  it('ignores a duplicate or older fix (NOT_NEWER) and a fix within 5 s of the last accepted one (THROTTLED)', async () => {
    const active = await activeTrip();
    const first = fix();
    await service.recordLocation(USER_A, active.id, first);
    now = new Date(T0.getTime() + 10_000);
    expect(await service.recordLocation(USER_A, active.id, first)).toMatchObject({ accepted: false, reason: 'NOT_NEWER' });
    await service.recordLocation(USER_A, active.id, fix({ recordedAt: new Date(now.getTime() - 500).toISOString() }));
    now = new Date(now.getTime() + 2_000);
    const soon = await service.recordLocation(USER_A, active.id, fix({ recordedAt: new Date(now.getTime() - 100).toISOString() }));
    expect(soon).toMatchObject({ accepted: false, reason: 'THROTTLED' });
    now = new Date(now.getTime() + 5_000);
    const later = await service.recordLocation(USER_A, active.id, fix({ latitude: 18.7, recordedAt: new Date(now.getTime() - 100).toISOString() }));
    expect(later).toMatchObject({ accepted: true });
    expect(publisher.tripLocation).toHaveBeenCalledTimes(3);
  });

  it('an ignored fix (throttled or not newer) changes nothing: no timestamps, no updatedAt, no version', async () => {
    const active = await activeTrip();
    await service.recordLocation(USER_A, active.id, fix());
    const before = { ...fake.rows[0] };
    now = new Date(T0.getTime() + 2_000);
    expect(await service.recordLocation(USER_A, active.id, fix({ latitude: 18.9, recordedAt: new Date(now.getTime() - 100).toISOString() }))).toMatchObject({
      accepted: false,
      reason: 'THROTTLED',
    });
    expect(await service.recordLocation(USER_A, active.id, fix({ recordedAt: new Date(T0.getTime() - 5_000).toISOString() }))).toMatchObject({
      accepted: false,
      reason: 'NOT_NEWER',
    });
    expect(fake.rows[0]).toEqual(before);
    expect(publisher.tripLocation).toHaveBeenCalledTimes(1);
  });

  it('a device time before the trip started is refused (422), whatever the client claims', async () => {
    const active = await activeTrip();
    await expectAppError(
      service.recordLocation(USER_A, active.id, fix({ recordedAt: new Date(STARTED.getTime() - 1).toISOString() })),
      422,
      'STALE_LOCATION'
    );
    expect(fake.rows[0].lastLatitude).toBeNull();
  });

  it('timezone offsets are compared as instants: a future time written with an offset is still refused', async () => {
    const active = await activeTrip();
    // 10:01:00+05:30 is 04:31 UTC (in the past here, refused as stale); 15:31:00+05:30 is 10:01 UTC (future).
    await expectAppError(service.recordLocation(USER_A, active.id, fix({ recordedAt: '2026-11-02T15:31:00+05:30' })), 422, 'LOCATION_IN_FUTURE');
    await expectAppError(service.recordLocation(USER_A, active.id, fix({ recordedAt: '2026-11-02T10:01:00+05:30' })), 422, 'STALE_LOCATION');
  });

  it('a paused trip keeps its last fix (shown as last known) but accepts no new one', async () => {
    const active = await activeTrip();
    await service.recordLocation(USER_A, active.id, fix());
    await service.transition(USER_A, active.id, { to: 'PAUSED', expectedVersion: 1 });
    now = new Date(T0.getTime() + 30_000);
    await expectAppError(service.recordLocation(USER_A, active.id, fix({ recordedAt: new Date(now.getTime() - 100).toISOString() })), 409, 'TRIP_NOT_ACTIVE');
    const live = await service.getLive(USER_A, active.id);
    expect(live.status).toBe('PAUSED');
    expect(live.lastLocation).toMatchObject({ latitude: 18.6, recordedAt: new Date(T0.getTime() - 1000).toISOString() });
  });

  it('concurrent posts: at most one is accepted', async () => {
    const active = await activeTrip();
    const results = await Promise.all([
      service.recordLocation(USER_A, active.id, fix({ recordedAt: new Date(now.getTime() - 900).toISOString() })),
      service.recordLocation(USER_A, active.id, fix({ recordedAt: new Date(now.getTime() - 800).toISOString() })),
    ]);
    expect(results.filter((r) => r.accepted)).toHaveLength(1);
  });

  it('accepts location only while ACTIVE (planned and paused trips are 409)', async () => {
    const { trip } = await service.startFromPlan(actorA, { intentSessionId: PLAN_1 });
    await expectAppError(service.recordLocation(USER_A, trip.id, fix()), 409, 'TRIP_NOT_ACTIVE');
    await service.transition(USER_A, trip.id, { to: 'ACTIVE', expectedVersion: 0 });
    await service.transition(USER_A, trip.id, { to: 'PAUSED', expectedVersion: 1 });
    await expectAppError(service.recordLocation(USER_A, trip.id, fix()), 409, 'TRIP_NOT_ACTIVE');
  });

  it('rejects unparseable location timestamps with 422 INVALID_LOCATION_TIME before touching the database', async () => {
    const active = await activeTrip();
    const finds = fake.db.trip.findFirst as unknown as ReturnType<typeof vi.fn>;
    const before = finds.mock.calls.length;
    await expectAppError(
      service.recordLocation(USER_A, active.id, fix({ recordedAt: 'not-a-timestamp' })),
      422,
      'INVALID_LOCATION_TIME'
    );
    expect(finds.mock.calls.length).toBe(before);
  });

  it("never writes to another user's trip", async () => {
    const active = await activeTrip();
    await expectAppError(service.recordLocation(USER_B, active.id, fix()), 404, 'NOT_FOUND');
    expect(fake.rows[0].lastLatitude).toBeNull();
  });
});
