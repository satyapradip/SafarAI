import { describe, it, expect, vi, afterEach, beforeAll, beforeEach } from 'vitest';
import request from 'supertest';
import type { Express } from 'express';
import { createApp } from '../app.js';
import { prisma } from '../db/prisma.js';
import * as redisModule from '../db/redis.js';
import type { FakeRedisConnection } from '../db/__fixtures__/fake-redis.js';
import { rateLimiters, clientAddressKey } from '../middleware/rate-limit.middleware.js';
import { dummySecret } from '../middleware/__fixtures__/dummy-credentials.js';

// Security slice (S2): with production Redis semantics (no fallback), a Redis outage makes every operation
// that needs session or trip state answer 503 STATE_STORE_UNAVAILABLE. It is never read as "not revoked",
// never answered from memory, and service resumes when Redis returns. The Redis connection is a test
// double (no network); the client under test is the real ResilientRedisClient in production mode.
vi.mock('../db/redis.js', async () => {
  const actual = await vi.importActual<typeof import('../db/redis.js')>('../db/redis.js');
  const { FakeRedisConnection } = await import('../db/__fixtures__/fake-redis.js');
  const connection = new FakeRedisConnection();
  // A short command timeout keeps the hung-Redis cases fast; production uses REDIS_COMMAND_TIMEOUT_MS.
  return { ...actual, redis: new actual.ResilientRedisClient(connection, 'none', { commandTimeoutMs: 100 }), connection };
});

vi.mock('../repositories/credentials.js', () => ({
  credentials: {
    byEmail: (email: string) => users.find(user => user.email === email),
    byId: (id: string) => users.find(user => user.id === id),
  },
}));

const connection = (redisModule as unknown as { connection: FakeRedisConnection }).connection;

type UserRow = {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  role: string;
  phoneNumber: string | null;
  fleetId: string | null;
  createdAt: Date;
  updatedAt: Date;
};

// Built at runtime (GitGuardian scans every commit for credential-shaped literals).
const PASSWORD = dummySecret('Traveler1', 'Pass');
let users: UserRow[];
let idCounter = 0;
const newId = () => `0000000${++idCounter}`.slice(-8) + '-0000-4000-8000-000000000000';

const intentBody = {
  mode: 'PETROL',
  origin: { name: 'Origin Town', latitude: 19.07, longitude: 72.87 },
  destination: { name: 'Destination Town', latitude: 18.52, longitude: 73.85 },
  startDate: '2026-11-15',
};

let app: Express;
beforeAll(() => {
  app = createApp();
});

beforeEach(async () => {
  connection.comeUp();
  connection.store.clear();
  users = [];
  vi.spyOn(prisma.user, 'findUnique').mockImplementation((async (args: { where: { id?: string; email?: string } }) =>
    users.find((u) => (args.where.id ? u.id === args.where.id : u.email === args.where.email)) ?? null) as never);
  for (const limiter of Object.values(rateLimiters)) {
    for (const key of [clientAddressKey('127.0.0.1'), clientAddressKey('::1')]) await limiter.resetKey(key);
  }
});

afterEach(() => {
  connection.comeUp();
  vi.restoreAllMocks();
});

