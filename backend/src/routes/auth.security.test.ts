import { describe, it, expect, vi, afterEach, beforeAll, beforeEach } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import type { Express } from 'express';
import { registerRequestSchema } from '@safarai/types';
import { createApp } from '../app.js';
import { config } from '../config/index.js';
import { prisma } from '../db/prisma.js';
import { authService } from '../services/auth.service.js';
import { stationController } from '../controllers/station.controller.js';
import { rateLimiters, clientAddressKey } from '../middleware/rate-limit.middleware.js';

// Hermetic in-memory Redis (refresh-token denylist, session revocation). Hoisted above the imports.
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
      setIfAbsent: async (key: string, value: string) => {
        if (store.has(key)) return false;
        store.set(key, value);
        return true;
      },
      isConnected: false,
    },
  };
});

// R1-D: registration privileges, token validation, roles and the refresh/logout session design, end to end
// through the HTTP routes. Prisma's user table is an in-memory array; argon2 hashing is real.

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

const FLEET_ID = 'f1f1f1f1-0000-4000-8000-000000000001';
const PASSWORD = 'Traveler1Pass';
let users: UserRow[];
let idCounter = 0;
let userCreate: ReturnType<typeof vi.fn>;
let userFindUnique: ReturnType<typeof vi.fn>;

vi.mock('../repositories/credentials.js', () => ({
  credentials: {
    byEmail: (email: string) => userFindUnique({ where: { email } }),
    byId: (id: string) => userFindUnique({ where: { id } }),
  },
}));

const newId = () => `0000000${++idCounter}`.slice(-8) + '-0000-4000-8000-000000000000';

let app: Express;
beforeAll(() => {
  app = createApp();
});

