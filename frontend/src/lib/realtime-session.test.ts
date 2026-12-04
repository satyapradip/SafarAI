import { describe, it, expect, vi, beforeEach } from 'vitest';
import { RealtimeSession, MAX_AUTH_REFRESHES, RETRY_AFTER_AUTH_EXHAUSTED_MS, type RealtimeTransport } from './realtime-session';
import type { RoomJoinResult } from './realtime';

/**
 * Socket authentication and reconnect races (DEC-068), with a fake transport and a manual clock. The server side
 * (handshake verification, owner-only rooms, delivery-time re-authorization) is tested in
 * backend/src/realtime/socket.security.test.ts.
 */

const b64url = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const tokenFor = (sub: string, expSec: number, n = 0) => `${b64url({ alg: 'HS256', n })}.${b64url({ sub, exp: expSec })}.sig`;

const NOW = 1_800_000_000_000;

class FakeTransport implements RealtimeTransport {
  connected = false;
  active = true;
  connects = 0;
  disconnects = 0;
  joins: string[] = [];
  leaves: string[] = [];
  /** Server decision per trip; a pending decision can be resolved later to model a slow ack. */
  decide: (tripId: string) => RoomJoinResult | Promise<RoomJoinResult> = (tripId) => ({ ok: true, room: `trip:${tripId}` });
  connect() {
    this.connects += 1;
  }
  disconnect() {
    this.disconnects += 1;
    this.connected = false;
  }
  async join(tripId: string) {
    this.joins.push(tripId);
    return this.decide(tripId);
  }
  leave(tripId: string) {
    this.leaves.push(tripId);
  }
}

class ManualClock {
  t = NOW;
  private timers: { at: number; fn: () => void; id: number }[] = [];
  private seq = 0;
  setTimeout = (fn: () => void, ms: number) => {
    const id = ++this.seq;
    this.timers.push({ at: this.t + ms, fn, id });
    return id;
  };
  clearTimeout = (id: unknown) => {
    this.timers = this.timers.filter((t) => t.id !== id);
  };
  now = () => this.t;
  advance(ms: number) {
    this.t += ms;
    const due = this.timers.filter((t) => t.at <= this.t);
    this.timers = this.timers.filter((t) => t.at > this.t);
    due.forEach((t) => t.fn());
  }
  get pending() {
    return this.timers.length;
  }
}

let transport: FakeTransport;
let clock: ManualClock;
let token: string | null;
let refresh: ReturnType<typeof vi.fn<[], Promise<unknown>>>;
let states: string[];
let epochs: number[];
let roomResults: [string, RoomJoinResult][];
let session: RealtimeSession;

function build() {
  session = new RealtimeSession(
    transport,
    { getToken: () => token, refresh },
    {
      state: (s) => states.push(s),
      connected: (e) => epochs.push(e),
      roomResult: (id, r) => roomResults.push([id, r]),
      roomsChanged: () => undefined,
    },
    clock
  );
}

/** The server accepts the handshake. */
async function serverConnects() {
  transport.connected = true;
  await session.handleConnect();
}

beforeEach(() => {
  transport = new FakeTransport();
  clock = new ManualClock();
  token = tokenFor('user-a', NOW / 1000 + 15 * 60);
  refresh = vi.fn<[], Promise<unknown>>(async () => undefined);
  states = [];
  epochs = [];
  roomResults = [];
  build();
});

describe('reconnect and authorized rejoin', () => {
  it('rejoins only rooms the server granted, after every reconnect, and reports each (re)join', async () => {
    await serverConnects();
    expect(await session.join('t1')).toEqual({ ok: true, room: 'trip:t1' });
    transport.decide = () => ({ ok: false, code: 'NOT_FOUND' });
    expect(await session.join('t-foreign')).toEqual({ ok: false, code: 'NOT_FOUND' });
    transport.decide = (id) => ({ ok: true, room: `trip:${id}` });

    session.handleDisconnect('transport close');
    transport.joins = [];
    await serverConnects();
    expect(transport.joins).toEqual(['t1']); // never the refused room
    expect(roomResults).toEqual([['t1', { ok: true, room: 'trip:t1' }]]);
    expect(epochs).toEqual([1, 2]); // consumers reload REST state on each epoch
  });

  it('forgets a room the server refuses on rejoin (e.g. the trip is no longer the user’s); keeps it on a transient failure', async () => {
    await serverConnects();
    await session.join('t1');
    await session.join('t2');
    transport.decide = (id) => (id === 't1' ? { ok: false, code: 'NOT_FOUND' } : { ok: false, code: 'UNAVAILABLE' });
    await serverConnects();
    expect(session.hasRoom('t1')).toBe(false);
    expect(session.hasRoom('t2')).toBe(true);
  });

  it('does not join while disconnected and never pretends to', async () => {
    expect(await session.join('t1')).toEqual({ ok: false, code: 'NOT_CONNECTED' });
    expect(transport.joins).toEqual([]);
    expect(session.hasRoom('t1')).toBe(false);
  });

  it('reconnects by itself after a server-side disconnect', () => {
    const before = transport.connects;
    session.handleDisconnect('io server disconnect');
    expect(transport.connects).toBe(before + 1);
    expect(states.at(-1)).toBe('reconnecting');
  });
});

