import { describe, it, expect, vi, afterEach, beforeAll, beforeEach } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import type { Express } from 'express';
import { createApp } from '../app.js';
import { config } from '../config/index.js';
import { prisma } from '../db/prisma.js';
import { redis } from '../db/redis.js';
import { aiPlanningService } from '../services/ai-planning.service.js';
import { expenseService } from '../services/expense.service.js';
import { ResilientRoutingProvider } from '../domain/routing/resilient-routing-provider.js';

// Hermetic in-memory Redis: no connection from importing the app. Vitest hoists vi.mock above the imports.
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

// R1-B: route planning and trip ownership, end to end through the HTTP routes with real signed tokens.
// Prisma is replaced by an in-memory store that evaluates the `where` filters the services send, and
// Redis by an in-memory map, so these tests prove which resources a caller can reach.

const USER_A = 'aaaaaaaa-0000-4000-8000-00000000000a';
const USER_B = 'bbbbbbbb-0000-4000-8000-00000000000b';
const VEH_A = 'a0a0a0a0-0000-4000-8000-0000000000a1';
const VEH_B = 'b0b0b0b0-0000-4000-8000-0000000000b1';
const TRIP_A = 'a1a1a1a1-0000-4000-8000-0000000000a1';
const TRIP_B = 'b1b1b1b1-0000-4000-8000-0000000000b1';

type Row = Record<string, unknown>;

const vehicleRow = (id: string, userId: string): Row => ({
  id,
  userId,
  fleetId: null,
  make: 'Tata',
  model: 'Nexon EV',
  batteryCapacityKwh: 40.5,
  usableCapacityKwh: 38,
  baseConsumptionKwhKm: 0.15,
  currentSocPercent: 80,
  odometerKm: 1000,
  createdAt: new Date('2026-01-01'),
});

const tripRow = (id: string, userId: string, vehicleId: string): Row => ({
  id,
  userId,
  vehicleId,
  status: 'COMPLETED',
  startLocationName: 'Origin',
  endLocationName: 'Destination',
  createdAt: new Date('2026-02-01'),
  updatedAt: new Date('2026-02-01'),
  journalNote: null,
});

const vehicles: Row[] = [vehicleRow(VEH_A, USER_A), vehicleRow(VEH_B, USER_B)];
const trips: Row[] = [tripRow(TRIP_A, USER_A, VEH_A), tripRow(TRIP_B, USER_B, VEH_B)];

/** Evaluates the equality / AND / OR filters the services use. Anything else fails loudly. */
function matches(row: Row, where: unknown): boolean {
  if (where === undefined) return true;
  if (typeof where !== 'object' || where === null) throw new Error('unsupported filter');
  return Object.entries(where).every(([key, condition]) => {
    if (key === 'AND' && Array.isArray(condition)) return condition.every((w) => matches(row, w));
    if (key === 'OR' && Array.isArray(condition)) return condition.some((w) => matches(row, w));
    if (typeof condition === 'object' && condition !== null) throw new Error(`unsupported filter on ${key}`);
    return row[key] === condition;
  });
}

const token = (sub: string) =>
  `Bearer ${jwt.sign({ sub, email: `${sub}@test.invalid`, role: 'TRAVELER', fleetId: null }, config.JWT_SECRET, { expiresIn: '5m' })}`;
const asA = token(USER_A);
const asB = token(USER_B);

const routeBody = {
  origin: { latitude: 19.07, longitude: 72.87 },
  destination: { latitude: 18.52, longitude: 73.85 },
  ambientTemperatureC: 28,
  hvacActive: true,
  targetCabinTempC: 22,
  payloadKg: 150,
};
const explicitVehicleFacts = { batteryCapacityKwh: 40, baseConsumptionKwhKm: 0.15, currentSocPercent: 80 };