beforeEach(async () => {
  users = [];
  userCreate = vi.fn(async (args: { data: Omit<UserRow, 'id' | 'createdAt' | 'updatedAt'> }) => {
    const row: UserRow = { id: newId(), createdAt: new Date(), updatedAt: new Date(), ...args.data } as UserRow;
    users.push(row);
    return row;
  });
  userFindUnique = vi.fn(async (args: { where: { id?: string; email?: string }; select?: Record<string, boolean> }) => {
    const row = users.find((u) => (args.where.id ? u.id === args.where.id : u.email === args.where.email));
    if (!row) return null;
    return args.select ? Object.fromEntries(Object.keys(args.select).map((k) => [k, row[k as keyof UserRow]])) : row;
  });
  vi.spyOn(prisma.user, 'create').mockImplementation(userCreate as never);
  vi.spyOn(prisma.user, 'findUnique').mockImplementation(userFindUnique as never);
  // Budgets are covered in rate-limit.test.ts; here every test starts with a fresh one.
  for (const limiter of Object.values(rateLimiters)) {
    for (const key of [clientAddressKey('127.0.0.1'), clientAddressKey('::1')]) await limiter.resetKey(key);
  }
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const registerBody = (extra: Record<string, unknown> = {}) => ({
  name: 'Traveler One',
  email: `traveler${idCounter + 1}@example.com`,
  password: PASSWORD,
  ...extra,
});

const decode = (token: string) => jwt.decode(token) as Record<string, unknown>;
const refreshCookie = (res: request.Response): string => {
  const cookies = ([] as string[]).concat(res.headers['set-cookie'] ?? []);
  const cookie = cookies.find((c) => c.startsWith('safarai_refresh='));
  if (!cookie) throw new Error('no refresh cookie');
  return cookie.split(';')[0];
};

/** Puts a stored account in place directly (an operator-provisioned role, for example). */
async function storedUser(role: string, extra: Partial<UserRow> = {}): Promise<UserRow> {
  const argon2 = await import('argon2');
  const row: UserRow = {
    id: newId(),
    name: 'Stored User',
    email: `stored${idCounter}@example.com`,
    passwordHash: await argon2.default.hash(PASSWORD),
    role,
    phoneNumber: null,
    fleetId: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...extra,
  };
  users.push(row);
  return row;
}

const accessToken = (claims: Record<string, unknown>, options: jwt.SignOptions = { expiresIn: '5m' }, secret = config.JWT_SECRET) =>
  jwt.sign(claims, secret, options);

// ---- 1-3: self-registration privileges ---------------------------------------------------------------

describe('R1-D: self-registration can never create a privileged account', () => {
  it.each(['FLEET_MANAGER', 'SUPPORT_STAFF', 'STATION_ADMIN', 'DRIVER', 'ADMIN', 'admin', ''])(
    'role %j is rejected (400) and no account is created',
    async (role) => {
      const res = await request(app).post('/api/v1/auth/register').send(registerBody({ role }));

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
      expect(userCreate).not.toHaveBeenCalled();
    }
  );

  it('a fleetId is rejected (400) and no account is created', async () => {
    const res = await request(app).post('/api/v1/auth/register').send(registerBody({ role: 'TRAVELER', fleetId: FLEET_ID }));

    expect(res.status).toBe(400);
    expect(userCreate).not.toHaveBeenCalled();
  });

  it.each([{ permissions: ['*'] }, { isAdmin: true }, { roles: ['FLEET_MANAGER'] }, { userRole: 'SUPPORT_STAFF' }])(
    'an extra privilege field %j is rejected (400)',
    async (extra) => {
      const res = await request(app).post('/api/v1/auth/register').send(registerBody(extra));

      expect(res.status).toBe(400);
      expect(userCreate).not.toHaveBeenCalled();
    }
  );

  it('the server assigns TRAVELER even if the validated input were bypassed', async () => {
    const bypassed = { ...registerRequestSchema.parse(registerBody()), role: 'FLEET_MANAGER', fleetId: FLEET_ID };

    const { auth } = await authService.register(bypassed as never);

    expect(userCreate).toHaveBeenCalledWith({ data: expect.objectContaining({ role: 'DRIVER', fleetId: null }) });
    expect(auth.user.role).toBe('TRAVELER');
    expect(decode(auth.accessToken)).toMatchObject({ role: 'TRAVELER', fleetId: null });
  });

  it('a normal registration (as the registration page sends it) creates a TRAVELER and signs them in', async () => {
    const res = await request(app).post('/api/v1/auth/register').send(registerBody({ role: 'TRAVELER' }));

    expect(res.status).toBe(201);
    expect(userCreate).toHaveBeenCalledWith({ data: expect.objectContaining({ role: 'DRIVER', fleetId: null }) });
    expect(res.body.data.user).toMatchObject({ role: 'TRAVELER', fleetId: null });
    expect(decode(res.body.data.accessToken)).toMatchObject({ sub: res.body.data.user.id, role: 'TRAVELER', fleetId: null });
    // The refresh token is an httpOnly cookie scoped to the auth routes.
    const cookie = ([] as string[]).concat(res.headers['set-cookie'] ?? []).find((c) => c.startsWith('safarai_refresh='));
    expect(cookie).toMatch(/Max-Age=86400;/);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/Path=\/api\/v1\/auth/);
    expect(cookie).toMatch(/SameSite=Strict/i);
  });

  it('registration without a role field also creates a TRAVELER', async () => {
    const res = await request(app).post('/api/v1/auth/register').send(registerBody());

    expect(res.status).toBe(201);
    expect(res.body.data.user.role).toBe('TRAVELER');
  });

  it('a self-registered account cannot reach a fleet route even with its own token', async () => {
    const reg = await request(app).post('/api/v1/auth/register').send(registerBody({ role: 'TRAVELER' }));
    const res = await request(app).get(`/api/v1/battery/fleet/${FLEET_ID}`).set('Authorization', `Bearer ${reg.body.data.accessToken}`);

    expect(res.status).toBe(403);
  });
});

// ---- 4-5: token role from the stored account; login -----------------------------------------------------

describe('R1-D: login issues tokens from the stored account', () => {
  it('a traveler logs in; the token role and fleet come from the stored row, never from the request', async () => {
    const stored = await storedUser('DRIVER');

    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: stored.email, password: PASSWORD, role: 'SUPPORT_STAFF', fleetId: FLEET_ID });

    expect(res.status).toBe(200);
    expect(decode(res.body.data.accessToken)).toMatchObject({ sub: stored.id, role: 'TRAVELER', fleetId: null });
    expect(res.body.data.user.role).toBe('TRAVELER');
  });

  it('an operator-provisioned role is carried from the stored row', async () => {
    const stored = await storedUser('FLEET_MANAGER', { fleetId: FLEET_ID });

    const res = await request(app).post('/api/v1/auth/login').send({ email: stored.email, password: PASSWORD });

    expect(decode(res.body.data.accessToken)).toMatchObject({ role: 'FLEET_MANAGER', fleetId: FLEET_ID });
  });

  it('a wrong password and an unknown email fail identically', async () => {
    const stored = await storedUser('DRIVER');

    const wrong = await request(app).post('/api/v1/auth/login').send({ email: stored.email, password: 'Wrong1Password' });
    const unknown = await request(app).post('/api/v1/auth/login').send({ email: 'nobody@example.com', password: PASSWORD });

    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(wrong.body.error.message).toBe(unknown.body.error.message);
  });

  it('no response carries a password hash, a token secret or a stack', async () => {
    const stored = await storedUser('DRIVER');
    const login = await request(app).post('/api/v1/auth/login').send({ email: stored.email, password: PASSWORD });
    const me = await request(app).get('/api/v1/auth/me').set('Authorization', `Bearer ${login.body.data.accessToken}`);
    const reg = await request(app).post('/api/v1/auth/register').send(registerBody());
    const bad = await request(app).post('/api/v1/auth/login').send({ email: stored.email, password: 'Wrong1Password' });

    for (const res of [login, me, reg, bad]) {
      const body = JSON.stringify(res.body);
      expect(body).not.toMatch(/passwordHash|\$argon2/);
      expect(body).not.toContain(stored.passwordHash);
      expect(body).not.toContain(config.JWT_SECRET);
      expect(body).not.toContain(config.JWT_REFRESH_SECRET);
      expect(body).not.toMatch(/stack|at .*\.ts:\d+/);
    }
    expect(me.status).toBe(200);
  });

  it('a database failure during login is not reported as bad credentials or success', async () => {
    userFindUnique.mockRejectedValue(new Error('connect ECONNREFUSED 10.0.0.5:5432 password=hunter2'));

    const res = await request(app).post('/api/v1/auth/login').send({ email: 'a@example.com', password: PASSWORD });

    expect(res.status).toBe(500);
    expect(res.body.success).toBe(false);
    expect(res.body.data).toBeUndefined();
    expect(res.body.error.code).not.toBe('UNAUTHORIZED');
  });
});

