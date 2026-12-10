import { describe, it, expect, vi, afterEach, beforeAll, beforeEach } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import type { Express } from 'express';
import { createApp } from '../app.js';
import { config } from '../config/index.js';
import { prisma } from '../db/prisma.js';

// Hermetic: no Redis connection from importing the app. Vitest hoists vi.mock above the imports.
vi.mock('../db/redis.js', () => ({
  redis: { get: async () => null, set: async () => 'OK', del: async () => 0, exists: async () => 0, isConnected: false },
}));

// R1-A: vehicle and battery ownership, end to end through the HTTP routes with real signed tokens.
// Prisma is replaced by an in-memory store that evaluates the `where` filters the services send, so these
// tests prove which rows a caller can reach, not only how the query is shaped.

const FLEET_1 = 'f1f1f1f1-0000-4000-8000-000000000001';
const FLEET_2 = 'f2f2f2f2-0000-4000-8000-000000000002';
const USER_A = 'aaaaaaaa-0000-4000-8000-00000000000a';
const USER_B = 'bbbbbbbb-0000-4000-8000-00000000000b';
const USER_C = 'cccccccc-0000-4000-8000-00000000000c'; // no vehicles
const MANAGER_1 = 'dddddddd-0000-4000-8000-0000000000d1'; // manages FLEET_1
const MANAGER_2 = 'dddddddd-0000-4000-8000-0000000000d2'; // manages FLEET_2
const STALE_MANAGER = 'eeeeeeee-0000-4000-8000-00000000000e'; // token claims FLEET_1, database says otherwise
const VEH_A = 'a0a0a0a0-0000-4000-8000-0000000000a1';
const VEH_B = 'b0b0b0b0-0000-4000-8000-0000000000b1'; // owned by USER_B, in FLEET_1

type Row = Record<string, unknown>;

const users: Row[] = [
  { id: USER_A, role: 'DRIVER', fleetId: null },
  { id: USER_B, role: 'DRIVER', fleetId: null },
  { id: USER_C, role: 'DRIVER', fleetId: null },
  { id: MANAGER_1, role: 'FLEET_MANAGER', fleetId: FLEET_1 },
  { id: MANAGER_2, role: 'FLEET_MANAGER', fleetId: FLEET_2 },
  { id: STALE_MANAGER, role: 'DRIVER', fleetId: null },
];

const vehicles: Row[] = [
  { id: VEH_A, userId: USER_A, fleetId: null, make: 'Tata', model: 'Nexon EV', year: 2023, batteryCapacityKwh: 40.5, odometerKm: 1000, createdAt: new Date('2026-01-01') },
  { id: VEH_B, userId: USER_B, fleetId: FLEET_1, make: 'MG', model: 'ZS EV', year: 2022, batteryCapacityKwh: 50.3, odometerKm: 2000, createdAt: new Date('2025-01-01') },
];

const batteryLogs: Row[] = [
  { id: 'log-b-1', vehicleId: VEH_B, sohPercent: 93.5, fastChargeCount: 12, totalChargeCycles: 140, avgTemperatureC: 31, highTempExposureHrs: 4, recordedAt: new Date('2026-06-01') },
];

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

const byCreatedAt = (a: Row, b: Row) => (a.createdAt as Date).getTime() - (b.createdAt as Date).getTime();

const token = (sub: string, role: string, fleetId: string | null = null) =>
  `Bearer ${jwt.sign({ sub, email: `${sub}@test.invalid`, role, fleetId }, config.JWT_SECRET, { expiresIn: '5m' })}`;

const asA = token(USER_A, 'TRAVELER');
const asB = token(USER_B, 'TRAVELER');
const asC = token(USER_C, 'TRAVELER');
const asManager1 = token(MANAGER_1, 'FLEET_MANAGER', FLEET_1);
const asManager2 = token(MANAGER_2, 'FLEET_MANAGER', FLEET_2);
const asStaleManager = token(STALE_MANAGER, 'FLEET_MANAGER', FLEET_1);

const validLog = { sohPercent: 90, fastChargeCount: 1, totalChargeCycles: 2, avgTemperatureC: 30, highTempExposureHrs: 0 };

let app: Express;
let store: {
  vehicleFindFirst: ReturnType<typeof vi.fn>;
  vehicleFindMany: ReturnType<typeof vi.fn>;
  vehicleUpdate: ReturnType<typeof vi.fn>;
  userFindUnique: ReturnType<typeof vi.fn>;
  logFindMany: ReturnType<typeof vi.fn>;
  logCreate: ReturnType<typeof vi.fn>;
};

beforeAll(() => {
  app = createApp();
});