const tripBody = (vehicleId: string) => ({
  vehicleId,
  startLocationName: 'Mumbai',
  endLocationName: 'Pune',
  startLatitude: 19.07,
  startLongitude: 72.87,
  endLatitude: 18.52,
  endLongitude: 73.85,
  distanceKm: 150,
  durationMinutes: 180,
  energyUsedKwh: 22,
  avgSpeedKmh: 50,
  costIncurred: 400,
  iceCostBaseline: 1200,
  co2SavedKg: 20,
});

const intentBody = {
  mode: 'PETROL',
  origin: { name: 'Mumbai', latitude: 19.07, longitude: 72.87 },
  destination: { name: 'Pune', latitude: 18.52, longitude: 73.85 },
  startDate: '2026-11-15',
};

const expenseBody = {
  title: 'Toll',
  amount: 200,
  category: 'TOLL',
  paidByTravelerId: 't1',
  paidByTravelerName: 'Traveler One',
  shares: [{ travelerId: 't1', travelerName: 'Traveler One', shareAmount: 200 }],
};

const completeBody = { distanceKm: 150, durationMinutes: 180 };

const ITINERARY_FIXTURE = { tripId: 'ignored', marker: 'PLANNED_ITINERARY' };

let app: Express;
let db: {
  vehicleFindFirst: ReturnType<typeof vi.fn>;
  vehicleUpdate: ReturnType<typeof vi.fn>;
  tripFindFirst: ReturnType<typeof vi.fn>;
  tripCreate: ReturnType<typeof vi.fn>;
  tripUpdate: ReturnType<typeof vi.fn>;
};
let planItinerary: ReturnType<typeof vi.spyOn>;
let routing: ReturnType<typeof vi.spyOn>;

beforeAll(() => {
  app = createApp();
});

beforeEach(() => {
  const storedExpenses: Row[] = [];
  const tripRows = trips.map((trip) => ({ ...trip }));
  (redis as unknown as { store: Map<string, string> }).store.clear();
  db = {
    vehicleFindFirst: vi.fn(async (args: { where?: unknown }) => vehicles.find((v) => matches(v, args.where)) ?? null),
    vehicleUpdate: vi.fn(async (args: { where: { id: string; userId: string } }) => ({
      count: vehicles.filter((v) => matches(v, args.where)).length,
    })),
    tripFindFirst: vi.fn(async (args: { where?: unknown }) => tripRows.find((t) => matches(t, args.where)) ?? null),
    tripCreate: vi.fn(async (args: { data: Row }) => ({
      id: 'c0c0c0c0-0000-4000-8000-0000000000c1',
      createdAt: new Date(),
      ...args.data,
      vehicle: vehicles.find((v) => v.id === args.data.vehicleId),
    })),
    tripUpdate: vi.fn(async (args: { where: { id: string; userId: string }; data: Row }) => {
      const trip = tripRows.find((row) => matches(row, args.where));
      if (!trip) return null;
      Object.assign(trip, args.data);
      return trip;
    }),
  };
  vi.spyOn(prisma.tripExpense, 'create').mockImplementation((async ({ data }: { data: { trip: { connect: { id: string; userId: string } }; id: string; details: unknown; createdAt: Date } }) => {
    const trip = tripRows.find((row) => matches(row, data.trip.connect));
    if (!trip) throw new Error('Fixture trip missing');
    const row = { id: data.id, tripId: trip.id, details: data.details, createdAt: data.createdAt };
    storedExpenses.push(row);
    return row;
  }) as never);
  const matchesExpense = (row: Row, where: { tripId: string; trip: { userId: string }; id?: string }) =>
    row.tripId === where.tripId && (where.id === undefined || row.id === where.id) &&
    tripRows.some((trip) => trip.id === row.tripId && trip.userId === where.trip.userId);
  vi.spyOn(prisma.tripExpense, 'findMany').mockImplementation((async ({ where }: { where: Parameters<typeof matchesExpense>[1] }) =>
    storedExpenses.filter((row) => matchesExpense(row, where))) as never);
  vi.spyOn(prisma.tripExpense, 'deleteMany').mockImplementation((async ({ where }: { where: Parameters<typeof matchesExpense>[1] }) => {
    const index = storedExpenses.findIndex((row) => matchesExpense(row, where));
    return { count: index < 0 ? 0 : storedExpenses.splice(index, 1).length };
  }) as never);
  vi.spyOn(prisma.vehicle, 'findFirst').mockImplementation(db.vehicleFindFirst as never);
  vi.spyOn(prisma, '$transaction').mockImplementation((async (run: (tx: unknown) => unknown) => run({
    $queryRaw: async () => [{ id: TRIP_A }], vehicle: { updateMany: db.vehicleUpdate },
    trip: { create: db.tripCreate, findFirst: db.tripFindFirst, update: db.tripUpdate },
  })) as never);
  vi.spyOn(prisma.trip, 'findFirst').mockImplementation(db.tripFindFirst as never);
  vi.spyOn(prisma.trip, 'create').mockImplementation(db.tripCreate as never);
  vi.spyOn(prisma.trip, 'update').mockImplementation(db.tripUpdate as never);
  planItinerary = vi.spyOn(aiPlanningService, 'planItinerary').mockResolvedValue({ ...ITINERARY_FIXTURE } as never);
  // Planning stops at the routing boundary: reaching it proves the vehicle authorization passed.
  routing = vi.spyOn(ResilientRoutingProvider, 'getRouteWithElevations').mockRejectedValue(new Error('routing stubbed'));
});

