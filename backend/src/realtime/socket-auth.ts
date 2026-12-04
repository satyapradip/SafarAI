import { z } from 'zod';
import type { TokenPayload } from '@safarai/types';
import { AppError } from '../middleware/error.middleware.js';
import { isIssuedBeforeRevocation, verifyAccessToken } from '../middleware/auth.middleware.js';
import { assertTripScopeOwnedBy } from '../services/trip-access.service.js';
import { sosService } from '../services/sos.service.js';

/**
 * Socket.IO authentication and room authorization (R1-C).
 *
 * A connection without a token is anonymous: it may use public rooms only. A connection presenting a token
 * must present a valid, unexpired access token whose session has not been revoked, otherwise it is refused
 * (never downgraded to anonymous). Every private room is authorized on the server for the exact resource it
 * names; a client-supplied user id, role or room name is never proof of access. Denials for a resource the
 * caller may not access and for a missing one are identical.
 *
 * Session revocation (refresh-token replay, R1-D) is enforced lazily: a revoked socket is not disconnected,
 * but every later join and every private delivery treats it as anonymous, so it keeps public rooms only.
 */

/** Who the socket belongs to, from the verified handshake token only. null = anonymous. */
export type SocketUser = Pick<TokenPayload, 'sub' | 'role'> | null;

/** Verifies an access token (signature with the access secret, expiry, required claims). Throws if invalid. */
export function verifySocketAccessToken(token: string): NonNullable<SocketUser> {
  return verifyClaims(token).user;
}

/** The shared access-token verifier (R1-D): the same signature, expiry and claim rules as HTTP. */
function verifyClaims(token: string): { user: NonNullable<SocketUser>; issuedAtSec: number; expiresAtMs: number } {
  const { payload, issuedAtSec, expiresAtMs } = verifyAccessToken(token);
  return { user: { sub: payload.sub, role: payload.role }, issuedAtSec, expiresAtMs };
}

/** The bearer token from the handshake: `auth.token`, or an `Authorization: Bearer` header. */
function handshakeToken(handshake: { auth?: Record<string, unknown>; headers?: Record<string, unknown> }): string | null {
  const fromAuth = handshake.auth?.token;
  if (typeof fromAuth === 'string' && fromAuth.length > 0) return fromAuth.replace(/^Bearer\s+/i, '');
  const header = handshake.headers?.authorization;
  if (typeof header === 'string' && header.startsWith('Bearer ')) return header.slice('Bearer '.length);
  return null;
}

/** Per-socket state set by the authentication middleware. */
export interface SocketAuthData {
  user?: SocketUser;
  /** When the handshake token expires (ms). After that the socket is treated as anonymous. */
  tokenExpiresAtMs?: number;
  /** When the handshake token was issued (s): a session revocation recorded after it makes the socket anonymous. */
  tokenIssuedAtSec?: number;
}

/** The parts of a Socket.IO socket the authentication middleware uses. */
export interface HandshakeSocket {
  handshake: { auth?: Record<string, unknown>; headers?: Record<string, unknown> };
  data: SocketAuthData;
}

/** The socket's user while its token is still valid; null once it has expired or for an anonymous socket. */
export function activeSocketUser(data: SocketAuthData, nowMs = Date.now()): SocketUser {
  if (!data.user) return null;
  if (data.tokenExpiresAtMs === undefined || data.tokenExpiresAtMs <= nowMs) return null;
  return data.user;
}

/**
 * The socket's user for an authorization decision: `activeSocketUser`, and null once the user's sessions
 * were revoked after the handshake (refresh-token replay, R1-D). A revoked socket is anonymous: public rooms
 * stay available, every private room is refused. Throws if the revocation lookup cannot be completed.
 */
async function currentSocketUser(data: SocketAuthData): Promise<SocketUser> {
  const user = activeSocketUser(data);
  if (!user || data.tokenIssuedAtSec === undefined) return user;
  return (await isIssuedBeforeRevocation(user.sub, data.tokenIssuedAtSec)) ? null : user;
}

/**
 * Connection middleware (`io.use`). Resolves once `next` has been called. A token issued before a recorded
 * revocation of the user's sessions (refresh-token replay, R1-D) is refused exactly like HTTP refuses it; a
 * revocation lookup that cannot be completed refuses the connection, never grants it.
 */
export async function authenticateSocket(socket: HandshakeSocket, next: (err?: Error) => void): Promise<void> {
  const token = handshakeToken(socket.handshake);
  if (!token) {
    socket.data.user = null;
    next();
    return;
  }
  let verified;
  try {
    verified = verifyClaims(token);
  } catch {
    // An expired, forged, refresh or malformed token is refused outright.
    next(new Error('UNAUTHORIZED'));
    return;
  }
  let revoked: boolean;
  try {
    revoked = await isIssuedBeforeRevocation(verified.user.sub, verified.issuedAtSec);
  } catch {
    next(new Error('UNAVAILABLE'));
    return;
  }
  if (revoked) {
    next(new Error('UNAUTHORIZED'));
    return;
  }
  socket.data.user = verified.user;
  socket.data.tokenExpiresAtMs = verified.expiresAtMs;
  socket.data.tokenIssuedAtSec = verified.issuedAtSec;
  next();
}