beforeEach(() => {
  store = {
    vehicleFindFirst: vi.fn(async (args: { where?: unknown }) => {
      return [...vehicles].sort(byCreatedAt).find((v) => matches(v, args.where)) ?? null;
    }),
    vehicleFindMany: vi.fn(async (args: { where?: unknown; include?: unknown }) => {
      const rows = vehicles.filter((v) => matches(v, args.where));
      return args.include ? rows.map((v) => ({ ...v, batteryHealthLogs: batteryLogs.filter((l) => l.vehicleId === v.id) })) : rows;
    }),
    vehicleUpdate: vi.fn(async (args: { where: { id: string } }) => vehicles.find((v) => v.id === args.where.id)),
    userFindUnique: vi.fn(async (args: { where: { id: string } }) => {
      const user = users.find((u) => u.id === args.where.id);
      return user ? { role: user.role, fleetId: user.fleetId } : null;
    }),
    logFindMany: vi.fn(async (args: { where?: unknown }) => batteryLogs.filter((l) => matches(l, args.where))),
    logCreate: vi.fn(async (args: { data: Row }) => ({ id: 'log-new', recordedAt: new Date(), ...args.data })),
  };
  vi.spyOn(prisma.vehicle, 'findFirst').mockImplementation(store.vehicleFindFirst as never);
  vi.spyOn(prisma.vehicle, 'findMany').mockImplementation(store.vehicleFindMany as never);
  vi.spyOn(prisma.vehicle, 'update').mockImplementation(store.vehicleUpdate as never);
  vi.spyOn(prisma.user, 'findUnique').mockImplementation(store.userFindUnique as never);
  vi.spyOn(prisma.batteryHealthLog, 'findMany').mockImplementation(store.logFindMany as never);
  vi.spyOn(prisma.batteryHealthLog, 'create').mockImplementation(store.logCreate as never);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('garage response cache policy', () => {
  it.each([
    ['guest list', '', '', 200],
    ['owner list', '', asA, 200],
    ['owner detail', VEH_A, asA, 200],
    ['another traveler', VEH_B, asA, 404],
    ['missing vehicle', '99999999-0000-4000-8000-000000000099', asA, 404],
    ['unauthenticated detail', VEH_A, '', 401],
    ['fleet member vehicle', VEH_B, asManager1, 200],
    ['outside managed fleet', VEH_B, asManager2, 404],
  ] as const)('%s', async (_case, id, authorization, status) => {
    const req = request(app).get(`/api/v1/vehicles/${id}`);
    if (authorization) req.set('Authorization', authorization);
    await req.expect(status).expect('Cache-Control', 'private, no-store');
  });

  it('protects failed garage reads', async () => {
    store.vehicleFindMany.mockRejectedValue(new Error('fixture failure'));
    await request(app).get('/api/v1/vehicles').set('Authorization', asA)
      .expect(503).expect('Cache-Control', 'private, no-store');
  });
});

const expectNotFound = (res: request.Response) => {
  expect(res.status).toBe(404);
  expect(res.body.success).toBe(false);
  expect(res.body.error.code).toBe('NOT_FOUND');
};

describe('R1-A: one user cannot reach another user\'s vehicle', () => {
  it('User A cannot retrieve User B\'s vehicle by id (404, indistinguishable from a missing one)', async () => {
    const other = await request(app).get(`/api/v1/vehicles/${VEH_B}`).set('Authorization', asA);
    const missing = await request(app).get('/api/v1/vehicles/99999999-0000-4000-8000-000000000099').set('Authorization', asA);

    expectNotFound(other);
    expectNotFound(missing);
    expect(other.body.error.message).toBe(missing.body.error.message);
    expect(JSON.stringify(other.body)).not.toContain(VEH_B);
    expect(JSON.stringify(other.body)).not.toContain('ZS EV');
  });

  it('User A\'s vehicle list contains only User A\'s vehicles', async () => {
    const res = await request(app).get('/api/v1/vehicles').set('Authorization', asA);

    expect(res.status).toBe(200);
    expect(res.body.data.map((v: Row) => v.id)).toEqual([VEH_A]);
  });

  it('User A cannot retrieve User B\'s battery health or logs', async () => {
    const res = await request(app).get(`/api/v1/battery/vehicle/${VEH_B}`).set('Authorization', asA);

    expectNotFound(res);
    expect(store.logFindMany).not.toHaveBeenCalled();
    expect(JSON.stringify(res.body)).not.toContain('93.5');
  });

  it('/battery/my never falls back to another user\'s vehicle', async () => {
    const res = await request(app).get('/api/v1/battery/my').set('Authorization', asC);

    expectNotFound(res);
    expect(store.logFindMany).not.toHaveBeenCalled();
  });

  it('/battery/my returns the caller\'s own vehicle only', async () => {
    const res = await request(app).get('/api/v1/battery/my').set('Authorization', asA);

    expect(res.status).toBe(200);
    expect(res.body.data.vehicleId).toBe(VEH_A);
    // VEH_B is the oldest stored vehicle overall; it must not be chosen.
    expect(store.logFindMany).toHaveBeenCalledWith(expect.objectContaining({ where: { vehicleId: VEH_A } }));
  });

  it('User A cannot write battery telemetry to User B\'s vehicle', async () => {
    const res = await request(app).post(`/api/v1/battery/vehicle/${VEH_B}/logs`).set('Authorization', asA).send(validLog);

    expectNotFound(res);
    expect(store.logCreate).not.toHaveBeenCalled();
    expect(store.vehicleUpdate).not.toHaveBeenCalled();
  });

  it('a malformed vehicle id answers 404 without a database query', async () => {
    const res = await request(app).get('/api/v1/vehicles/not-a-uuid').set('Authorization', asA);

    expectNotFound(res);
    expect(store.vehicleFindFirst).not.toHaveBeenCalled();
  });
});

describe('R1-A: owner access keeps working', () => {
  it('the owner reads their vehicle', async () => {
    const res = await request(app).get(`/api/v1/vehicles/${VEH_A}`).set('Authorization', asA);

    expect(res.status).toBe(200);
    expect(res.body.data.id).toBe(VEH_A);
  });

  it('the owner reads battery health derived from their recorded logs', async () => {
    const res = await request(app).get(`/api/v1/battery/vehicle/${VEH_B}`).set('Authorization', asB);

    expect(res.status).toBe(200);
    expect(res.body.data.vehicleId).toBe(VEH_B);
  });

  it('a vehicle without logs reports UNKNOWN health, nothing invented', async () => {
    const res = await request(app).get(`/api/v1/battery/vehicle/${VEH_A}`).set('Authorization', asA);

    expect(res.status).toBe(200);
    expect(res.body.data.healthStatus).toBe('UNKNOWN');
  });

  it('the owner writes battery telemetry to their own vehicle', async () => {
    const res = await request(app).post(`/api/v1/battery/vehicle/${VEH_A}/logs`).set('Authorization', asA).send(validLog);

    expect(res.status).toBe(201);
    expect(store.logCreate).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ vehicleId: VEH_A }) }));
    expect(store.vehicleUpdate).toHaveBeenCalledWith(expect.objectContaining({ where: { id: VEH_A } }));
  });
});

