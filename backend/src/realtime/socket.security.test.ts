import { describe, it, expect, vi, afterAll, beforeAll, beforeEach, afterEach } from 'vitest';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import jwt from 'jsonwebtoken';
import { tripIntentSchema } from '@safarai/types';
import { config } from '../config/index.js';
import { prisma } from '../db/prisma.js';
import { mockSosPersistence } from '../db/__fixtures__/fake-sos-prisma.js';
import { redis } from '../db/redis.js';
import { socketService } from './socket.js';
import { authenticateSocket, type HandshakeSocket } from './socket-auth.js';
import { revokeAllSessionsOfUser } from '../middleware/auth.middleware.js';
import { saveIntentSession } from '../services/trip-access.service.js';
import { logger } from '../middleware/error.middleware.js';
import { sosService } from '../services/sos.service.js';

// Hermetic in-memory Redis (intent sessions). Vitest hoists vi.mock above the imports.
vi.mock('../db/redis.js', () => {
  const store = new Map<string, string>();
  return {
    redis: {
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

// R1-C: the real Socket.IO server (SocketService.init) on an ephemeral port, driven over the Engine.IO v4 /
// Socket.IO v5 wire protocol with Node's built-in WebSocket. No client library and no fake realtime layer:
// the connection middleware, event handlers and room authorization run exactly as in production.

const USER_A = 'aaaaaaaa-0000-4000-8000-00000000000a';
const USER_B = 'bbbbbbbb-0000-4000-8000-00000000000b';
const TRIP_A = 'a1a1a1a1-0000-4000-8000-0000000000a1';
const TRIP_B = 'b1b1b1b1-0000-4000-8000-0000000000b1';
const STATION = '5a5a5a5a-0000-4000-8000-000000000005';
const VEH_A = 'a0a0a0a0-0000-4000-8000-0000000000a1';

type Row = Record<string, unknown>;
const trips: Row[] = [
  { id: TRIP_A, userId: USER_A },
  { id: TRIP_B, userId: USER_B },
];

function matches(row: Row, where: unknown): boolean {
  if (typeof where !== 'object' || where === null) throw new Error('unsupported filter');
  return Object.entries(where).every(([key, condition]) => {
    if (typeof condition === 'object' && condition !== null) throw new Error(`unsupported filter on ${key}`);
    return row[key] === condition;
  });
}

const sign = (claims: Record<string, unknown>, secret = config.JWT_SECRET, expiresIn: string | number = '5m') =>
  jwt.sign(claims, secret, { expiresIn } as jwt.SignOptions);
const tokenFor = (sub: string, role = 'TRAVELER') => sign({ sub, email: `${sub}@test.invalid`, role, fleetId: null });

// ---- Minimal Socket.IO wire client -------------------------------------------------------------------

interface WireClient {
  /** Emits with an acknowledgement and resolves with the server's ack payload. */
  ask(event: string, ...args: unknown[]): Promise<unknown>;
  /** Emits without an acknowledgement. */
  send(event: string, ...args: unknown[]): void;
  /** Server events received so far. */
  received: Array<{ event: string; args: unknown[] }>;
  close(): void;
}

let port = 0;

function connect(auth?: Record<string, unknown>): Promise<WireClient | { error: string }> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}/socket.io/?EIO=4&transport=websocket`);
    const pending = new Map<number, (value: unknown) => void>();
    const received: WireClient['received'] = [];
    let nextAckId = 1;
    const timer = setTimeout(() => reject(new Error('socket connect timeout')), 3000);

    const client: WireClient = {
      ask(event, ...args) {
        const id = nextAckId++;
        return new Promise((res) => {
          pending.set(id, res);
          ws.send(`42${id}${JSON.stringify([event, ...args])}`);
        });
      },
      send(event, ...args) {
        ws.send(`42${JSON.stringify([event, ...args])}`);
      },
      received,
      close() {
        ws.close();
      },
    };

    ws.onmessage = (msg) => {
      const data = String(msg.data);
      if (data.startsWith('0')) {
        ws.send(`40${auth ? JSON.stringify(auth) : ''}`); // Engine.IO open → Socket.IO CONNECT
      } else if (data === '2') {
        ws.send('3'); // ping → pong
      } else if (data.startsWith('40')) {
        clearTimeout(timer);
        resolve(client);
      } else if (data.startsWith('44')) {
        clearTimeout(timer);
        ws.close();
        resolve({ error: (JSON.parse(data.slice(2)) as { message: string }).message });
      } else if (data.startsWith('43')) {
        const match = /^43(\d+)(.*)$/.exec(data);
        if (match) pending.get(Number(match[1]))?.((JSON.parse(match[2]) as unknown[])[0]);
      } else if (data.startsWith('42')) {
        const [event, ...args] = JSON.parse(data.slice(2)) as [string, ...unknown[]];
        received.push({ event, args });
      }
    };
    ws.onerror = () => reject(new Error('socket error'));
  });
}

async function connected(auth?: Record<string, unknown>): Promise<WireClient> {
  const result = await connect(auth);
  if ('error' in result) throw new Error(`connection refused: ${result.error}`);
  return result;
}

const settle = () => new Promise((r) => setTimeout(r, 150));

// ---- Server lifecycle ----------------------------------------------------------------------------------

let server: http.Server;
const clients: WireClient[] = [];
const track = (c: WireClient) => {
  clients.push(c);
  return c;
};
let tripFindFirst: ReturnType<typeof vi.fn>;

beforeAll(async () => {
  server = http.createServer();
  socketService.init(server);
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
  port = (server.address() as AddressInfo).port;
});

afterAll(async () => {
  socketService.getIO().close();
  await new Promise<void>((r) => server.close(() => r()));
});

beforeEach(() => {
  mockSosPersistence();
  tripFindFirst = vi.fn(async (args: { where?: unknown }) => trips.find((t) => matches(t, args.where)) ?? null);
  vi.spyOn(prisma.trip, 'findFirst').mockImplementation(tripFindFirst as never);
});

afterEach(() => {
  while (clients.length) clients.pop()?.close();
  vi.restoreAllMocks();
});

// ---- Connection authentication ---------------------------------------------------------------------------

describe('R1-C: socket connection authentication', () => {
  it('an anonymous connection is accepted for public use (connection indicator)', async () => {
    const result = await connect();
    expect('error' in result).toBe(false);
    if (!('error' in result)) track(result);
  });

  it.each([
    ['expired', () => sign({ sub: USER_A, role: 'TRAVELER' }, config.JWT_SECRET, -10)],
    ['wrong signature', () => sign({ sub: USER_A, role: 'TRAVELER' }, 'not-the-server-secret-0123456789')],
    ['refresh token (refresh secret)', () => sign({ sub: USER_A, role: 'TRAVELER' }, config.JWT_REFRESH_SECRET)],
    ['missing sub', () => sign({ role: 'TRAVELER' })],
    ['non-uuid sub', () => sign({ sub: 'user-b', role: 'TRAVELER' })],
    ['unknown role', () => sign({ sub: USER_A, role: 'ROOT' })],
    ['garbage', () => 'not.a.jwt'],
  ])('a %s token is refused, not downgraded to anonymous', async (_label, token) => {
    const result = await connect({ token: token() });
    expect(result).toEqual({ error: 'UNAUTHORIZED' });
  });

  it('a client-supplied identity in the handshake is ignored; only the verified token counts', async () => {
    const socket: HandshakeSocket = { handshake: { auth: { userId: USER_B, role: 'SUPPORT_STAFF' } }, data: {} };
    const next = vi.fn();
    await authenticateSocket(socket, next);
    expect(next).toHaveBeenCalledWith();
    expect(socket.data.user).toBeNull();
  });

  it('a bearer Authorization header is accepted like auth.token', async () => {
    const socket: HandshakeSocket = { handshake: { headers: { authorization: `Bearer ${tokenFor(USER_A)}` } }, data: {} };
    await authenticateSocket(socket, () => undefined);
    expect(socket.data.user).toEqual({ sub: USER_A, role: 'TRAVELER' });
  });
});

// ---- Session revocation (refresh-token replay, R1-D) -------------------------------------------------------

describe('R1-C/R1-D: a revoked session cannot use Socket.IO', () => {
  const issuedAt = (token: string) => (jwt.decode(token) as { iat: number }).iat;

  afterEach(async () => {
    // The revocation record of USER_A must not leak into the other tests of this file.
    await redis.del(`denylist:user_family:${USER_A}`);
  });

  it('a token issued before a recorded revocation is refused at the handshake', async () => {
    const token = tokenFor(USER_A);
    await revokeAllSessionsOfUser(USER_A, issuedAt(token));

    expect(await connect({ token })).toEqual({ error: 'UNAUTHORIZED' });
  });

  it('a token issued after the revocation is accepted', async () => {
    const token = tokenFor(USER_A);
    await revokeAllSessionsOfUser(USER_A, issuedAt(token) - 100);

    const result = await connect({ token });
    expect('error' in result).toBe(false);
    if (!('error' in result)) track(result);
  });

  it('a revocation lookup that cannot be completed refuses the connection', async () => {
    vi.spyOn(redis, 'get').mockRejectedValue(new Error('redis down'));

    expect(await connect({ token: tokenFor(USER_A) })).toEqual({ error: 'UNAVAILABLE' });
  });

  it('a session revoked after joining stops private delivery, evicts the member and keeps public rooms', async () => {
    const token = tokenFor(USER_A);
    const a = track(await connected({ token }));
    expect(await a.ask('trip:join', TRIP_A)).toEqual({ ok: true, room: `trip:${TRIP_A}` });

    await revokeAllSessionsOfUser(USER_A, issuedAt(token));
    await socketService.emitTripTelemetry(TRIP_A, { currentSocPercent: 50 } as never);
    await settle();

    expect(a.received).toEqual([]);
    expect(await roomSize(`trip:${TRIP_A}`)).toBe(0);
    expect(await a.ask('trip:join', TRIP_A)).toEqual({ ok: false, code: 'UNAUTHORIZED' });
    expect(await a.ask('join_room', 'stations')).toEqual({ ok: true, room: 'stations' });
  });

  it('a revocation lookup that fails on join denies private rooms but not public ones', async () => {
    const a = track(await connected({ token: tokenFor(USER_A) }));
    vi.spyOn(redis, 'get').mockRejectedValue(new Error('redis down'));

    expect(await a.ask('trip:join', TRIP_A)).toEqual({ ok: false, code: 'UNAVAILABLE' });
    expect(await roomSize(`trip:${TRIP_A}`)).toBe(0);
    expect(await a.ask('join_room', 'stations')).toEqual({ ok: true, room: 'stations' });
    expect(await a.ask('join_room', `station:${STATION}`)).toEqual({ ok: true, room: `station:${STATION}` });
  });

  it('a revocation lookup that fails at delivery delivers nothing, keeps the member, and resumes after', async () => {
    const a = track(await connected({ token: tokenFor(USER_A) }));
    expect(await a.ask('trip:join', TRIP_A)).toEqual({ ok: true, room: `trip:${TRIP_A}` });

    const get = vi.spyOn(redis, 'get').mockRejectedValue(new Error('redis down'));
    await socketService.emitTripTelemetry(TRIP_A, { currentSocPercent: 50 } as never);
    await settle();
    expect(a.received).toEqual([]);
    expect(await roomSize(`trip:${TRIP_A}`)).toBe(1);

    get.mockRestore();
    await socketService.emitTripTelemetry(TRIP_A, { currentSocPercent: 48, timestamp: '2026-10-28T00:00:00.000Z' } as never);
    await settle();
    expect(a.received).toEqual([{ event: 'telemetry:update', args: [{ currentSocPercent: 48, timestamp: '2026-10-28T00:00:00.000Z' }] }]);
  });
});

// ---- Room authorization ------------------------------------------------------------------------------

describe('R1-C: private rooms are authorized for the exact resource', () => {
  it('an anonymous connection cannot join a trip or SOS room', async () => {
    const anon = track(await connected());

    expect(await anon.ask('trip:join', TRIP_A)).toEqual({ ok: false, code: 'UNAUTHORIZED' });
    expect(await anon.ask('join_room', `trip:${TRIP_A}`)).toEqual({ ok: false, code: 'UNAUTHORIZED' });
    expect(await anon.ask('join_room', 'sos:ticket:00000000-0000-4000-8000-000000000001')).toEqual({ ok: false, code: 'UNAUTHORIZED' });
    expect(tripFindFirst).not.toHaveBeenCalled();
  });

  it('User A cannot join User B\'s trip room; the denial matches a missing trip', async () => {
    const a = track(await connected({ token: tokenFor(USER_A) }));

    const other = await a.ask('trip:join', TRIP_B);
    const missing = await a.ask('trip:join', '99999999-0000-4000-8000-000000000099');
    expect(other).toEqual({ ok: false, code: 'NOT_FOUND' });
    expect(missing).toEqual(other);
    expect(await a.ask('join_room', `trip:${TRIP_B}`)).toEqual({ ok: false, code: 'NOT_FOUND' });

    // Not a member: a server update for B's trip never reaches A.
    socketService.emitTripTelemetry(TRIP_B, { currentSocPercent: 42 } as never);
    await settle();
    expect(a.received.filter((e) => e.event === 'telemetry:update')).toEqual([]);
  });

  it('User A cannot join User B\'s intent-session trip room; B can', async () => {
    const sessionId = 'intent_0b0b0b0b-0000-4000-8000-0000000000b2';
    await saveIntentSession(
      {
        sessionId,
        intent: tripIntentSchema.parse({
          mode: 'PETROL',
          origin: { name: 'Mumbai', latitude: 19.07, longitude: 72.87 },
          destination: { name: 'Pune', latitude: 18.52, longitude: 73.85 },
          startDate: '2026-11-15',
        }),
        distanceKmEstimated: 150,
        estimatedDriveTimeMinutes: 150,
        modeHeadline: 'Trip',
        recommendedStopsCount: 1,
        createdAt: '2026-10-28T00:00:00.000Z',
      },
      USER_B
    );
    const a = track(await connected({ token: tokenFor(USER_A) }));
    const b = track(await connected({ token: tokenFor(USER_B) }));

    expect(await a.ask('trip:join', sessionId)).toEqual({ ok: false, code: 'NOT_FOUND' });
    expect(await b.ask('trip:join', sessionId)).toEqual({ ok: true, room: `trip:${sessionId}` });
  });

  it('a forged role claim in a validly signed token grants no extra access', async () => {
    const forged = track(await connected({ token: tokenFor(USER_A, 'SUPPORT_STAFF') }));

    expect(await forged.ask('join_room', 'sos:support')).toEqual({ ok: false, code: 'FORBIDDEN' });
    expect(await forged.ask('trip:join', TRIP_B)).toEqual({ ok: false, code: 'NOT_FOUND' });
  });

  it('nobody can join the server-only sos:support room, so no client receives travelers\' SOS locations', async () => {
    const staff = track(await connected({ token: tokenFor(USER_B, 'SUPPORT_STAFF') }));
    expect(await staff.ask('join_room', 'sos:support')).toEqual({ ok: false, code: 'FORBIDDEN' });

    await sosService.createSosIncident(USER_A, { latitude: 18.78, longitude: 73.3, vehicleMode: 'EV', notes: 'private' });
    await settle();
    expect(staff.received).toEqual([]);
  });

  it('SOS ticket rooms are owner-only', async () => {
    const incident = await sosService.createSosIncident(USER_A, { latitude: 18.78, longitude: 73.3, vehicleMode: 'EV' });
    const a = track(await connected({ token: tokenFor(USER_A) }));
    const b = track(await connected({ token: tokenFor(USER_B) }));

    expect(await b.ask('join_room', `sos:ticket:${incident.incidentId}`)).toEqual({ ok: false, code: 'NOT_FOUND' });
    expect(await a.ask('join_room', `sos:ticket:${incident.incidentId}`)).toEqual({ ok: true, room: `sos:ticket:${incident.incidentId}` });
  });

  it('station rooms are public but only for a well-formed station id; unknown rooms are refused', async () => {
    const anon = track(await connected());

    expect(await anon.ask('join_room', `station:${STATION}`)).toEqual({ ok: true, room: `station:${STATION}` });
    expect(await anon.ask('join_room', 'stations')).toEqual({ ok: true, room: 'stations' });
    expect(await anon.ask('join_room', 'station:../../sos:support')).toEqual({ ok: false, code: 'NOT_FOUND' });
    // No server event targets vehicle rooms, so there is nothing to subscribe to.
    expect(await anon.ask('join_room', `vehicle:${VEH_A}`)).toEqual({ ok: false, code: 'NOT_FOUND' });
    expect(await anon.ask('join_room', 'anything-else')).toEqual({ ok: false, code: 'NOT_FOUND' });
    expect(await anon.ask('join_room', { room: `trip:${TRIP_A}`, userId: USER_A })).toEqual({ ok: false, code: 'NOT_FOUND' });
  });

  it('a failed trip lookup denies the join and is not reported as not found', async () => {
    tripFindFirst.mockRejectedValue(new Error('db down'));
    const a = track(await connected({ token: tokenFor(USER_A) }));

    expect(await a.ask('trip:join', TRIP_A)).toEqual({ ok: false, code: 'UNAVAILABLE' });
    socketService.emitTripTelemetry(TRIP_A, { currentSocPercent: 42 } as never);
    await settle();
    expect(a.received).toEqual([]);
  });

  it('the owner joins their trip room and receives server updates for it', async () => {
    const a = track(await connected({ token: tokenFor(USER_A) }));

    expect(await a.ask('trip:join', TRIP_A)).toEqual({ ok: true, room: `trip:${TRIP_A}` });
    socketService.emitTripTelemetry(TRIP_A, { currentSocPercent: 61, timestamp: '2026-10-28T00:00:00.000Z' } as never);
    await settle();
    expect(a.received).toEqual([{ event: 'telemetry:update', args: [{ currentSocPercent: 61, timestamp: '2026-10-28T00:00:00.000Z' }] }]);
  });
});

// ---- Stale membership ----------------------------------------------------------------------------------

const roomSize = async (room: string) => (await socketService.getIO().in(room).fetchSockets()).length;

describe('R1-C: joining a room is not a standing grant (revalidated at delivery)', () => {
  it('a member whose access token has expired stops receiving and is evicted', async () => {
    const shortLived = sign({ sub: USER_A, role: 'TRAVELER' }, config.JWT_SECRET, 2);
    const a = track(await connected({ token: shortLived }));
    expect(await a.ask('trip:join', TRIP_A)).toEqual({ ok: true, room: `trip:${TRIP_A}` });

    await new Promise((r) => setTimeout(r, 2200));
    await socketService.emitTripTelemetry(TRIP_A, { currentSocPercent: 50 } as never);
    await settle();

    expect(a.received).toEqual([]);
    expect(await roomSize(`trip:${TRIP_A}`)).toBe(0);
    // An expired socket cannot rejoin either.
    expect(await a.ask('trip:join', TRIP_A)).toEqual({ ok: false, code: 'UNAUTHORIZED' });
  });

  it('a member of a trip that is no longer theirs (deleted) stops receiving and is evicted', async () => {
    const a = track(await connected({ token: tokenFor(USER_A) }));
    expect(await a.ask('trip:join', TRIP_A)).toEqual({ ok: true, room: `trip:${TRIP_A}` });

    tripFindFirst.mockResolvedValue(null);
    await socketService.emitTripTelemetry(TRIP_A, { currentSocPercent: 50 } as never);
    // Even if the trip reappears, eviction stands: the socket must join (and be authorized) again.
    tripFindFirst.mockImplementation(async (args: { where?: unknown }) => trips.find((t) => matches(t, args.where)) ?? null);
    await socketService.emitLowBatteryAlert(TRIP_A, { currentSocPercent: 9, alertLevel: 'CRITICAL' } as never);
    await settle();

    expect(a.received).toEqual([]);
    expect(await roomSize(`trip:${TRIP_A}`)).toBe(0);
  });

  it('a member of an expired intent session stops receiving and is evicted', async () => {
    const sessionId = 'intent_0a0a0a0a-0000-4000-8000-0000000000a3';
    await saveIntentSession(
      {
        sessionId,
        intent: tripIntentSchema.parse({
          mode: 'PETROL',
          origin: { name: 'Mumbai', latitude: 19.07, longitude: 72.87 },
          destination: { name: 'Pune', latitude: 18.52, longitude: 73.85 },
          startDate: '2026-11-15',
        }),
        distanceKmEstimated: 150,
        estimatedDriveTimeMinutes: 150,
        modeHeadline: 'Trip',
        recommendedStopsCount: 1,
        createdAt: '2026-10-28T00:00:00.000Z',
      },
      USER_A
    );
    const a = track(await connected({ token: tokenFor(USER_A) }));
    expect(await a.ask('trip:join', sessionId)).toEqual({ ok: true, room: `trip:${sessionId}` });

    await redis.del(`trip_intent:${sessionId}`); // the session's TTL elapsed
    await socketService.emitTripTelemetry(sessionId, { currentSocPercent: 50 } as never);
    await settle();

    expect(a.received).toEqual([]);
    expect(await roomSize(`trip:${sessionId}`)).toBe(0);
  });

  it('a failed check at delivery delivers nothing but does not evict; delivery resumes once it succeeds', async () => {
    const a = track(await connected({ token: tokenFor(USER_A) }));
    expect(await a.ask('trip:join', TRIP_A)).toEqual({ ok: true, room: `trip:${TRIP_A}` });

    tripFindFirst.mockRejectedValue(new Error('db down'));
    await socketService.emitTripTelemetry(TRIP_A, { currentSocPercent: 50 } as never);
    await settle();
    expect(a.received).toEqual([]);
    expect(await roomSize(`trip:${TRIP_A}`)).toBe(1);

    tripFindFirst.mockImplementation(async (args: { where?: unknown }) => trips.find((t) => matches(t, args.where)) ?? null);
    await socketService.emitTripTelemetry(TRIP_A, { currentSocPercent: 49, timestamp: '2026-10-28T00:00:00.000Z' } as never);
    await settle();
    expect(a.received).toEqual([{ event: 'telemetry:update', args: [{ currentSocPercent: 49, timestamp: '2026-10-28T00:00:00.000Z' }] }]);
  });
});

// ---- Server-owned state ------------------------------------------------------------------------------

describe('R1-C: clients cannot publish server-owned state', () => {
  it('telemetry:push is refused and never relayed to the trip room', async () => {
    const a1 = track(await connected({ token: tokenFor(USER_A) }));
    const a2 = track(await connected({ token: tokenFor(USER_A) }));
    await a1.ask('trip:join', TRIP_A);
    await a2.ask('trip:join', TRIP_A);

    const ack = await a1.ask('telemetry:push', { tripId: TRIP_A, telemetry: { currentSocPercent: 99 } });
    a1.send('telemetry:push', { tripId: TRIP_A, telemetry: { currentSocPercent: 5 } });
    await settle();

    expect(ack).toEqual({ ok: false, code: 'SERVER_OWNED' });
    expect(a2.received).toEqual([]);
  });

  it('clients cannot emit server events (station occupancy, SOS status) to other clients', async () => {
    const watcher = track(await connected());
    await watcher.ask('join_room', `station:${STATION}`);
    const attacker = track(await connected({ token: tokenFor(USER_B) }));

    attacker.send('station:occupancy_changed', { stationId: STATION, availableSlots: 9, status: 'AVAILABLE' });
    attacker.send('sos:status_changed', { ticketId: 'x', status: 'DISPATCHED' });
    attacker.send('trip:low_battery_alert', { tripId: TRIP_A });
    await settle();

    expect(watcher.received).toEqual([]);
  });
});

// ---- Live Trip events (Phase 8, DEC-068) ----------------------------------------------------------------

describe('DEC-068: live trip state and location reach the trip owner only', () => {
  const stateEvent = {
    tripId: TRIP_A,
    status: 'ACTIVE' as const,
    stateVersion: 1,
    startedAt: '2026-11-02T10:00:00.000Z',
    pausedAt: null,
    endedAt: null,
    updatedAt: '2026-11-02T10:00:00.000Z',
  };
  const locationEvent = {
    tripId: TRIP_A,
    latitude: 18.6,
    longitude: 73.7,
    accuracyM: 12,
    recordedAt: '2026-11-02T10:00:00.000Z',
    receivedAt: '2026-11-02T10:00:01.000Z',
  };

  it('the owner in the trip room receives trip:state and trip:location', async () => {
    const a = track(await connected({ token: tokenFor(USER_A) }));
    expect(await a.ask('trip:join', TRIP_A)).toEqual({ ok: true, room: `trip:${TRIP_A}` });
    await socketService.emitTripState(TRIP_A, stateEvent);
    await socketService.emitTripLocation(TRIP_A, locationEvent);
    await settle();
    expect(a.received).toEqual([
      { event: 'trip:state', args: [stateEvent] },
      { event: 'trip:location', args: [locationEvent] },
    ]);
  });

  it('another user, an anonymous socket and a non-member receive nothing (no global broadcast)', async () => {
    const owner = track(await connected({ token: tokenFor(USER_A) }));
    const other = track(await connected({ token: tokenFor(USER_B) }));
    const anon = track(await connected());
    await owner.ask('trip:join', TRIP_A);
    expect(await other.ask('trip:join', TRIP_A)).toEqual({ ok: false, code: 'NOT_FOUND' });
    expect(await anon.ask('trip:join', TRIP_A)).toEqual({ ok: false, code: 'UNAUTHORIZED' });
    await socketService.emitTripLocation(TRIP_A, locationEvent);
    await settle();
    expect(other.received).toEqual([]);
    expect(anon.received).toEqual([]);
  });

  it('a member whose trip is no longer theirs is evicted at delivery, not sent the location', async () => {
    const a = track(await connected({ token: tokenFor(USER_A) }));
    await a.ask('trip:join', TRIP_A);
    tripFindFirst.mockResolvedValue(null);
    await socketService.emitTripLocation(TRIP_A, locationEvent);
    await settle();
    expect(a.received).toEqual([]);
    expect(await roomSize(`trip:${TRIP_A}`)).toBe(0);
  });
});

describe('DEC-068: tokens and live locations never reach the logs', () => {
  it('a signed-in connection, a refused stale token, a join and a location delivery log no token or coordinate', async () => {
    const logged: unknown[] = [];
    for (const level of ['info', 'debug', 'warn', 'error'] as const) {
      vi.spyOn(logger, level).mockImplementation(((...args: unknown[]) => {
        logged.push(args);
      }) as never);
    }
    const token = tokenFor(USER_A);
    const stale = sign({ sub: USER_A, email: 'a@test.invalid', role: 'TRAVELER', fleetId: null }, config.JWT_SECRET, -10);
    const a = track(await connected({ token }));
    expect(await connect({ token: stale })).toEqual({ error: 'UNAUTHORIZED' });
    await a.ask('trip:join', TRIP_A);
    await socketService.emitTripLocation(TRIP_A, {
      tripId: TRIP_A,
      latitude: 18.612345,
      longitude: 73.712345,
      accuracyM: 12,
      recordedAt: '2026-11-02T10:00:00.000Z',
      receivedAt: '2026-11-02T10:00:01.000Z',
    });
    await settle();
    const text = JSON.stringify(logged);
    expect(text).not.toContain(token);
    expect(text).not.toContain(stale);
    expect(text).not.toContain('18.612345');
    expect(text).not.toContain('73.712345');
  });
});
