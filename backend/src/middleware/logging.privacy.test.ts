import { describe, it, expect, vi, afterEach } from 'vitest';
import { Writable } from 'node:stream';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import express from 'express';
import request from 'supertest';
import pino from 'pino';
import pinoHttp from 'pino-http';
import {
  LOG_REDACTED,
  httpLogSerializers,
  logger,
  redactLogObject,
  requestLogSerializer,
  responseLogSerializer,
} from './error.middleware.js';
import { sosService } from '../services/sos.service.js';
import { mockSosPersistence } from '../db/__fixtures__/fake-sos-prisma.js';
import { weatherService } from '../services/weather.service.js';
import { config } from '../config/index.js';
import { dummySecret } from './__fixtures__/dummy-credentials.js';

// Phase 2: logs carry no credentials and no traveler coordinates. Previously the HTTP log recorded the full
// URL (query-string coordinates) and every response header, including the Set-Cookie refresh token, and
// the SOS and weather services logged exact coordinates. All values below are dummies.

const DUMMY_REFRESH = 'dummy-refresh-cookie-value-for-test';
const DUMMY_BEARER = 'dummy-bearer-token-for-test';

/** A pino logger writing JSON lines to memory, configured like the app logger. */
function memoryLogger() {
  const lines: string[] = [];
  const sink = new Writable({
    write(chunk, _enc, cb) {
      lines.push(...String(chunk).split('\n').filter(Boolean));
      cb();
    },
  });
  const log = pino({ level: 'info', formatters: { log: (object) => redactLogObject(object) } }, sink);
  return { log, text: () => lines.join('\n'), records: () => lines.map((l) => JSON.parse(l) as Record<string, unknown>) };
}

describe('HTTP log serializers', () => {
  it('record the request path without its query string', () => {
    expect(requestLogSerializer({ method: 'GET', url: '/api/v1/stations?latitude=12.97&longitude=77.59' })).toEqual({
      method: 'GET',
      path: '/api/v1/stations',
    });
    expect(requestLogSerializer({ method: 'POST', url: '/api/v1/sos' })).toEqual({ method: 'POST', path: '/api/v1/sos' });
    expect(requestLogSerializer({})).toEqual({ method: undefined, path: '' });
  });

  it('mask trip-intent session ids, which grant access to a guest trip, but keep other path segments', () => {
    const session = 'intent_0b0b0b0b-0000-4000-8000-0000000000b2';
    expect(requestLogSerializer({ method: 'GET', url: `/api/v1/trips/intent/${session}` }).path).toBe('/api/v1/trips/intent/intent_[REDACTED]');
    expect(requestLogSerializer({ method: 'GET', url: `/api/v1/trips/${session}?originLat=12.9` }).path).toBe('/api/v1/trips/intent_[REDACTED]');
    expect(requestLogSerializer({ method: 'GET', url: `/api/v1/trips/${session}/summary` }).path).toBe('/api/v1/trips/intent_[REDACTED]/summary');
    // Not a session id: a stored trip uuid, and the literal route segment "intent".
    expect(requestLogSerializer({ method: 'GET', url: '/api/v1/trips/aaaaaaaa-0000-4000-8000-00000000000a' }).path).toBe(
      '/api/v1/trips/aaaaaaaa-0000-4000-8000-00000000000a'
    );
    expect(requestLogSerializer({ method: 'POST', url: '/api/v1/trips/intent' }).path).toBe('/api/v1/trips/intent');
  });

  it('record only the response status code', () => {
    expect(responseLogSerializer({ statusCode: 200, headers: { 'set-cookie': 'x' } } as { statusCode: number })).toEqual({ statusCode: 200 });
  });

  it('an HTTP request log through pino-http has no query coordinates, cookies or authorization', async () => {
    const mem = memoryLogger();
    const app = express();
    app.use(pinoHttp({ logger: mem.log, serializers: httpLogSerializers }));
    app.get('/auth-like', (_req, res) => {
      res.cookie('safarai_refresh', DUMMY_REFRESH, { httpOnly: true });
      res.json({ ok: true });
    });

    await request(app)
      .get('/auth-like')
      .query({ latitude: '12.9716', longitude: '77.5946' })
      .set('Authorization', `Bearer ${DUMMY_BEARER}`)
      .set('Cookie', `safarai_refresh=${DUMMY_REFRESH}`);

    const text = mem.text();
    expect(text).toContain('"path":"/auth-like"');
    expect(text).toContain('"statusCode":200');
    expect(text).not.toContain(DUMMY_REFRESH);
    expect(text).not.toContain(DUMMY_BEARER);
    expect(text).not.toMatch(/12\.9716|77\.5946|latitude=/);
    expect(text).not.toMatch(/set-cookie|authorization/i);
  });

  it('the unhandled-error log masks the path the same way', async () => {
    const error = vi.spyOn(logger, 'error').mockImplementation(() => undefined);
    const { errorHandler } = await import('./error.middleware.js');
    const app = express();
    app.get('/api/v1/trips/:id', () => {
      throw new Error('boom');
    });
    app.use(errorHandler);

    const res = await request(app).get('/api/v1/trips/intent_0b0b0b0b-0000-4000-8000-0000000000b2').query({ originLat: '12.9716' });

    expect(res.status).toBe(500);
    const logged = JSON.stringify(error.mock.calls.map(([obj]) => ({ ...(obj as Record<string, unknown>), err: undefined })));
    expect(logged).toContain('/api/v1/trips/intent_[REDACTED]');
    expect(logged).not.toMatch(/0b0b0b0b|12\.9716|originLat/);
    error.mockRestore();
  });

  it.each([200, 404, 500])('masks cancellation IDs in HTTP %i and unexpected error logs', async (status) => {
    const bookingId = '22222222-0000-4000-8000-000000000022';
    const mem = memoryLogger();
    const error = vi.spyOn(logger, 'error').mockImplementation(() => undefined);
    try {
      const { errorHandler } = await import('./error.middleware.js');
      const app = express();
      app.use(pinoHttp({ logger: mem.log, serializers: httpLogSerializers, genReqId: () => 'fixture-request' }));
      app.delete('/api/v1/stations/bookings/:id', (req, res) => {
        res.locals.requestId = req.id;
        if (status === 500) throw new Error(`Private record ${req.params.id}`);
        res.sendStatus(status);
      });
      app.use(errorHandler);

      const response = await request(app).delete(`/api/v1/stations/bookings/${bookingId}?fixture=private`)
        .set('Authorization', `Bearer ${DUMMY_BEARER}`);
      expect(response.status).toBe(status);
      expect(mem.records()).toEqual([expect.objectContaining({
        req: { method: 'DELETE', path: '/api/v1/stations/bookings/:id' },
        res: { statusCode: status },
        responseTime: expect.any(Number),
      })]);
      expect(mem.text()).not.toContain(bookingId);
      expect(mem.text()).not.toContain(DUMMY_BEARER);
      if (status === 500) {
        expect(error).toHaveBeenCalledWith({
          operation: 'charging_hold_cancellation', method: 'DELETE',
          path: '/api/v1/stations/bookings/:id', requestId: 'fixture-request',
        }, 'Unhandled internal server error');
        expect(JSON.stringify(error.mock.calls)).not.toContain(bookingId);
      } else {
        expect(error).not.toHaveBeenCalled();
      }
    } finally {
      error.mockRestore();
    }
  });

  it('the app wires these serializers into its request logger', () => {
    const appSource = readFileSync(fileURLToPath(new URL('../app.ts', import.meta.url)), 'utf8');
    expect(appSource).toContain('serializers: httpLogSerializers');
    expect(appSource).not.toMatch(/url: req\.url/);
  });
});

