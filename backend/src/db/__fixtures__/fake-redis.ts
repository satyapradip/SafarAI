import { EventEmitter } from 'node:events';
import type { RedisConnection } from '../redis.js';

/**
 * A controllable stand-in for an ioredis connection. `goDown()` makes every command reject and emits
 * `close` (as ioredis does when the server goes away); `comeUp()` emits `ready` again. No network.
 */
export class FakeRedisConnection extends EventEmitter implements RedisConnection {
  readonly store = new Map<string, string>();
  readonly ttl = new Map<string, number>();
  private up: boolean;

  constructor(options: { startUp?: boolean } = {}) {
    super();
    this.up = options.startUp ?? true;
  }

  /** While true the connection stays "ready" but no command ever gets a reply (a hung server). */
  private hung = false;

  private async ensureUp(): Promise<void> {
    // ioredis-style failure text; it names no host or credential.
    if (!this.up) throw new Error('Connection is closed.');
    if (this.hung) await new Promise<never>(() => {});
  }

  /** The server stops answering without closing the connection: no `close` event, commands never settle. */
  hang(): void {
    this.hung = true;
  }

  /** The server answers again (commands sent while hung stay unanswered, as on a real stalled socket). */
  unhang(): void {
    this.hung = false;
  }

  async connect(): Promise<void> {
    if (!this.up) throw new Error('connect ECONNREFUSED');
    queueMicrotask(() => this.emit('ready'));
  }

  disconnect(): void {
    this.goDown();
  }

  async get(key: string): Promise<string | null> {
    await this.ensureUp();
    return this.store.get(key) ?? null;
  }

  async set(key: string, value: string, mode?: 'EX', seconds?: number, condition?: 'NX'): Promise<'OK' | null> {
    await this.ensureUp();
    if (condition === 'NX' && this.store.has(key)) return null;
    this.store.set(key, value);
    if (mode === 'EX' && seconds) this.ttl.set(key, seconds);
    return 'OK';
  }

  async del(key: string): Promise<number> {
    await this.ensureUp();
    return this.store.delete(key) ? 1 : 0;
  }

  async ping(): Promise<string> {
    await this.ensureUp();
    return 'PONG';
  }

  goDown(): void {
    this.up = false;
    this.emit('close');
  }

  /** The server is reachable and answering again (also ends a hang). */
  comeUp(): void {
    this.up = true;
    this.hung = false;
    this.emit('ready');
  }
}

/** Lets the `ready` event queued by `connect()` fire. */
export const settle = () => new Promise<void>((resolve) => setTimeout(resolve, 0));