afterEach(() => {
  vi.restoreAllMocks();
});

const expectNotFound = (res: request.Response) => {
  expect(res.status).toBe(404);
  expect(res.body.success).toBe(false);
  expect(res.body.error.code).toBe('NOT_FOUND');
};

/** Creates an intent session through the API, as `auth` (or as a guest). */
async function createIntent(auth?: string): Promise<string> {
  const req = request(app).post('/api/v1/trips/intent');
  const res = await (auth ? req.set('Authorization', auth) : req).send(intentBody);
  expect(res.status).toBe(200);
  return res.body.data.sessionId as string;
}

describe('R1-B: route planning uses only vehicles the caller may access', () => {
  it('User A cannot plan with User B\'s vehicle', async () => {
    const res = await request(app).post('/api/v1/routes/plan').set('Authorization', asA).send({ ...routeBody, vehicleId: VEH_B });

    expectNotFound(res);
    expect(routing).not.toHaveBeenCalled();
    expect(db.vehicleFindFirst).toHaveBeenCalledWith({ where: { AND: [{ id: VEH_B }, { userId: USER_A }] } });
  });

  it('a guest cannot plan with a stored vehicle, and no vehicle is queried', async () => {
    const res = await request(app).post('/api/v1/routes/plan').send({ ...routeBody, vehicleId: VEH_A });

    expect(res.status).toBe(401);
    expect(db.vehicleFindFirst).not.toHaveBeenCalled();
    expect(routing).not.toHaveBeenCalled();
  });

  it('a malformed vehicleId is rejected before any database access', async () => {
    const res = await request(app).post('/api/v1/routes/plan').set('Authorization', asA).send({ ...routeBody, vehicleId: 'not-a-uuid' });

    expect(res.status).toBe(400);
    expect(db.vehicleFindFirst).not.toHaveBeenCalled();
  });

  it('the owner plans with their own vehicle (authorization passes to the routing boundary)', async () => {
    // R1-G5 (D5): the starting SOC is always entered for the trip; the stored value is never used.
    await request(app).post('/api/v1/routes/plan').set('Authorization', asA).send({ ...routeBody, vehicleId: VEH_A, currentSocPercent: 70 });

    expect(routing).toHaveBeenCalledTimes(1);
  });

  it('the owner\'s own vehicle without an explicit SOC is 400 EV_INPUT_REQUIRED, never the stored 80 %', async () => {
    const res = await request(app).post('/api/v1/routes/plan').set('Authorization', asA).send({ ...routeBody, vehicleId: VEH_A });

    expect(res.status).toBe(400);
    expect(res.body.error.details).toEqual({ reason: 'EV_INPUT_REQUIRED', missing: ['currentSocPercent'] });
    expect(routing).not.toHaveBeenCalled();
  });

  it('a guest may still plan with explicit vehicle facts (public operation, no stored resource)', async () => {
    await request(app).post('/api/v1/routes/plan').send({ ...routeBody, ...explicitVehicleFacts });

    expect(db.vehicleFindFirst).not.toHaveBeenCalled();
    expect(routing).toHaveBeenCalledTimes(1);
  });

  it('a failed vehicle lookup is 503, never planning on assumed facts', async () => {
    db.vehicleFindFirst.mockRejectedValue(new Error('db down'));

    const res = await request(app).post('/api/v1/routes/plan').set('Authorization', asA).send({ ...routeBody, vehicleId: VEH_A });

    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe('VEHICLES_UNAVAILABLE');
    expect(routing).not.toHaveBeenCalled();
  });
});