describe('log redaction (backstop)', () => {
  it('censors credential fields wherever they appear in a logged object', () => {
    const mem = memoryLogger();
    mem.log.info(
      {
        password: dummySecret('dummy', 'password'),
        accessToken: dummySecret('dummy', 'access'),
        refreshToken: dummySecret('dummy', 'refresh'),
        nested: { apiKey: dummySecret('dummy', 'key'), api_key: dummySecret('dummy', 'key', '2'), token: dummySecret('dummy', 'token') },
        req: { headers: { authorization: 'Bearer dummy', cookie: 'a=b', 'set-cookie': 'c=d' } },
      },
      'redaction check'
    );
    const text = mem.text();
    for (const secret of ['dummy-password', 'dummy-access', 'dummy-refresh', 'dummy-key', 'dummy-token', 'Bearer dummy', 'a=b', 'c=d']) {
      expect(text, secret).not.toContain(secret);
    }
    expect(text).toContain('[REDACTED]');
  });

  // Realistic nesting: request bodies, provider/HTTP-client errors and option objects put credentials three
  // to five levels deep, and headers may be capitalised. pino `redact` paths (one level per `*`) missed these.
  it.each([
    ['a request body (depth 3)', { req: { body: { password: dummySecret('DEEP', 'pw') } } }],
    ['an HTTP-client error config (depth 4)', { err: { config: { headers: { authorization: 'DEEP-auth' } } } }],
    ['a provider error response (depth 5)', { err: { response: { config: { headers: { Authorization: 'DEEP-auth5' } } } } }],
    ['a capitalised header', { headers: { Authorization: 'DEEP-cap' } }],
    ['a nested Set-Cookie', { err: { res: { headers: { 'set-cookie': 'DEEP-cookie' } } } }],
    ['provider options', { provider: { options: { apiKey: dummySecret('DEEP', 'key'), appid: dummySecret('DEEP', 'appid') } } }],
    ['an array of records', { sessions: [{ refreshToken: dummySecret('DEEP', 'rt1') }, { REFRESHTOKEN: dummySecret('DEEP', 'rt2') }] }],
    ['a config-like object', { cfg: { DATABASE_URL: dummySecret('DEEP', 'db'), JWT_SECRET: dummySecret('DEEP', 'jwt') } }],
  ])('censors a credential inside %s', (_label, payload) => {
    const mem = memoryLogger();
    mem.log.info(payload, 'nested redaction check');
    expect(mem.text()).not.toMatch(/DEEP-/);
    expect(mem.text()).toContain(LOG_REDACTED);
  });

  it('keeps an Error reportable (type, message, stack) while censoring its credential properties', () => {
    const mem = memoryLogger();
    const err = Object.assign(new Error('provider failed'), { config: { headers: { Authorization: 'ERR-auth' } } });
    mem.log.warn({ err }, 'error with credential');
    const [record] = mem.records();
    const loggedErr = record.err as { type: string; message: string; stack: string; config: { headers: { Authorization: string } } };
    expect(loggedErr.type).toBe('Error');
    expect(loggedErr.message).toBe('provider failed');
    expect(loggedErr.stack).toContain('provider failed');
    expect(loggedErr.config.headers.Authorization).toBe(LOG_REDACTED);
  });

  it('keeps non-credential fields and never mutates the logged object', () => {
    const original = dummySecret('MUT', 'pw');
    const payload = { incidentId: 'abc', nested: { password: original, city: 'Pune' } };
    const redacted = redactLogObject(payload);
    expect(redacted).toEqual({ incidentId: 'abc', nested: { password: LOG_REDACTED, city: 'Pune' } });
    expect(payload.nested.password).toBe(original);
  });

  it('logs an object referenced twice (not a cycle) both times', () => {
    const shared = { region: 'west', token: dummySecret('SHARED', 't') };
    const out = redactLogObject({ a: shared, b: shared });
    expect(out).toEqual({ a: { region: 'west', token: LOG_REDACTED }, b: { region: 'west', token: LOG_REDACTED } });
  });

  it('keeps an error cause chain and an AggregateError list, redacted', () => {
    const mem = memoryLogger();
    const root = new Error('root cause', { cause: Object.assign(new Error('inner'), { config: { headers: { Authorization: 'CAUSE-auth' } } }) });
    const many = new AggregateError([new Error('first'), new Error('second')], 'several failed');
    mem.log.error({ err: root, agg: many }, 'chained');
    const text = mem.text();
    expect(text).toContain('root cause');
    expect(text).toContain('inner');
    expect(text).toContain('first');
    expect(text).toContain('second');
    expect(text).not.toContain('CAUSE-auth');
  });

  it('passes non-plain values (Date, Buffer) through unchanged', () => {
    const when = new Date('2026-10-30T00:00:00.000Z');
    const buf = Buffer.from('ab');
    const out = redactLogObject({ when, buf });
    expect(out.when).toBe(when);
    expect(out.buf).toBe(buf);
  });

  it('survives cycles and very deep objects', () => {
    const cyclic: Record<string, unknown> = { token: dummySecret('CYC', 't') };
    cyclic.self = cyclic;
    let deep: Record<string, unknown> = { password: dummySecret('BOTTOM') };
    for (let i = 0; i < 20; i += 1) deep = { next: deep };
    const out = JSON.stringify(redactLogObject({ cyclic, deep }));
    expect(out).not.toMatch(/CYC-t|BOTTOM/);
    expect(out).toContain('[Truncated]');
  });

  it('the app logger instance itself applies this redaction', () => {
    const formatters = (logger as unknown as Record<symbol, { log: (o: Record<string, unknown>) => Record<string, unknown> }>)[
      pino.symbols.formattersSym
    ];
    const out = formatters.log({ err: { response: { config: { headers: { Authorization: 'APP-auth' } } } }, path: '/x' });
    expect(JSON.stringify(out)).not.toContain('APP-auth');
    expect(out.path).toBe('/x');
  });
});