describe('R1-A: fleet manager access is limited to the fleet the database says they manage', () => {
  it('a fleet manager reads a vehicle and its battery health in their own fleet', async () => {
    const vehicle = await request(app).get(`/api/v1/vehicles/${VEH_B}`).set('Authorization', asManager1);
    const health = await request(app).get(`/api/v1/battery/vehicle/${VEH_B}`).set('Authorization', asManager1);
    const list = await request(app).get('/api/v1/vehicles').set('Authorization', asManager1);
    const matrix = await request(app).get(`/api/v1/battery/fleet/${FLEET_1}`).set('Authorization', asManager1);

    expect(vehicle.status).toBe(200);
    expect(health.status).toBe(200);
    expect(list.body.data.map((v: Row) => v.id)).toEqual([VEH_B]);
    expect(matrix.status).toBe(200);
    expect(matrix.body.data.vehicles.map((v: Row) => v.vehicleId)).toEqual([VEH_B]);
  });

  it('a fleet manager cannot write telemetry to a fleet vehicle they do not own', async () => {
    const res = await request(app).post(`/api/v1/battery/vehicle/${VEH_B}/logs`).set('Authorization', asManager1).send(validLog);

    expectNotFound(res);
    expect(store.logCreate).not.toHaveBeenCalled();
  });

  it('a manager of another fleet cannot read this fleet or its vehicles', async () => {
    expectNotFound(await request(app).get(`/api/v1/battery/fleet/${FLEET_1}`).set('Authorization', asManager2));
    expectNotFound(await request(app).get(`/api/v1/vehicles/${VEH_B}`).set('Authorization', asManager2));
    const list = await request(app).get('/api/v1/vehicles').set('Authorization', asManager2);
    expect(list.body.data).toEqual([]);
  });

  it('a token\'s fleet claim alone grants nothing when the database disagrees', async () => {
    // R1-D: requireRole confirms the stored role, so the stale FLEET_MANAGER claim is refused (403) before
    // the fleet is even looked up.
    const matrix = await request(app).get(`/api/v1/battery/fleet/${FLEET_1}`).set('Authorization', asStaleManager);
    expect(matrix.status).toBe(403);
    expect(matrix.body.error.code).toBe('FORBIDDEN');
    expectNotFound(await request(app).get(`/api/v1/vehicles/${VEH_B}`).set('Authorization', asStaleManager));
    expectNotFound(await request(app).get(`/api/v1/battery/vehicle/${VEH_B}`).set('Authorization', asStaleManager));
    expect(store.vehicleFindMany).not.toHaveBeenCalledWith(expect.objectContaining({ where: { fleetId: FLEET_1 } }));
  });

  it('a driver cannot read a fleet matrix', async () => {
    const res = await request(app).get(`/api/v1/battery/fleet/${FLEET_1}`).set('Authorization', asB);

    // Rejected by requireRole before any query (401 today; R1-D moves an authenticated role refusal to 403).
    expect([401, 403]).toContain(res.status);
    expect(store.vehicleFindMany).not.toHaveBeenCalled();
  });
});

