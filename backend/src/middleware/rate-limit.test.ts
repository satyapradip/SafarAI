import { describe, it, expect, vi, beforeAll, afterEach } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import type { Express, Request } from 'express';
import { createApp } from '../app.js';
import { config } from '../config/index.js';
import { mockSosPersistence } from '../db/__fixtures__/fake-sos-prisma.js';
import { RATE_LIMIT_POLICIES, clientAddressKey, rateLimitKey } from './rate-limit.middleware.js';

// Hermetic: no Redis connection from importing the app. Vitest hoists vi.mock above the imports.
vi.mock('../db/redis.js', () => ({
  redis: { get: async () => null, set: async () => 'OK', del: async () => 0, exists: async () => 0, isConnected: false },
}));

// R1-D: per-endpoint budgets through the real routes. Requests that fail validation still count, so the
// budgets are exhausted without any provider, LLM or database call.

const USER_A = 'aaaaaaaa-0000-4000-8000-00000000000a';
const USER_B = 'bbbbbbbb-0000-4000-8000-00000000000b';
const token = (sub: string) => `Bearer ${jwt.sign({ sub, role: 'TRAVELER' }, config.JWT_SECRET, { expiresIn: '5m' })}`;
const sosBody = { latitude: 18.78, longitude: 73.3, vehicleMode: 'EV' };

let app: Express;
beforeAll(() => {
  app = createApp();
});

/** Sends `count` requests; returns their statuses. */
async function burst(count: number, send: () => request.Test): Promise<number[]> {
  const statuses: number[] = [];
  for (let i = 0; i < count; i++) statuses.push((await send()).status);
  return statuses;
}

function expectSafeLimitResponse(res: request.Response) {
  expect(res.status).toBe(429);
  expect(res.body).toEqual({
    success: false,
    error: { code: 'RATE_LIMITED', message: 'Too many requests. Please wait before trying again.', timestamp: expect.any(String) },
    meta: expect.any(Object),
  });
  expect(JSON.stringify(res.body)).not.toMatch(/ip:|user:|127\.0\.0\.1|::1|stack|windowMs|limit/);
}

describe('R1-D: sensitive endpoints have their own budgets', () => {
  it.each([
    ['login', RATE_LIMIT_POLICIES.login.limit, () => request(app).post('/api/v1/auth/login').send({})],
    ['register', RATE_LIMIT_POLICIES.register.limit, () => request(app).post('/api/v1/auth/register').send({})],
    ['refresh', RATE_LIMIT_POLICIES.refresh.limit, () => request(app).post('/api/v1/auth/refresh')],
    ['copilot query', RATE_LIMIT_POLICIES.copilot.limit, () => request(app).post('/api/v1/copilot/query').send({})],
    ['route planning', RATE_LIMIT_POLICIES.planning.limit, () => request(app).post('/api/v1/routes/plan').send({})],
    ['itinerary planning', RATE_LIMIT_POLICIES.itinerary.limit, () => request(app).post('/api/v1/itinerary/plan').send({})],
    ['corridor weather', RATE_LIMIT_POLICIES.corridorLookup.limit, () => request(app).get('/api/v1/itinerary/weather')],
  ] as const)('%s: requests within the budget pass, the next is 429 with a safe body', async (_label, limit, send) => {
    const within = await burst(limit, send);
    expect(within).not.toContain(429);

    expectSafeLimitResponse(await send());
  });

  it('route calculation shares the planning budget with route planning', async () => {
    // The previous test exhausted `planning` for this client.
    const res = await request(app).post('/api/v1/routes/calculate').send({});
    expect(res.status).toBe(429);
  });

  it('an X-Forwarded-For header cannot buy a fresh budget (no proxy is trusted by default)', async () => {
    const res = await request(app).post('/api/v1/auth/login').set('X-Forwarded-For', '203.0.113.9').send({});
    expect(res.status).toBe(429);
  });
});

describe('R1-D: SOS budget is per verified user', () => {
  afterEach(() => vi.restoreAllMocks());

  it('a user within the budget records incidents; past it gets 429; another user is unaffected', async () => {
    mockSosPersistence();
    const within = await burst(RATE_LIMIT_POLICIES.sos.limit, () =>
      request(app).post('/api/v1/sos').set('Authorization', token(USER_A)).send(sosBody)
    );
    expect(within.every((s) => s === 201)).toBe(true);

    expectSafeLimitResponse(await request(app).post('/api/v1/sos').set('Authorization', token(USER_A)).send(sosBody));
    // A client-supplied identity does not move the request to someone else's budget.
    const spoofed = await request(app)
      .post('/api/v1/sos')
      .set('Authorization', token(USER_A))
      .set('X-User-Id', USER_B)
      .send({ ...sosBody, userId: USER_B });
    expect(spoofed.status).toBe(429);

    expect((await request(app).post('/api/v1/sos').set('Authorization', token(USER_B)).send(sosBody)).status).toBe(201);
  });

  it('an unauthenticated SOS request is refused before the limiter (it never consumes a budget)', async () => {
    expect((await request(app).post('/api/v1/sos').send(sosBody)).status).toBe(401);
  });
});

describe('R1-D: public read-only endpoints are not rate limited', () => {
  it('helplines stay available well past any budget', async () => {
    const statuses = await burst(80, () => request(app).get('/api/v1/sos/helplines'));
    expect(new Set(statuses)).toEqual(new Set([200]));
  });
});

describe('R1-D: rate-limit key', () => {
  const req = (fields: Partial<Request>) => fields as Request;

  it('uses the verified user only, never body, query or header identity', () => {
    expect(rateLimitKey(req({ user: { sub: USER_A, email: '', role: 'TRAVELER' }, ip: '198.51.100.1' }))).toBe(`user:${USER_A}`);
    expect(
      rateLimitKey(req({ ip: '198.51.100.1', body: { userId: USER_B }, query: { userId: USER_B }, headers: { 'x-user-id': USER_B } }))
    ).toBe('ip:198.51.100.1');
  });

  it('groups an IPv6 client by its /64 and unwraps IPv4-mapped addresses', () => {
    expect(clientAddressKey('2001:db8:1:2:aaaa::1')).toBe(clientAddressKey('2001:db8:1:2:bbbb:cccc:dddd:eeee'));
    expect(clientAddressKey('2001:db8:1:2::1')).not.toBe(clientAddressKey('2001:db8:1:3::1'));
    expect(clientAddressKey('::1')).toBe('ip6:0:0:0:0::/64');
    expect(clientAddressKey('::ffff:127.0.0.1')).toBe('ip:127.0.0.1');
    expect(clientAddressKey(undefined)).toBe('ip:unknown');
  });
});