describe('R1-B: trip creation attaches only the caller\'s own vehicle', () => {
  it('User A cannot create a trip on User B\'s vehicle, and B\'s odometer is untouched', async () => {
    const res = await request(app).post('/api/v1/trips').set('Authorization', asA).send(tripBody(VEH_B));

    expectNotFound(res);
    expect(db.tripCreate).not.toHaveBeenCalled();
    expect(db.vehicleUpdate).toHaveBeenCalledWith(expect.objectContaining({ where: { id: VEH_B, userId: USER_A } }));
  });

  it('the owner creates a trip on their own vehicle', async () => {
    const res = await request(app).post('/api/v1/trips').set('Authorization', asA).send(tripBody(VEH_A));

    expect(res.status).toBe(201);
    expect(db.tripCreate).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ userId: USER_A, vehicleId: VEH_A }) }));
    expect(db.vehicleUpdate).toHaveBeenCalledWith(expect.objectContaining({ where: { id: VEH_A, userId: USER_A } }));
  });

  it('a failed owner-scoped vehicle write is 503 and creates no trip', async () => {
    db.vehicleUpdate.mockRejectedValue(new Error('db down'));

    const res = await request(app).post('/api/v1/trips').set('Authorization', asA).send(tripBody(VEH_A));

    expect(res.status).toBe(503);
    expect(db.tripCreate).not.toHaveBeenCalled();
  });
});

describe('saved trip detail and pagination', () => {
  it('returns an owned saved record and gives the same 404 to other users and guests', async () => {
    db.tripFindFirst.mockImplementation(async (args: { where: unknown }) =>
      matches({ id: TRIP_A, userId: USER_A }, args.where)
        ? { ...tripBody(VEH_A), id: TRIP_A, userId: USER_A, status: 'COMPLETED', createdAt: new Date() }
        : null
    );
    const url = `/api/v1/trips/${TRIP_A}`;
    const result = await request(app).get(url).set('Authorization', asA);
    expect(result.status).toBe(200);
    expect(result.body.data).toMatchObject({ id: TRIP_A, status: 'COMPLETED', durationMinutes: 180 });
    expectNotFound(await request(app).get(url).set('Authorization', asB));
    expectNotFound(await request(app).get(url));
  });

  it('validates a requested page before touching storage', async () => {
    const list = vi.spyOn(prisma.trip, 'findMany').mockResolvedValue([]);
    expect((await request(app).get('/api/v1/trips?limit=0').set('Authorization', asA)).status).toBe(400);
    expect(list).not.toHaveBeenCalled();
    expect((await request(app).get('/api/v1/trips?limit=2&offset=1').set('Authorization', asA)).status).toBe(200);
    expect(list).toHaveBeenCalledWith(expect.objectContaining({ where: { userId: USER_A }, take: 2, skip: 1 }));
  });
});

