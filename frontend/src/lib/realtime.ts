/**
 * Realtime (Socket.IO) client helpers (Phase 8, DEC-068). Pure functions so they can be tested without a socket.
 *
 * The access token travels only in the Socket.IO handshake `auth` payload (never a URL, query string or log).
 * The server treats a socket whose token has expired as anonymous and evicts it from private rooms at the next
 * delivery, so the client refreshes shortly before expiry and reconnects with the new token.
 */

/** Socket server origin: `NEXT_PUBLIC_WS_URL`, else the API's origin (the realtime server shares the HTTP server). */
export function realtimeUrl(wsUrl: string | undefined, apiBaseUrl: string): string {
  const explicit = wsUrl?.trim();
  if (explicit) return explicit;
  try {
    return new URL(apiBaseUrl).origin;
  } catch {
    return apiBaseUrl;
  }
}

/**
 * The `exp` claim of a JWT in ms, read without verification (the server verifies; this only schedules a
 * refresh). Null for anything that is not a JWT with a numeric `exp`.
 */
export function tokenExpiresAtMs(token: string | null | undefined): number | null {
  const exp = jwtPayload(token)?.exp;
  return typeof exp === 'number' && Number.isFinite(exp) ? exp * 1000 : null;
}

/** Only for clearing the UI. Both API and realtime authentication enforce the signed deadline. */
export function tokenIdleUntilMs(token: string | null): number | null {
  const deadline = jwtPayload(token)?.idleUntil;
  return typeof deadline === 'number' && Number.isSafeInteger(deadline) ? deadline : null;
}

/** The `sub` claim of a JWT, read without verification (only to tell identities apart); null otherwise. */
export function tokenSubject(token: string | null | undefined): string | null {
  const payload = jwtPayload(token);
  const sub = payload?.sub;
  return typeof sub === 'string' && sub.length > 0 ? sub : null;
}

function jwtPayload(token: string | null | undefined): Record<string, unknown> | null {
  if (typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    const json = typeof atob === 'function' ? atob(padded) : Buffer.from(padded, 'base64').toString('binary');
    const value: unknown = JSON.parse(json);
    return value && typeof value === 'object' ? (value as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** Refresh this long before the token expires. */
export const TOKEN_REFRESH_LEAD_MS = 60 * 1000;

/** Delay until a proactive refresh; 0 when already due; null when the expiry is unknown. */
export function refreshDelayMs(expiresAtMs: number | null, nowMs: number, leadMs = TOKEN_REFRESH_LEAD_MS): number | null {
  if (expiresAtMs === null) return null;
  return Math.max(0, expiresAtMs - leadMs - nowMs);
}

export type ConnectionState = 'connecting' | 'connected' | 'reconnecting' | 'disconnected';

export const CONNECTION_STATE_TEXT: Readonly<Record<ConnectionState, string>> = {
  connecting: 'Connecting to live updates…',
  connected: 'Live updates connected',
  reconnecting: 'Reconnecting to live updates…',
  disconnected: 'Live updates disconnected',
};

/** The `trip:join` acknowledgement as the server sends it (socket-auth.ts). */
export type RoomJoinResult =
  | { ok: true; room: string }
  | { ok: false; code: 'UNAUTHORIZED' | 'NOT_FOUND' | 'UNAVAILABLE' | 'FORBIDDEN' | 'TIMEOUT' | 'NOT_CONNECTED' };

/** Validates an acknowledgement; anything malformed is treated as UNAVAILABLE (never as a grant). */
export function parseJoinAck(ack: unknown): RoomJoinResult {
  if (ack && typeof ack === 'object') {
    const value = ack as { ok?: unknown; room?: unknown; code?: unknown };
    if (value.ok === true && typeof value.room === 'string') return { ok: true, room: value.room };
    if (value.ok === false && (value.code === 'UNAUTHORIZED' || value.code === 'NOT_FOUND' || value.code === 'FORBIDDEN')) {
      return { ok: false, code: value.code };
    }
  }
  return { ok: false, code: 'UNAVAILABLE' };
}

/**
 * Rooms to rejoin after a reconnect: only rooms the server granted before. A room refused with a definitive
 * code is forgotten (never retried with another identity); UNAVAILABLE / TIMEOUT stay for the next reconnect.
 */
export function roomsAfterJoin(granted: ReadonlySet<string>, tripId: string, result: RoomJoinResult): Set<string> {
  const next = new Set(granted);
  if (result.ok) next.add(tripId);
  else if (result.code !== 'UNAVAILABLE' && result.code !== 'TIMEOUT' && result.code !== 'NOT_CONNECTED') next.delete(tripId);
  return next;
}