async function storedUser(): Promise<UserRow> {
  const argon2 = await import('argon2');
  const row: UserRow = {
    id: newId(),
    name: 'Stored User',
    email: `stored${idCounter}@example.com`,
    passwordHash: await argon2.default.hash(PASSWORD),
    role: 'DRIVER',
    phoneNumber: null,
    fleetId: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
  users.push(row);
  return row;
}

const refreshCookie = (res: request.Response): string => {
  const cookie = ([] as string[]).concat(res.headers['set-cookie'] ?? []).find((c) => c.startsWith('safarai_refresh='));
  if (!cookie) throw new Error('no refresh cookie');
  return cookie.split(';')[0];
};

async function login(): Promise<{ access: string; cookie: string }> {
  const user = await storedUser();
  const res = await request(app).post('/api/v1/auth/login').send({ email: user.email, password: PASSWORD });
  expect(res.status).toBe(200);
  return { access: res.body.data.accessToken, cookie: refreshCookie(res) };
}

const me = (access: string) => request(app).get('/api/v1/auth/me').set('Authorization', `Bearer ${access}`);

/** 503 STATE_STORE_UNAVAILABLE, with nothing about the Redis connection in the body. */
function expectStoreUnavailable(res: request.Response): void {
  expect(res.status).toBe(503);
  expect(res.body.success).toBe(false);
  expect(res.body.error.code).toBe('STATE_STORE_UNAVAILABLE');
  expect(JSON.stringify(res.body)).not.toMatch(/redis:|rediss:|127\.0\.0\.1|ECONNREFUSED|Connection is closed|password/i);
}

describe('Redis outage in production: fail closed', () => {
  it('login does not need Redis and still succeeds; the issued token cannot be used until Redis is back', async () => {
    connection.goDown();
    const user = await storedUser();
    const res = await request(app).post('/api/v1/auth/login').send({ email: user.email, password: PASSWORD });
    expect(res.status).toBe(200);
    // Using it needs the revocation check, which cannot be completed.
    expectStoreUnavailable(await me(res.body.data.accessToken));
  });

  it('an authenticated request is refused with 503, never served without the revocation check', async () => {
    const { access } = await login();
    expect((await me(access)).status).toBe(200);
    connection.goDown();
    expectStoreUnavailable(await me(access));
  });

  it('a revoked session is never accepted while Redis is down, and is still refused after recovery', async () => {
    const { access, cookie } = await login();
    // Refresh-token replay revokes every session of the user (R1-D).
    expect((await request(app).post('/api/v1/auth/refresh').set('Cookie', cookie)).status).toBe(200);
    expect((await request(app).post('/api/v1/auth/refresh').set('Cookie', cookie)).status).toBe(401);
    expect((await me(access)).status).toBe(401);

    connection.goDown();
    expectStoreUnavailable(await me(access)); // not 200: an outage is not "no revocation recorded"

    connection.comeUp();
    expect((await me(access)).status).toBe(401);
  });

  it('refresh answers 503 and issues no new tokens', async () => {
    const { cookie } = await login();
    connection.goDown();
    const res = await request(app).post('/api/v1/auth/refresh').set('Cookie', cookie);
    expectStoreUnavailable(res);
    expect(res.headers['set-cookie']).toBeUndefined();
  });

  it('logout answers 503 and keeps the cookie, so the client knows the session was not ended', async () => {
    const { cookie } = await login();
    connection.goDown();
    const out = await request(app).post('/api/v1/auth/logout').set('Cookie', cookie);
    expectStoreUnavailable(out);
    expect(out.headers['set-cookie']).toBeUndefined();

    // After recovery the same logout works and the refresh token is denylisted.
    connection.comeUp();
    expect((await request(app).post('/api/v1/auth/logout').set('Cookie', cookie)).status).toBe(200);
    expect((await request(app).post('/api/v1/auth/refresh').set('Cookie', cookie)).status).toBe(401);
  });

  it('trip saving answers 503 for a guest and for a signed-in traveler (not silently downgraded to guest)', async () => {
    const { access } = await login();
    connection.goDown();
    expectStoreUnavailable(await request(app).post('/api/v1/trips/intent').send(intentBody));
    expectStoreUnavailable(await request(app).post('/api/v1/trips/intent').set('Authorization', `Bearer ${access}`).send(intentBody));
    expect(connection.store.size).toBe(0);
  });

  it('an invalid token on an optional-auth route is still treated as a guest (only outages are 503)', async () => {
    const res = await request(app).post('/api/v1/trips/intent').set('Authorization', 'Bearer not-a-token').send(intentBody);
    expect(res.status).toBe(200);
  });
});

describe('Redis hung (connection open, no replies) in production', () => {
  it('authenticated requests, refresh, logout and trip saving answer 503 promptly instead of hanging', async () => {
    const { access, cookie } = await login();
    connection.hang();
    const started = Date.now();
    expectStoreUnavailable(await me(access));
    expectStoreUnavailable(await request(app).post('/api/v1/auth/refresh').set('Cookie', cookie));
    expectStoreUnavailable(await request(app).post('/api/v1/auth/logout').set('Cookie', cookie));
    expectStoreUnavailable(await request(app).post('/api/v1/trips/intent').send(intentBody));
    expectStoreUnavailable(await request(app).post('/api/v1/trips/intent').set('Authorization', `Bearer ${access}`).send(intentBody));
    expect(Date.now() - started).toBeLessThan(5000);

    connection.unhang();
    expect((await me(access)).status).toBe(200);
  });
});

describe('Redis recovery', () => {
  it('service resumes when Redis becomes available again: auth, refresh and trip saving', async () => {
    const { access, cookie } = await login();
    connection.goDown();
    expectStoreUnavailable(await me(access));
    expectStoreUnavailable(await request(app).post('/api/v1/trips/intent').send(intentBody));

    connection.comeUp();
    expect((await me(access)).status).toBe(200);
    expect((await request(app).post('/api/v1/auth/refresh').set('Cookie', cookie)).status).toBe(200);

    const saved = await request(app).post('/api/v1/trips/intent').set('Authorization', `Bearer ${access}`).send(intentBody);
    expect(saved.status).toBe(200);
    const sessionId = saved.body.data.sessionId as string;
    const fetched = await request(app).get(`/api/v1/trips/intent/${sessionId}`).set('Authorization', `Bearer ${access}`);
    expect(fetched.status).toBe(200);
  });
});
