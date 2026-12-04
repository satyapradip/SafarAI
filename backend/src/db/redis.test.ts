import { describe, it, expect, vi } from 'vitest';
import { ResilientRedisClient, stateStoreUnavailable } from './redis.js';
import { ServiceUnavailableError } from '../middleware/error.middleware.js';
import { FakeRedisConnection, settle } from './__fixtures__/fake-redis.js';

// Security slice (S2): production fails closed when Redis is unavailable; development/test keep an explicit,
// per-instance in-memory fallback. No network: the connection is a test double.

async function client(fallback: 'memory' | 'none', options: { startUp?: boolean } = {}) {
  const connection = new FakeRedisConnection(options);
  const redis = new ResilientRedisClient(connection, fallback);
  await settle();
  return { connection, redis };
}

const expectUnavailable = async (promise: Promise<unknown>) => {
  const err = await promise.then(
    () => null,
    (e: unknown) => e
  );
  expect(err).toBeInstanceOf(ServiceUnavailableError);
  expect((err as ServiceUnavailableError).statusCode).toBe(503);
  expect((err as ServiceUnavailableError).code).toBe('STATE_STORE_UNAVAILABLE');
};

describe('ResilientRedisClient — production (no fallback)', () => {
  it('uses Redis while it is available, with TTLs', async () => {
    const { connection, redis } = await client('none');
    expect(redis.isConnected).toBe(true);
    await redis.set('k', 'v', 'EX', 60);
    expect(await redis.get('k')).toBe('v');
    expect(await redis.exists('k')).toBe(1);
    expect(connection.ttl.get('k')).toBe(60);
    expect(await redis.del('k')).toBe(1);
  });

  it('every operation fails with 503 while Redis is down; nothing is answered from memory', async () => {
    const { connection, redis } = await client('none');
    await redis.set('denylist:token:abc', 'revoked');
    connection.goDown();
    expect(redis.isConnected).toBe(false);
    await expectUnavailable(redis.get('denylist:token:abc'));
    await expectUnavailable(redis.exists('denylist:token:abc')); // never "0 = not revoked"
    await expectUnavailable(redis.set('k', 'v', 'EX', 10));
    await expectUnavailable(redis.del('k'));
    expect(redis.usingMemoryFallback).toBe(false);
  });

  it('a command that fails while still marked connected is also 503 (no silent fallback)', async () => {
    const { connection, redis } = await client('none');
    // The server stops answering before ioredis notices the closed socket.
    (connection as unknown as { up: boolean }).up = false;
    expect(redis.isConnected).toBe(true);
    await expectUnavailable(redis.exists('denylist:user_family:u1'));
  });

  it('fails with 503 when Redis was never reachable at startup', async () => {
    const { redis } = await client('none', { startUp: false });
    expect(redis.isConnected).toBe(false);
    await expectUnavailable(redis.get('k'));
    expect(await redis.ping()).toBe(false);
  });

  it('a client without any connection fails closed', async () => {
    const redis = new ResilientRedisClient(null, 'none');
    await expectUnavailable(redis.get('k'));
  });

  it('recovers when Redis becomes available again, with the data Redis kept', async () => {
    const { connection, redis } = await client('none');
    await redis.set('denylist:token:abc', 'revoked');
    connection.goDown();
    await expectUnavailable(redis.exists('denylist:token:abc'));
    connection.comeUp();
    expect(redis.isConnected).toBe(true);
    expect(await redis.exists('denylist:token:abc')).toBe(1);
    expect(await redis.ping()).toBe(true);
  });

  it('a hung Redis (connection open, no replies) fails with 503 within the command timeout', async () => {
    const connection = new FakeRedisConnection();
    const redis = new ResilientRedisClient(connection, 'none', { commandTimeoutMs: 50 });
    await settle();
    await redis.set('denylist:token:abc', 'revoked');
    connection.hang();
    expect(redis.isConnected).toBe(true); // the socket still looks ready
    const started = Date.now();
    await expectUnavailable(redis.exists('denylist:token:abc')); // not "0 = not revoked", and not pending
    await expectUnavailable(redis.set('k', 'v', 'EX', 10));
    expect(Date.now() - started).toBeLessThan(1000);
    expect(await redis.ping(50)).toBe(false);

    // Service resumes when the server answers again.
    connection.unhang();
    expect(await redis.exists('denylist:token:abc')).toBe(1);
    expect(await redis.ping(50)).toBe(true);
  });

  it('the default command timeout is bounded', async () => {
    const { REDIS_COMMAND_TIMEOUT_MS } = await import('./redis.js');
    expect(REDIS_COMMAND_TIMEOUT_MS).toBeGreaterThan(0);
    expect(REDIS_COMMAND_TIMEOUT_MS).toBeLessThanOrEqual(5000);
  });

  it('the 503 error carries no URL, host or credential', () => {
    const err = stateStoreUnavailable();
    expect(err.message).toBe('A required service is temporarily unavailable');
    expect(JSON.stringify({ code: err.code, message: err.message })).not.toMatch(/redis:|@|:\d{2,5}|password/i);
  });
});