export type RoomDecision =
  | { ok: true; room: string }
  | { ok: false; code: 'UNAUTHORIZED' | 'NOT_FOUND' | 'UNAVAILABLE' | 'FORBIDDEN' };

const uuidSchema = z.string().uuid();

/** Rooms any connection may use, anonymous included: public station data, no identity needed. */
function isPublicRoom(room: unknown): boolean {
  if (room === 'stations') return true;
  return typeof room === 'string' && room.startsWith('station:') && uuidSchema.safeParse(room.slice('station:'.length)).success;
}

/**
 * The identity an authorization decision for `room` needs: none for a public room (so a failed revocation
 * lookup never blocks public data), otherwise `currentSocketUser`, which throws when the lookup fails.
 */
async function userForRoom(room: unknown, data: SocketAuthData): Promise<SocketUser> {
  return isPublicRoom(room) ? null : currentSocketUser(data);
}

/**
 * Whether `user` may join `room`.
 *
 * - `stations`, `station:<uuid>`: public (charger occupancy is public station data).
 * - `trip:<id>`: the trip's owner only (a stored trip, or an intent session created while signed in).
 * - `sos:ticket:<uuid>`: the incident's owner only.
 * - `sos:support`: server-only. No client may join it: there is no verified staff provisioning path or
 *   support console, so no role claim is trusted to receive travelers' SOS locations. (Public registration
 *   can no longer choose a role since R1-D, but that alone does not make a staff role verified.)
 * - Anything else (including `vehicle:*`, for which no server event exists): refused.
 */
export async function authorizeRoom(room: unknown, user: SocketUser): Promise<RoomDecision> {
  if (typeof room !== 'string' || room.length === 0 || room.length > 200) return { ok: false, code: 'NOT_FOUND' };

  if (isPublicRoom(room)) return { ok: true, room };
  if (room.startsWith('station:')) return { ok: false, code: 'NOT_FOUND' };

  if (room.startsWith('trip:')) {
    if (!user) return { ok: false, code: 'UNAUTHORIZED' };
    try {
      await assertTripScopeOwnedBy(room.slice('trip:'.length), user.sub);
      return { ok: true, room };
    } catch (err) {
      // A failed lookup never grants access, and is not reported as "not found".
      if (err instanceof AppError && err.statusCode === 404) return { ok: false, code: 'NOT_FOUND' };
      return { ok: false, code: 'UNAVAILABLE' };
    }
  }

  if (room.startsWith('sos:ticket:')) {
    if (!user) return { ok: false, code: 'UNAUTHORIZED' };
    return await sosService.isIncidentOwner(room.slice('sos:ticket:'.length), user.sub) ? { ok: true, room } : { ok: false, code: 'NOT_FOUND' };
  }

  if (room === 'sos:support') return { ok: false, code: 'FORBIDDEN' };

  return { ok: false, code: 'NOT_FOUND' };
}

/** The parts of a Socket.IO socket the event handlers use. */
export interface RoomSocket {
  id: string;
  data: SocketAuthData;
  join(room: string): unknown;
  leave(room: string): unknown;
}

export type Ack = (result: RoomDecision | { ok: false; code: 'SERVER_OWNED' }) => void;

const replyTo = (ack: unknown): Ack | null => (typeof ack === 'function' ? (ack as Ack) : null);

/** `join_room` / `trip:join`: joins only after the server authorizes that exact room. */
export async function handleJoin(socket: RoomSocket, room: unknown, ack: unknown): Promise<RoomDecision> {
  let decision: RoomDecision;
  try {
    decision = await authorizeRoom(room, await userForRoom(room, socket.data));
  } catch {
    // Any unexpected failure (including a revocation lookup that cannot be completed) denies the join.
    decision = { ok: false, code: 'UNAVAILABLE' };
  }
  if (decision.ok) socket.join(decision.room);
  replyTo(ack)?.(decision);
  return decision;
}

/**
 * Re-authorizes a socket that is already in `room`, at delivery time (R1-C). Membership is not proof of
 * access: the token may have expired, the user's sessions may have been revoked, an intent session may have
 * expired, or the resource may be gone.
 * - DELIVER: still authorized.
 * - EVICT: definitively no longer authorized (expired token, revoked session, not found, forbidden); remove
 *   it from the room.
 * - SKIP: the check could not be completed; deliver nothing this time, decide again on the next update.
 */
export async function revalidateMembership(data: SocketAuthData, room: string): Promise<'DELIVER' | 'EVICT' | 'SKIP'> {
  let decision: RoomDecision;
  try {
    decision = await authorizeRoom(room, await userForRoom(room, data));
  } catch {
    return 'SKIP';
  }
  if (decision.ok) return 'DELIVER';
  return decision.code === 'UNAVAILABLE' ? 'SKIP' : 'EVICT';
}

/** `leave_room` / `trip:leave`: leaving affects only the caller's own socket, so it needs no authorization. */
export function handleLeave(socket: RoomSocket, room: unknown): void {
  if (typeof room === 'string') socket.leave(room);
}

/**
 * `telemetry:push` is refused: battery, position and trip progress are server-owned facts, and no
 * verified telemetry source exists. A client can never broadcast them to a trip room.
 */
export function handleClientTelemetry(ack: unknown): void {
  replyTo(ack)?.({ ok: false, code: 'SERVER_OWNED' });
}
