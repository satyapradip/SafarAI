import { refreshDelayMs, roomsAfterJoin, tokenExpiresAtMs, tokenSubject, type ConnectionState, type RoomJoinResult } from './realtime';

/**
 * The realtime connection's decisions, without React or a real socket (DEC-068), so the races around token
 * refresh, sign-out, reconnect and room rejoin are unit-tested (`realtime-session.test.ts`). `SocketProvider`
 * wires a Socket.IO client and the access-token store to it.
 *
 * Rules:
 * - The handshake reads the current token at every (re)connect; a token change always reconnects.
 * - Rooms granted by the server are rejoined after a reconnect, but only for the same identity: sign-out or a
 *   different user's token forgets every room first, so nothing is ever rejoined under another identity.
 * - A handshake refused as UNAUTHORIZED triggers at most MAX_AUTH_REFRESHES refreshes until a connection
 *   succeeds (no refresh loop); refresh success or failure changes the token, which reconnects.
 * - While a private room is held, the token is refreshed shortly before it expires (the server evicts a socket
 *   whose token has expired).
 */

export interface RealtimeTransport {
  readonly connected: boolean;
  /** Socket.IO keeps retrying by itself (transport failure) when true; a refused handshake makes it false. */
  readonly active: boolean;
  connect(): void;
  disconnect(): void;
  join(tripId: string): Promise<RoomJoinResult>;
  leave(tripId: string): void;
}

export interface RealtimeAuth {
  getToken(): string | null;
  /** The shared single-flight refresh; it updates the token store (and so calls `tokenChanged`). */
  refresh(): Promise<unknown>;
}

export interface RealtimeListeners {
  state(state: ConnectionState): void;
  /** After every successful (re)connect. */
  connected(epoch: number): void;
  roomResult(tripId: string, result: RoomJoinResult): void;
  roomsChanged(count: number): void;
}

export interface Scheduler {
  setTimeout(fn: () => void, ms: number): unknown;
  clearTimeout(handle: unknown): void;
  now(): number;
}

export const MAX_AUTH_REFRESHES = 2;
export const RETRY_AFTER_REFUSAL_MS = 5000;
export const RETRY_AFTER_AUTH_EXHAUSTED_MS = 30000;

export class RealtimeSession {
  private granted = new Set<string>();
  private epoch = 0;
  private authRefreshes = 0;
  private subject: string | null;
  private retryTimer: unknown = null;
  private refreshTimer: unknown = null;
  private disposed = false;

  constructor(
    private readonly transport: RealtimeTransport,
    private readonly auth: RealtimeAuth,
    private readonly listeners: RealtimeListeners,
    private readonly scheduler: Scheduler
  ) {
    this.subject = tokenSubject(auth.getToken());
  }

  hasRoom(tripId: string): boolean {
    return this.granted.has(tripId);
  }

  get roomCount(): number {
    return this.granted.size;
  }

  private setGranted(next: Set<string>): void {
    this.granted = next;
    this.listeners.roomsChanged(next.size);
    this.scheduleProactiveRefresh();
  }

  private reconnect(): void {
    if (this.disposed) return;
    this.listeners.state('reconnecting');
    this.transport.disconnect();
    this.transport.connect();
  }

  /** Socket `connect`. */
  async handleConnect(): Promise<void> {
    this.authRefreshes = 0;
    this.epoch += 1;
    this.listeners.state('connected');
    this.listeners.connected(this.epoch);
    const rooms = [...this.granted];
    const outcomes = await Promise.all(rooms.map(async (tripId) => ({ tripId, result: await this.transport.join(tripId) })));
    let next = this.granted;
    for (const { tripId, result } of outcomes) {
      // A room forgotten meanwhile (sign-out, leave) is not re-added by a late grant.
      if (!this.granted.has(tripId)) continue;
      next = roomsAfterJoin(next, tripId, result);
      this.listeners.roomResult(tripId, result);
    }
    if (next !== this.granted) this.setGranted(next);
  }

  /** Socket `disconnect`. */
  handleDisconnect(reason: string): void {
    if (reason === 'io client disconnect') return; // our own reconnect(); state already set
    this.listeners.state('reconnecting');
    // A server-side disconnect is not retried automatically by Socket.IO.
    if (reason === 'io server disconnect') this.transport.connect();
  }

  /** Socket `connect_error`. */
  handleConnectError(message: string): void {
    if (this.transport.active) {
      this.listeners.state('reconnecting');
      return;
    }
    this.listeners.state('disconnected');
    if (message === 'UNAUTHORIZED' && this.auth.getToken() && this.authRefreshes < MAX_AUTH_REFRESHES) {
      this.authRefreshes += 1;
      // Success or failure changes the token, which reconnects (signed in or anonymous).
      this.auth.refresh().catch(() => undefined);
      return;
    }
    const delay = message === 'UNAUTHORIZED' ? RETRY_AFTER_AUTH_EXHAUSTED_MS : RETRY_AFTER_REFUSAL_MS;
    this.clearRetry();
    this.retryTimer = this.scheduler.setTimeout(() => this.reconnect(), delay);
  }

  /** The access-token store changed (sign-in, refresh, sign-out). */
  tokenChanged(next: string | null): void {
    const nextSubject = tokenSubject(next);
    if (next === null || nextSubject === null || nextSubject !== this.subject) {
      // Signed out or a different identity: never rejoin the previous identity's rooms.
      if (this.granted.size > 0) this.setGranted(new Set());
    }
    this.subject = nextSubject;
    this.clearRetry();
    this.reconnect();
    this.scheduleProactiveRefresh();
  }

  async join(tripId: string): Promise<RoomJoinResult> {
    if (!this.transport.connected) return { ok: false, code: 'NOT_CONNECTED' };
    const result = await this.transport.join(tripId);
    this.setGranted(roomsAfterJoin(this.granted, tripId, result));
    return result;
  }

  leave(tripId: string): void {
    if (this.granted.has(tripId)) {
      const next = new Set(this.granted);
      next.delete(tripId);
      this.setGranted(next);
    }
    if (this.transport.connected) this.transport.leave(tripId);
  }

  private scheduleProactiveRefresh(): void {
    if (this.refreshTimer !== null) {
      this.scheduler.clearTimeout(this.refreshTimer);
      this.refreshTimer = null;
    }
    const token = this.auth.getToken();
    if (this.disposed || !token || this.granted.size === 0) return;
    const delay = refreshDelayMs(tokenExpiresAtMs(token), this.scheduler.now());
    if (delay === null) return;
    this.refreshTimer = this.scheduler.setTimeout(() => {
      this.refreshTimer = null;
      // Only if nobody refreshed meanwhile (the shared refresh is single-flight anyway).
      if (this.auth.getToken() === token && this.granted.size > 0) this.auth.refresh().catch(() => undefined);
    }, delay);
  }

  private clearRetry(): void {
    if (this.retryTimer !== null) {
      this.scheduler.clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
  }

  dispose(): void {
    this.disposed = true;
    this.clearRetry();
    if (this.refreshTimer !== null) this.scheduler.clearTimeout(this.refreshTimer);
  }
}
