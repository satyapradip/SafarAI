import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest';
import request from 'supertest';
import type { Express } from 'express';
import { createApp } from '../app.js';
import { prisma } from '../db/prisma.js';
import { ResilientRedisClient } from '../db/redis.js';
import { FakeRedisConnection, settle } from '../db/__fixtures__/fake-redis.js';

// Security slice (S3): liveness never depends on Redis or the database; readiness does (Redis required in
// production, the explicit in-memory fallback accepted in development); GET /health keeps its shape and 200.
// The client used by the health controller is swapped per test through this holder.
const state = vi.hoisted(() => ({ client: null as unknown as object }));
vi.mock('../db/redis.js', async () => {
  const actual = await vi.importActual<typeof import('../db/redis.js')>('../db/redis.js');
  const redis = new Proxy(
    {},
    {
      get: (_target, prop) => {
        const value = Reflect.get(state.client, prop, state.client);
        return typeof value === 'function' ? value.bind(state.client) : value;
      },
    }
  );
  return { ...actual, redis };
});

let app: Express;
let connection: FakeRedisConnection;
let dbUp: boolean;

beforeAll(() => {
  app = createApp();
});

async function useRedis(fallback: 'memory' | 'none', options: { startUp?: boolean } = {}) {
  connection = new FakeRedisConnection(options);
  state.client = new ResilientRedisClient(connection, fallback);
  await settle();
}

beforeEach(async () => {
  dbUp = true;
  vi.spyOn(prisma, '$queryRaw').mockImplementation((() => (dbUp ? Promise.resolve([1]) : Promise.reject(new Error('down')))) as never);
  await useRedis('none');
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('GET /health/live (liveness)', () => {
  it('is 200 while the process runs, even with Redis and the database down', async () => {
    connection.goDown();
    dbUp = false;
    const res = await request(app).get('/api/v1/health/live');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ALIVE');
    expect(typeof res.body.uptimeSeconds).toBe('number');
  });
});

describe('GET /health/ready (readiness), production semantics', () => {
  it('200 READY when the database and Redis answer', async () => {
    const res = await request(app).get('/api/v1/health/ready');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'READY', checks: { database: 'ok', redis: 'ok' } });
  });

  it('503 NOT_READY while Redis is down, and READY again after recovery', async () => {
    connection.goDown();
    const down = await request(app).get('/api/v1/health/ready');
    expect(down.status).toBe(503);
    expect(down.body).toEqual({ status: 'NOT_READY', checks: { database: 'ok', redis: 'unavailable' } });

    connection.comeUp();
    expect((await request(app).get('/api/v1/health/ready')).status).toBe(200);
  });

  it('503 NOT_READY when Redis was never reachable', async () => {
    await useRedis('none', { startUp: false });
    const res = await request(app).get('/api/v1/health/ready');
    expect(res.status).toBe(503);
    expect(res.body.checks.redis).toBe('unavailable');
  });

  it('503 NOT_READY when the database is down', async () => {
    dbUp = false;
    const res = await request(app).get('/api/v1/health/ready');
    expect(res.status).toBe(503);
    expect(res.body.checks).toEqual({ database: 'unavailable', redis: 'ok' });
  });

  it('names no host, URL or credential', async () => {
    connection.goDown();
    const res = await request(app).get('/api/v1/health/ready');
    expect(JSON.stringify(res.body)).not.toMatch(/redis:|postgres|127\.0\.0\.1|localhost|@/);
  });
});

describe('GET /health/ready, development semantics', () => {
  it('the explicit in-memory fallback is acceptable for readiness and is named as such', async () => {
    await useRedis('memory');
    connection.goDown();
    const res = await request(app).get('/api/v1/health/ready');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'READY', checks: { database: 'ok', redis: 'in-memory fallback' } });
  });
});

describe('GET /health (existing summary contract)', () => {
  it('keeps its shape and status 200 when healthy', async () => {
    const res = await request(app).get('/api/v1/health');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(Object.keys(res.body.data).sort()).toEqual(['services', 'status', 'timestamp', 'uptimeSeconds', 'version']);
    expect(res.body.data.status).toBe('UP');
    expect(res.body.data.services).toEqual({ database: 'healthy', redis: 'healthy' });
  });

  it('stays 200 (safe as a liveness probe) but reports DEGRADED and the unavailable dependency in production', async () => {
    connection.goDown();
    const res = await request(app).get('/api/v1/health');
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('DEGRADED');
    expect(res.body.data.services.redis).toBe('unavailable');
  });

  it('development keeps the previous wording for the in-memory fallback', async () => {
    await useRedis('memory');
    connection.goDown();
    const res = await request(app).get('/api/v1/health');
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('UP');
    expect(res.body.data.services.redis).toBe('in-memory fallback');
  });

  it('development keeps status UP with the database down (as before); readiness reports it', async () => {
    await useRedis('memory');
    dbUp = false;
    const res = await request(app).get('/api/v1/health');
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('UP');
    expect(res.body.data.services.database).toBe('unreachable (fallback mode)');
    expect((await request(app).get('/api/v1/health/ready')).status).toBe(503);
  });

  it('production reports DEGRADED (still 200) when the database is down', async () => {
    dbUp = false;
    const res = await request(app).get('/api/v1/health');
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('DEGRADED');
  });
});