describe('R1-A: unauthenticated callers cannot enumerate stored vehicles', () => {
  it('a guest vehicle list is empty and queries nothing', async () => {
    const res = await request(app).get('/api/v1/vehicles');

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual([]);
    expect(store.vehicleFindMany).not.toHaveBeenCalled();
  });

  it('an invalid token is treated as a guest, not as a user', async () => {
    const res = await request(app).get('/api/v1/vehicles').set('Authorization', 'Bearer not-a-real-token');

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual([]);
    expect(store.vehicleFindMany).not.toHaveBeenCalled();
  });

  it.each([
    ['get', `/api/v1/vehicles/${VEH_A}`],
    ['get', `/api/v1/battery/vehicle/${VEH_A}`],
    ['get', '/api/v1/battery/my'],
    ['post', `/api/v1/battery/vehicle/${VEH_A}/logs`],
    ['get', `/api/v1/battery/fleet/${FLEET_1}`],
  ] as const)('%s %s requires authentication', async (method, path) => {
    const res = await request(app)[method](path).send(method === 'post' ? validLog : undefined);

    expect(res.status).toBe(401);
    expect(store.vehicleFindFirst).not.toHaveBeenCalled();
    expect(store.vehicleFindMany).not.toHaveBeenCalled();
    expect(store.logCreate).not.toHaveBeenCalled();
  });
});

describe('R1-A: database failures never grant access', () => {
  it('a failed vehicle lookup is 503, not data and not 404', async () => {
    store.vehicleFindFirst.mockRejectedValue(new Error('db down'));

    const vehicle = await request(app).get(`/api/v1/vehicles/${VEH_A}`).set('Authorization', asA);
    const health = await request(app).get(`/api/v1/battery/vehicle/${VEH_A}`).set('Authorization', asA);
    const my = await request(app).get('/api/v1/battery/my').set('Authorization', asA);
    const write = await request(app).post(`/api/v1/battery/vehicle/${VEH_A}/logs`).set('Authorization', asA).send(validLog);

    for (const res of [vehicle, health, my, write]) {
      expect(res.status).toBe(503);
      expect(res.body.error.code).toBe('VEHICLES_UNAVAILABLE');
    }
    expect(store.logFindMany).not.toHaveBeenCalled();
    expect(store.logCreate).not.toHaveBeenCalled();
  });

  it('a failed fleet membership check is 503 and never falls back to the token\'s fleet claim', async () => {
    store.userFindUnique.mockRejectedValue(new Error('db down'));

    const vehicle = await request(app).get(`/api/v1/vehicles/${VEH_B}`).set('Authorization', asManager1);
    const list = await request(app).get('/api/v1/vehicles').set('Authorization', asManager1);
    const matrix = await request(app).get(`/api/v1/battery/fleet/${FLEET_1}`).set('Authorization', asManager1);

    for (const res of [vehicle, list]) {
      expect(res.status).toBe(503);
      expect(res.body.error.code).toBe('VEHICLES_UNAVAILABLE');
    }
    // R1-D: the fleet route's role check (requireRole) is the first lookup to fail there.
    expect(matrix.status).toBe(503);
    expect(matrix.body.error.code).toBe('AUTH_UNAVAILABLE');
    expect(store.vehicleFindFirst).not.toHaveBeenCalled();
    expect(store.vehicleFindMany).not.toHaveBeenCalled();
  });

  it('a failed vehicle list is 503, never another user\'s vehicles', async () => {
    store.vehicleFindMany.mockRejectedValue(new Error('db down'));

    const res = await request(app).get('/api/v1/vehicles').set('Authorization', asA);

    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe('VEHICLES_UNAVAILABLE');
  });

  it('a failed battery log read after authorization is 503, not invented health', async () => {
    store.logFindMany.mockRejectedValue(new Error('db down'));

    const res = await request(app).get(`/api/v1/battery/vehicle/${VEH_B}`).set('Authorization', asB);

    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe('BATTERY_DATA_UNAVAILABLE');
  });
});