describe('R1-B: intent sessions and itineraries belong to their creator', () => {
  it('new session ids are unguessable (random UUID), not time-based', async () => {
    const sessionId = await createIntent(asA);

    expect(sessionId).toMatch(/^intent_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });

  it('User A cannot read User B\'s intent session; a guest cannot either', async () => {
    const sessionId = await createIntent(asB);

    expectNotFound(await request(app).get(`/api/v1/trips/intent/${sessionId}`).set('Authorization', asA));
    expectNotFound(await request(app).get(`/api/v1/trips/intent/${sessionId}`));
    const own = await request(app).get(`/api/v1/trips/intent/${sessionId}`).set('Authorization', asB);
    expect(own.status).toBe(200);
    expect(own.body.data.sessionId).toBe(sessionId);
    // The stored owner is internal; it never reaches the response.
    expect(JSON.stringify(own.body)).not.toContain(USER_B);
  });

  it('User A cannot read or generate User B\'s itinerary, and B\'s cached itinerary is never returned', async () => {
    const sessionId = await createIntent(asB);
    const ownRes = await request(app).get(`/api/v1/trips/${sessionId}`).set('Authorization', asB);
    expect(ownRes.status).toBe(200);
    expect(ownRes.body.data.marker).toBe('PLANNED_ITINERARY');
    planItinerary.mockClear();

    const res = await request(app).get(`/api/v1/trips/${sessionId}`).set('Authorization', asA);

    expectNotFound(res);
    expect(JSON.stringify(res.body)).not.toContain('PLANNED_ITINERARY');
    expect(planItinerary).not.toHaveBeenCalled();
  });

  it('User A cannot plan an itinerary from User B\'s intent session', async () => {
    const sessionId = await createIntent(asB);

    const res = await request(app).post('/api/v1/itinerary/plan').set('Authorization', asA).send({ intentSessionId: sessionId });

    expectNotFound(res);
    expect(planItinerary).not.toHaveBeenCalled();
  });

  it('a stored value without a recorded owner (legacy or tampered) is treated as absent', async () => {
    const legacyId = 'intent_1700000000000_abc123';
    (redis as unknown as { store: Map<string, string> }).store.set(
      `trip_intent:${legacyId}`,
      JSON.stringify({ sessionId: legacyId, intent: intentBody })
    );
    (redis as unknown as { store: Map<string, string> }).store.set(`trip_itinerary:${legacyId}`, JSON.stringify(ITINERARY_FIXTURE));

    expectNotFound(await request(app).get(`/api/v1/trips/intent/${legacyId}`).set('Authorization', asA));
    expectNotFound(await request(app).get(`/api/v1/trips/${legacyId}`).set('Authorization', asA));
  });

  it('a guest session stays usable by whoever holds its id (guest flow), but holds no account state', async () => {
    const sessionId = await createIntent();

    expect((await request(app).get(`/api/v1/trips/intent/${sessionId}`)).status).toBe(200);
    expect((await request(app).get(`/api/v1/trips/${sessionId}`)).status).toBe(200);
    expectNotFound(await request(app).post(`/api/v1/trips/${sessionId}/expenses`).set('Authorization', asA).send(expenseBody));
  });
});

describe('R1-B: completion and summary of a stored trip are owner-only', () => {
  it('applies live-trip mileage once when the owner repeats metric completion', async () => {
    const stored = { id: TRIP_A, userId: USER_A, vehicleId: VEH_A, status: 'COMPLETED', sourceIntentId: 'intent_fixture',
      startLocationName: 'Start', endLocationName: 'End', updatedAt: new Date('2026-02-01'), odometerDistanceKm: null as unknown };
    db.tripFindFirst.mockResolvedValue(stored);
    db.tripUpdate.mockImplementation(async ({ data }: { data: { odometerDistanceKm: unknown } }) => {
      stored.odometerDistanceKm = data.odometerDistanceKm;
      return stored;
    });
    const path = `/api/v1/trips/${TRIP_A}/complete`;
    expect((await request(app).post(path).set('Authorization', asA).send(completeBody)).status).toBe(200);
    expect((await request(app).post(path).set('Authorization', asA).send(completeBody)).status).toBe(200);
    expect(db.vehicleUpdate).toHaveBeenCalledOnce();
    expect(db.vehicleUpdate.mock.calls[0][0].where).toEqual({ id: VEH_A, userId: USER_A });
    expect(String(stored.odometerDistanceKm)).toBe('150');
  });

  it('User A cannot complete User B\'s trip; nothing is written', async () => {
    const res = await request(app).post(`/api/v1/trips/${TRIP_B}/complete`).set('Authorization', asA).send(completeBody);

    expectNotFound(res);
    expect(db.tripUpdate).not.toHaveBeenCalled();
  });

  it('User A cannot read User B\'s trip summary, even after B completed it', async () => {
    expect((await request(app).post(`/api/v1/trips/${TRIP_B}/complete`).set('Authorization', asB).send(completeBody)).status).toBe(200);

    const res = await request(app).get(`/api/v1/trips/${TRIP_B}/summary`).set('Authorization', asA);

    expectNotFound(res);
    expect(JSON.stringify(res.body)).not.toContain(TRIP_B);
  });

  it('the owner completes and reads their trip', async () => {
    const complete = await request(app).post(`/api/v1/trips/${TRIP_A}/complete`).set('Authorization', asA).send(completeBody);
    const summary = await request(app).get(`/api/v1/trips/${TRIP_A}/summary`).set('Authorization', asA);

    expect(complete.status).toBe(200);
    expect(db.tripUpdate).toHaveBeenCalledWith(expect.objectContaining({ where: { id: TRIP_A, userId: USER_A } }));
    expect(summary.status).toBe(200);
    expect(summary.body.data.tripId).toBe(TRIP_A);
  });

  it.each([
    ['post', `/api/v1/trips/${TRIP_A}/complete`],
    ['get', `/api/v1/trips/${TRIP_A}/summary`],
    ['get', `/api/v1/trips/${TRIP_A}/expenses`],
    ['post', `/api/v1/trips/${TRIP_A}/expenses`],
    ['get', `/api/v1/trips/${TRIP_A}/expenses/settlement`],
    ['delete', `/api/v1/trips/${TRIP_A}/expenses/x`],
  ] as const)('%s %s requires authentication', async (method, path) => {
    const res = await request(app)[method](path).send(method === 'post' ? completeBody : undefined);

    expect(res.status).toBe(401);
    expect(db.tripFindFirst).not.toHaveBeenCalled();
  });

  it('a malformed trip id answers 404 without a database query', async () => {
    expectNotFound(await request(app).get('/api/v1/trips/not-a-uuid/summary').set('Authorization', asA));
    expectNotFound(await request(app).post('/api/v1/trips/not-a-uuid/complete').set('Authorization', asA).send(completeBody));
    expect(db.tripFindFirst).not.toHaveBeenCalled();
  });

  it('a failed trip lookup is 503, never a summary and never a write', async () => {
    db.tripFindFirst.mockRejectedValue(new Error('db down'));

    const complete = await request(app).post(`/api/v1/trips/${TRIP_A}/complete`).set('Authorization', asA).send(completeBody);
    const summary = await request(app).get(`/api/v1/trips/${TRIP_A}/summary`).set('Authorization', asA);

    for (const res of [complete, summary]) {
      expect(res.status).toBe(503);
      expect(res.body.error.code).toBe('TRIPS_UNAVAILABLE');
    }
    expect(db.tripUpdate).not.toHaveBeenCalled();
  });

  it('a failed completion write is 503, not a reported success', async () => {
    db.tripUpdate.mockRejectedValue(new Error('db down'));

    const res = await request(app).post(`/api/v1/trips/${TRIP_A}/complete`).set('Authorization', asA).send(completeBody);

    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe('TRIPS_UNAVAILABLE');
  });
});

describe('R1-B: trip expenses are scoped to the trip\'s owner', () => {
  it('rejects fractional paise and custom splits that do not balance', async () => {
    const path = `/api/v1/trips/${TRIP_A}/expenses`;
    const create = vi.spyOn(prisma.tripExpense, 'create');
    expect((await request(app).post(path).set('Authorization', asA).send({ ...expenseBody, amount: 10.001 })).status).toBe(400);
    expect((await request(app).post(path).set('Authorization', asA).send({ ...expenseBody, splitType: 'CUSTOM', amount: 210 })).status).toBe(400);
    expect(create).not.toHaveBeenCalled();
  });
  it('User A cannot read, add to, settle or delete User B\'s trip expenses', async () => {
    const added = await request(app).post(`/api/v1/trips/${TRIP_B}/expenses`).set('Authorization', asB).send(expenseBody);
    expect(added.status).toBe(201);
    const expenseId = added.body.data.id as string;

    expectNotFound(await request(app).get(`/api/v1/trips/${TRIP_B}/expenses`).set('Authorization', asA));
    expectNotFound(await request(app).get(`/api/v1/trips/${TRIP_B}/expenses/settlement`).set('Authorization', asA));
    expectNotFound(await request(app).post(`/api/v1/trips/${TRIP_B}/expenses`).set('Authorization', asA).send(expenseBody));
    expectNotFound(await request(app).delete(`/api/v1/trips/${TRIP_B}/expenses/${expenseId}`).set('Authorization', asA));

    expect((await expenseService.getSavedExpenses(TRIP_B, USER_B)).map((e) => e.id)).toEqual([expenseId]);
  });

  it('User A cannot reach expenses of User B\'s intent session', async () => {
    const sessionId = await createIntent(asB);
    expect((await request(app).post(`/api/v1/trips/${sessionId}/expenses`).set('Authorization', asB).send(expenseBody)).status).toBe(201);

    expectNotFound(await request(app).get(`/api/v1/trips/${sessionId}/expenses`).set('Authorization', asA));
  });

  it('the owner lists and deletes their trip expenses', async () => {
    const added = await request(app).post(`/api/v1/trips/${TRIP_A}/expenses`).set('Authorization', asA).send(expenseBody);
    const list = await request(app).get(`/api/v1/trips/${TRIP_A}/expenses`).set('Authorization', asA);
    const del = await request(app).delete(`/api/v1/trips/${TRIP_A}/expenses/${added.body.data.id}`).set('Authorization', asA);

    expect(list.status).toBe(200);
    expect(list.body.data.map((e: Row) => e.id)).toContain(added.body.data.id);
    expect(del.status).toBe(200);
  });

  it('a failed trip lookup is 503 and the expense store is not reached', async () => {
    db.tripFindFirst.mockRejectedValue(new Error('db down'));
    const getExpenses = vi.spyOn(expenseService, 'getSavedExpenses');

    const res = await request(app).get(`/api/v1/trips/${TRIP_A}/expenses`).set('Authorization', asA);

    expect(res.status).toBe(503);
    expect(getExpenses).not.toHaveBeenCalled();
  });
});

describe('owned trip journal', () => {
  it('saves a trimmed private note and clears it on explicit request', async () => {
    const path = `/api/v1/trips/${TRIP_A}/journal`;
    expect((await request(app).put(path).set('Authorization', asB).send({ note: 'Other account' })).status).toBe(404);
    expect((await request(app).put(path).set('Authorization', asA).send({ note: 'x'.repeat(4001) })).status).toBe(400);
    expect((await request(app).put(path).set('Authorization', asA).send({ note: ' A private trip note ' })).body.data).toEqual({ note: 'A private trip note' });
    expect((await request(app).get(path).set('Authorization', asB)).status).toBe(404);
    const read = await request(app).get(path).set('Authorization', asA);
    expect(read.body.data).toEqual({ note: 'A private trip note' });
    expect(read.headers['cache-control']).toBe('no-store');
    expect((await request(app).put(path).set('Authorization', asA).send({ note: null })).body.data).toEqual({ note: null });
  });
});