describe('access-token refresh during an active trip', () => {
  it('refreshes a minute before expiry while a trip room is held, then reconnects with the new token and rejoins', async () => {
    await serverConnects();
    await session.join('t1');
    clock.advance(13 * 60 * 1000);
    expect(refresh).not.toHaveBeenCalled();
    clock.advance(60 * 1000 + 1);
    expect(refresh).toHaveBeenCalledTimes(1);

    // The shared refresh stores the new token; the store notifies the session.
    token = tokenFor('user-a', NOW / 1000 + 30 * 60, 1);
    const connectsBefore = transport.connects;
    session.tokenChanged(token);
    expect(transport.disconnects).toBeGreaterThan(0);
    expect(transport.connects).toBe(connectsBefore + 1);
    expect(session.hasRoom('t1')).toBe(true); // same identity: the room is kept for rejoin
    transport.joins = [];
    await serverConnects();
    expect(transport.joins).toEqual(['t1']);
  });

  it('does not refresh proactively when no private room is held', async () => {
    await serverConnects();
    clock.advance(20 * 60 * 1000);
    expect(refresh).not.toHaveBeenCalled();
  });

  it('skips the proactive refresh when another caller already rotated the token', async () => {
    await serverConnects();
    await session.join('t1');
    const rotated = tokenFor('user-a', NOW / 1000 + 15 * 60, 9);
    token = rotated; // rotated by an API retry; the store listener has not fired yet
    clock.advance(14 * 60 * 1000 + 1);
    expect(refresh).not.toHaveBeenCalled();
  });
});

describe('expired, stale or revoked tokens', () => {
  it('a refused handshake triggers at most a bounded number of refreshes (no refresh loop), then a slow retry', () => {
    transport.active = false;
    for (let i = 0; i < MAX_AUTH_REFRESHES + 3; i++) session.handleConnectError('UNAUTHORIZED');
    expect(refresh).toHaveBeenCalledTimes(MAX_AUTH_REFRESHES);
    expect(states.at(-1)).toBe('disconnected');
    const before = transport.connects;
    clock.advance(RETRY_AFTER_AUTH_EXHAUSTED_MS);
    expect(transport.connects).toBe(before + 1);
  });

  it('the refresh budget resets after a successful connection', async () => {
    transport.active = false;
    session.handleConnectError('UNAUTHORIZED');
    session.handleConnectError('UNAUTHORIZED');
    await serverConnects();
    transport.active = false;
    session.handleConnectError('UNAUTHORIZED');
    expect(refresh).toHaveBeenCalledTimes(3);
  });

  it('an anonymous socket never refreshes; a transport failure is left to Socket.IO', () => {
    token = null;
    transport.active = false;
    session.handleConnectError('UNAUTHORIZED');
    expect(refresh).not.toHaveBeenCalled();
    transport.active = true;
    session.handleConnectError('xhr poll error');
    expect(states.at(-1)).toBe('reconnecting');
  });
});

describe('sign-out and identity changes', () => {
  it('sign-out forgets every room before reconnecting anonymously, so nothing is rejoined', async () => {
    await serverConnects();
    await session.join('t1');
    token = null;
    session.tokenChanged(null);
    expect(session.hasRoom('t1')).toBe(false);
    transport.joins = [];
    await serverConnects();
    expect(transport.joins).toEqual([]);
  });

  it('sign-out during a reconnect: a late grant from the old connection does not re-add the room', async () => {
    await serverConnects();
    await session.join('t1');
    let grant!: (r: RoomJoinResult) => void;
    transport.decide = () => new Promise((resolve) => (grant = resolve));
    transport.connected = true;
    const rejoin = session.handleConnect(); // rejoin in flight
    token = null;
    session.tokenChanged(null); // signed out meanwhile
    grant({ ok: true, room: 'trip:t1' });
    await rejoin;
    expect(session.hasRoom('t1')).toBe(false);
    expect(roomResults).toEqual([]);
  });

  it("a different user's token never inherits the previous user's rooms", async () => {
    await serverConnects();
    await session.join('t1');
    token = tokenFor('user-b', NOW / 1000 + 15 * 60);
    session.tokenChanged(token);
    expect(session.hasRoom('t1')).toBe(false);
  });

  it('dispose cancels timers', async () => {
    await serverConnects();
    await session.join('t1');
    expect(clock.pending).toBeGreaterThan(0);
    session.dispose();
    clock.advance(60 * 60 * 1000);
    expect(refresh).not.toHaveBeenCalled();
  });
});
