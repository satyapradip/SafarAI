import Redis from 'ioredis';
import { config } from '../config/index.js';
import { ServiceUnavailableError } from '../middleware/error.middleware.js';

/**
 * Where state goes when Redis cannot be used.
 * - `memory`: development and test only. An in-process map, isolated to this client instance.
 * - `none`: production. Nothing is stored or read elsewhere; every operation fails with 503.
 *
 * Redis holds security state (refresh-token denylist, session revocation) and trip intents. In production
 * a Redis failure is never read as "not revoked" or "not found": it is a `STATE_STORE_UNAVAILABLE` error.
 */
export type RedisFallback = 'memory' | 'none';

/** The part of an ioredis client this module uses (an ioredis instance, or a test double). */
export interface RedisConnection {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<unknown>;
  set(key: string, value: string, mode: 'EX', seconds: number): Promise<unknown>;
  set(key: string, value: string, mode: 'EX', seconds: number, condition: 'NX'): Promise<unknown>;
  del(key: string): Promise<number>;
  ping(): Promise<string>;
  connect(): Promise<void>;
  disconnect(): void;
  on(event: 'ready' | 'close' | 'end' | 'error', listener: (...args: unknown[]) => void): unknown;
}

/** The client-facing error for an unusable Redis. It carries no URL, host or credential. */
export const stateStoreUnavailable = (): ServiceUnavailableError =>
  new ServiceUnavailableError('STATE_STORE_UNAVAILABLE', 'A required service is temporarily unavailable');

/**
 * Longest a single Redis command may take. A Redis that stops answering without closing the connection
 * would otherwise leave requests waiting indefinitely (the socket still reports "ready"); past this limit
 * the operation fails like any other Redis failure (503 in production).
 */
export const REDIS_COMMAND_TIMEOUT_MS = 2000;

/** Rejects when `promise` has not settled within `ms`. The timer is always cleared. */
async function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('Redis command timed out')), ms);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

export class ResilientRedisClient {
  public isConnected = false;
  private closed = false;
  private readonly memory: Map<string, { value: string; expiry: number | null }> | null;
  private readonly commandTimeoutMs: number;

  constructor(
    private readonly client: RedisConnection | null,
    readonly fallback: RedisFallback,
    options: { commandTimeoutMs?: number } = {}
  ) {
    this.commandTimeoutMs = options.commandTimeoutMs ?? REDIS_COMMAND_TIMEOUT_MS;
    this.memory = fallback === 'memory' ? new Map() : null;
    if (!client) return;
    client.on('ready', () => {
      this.isConnected = !this.closed;
    });
    for (const event of ['close', 'end', 'error'] as const) {
      client.on(event, () => {
        this.isConnected = false;
      });
    }
    client.connect().catch(() => {
      // Reported through isConnected; the error may name the host, so it is not logged here.
      this.isConnected = false;
    });
  }

  /** True while the development/test in-memory store is answering instead of Redis. */
  get usingMemoryFallback(): boolean {
    return !this.closed && this.memory !== null && !this.isConnected;
  }

  /** Stop retries and drop process-local state after HTTP requests have drained. */
  close(): void {
    if (this.closed) return;
    this.closed = true;
    this.isConnected = false;
    this.memory?.clear();
    this.client?.disconnect();
  }

  /** Whether Redis answers a PING within `timeoutMs`. Never throws. */
  async ping(timeoutMs = 1000): Promise<boolean> {
    if (!this.client || !this.isConnected) return false;
    try {
      return (await withTimeout(this.client.ping(), timeoutMs)) === 'PONG';
    } catch {
      return false;
    }
  }

  /**
   * Runs a Redis command, or the development fallback; in production a failure (error, closed connection
   * or no answer within the command timeout) is a 503 error.
   */
  private async run<T>(command: (client: RedisConnection) => Promise<T>, inMemory: () => T): Promise<T> {
    if (this.closed) throw stateStoreUnavailable();
    if (this.client && this.isConnected) {
      try {
        return await withTimeout(command(this.client), this.commandTimeoutMs);
      } catch {
        // Fall through: the store is unusable for this operation.
      }
    }
    if (this.closed || !this.memory) throw stateStoreUnavailable();
    return inMemory();
  }

  async get(key: string): Promise<string | null> {
    return this.run(
      (client) => client.get(key),
      () => {
        const entry = this.memory!.get(key);
        if (!entry) return null;
        if (entry.expiry && entry.expiry < Date.now()) {
          this.memory!.delete(key);
          return null;
        }
        return entry.value;
      }
    );
  }

  async set(key: string, value: string, mode?: string, duration?: number): Promise<'OK' | null> {
    return this.run(
      async (client) => {
        if (mode === 'EX' && duration) await client.set(key, value, 'EX', duration);
        else await client.set(key, value);
        return 'OK' as const;
      },
      () => {
        const expiry = mode === 'EX' && duration ? Date.now() + duration * 1000 : null;
        this.memory!.set(key, { value, expiry });
        return 'OK' as const;
      }
    );
  }

  async del(key: string): Promise<number> {
    return this.run(
      (client) => client.del(key),
      () => (this.memory!.delete(key) ? 1 : 0)
    );
  }

  async setIfAbsent(key: string, value: string, seconds: number): Promise<boolean> {
    return this.run(
      async (client) => (await client.set(key, value, 'EX', seconds, 'NX')) === 'OK',
      () => {
        const existing = this.memory!.get(key);
        const now = Date.now();
        if (existing && (existing.expiry === null || existing.expiry > now)) return false;
        this.memory!.set(key, { value, expiry: now + seconds * 1000 });
        return true;
      }
    );
  }

  async exists(key: string): Promise<number> {
    const val = await this.get(key);
    return val !== null ? 1 : 0;
  }
}

/**
 * The application client. Production keeps reconnecting with backoff (so service resumes when Redis comes
 * back) and has no fallback; development and test stop retrying after a few attempts and use memory.
 */
export function createRedisClient(cfg: Pick<typeof config, 'NODE_ENV' | 'REDIS_URL'>): ResilientRedisClient {
  const production = cfg.NODE_ENV === 'production';
  let connection: RedisConnection | null = null;
  try {
    connection = new Redis(cfg.REDIS_URL, {
      maxRetriesPerRequest: 1,
      // ioredis also rejects (and drops) a command that gets no reply in time, so a hung server does not
      // accumulate pending commands; ResilientRedisClient applies the same limit to every operation.
      commandTimeout: REDIS_COMMAND_TIMEOUT_MS,
      retryStrategy: (times) => (production ? Math.min(times * 200, 5000) : times > 3 ? null : Math.min(times * 100, 1000)),
      enableOfflineQueue: false,
      lazyConnect: true,
    }) as unknown as RedisConnection;
  } catch {
    connection = null;
  }
  return new ResilientRedisClient(connection, production ? 'none' : 'memory');
}

export const redis = createRedisClient(config);