// ---- 6-7: token validation and roles ----------------------------------------------------------------

describe('R1-D: access tokens are verified strictly', () => {
  let validUser: UserRow;
  beforeEach(async () => {
    validUser = await storedUser('DRIVER');
  });

  const me = (token: string) => request(app).get('/api/v1/auth/me').set('Authorization', `Bearer ${token}`);

  it('a valid traveler token works', async () => {
    const res = await me(accessToken({ sub: validUser.id, email: validUser.email, role: 'TRAVELER' }));
    expect(res.status).toBe(200);
    expect(res.body.data.id).toBe(validUser.id);
  });

  it.each([
    ['an invalid signature', () => accessToken({ sub: validUser.id, role: 'TRAVELER' }, { expiresIn: '5m' }, 'not-the-server-secret-0123456789')],
    ['an expired token', () => accessToken({ sub: validUser.id, role: 'TRAVELER' }, { expiresIn: -10 })],
    ['a missing subject', () => accessToken({ role: 'TRAVELER' })],
    ['a non-uuid subject', () => accessToken({ sub: 'user-1', role: 'TRAVELER' })],
    ['a missing role', () => accessToken({ sub: validUser.id })],
    ['an invalid role', () => accessToken({ sub: validUser.id, role: 'SUPERUSER' })],
    ['a token without expiry', () => accessToken({ sub: validUser.id, role: 'TRAVELER' }, {})],
    ['a refresh token', () => jwt.sign({ sub: validUser.id, role: 'DRIVER', jti: 'x' }, config.JWT_REFRESH_SECRET, { expiresIn: '5m' })],
    ['an unsigned (alg none) token', () => jwt.sign({ sub: validUser.id, role: 'TRAVELER' }, '', { algorithm: 'none', expiresIn: '5m' })],
    ['garbage', () => 'not.a.jwt'],
  ])('%s is rejected with 401', async (_label, token) => {
    const res = await me(token());
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  it('an expired token says so (the client refreshes)', async () => {
    const res = await me(accessToken({ sub: validUser.id, role: 'TRAVELER' }, { expiresIn: -10 }));
    expect(res.body.error.message).toBe('Access token has expired');
  });
});

describe('R1-D: role-based authorization', () => {
  const adminRoute = '/api/v1/stations/admin/mine';

  beforeEach(() => {
    vi.spyOn(stationController, 'getAdminStations').mockImplementation(async (_req, res) => {
      res.status(200).json({ success: true, data: [] });
    });
  });

  it('an authenticated user without the role gets 403, not 401', async () => {
    const traveler = await storedUser('DRIVER');
    const res = await request(app).get(adminRoute).set('Authorization', `Bearer ${accessToken({ sub: traveler.id, role: 'TRAVELER' })}`);

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
    expect(JSON.stringify(res.body)).not.toContain('STATION_ADMIN');
  });

  it('a token role the stored account does not have is refused (403)', async () => {
    const traveler = await storedUser('DRIVER');
    const res = await request(app).get(adminRoute).set('Authorization', `Bearer ${accessToken({ sub: traveler.id, role: 'STATION_ADMIN' })}`);

    expect(res.status).toBe(403);
  });

  it('an account that really has the role passes', async () => {
    const admin = await storedUser('STATION_ADMIN');
    const res = await request(app).get(adminRoute).set('Authorization', `Bearer ${accessToken({ sub: admin.id, role: 'STATION_ADMIN' })}`);

    expect(res.status).toBe(200);
  });

  it('a failed role lookup is 503, never access', async () => {
    const admin = await storedUser('STATION_ADMIN');
    userFindUnique.mockRejectedValue(new Error('db down'));
    const res = await request(app).get(adminRoute).set('Authorization', `Bearer ${accessToken({ sub: admin.id, role: 'STATION_ADMIN' })}`);

    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe('AUTH_UNAVAILABLE');
  });

  it('no token is 401', async () => {
    expect((await request(app).get(adminRoute)).status).toBe(401);
  });
});

// ---- 8: refresh and logout ----------------------------------------------------------------------------

describe('R1-D: refresh rotation, replay revocation and logout', () => {
  async function login(): Promise<{ access: string; cookie: string; user: UserRow }> {
    const user = await storedUser('DRIVER');
    const res = await request(app).post('/api/v1/auth/login').send({ email: user.email, password: PASSWORD });
    return { access: res.body.data.accessToken, cookie: refreshCookie(res), user };
  }

  const hour = 60 * 60 * 1000;
  const day = 24 * hour;
  const rotate = (cookie: string) => request(app).post('/api/v1/auth/refresh').set('Cookie', cookie);

  it('rejects both the access token and the refresh cookie at 24 idle hours even after a silent rotation', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const start = Date.now();
    const { cookie, access } = await login();
    expect(decode(access).idleUntil).toBe(start + day);
    vi.setSystemTime(start + day - 60_000);
    const silent = await rotate(cookie);
    expect(silent.status).toBe(200);
    expect(silent.headers['set-cookie'][0]).toMatch(/Max-Age=60;/);
    expect(decode(silent.body.data.accessToken).idleUntil).toBe(start + day);
    vi.setSystemTime(start + day);
    const denied = await rotate(refreshCookie(silent)).send({ activityAgeMs: 0 });
    expect(denied.status).toBe(401);
    expect(denied.headers['set-cookie']).toBeUndefined();
    const me = await request(app).get('/api/v1/auth/me').set('Authorization', 'Bearer ' + silent.body.data.accessToken);
    expect(me.status).toBe(401);
  });

  it('credits the last interaction, not the time a background rotation delivers it', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const start = Date.now();
    const { cookie } = await login();
    vi.setSystemTime(start + 23 * hour);
    const active = await rotate(cookie).send({ activityAgeMs: 120_000 });
    const deadline = start + 47 * hour - 120_000;
    expect(active.status).toBe(200);
    expect(decode(active.body.data.accessToken).idleUntil).toBe(deadline);
    vi.setSystemTime(start + 25 * hour);
    const again = await rotate(refreshCookie(active));
    expect(again.status).toBe(200);
    expect(decode(again.body.data.accessToken).idleUntil).toBe(deadline);
    vi.setSystemTime(deadline);
    expect((await rotate(refreshCookie(again))).status).toBe(401);
  });

  it('rejects a three-day-old legacy cookie and cannot extend a session using a negative age', async () => {
    const { user, cookie } = await login();
    const legacy = jwt.sign({
      sub: user.id, jti: 'legacy', iat: Math.floor((Date.now() - 3 * day) / 1000),
    }, config.JWT_REFRESH_SECRET, { expiresIn: '7d' });
    expect((await rotate('safarai_refresh=' + legacy)).status).toBe(401);
    expect((await rotate(cookie).send({ activityAgeMs: -1 })).status).toBe(400);
    expect((await rotate(cookie)).status).toBe(200);
  });

  it('refresh rotates the refresh token; the old one cannot be used again', async () => {
    const { cookie } = await login();

    const first = await request(app).post('/api/v1/auth/refresh').set('Cookie', cookie);
    expect(first.status).toBe(200);
    expect(refreshCookie(first)).not.toBe(cookie);

    const replay = await request(app).post('/api/v1/auth/refresh').set('Cookie', cookie);
    expect(replay.status).toBe(401);
  });

  it('accepts a refresh cookie from the configured browser origin', async () => {
    const { cookie } = await login();
    const result = await request(app).post('/api/v1/auth/refresh').set('Origin', config.CORS_ORIGIN).set('Cookie', cookie);
    expect(result.status).toBe(200);
  });

  it('rejects an untrusted browser origin before rotating the session', async () => {
    const { cookie } = await login();
    const rejected = await request(app).post('/api/v1/auth/refresh').set('Origin', 'https://external.example.test').set('Cookie', cookie);
    expect(rejected.status).toBe(403);
    expect((await request(app).post('/api/v1/auth/refresh').set('Cookie', cookie)).status).toBe(200);
  });

  it('a replayed refresh token revokes every session of the user, including issued access tokens', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-10-28T10:00:00Z'));
    const { cookie, access, user } = await login();
    const rotated = await request(app).post('/api/v1/auth/refresh').set('Cookie', cookie);
    const newCookie = refreshCookie(rotated);
    const newAccess = rotated.body.data.accessToken as string;

    vi.setSystemTime(new Date('2026-10-28T10:00:05Z'));
    const replay = await request(app).post('/api/v1/auth/refresh').set('Cookie', cookie);
    expect(replay.status).toBe(401);

    // Every token issued before the revocation is refused.
    expect((await request(app).post('/api/v1/auth/refresh').set('Cookie', newCookie)).status).toBe(401);
    for (const token of [access, newAccess]) {
      const res = await request(app).get('/api/v1/auth/me').set('Authorization', `Bearer ${token}`);
      expect(res.status).toBe(401);
      expect(res.body.error.message).toBe('Session has been revoked');
    }

    // Signing in again afterwards works.
    vi.setSystemTime(new Date('2026-10-28T10:00:10Z'));
    const again = await request(app).post('/api/v1/auth/login').send({ email: user.email, password: PASSWORD });
    expect((await request(app).get('/api/v1/auth/me').set('Authorization', `Bearer ${again.body.data.accessToken}`)).status).toBe(200);
  });

  it('logout revokes the refresh token; the access token stays valid until it expires (documented)', async () => {
    const { cookie, access } = await login();

    const out = await request(app).post('/api/v1/auth/logout').set('Cookie', cookie);
    expect(out.status).toBe(200);
    expect(([] as string[]).concat(out.headers['set-cookie'] ?? []).join(';')).toMatch(/safarai_refresh=;/);

    // No per-token id on access tokens: logout cannot revoke this one early (JWT_ACCESS_EXPIRES_IN, 15 min).
    expect((await request(app).get('/api/v1/auth/me').set('Authorization', `Bearer ${access}`)).status).toBe(200);

    // Presenting the logged-out refresh token again is treated as reuse (e.g. a stolen cookie): refused,
    // and every session of the user is revoked, including that access token.
    expect((await request(app).post('/api/v1/auth/refresh').set('Cookie', cookie)).status).toBe(401);
    expect((await request(app).get('/api/v1/auth/me').set('Authorization', `Bearer ${access}`)).status).toBe(401);
  });

  it('refresh for a deleted account is 401, not 404', async () => {
    const { cookie, user } = await login();
    users = users.filter((u) => u.id !== user.id);

    const res = await request(app).post('/api/v1/auth/refresh').set('Cookie', cookie);
    expect(res.status).toBe(401);
  });

  it('a refresh token without a jti, or signed with the access secret, is refused', async () => {
    const user = await storedUser('DRIVER');
    const noJti = jwt.sign({ sub: user.id }, config.JWT_REFRESH_SECRET, { expiresIn: '5m' });
    const wrongSecret = jwt.sign({ sub: user.id, jti: 'j' }, config.JWT_SECRET, { expiresIn: '5m' });

    expect((await request(app).post('/api/v1/auth/refresh').set('Cookie', `safarai_refresh=${noJti}`)).status).toBe(401);
    expect((await request(app).post('/api/v1/auth/refresh').set('Cookie', `safarai_refresh=${wrongSecret}`)).status).toBe(401);
    expect((await request(app).post('/api/v1/auth/refresh')).status).toBe(401);
  });
});