describe('service logs carry no coordinates', () => {
  const original = { key: config.OPENWEATHER_API_KEY, demo: config.DEMO_MODE };

  afterEach(() => {
    config.OPENWEATHER_API_KEY = original.key;
    config.DEMO_MODE = original.demo;
    weatherService.clearCache();
    vi.restoreAllMocks();
  });

  it('recording an SOS incident logs its id but not the location', async () => {
    mockSosPersistence();
    const info = vi.spyOn(logger, 'info');
    const incident = await sosService.createSosIncident('00000000-0000-4000-8000-0000000000aa', {
      latitude: 18.7845,
      longitude: 73.3752,
      vehicleMode: 'EV',
    });
    const logged = JSON.stringify(info.mock.calls);
    expect(logged).toContain(incident.incidentId);
    expect(logged).not.toMatch(/18\.7845|73\.3752|latitude|longitude/);
  });

  it('a failed weather lookup logs the failure but not the checkpoint coordinates', async () => {
    config.OPENWEATHER_API_KEY = 'test-key';
    config.DEMO_MODE = false;
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('network down'));
    const warn = vi.spyOn(logger, 'warn');

    expect(await weatherService.getPointForecast(28.6315, 77.2167, 'Fixture Point')).toBeNull();

    expect(warn).toHaveBeenCalled();
    const logged = JSON.stringify(warn.mock.calls.map(([obj, msg]) => [Object.keys(obj as object), msg]));
    expect(logged).not.toMatch(/latitude|longitude/);
    for (const [obj] of warn.mock.calls) {
      expect(obj).not.toHaveProperty('latitude');
      expect(obj).not.toHaveProperty('longitude');
    }
  });
});