describe('ResilientRedisClient — development/test (explicit memory fallback)', () => {
  it('claims a session rotation key exactly once while it is valid', async () => {
    const redis = new ResilientRedisClient(null, 'memory');
    const claims = await Promise.all([redis.setIfAbsent('rotation', 'first', 60), redis.setIfAbsent('rotation', 'second', 60)]);
    expect(claims).toEqual([true, false]);
    expect(await redis.get('rotation')).toBe('first');
    redis.close();
  });
  it('answers from its own in-memory store while Redis is down, honouring TTLs', async () => {
    const { connection, redis } = await client('memory');
    connection.goDown();
    expect(redis.usingMemoryFallback).toBe(true);
    await redis.set('k', 'v', 'EX', 1);
    expect(await redis.get('k')).toBe('v');
    expect(await redis.exists('k')).toBe(1);
    expect(await redis.del('k')).toBe(1);
    expect(await redis.get('k')).toBeNull();
  });

  it('expired in-memory entries are not returned', async () => {
    const { connection, redis } = await client('memory');
    connection.goDown();
    await redis.set('k', 'v', 'EX', 1);
    const realNow = Date.now;
    Date.now = () => realNow() + 2000;
    try {
      expect(await redis.get('k')).toBeNull();
    } finally {
      Date.now = realNow;
    }
  });

  it('the memory store is isolated per client instance (no module-wide shared map)', async () => {
    const a = await client('memory', { startUp: false });
    const b = await client('memory', { startUp: false });
    await a.redis.set('k', 'from-a');
    expect(await b.redis.get('k')).toBeNull();
  });

  it('a hung Redis in development falls back to memory after the timeout instead of hanging', async () => {
    const connection = new FakeRedisConnection();
    const redis = new ResilientRedisClient(connection, 'memory', { commandTimeoutMs: 50 });
    await settle();
    connection.hang();
    expect(await redis.set('k', 'v')).toBe('OK');
    expect(await redis.get('k')).toBe('v');
  });

  it('prefers Redis again once it is back', async () => {
    const { connection, redis } = await client('memory');
    connection.goDown();
    connection.comeUp();
    await redis.set('k', 'v');
    expect(connection.store.get('k')).toBe('v');
    expect(redis.usingMemoryFallback).toBe(false);
  });

  it('disconnects once and does not resume from memory or a late ready event after close', async () => {
    const { connection, redis } = await client('memory');
    const disconnect = vi.spyOn(connection, 'disconnect');
    redis.close();
    redis.close();
    connection.comeUp();
    expect(disconnect).toHaveBeenCalledOnce();
    expect(redis.isConnected).toBe(false);
    expect(redis.usingMemoryFallback).toBe(false);
    await expect(redis.get('k')).rejects.toMatchObject({ code: 'STATE_STORE_UNAVAILABLE' });
  });
});
