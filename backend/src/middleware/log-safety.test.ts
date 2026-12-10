import { describe, it, expect, vi, afterEach } from 'vitest';
import { EventEmitter } from 'node:events';
import { IncomingMessage } from 'node:http';
import { Socket } from 'node:net';
import { Writable } from 'node:stream';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import express from 'express';
import request from 'supertest';
import { ReplyError } from 'ioredis';
import { Prisma } from '@prisma/client';
import pinoHttp from 'pino-http';
import { createLogger, errorHandler, httpLogSerializers, logger } from './error.middleware.js';
import { envelopeMiddleware } from './envelope.middleware.js';
import { LOG_REDACTED, redactLogObjectOrPlaceholder, scrubLogText } from './log-safety.js';
import { DUMMY_JWT, credentialUrl } from './__fixtures__/dummy-credentials.js';
import { ProviderError, providerFailureLogFields } from '../providers/provider-log.js';
import { attachPrismaLogging, describeDatabaseTarget, type PrismaLogEventLike } from '../db/db-logging.js';
import { installFatalErrorHandlers } from '../process-handlers.js';
import { weatherService } from '../services/weather.service.js';
import { copilotService } from '../services/copilot.service.js';
import { ElevationClient } from '../domain/routing/elevation-client.js';
import { config } from '../config/index.js';

// Phase 2 residual hardening. Every assertion reads the final serialized log line written by a logger with
// the app logger's exact configuration (`createLogger`): hooks, formatters and serializers included. All
// identifiers, keys and coordinates below are dummies.

const DUMMY_SESSION = 'intent_0d0d0d0d-0000-4000-8000-00000000d001';
const DUMMY_USER = '00000000-0000-4000-8000-00000000dead';
const DUMMY_LAT = '19.07283';
const DUMMY_LON = '72.88261';
const DUMMY_KEY = 'DUMMY-PROVIDER-KEY-0001';
const DUMMY_EMAIL = 'dummy.traveler@example.test';

/** A logger configured like the app logger, writing JSON lines to memory. */
function memoryLogger() {
  const lines: string[] = [];
  const sink = new Writable({
    write(chunk, _enc, cb) {
      lines.push(...String(chunk).split('\n').filter(Boolean));
      cb();
    },
  });
  const log = createLogger(sink);
  return { log, text: () => lines.join('\n'), records: () => lines.map((l) => JSON.parse(l) as Record<string, unknown>) };
}

/** Sends the app logger's calls at `level` through a memory logger with the same configuration. */
function captureAppLogger(level: 'error' | 'warn' | 'info' | 'fatal') {
  const mem = memoryLogger();
  vi.spyOn(logger, level).mockImplementation(((...args: Parameters<typeof logger.info>) => mem.log[level](...args)) as never);
  return mem;
}

const expectNoDummies = (text: string) => {
  expect(text).not.toContain(DUMMY_SESSION.slice('intent_'.length));
  expect(text).not.toContain(DUMMY_USER);
  expect(text).not.toContain(DUMMY_LAT);
  expect(text).not.toContain(DUMMY_LON);
  expect(text).not.toContain(DUMMY_KEY);
  expect(text).not.toContain(DUMMY_EMAIL);
};

/** An app whose only route throws `err`, with the real request-id middleware and error handler. */
function failingApp(err: Error) {
  const app = express();
  app.use(envelopeMiddleware);
  app.post('/api/v1/trips/intent', () => {
    throw err;
  });
  app.use(errorHandler);
  return app;
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe('Phase A: Redis errors', () => {
  const storedIntent = JSON.stringify({ ownerUserId: DUMMY_USER, response: { origin: { latitude: Number(DUMMY_LAT), longitude: Number(DUMMY_LON) } } });

  it('an ioredis ReplyError reaching the error handler logs the command name but never its arguments', async () => {
    const mem = captureAppLogger('error');
    const err = Object.assign(new ReplyError("OOM command not allowed when used memory > 'maxmemory'."), {
      command: { name: 'set', args: [`trip_intent:${DUMMY_SESSION}`, storedIntent, 'EX', '3600'] },
    });

    const res = await request(failingApp(err)).post('/api/v1/trips/intent').set('X-Request-Id', 'req-dummy-1');

    expect(res.status).toBe(500);
    const text = mem.text();
    expectNoDummies(text);
    const loggedErr = mem.records()[0].err as { type: string; message: string; command: Record<string, unknown> };
    expect(loggedErr.type).toBe('ReplyError');
    expect(loggedErr.message).toContain('OOM command not allowed');
    expect(loggedErr.command).toEqual({ name: 'set' });
    expect(mem.records()[0].requestId).toBe('req-dummy-1');
  });

  it('an AbortError after a connection drop (command in flight) is reduced the same way', () => {
    const mem = memoryLogger();
    const err = Object.assign(new Error('Command aborted due to connection close'), {
      name: 'AbortError',
      command: { name: 'get', args: [`trip_itinerary:${DUMMY_SESSION}`] },
    });
    mem.log.error({ err }, 'redis failure');
    expectNoDummies(mem.text());
    expect(mem.text()).toContain('"command":{"name":"get"}');
  });

  it('a Redis key echoed in an error message or stack has its session id masked', () => {
    const mem = memoryLogger();
    const err = new Error(`WRONGTYPE for key trip_intent:${DUMMY_SESSION}`);
    mem.log.error({ err }, 'redis failure');
    expectNoDummies(mem.text());
    expect(mem.text()).toContain(`trip_intent:intent_${LOG_REDACTED}`);
  });
});

describe('Phase B: provider errors', () => {
  const original = { key: config.OPENWEATHER_API_KEY, base: config.OPENWEATHER_BASE_URL, demo: config.DEMO_MODE };
  afterEach(() => {
    config.OPENWEATHER_API_KEY = original.key;
    config.OPENWEATHER_BASE_URL = original.base;
    config.DEMO_MODE = original.demo;
    weatherService.clearCache();
  });

  const useWeather = (base = 'https://weather.example.test/data/2.5') => {
    config.OPENWEATHER_API_KEY = DUMMY_KEY;
    config.OPENWEATHER_BASE_URL = base;
    config.DEMO_MODE = false;
  };

  it('a malformed base URL (fetch echoes the whole URL) logs no key and no coordinates', async () => {
    useWeather('weather.example.test/data/2.5');
    // Node's own failure for an unparseable URL; no request is made.
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      throw new TypeError(`Failed to parse URL from ${String(url)}`, { cause: new TypeError('Invalid URL') });
    });
    const mem = captureAppLogger('warn');

    expect(await weatherService.getPointForecast(Number(DUMMY_LAT), Number(DUMMY_LON), 'Dummy Point')).toBeNull();

    const text = mem.text();
    expectNoDummies(text);
    expect(mem.records()[0]).toMatchObject({ provider: 'openweather', errorClass: 'TypeError' });
    expect(text).not.toContain('Failed to parse URL');
  });

  it('an HTTP failure logs the provider, error class, status and SafarAI-written reason', async () => {
    useWeather();
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{"message":"dummy upstream body"}', { status: 503 }));
    const mem = captureAppLogger('warn');

    expect(await weatherService.getPointForecast(Number(DUMMY_LAT), Number(DUMMY_LON))).toBeNull();

    expectNoDummies(mem.text());
    expect(mem.text()).not.toContain('dummy upstream body');
    expect(mem.records()[0]).toMatchObject({ provider: 'openweather', errorClass: 'ProviderError', httpStatus: 503, reason: 'OpenWeather HTTP 503' });
  });

  it('a network failure logs the system error code, not the error text', async () => {
    useWeather();
    const cause = Object.assign(new Error(`connect ECONNREFUSED weather.example.test:443 ?appid=${DUMMY_KEY}`), { code: 'ECONNREFUSED' });
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('fetch failed', { cause }));
    const mem = captureAppLogger('warn');

    expect(await weatherService.getPointForecast(Number(DUMMY_LAT), Number(DUMMY_LON))).toBeNull();

    expectNoDummies(mem.text());
    expect(mem.records()[0]).toMatchObject({ provider: 'openweather', errorClass: 'TypeError', errorCode: 'ECONNREFUSED' });
  });

  it('providerFailureLogFields keeps only fixed-token error codes', () => {
    expect(providerFailureLogFields('p', Object.assign(new Error('x'), { code: `bad code ${DUMMY_KEY}` }))).toEqual({ provider: 'p', errorClass: 'Error' });
    expect(providerFailureLogFields('p', 'a string')).toEqual({ provider: 'p', errorClass: 'string' });
    expect(providerFailureLogFields('p', new ProviderError('p', 'HTTP 429', 429))).toEqual({
      provider: 'p',
      errorClass: 'ProviderError',
      httpStatus: 429,
      reason: 'HTTP 429',
    });
  });

  it('Mistral CoPilot keeps its credential in the authorization header and never logs an upstream failure', async () => {
    const original = { COPILOT_PROVIDER: config.COPILOT_PROVIDER, MISTRAL_API_KEY: config.MISTRAL_API_KEY };
    config.COPILOT_PROVIDER = 'mistral';
    config.MISTRAL_API_KEY = DUMMY_KEY;
    try {
      const fetchSpy = vi.spyOn(globalThis,'fetch').mockRejectedValue(new TypeError(DUMMY_KEY));
      const mem = captureAppLogger('warn');
      const answer = await copilotService.processQuery({query:'travel cost',language:'en'});
      expect(answer.answer).toContain('cost is unknown');
      expect(fetchSpy).toHaveBeenCalledTimes(1);
      const [url, init] = fetchSpy.mock.calls[0];
      expect(url).toBe('https://api.mistral.ai/v1/chat/completions');
      expect((init?.headers as Record<string,string>).Authorization).toBe('Bearer ' + DUMMY_KEY);
      expectNoDummies(mem.text());
    } finally { Object.assign(config, original); }
  });

  it('an Open-Elevation failure logs safe fields only, not the error text', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(
      new TypeError(`Failed to parse URL from elevation.example.test/lookup?key=${DUMMY_KEY}&lat=${DUMMY_LAT}`)
    );
    const mem = captureAppLogger('warn');

    expect(await ElevationClient.fetchElevations([[Number(DUMMY_LON), Number(DUMMY_LAT)]])).toBeNull();

    expectNoDummies(mem.text());
    expect(mem.text()).not.toContain('Failed to parse URL');
    expect(mem.records()[0]).toMatchObject({ provider: 'open-elevation', errorClass: 'TypeError' });
    expect(mem.records()[0]).not.toHaveProperty('err');
  });

  it('no provider catch block passes a raw error or its message to the logger', () => {
    const rawErrorLog = /logger\.\w+\(\s*\{[^}]*\b(err|modelErr|error)\b\s*[,}]|logger\.\w+\([^)]*\b(err|modelErr|e)\.message|errorMessage/;
    for (const file of [
      '../services/weather.service.ts',
      '../services/ai-planning.service.ts',
      '../domain/routing/elevation-client.ts',
    ]) {
      const source = readFileSync(fileURLToPath(new URL(file, import.meta.url)), 'utf8');
      expect(source, file).not.toMatch(rawErrorLog);
      expect(source, file).toContain('providerFailureLogFields(');
    }
  });

  it('the optional language adapter keeps the key in the header and logs no provider payload', () => {
    const source = readFileSync(fileURLToPath(new URL('../providers/text-model.ts', import.meta.url)), 'utf8');
    expect(source).toContain("headers.Authorization = 'Bearer '");
    expect(source).not.toMatch(/console\.|logger\.|[?&]key=/);
  });

  it('no service builds a provider URL with a Gemini key in the query string', () => {
    for (const file of ['../providers/text-model.ts']) {
      const source = readFileSync(fileURLToPath(new URL(file, import.meta.url)), 'utf8');
      expect(source, file).not.toMatch(/[?&]key=\$\{/);
      expect(source, file).toContain("headers['x-goog-api-key'] = config.GEMINI_API_KEY");
    }
  });
});

describe('Phase C: Prisma', () => {
  const clientVersion = '5.22.0';

  it('a known request error is logged with its code, target and client version, never its message values', async () => {
    const mem = captureAppLogger('error');
    const err = new Prisma.PrismaClientKnownRequestError(
      `Invalid \`prisma.user.create()\` invocation:\n{ data: { email: "${DUMMY_EMAIL}", latitude: ${DUMMY_LAT} } }\nUnique constraint failed on the fields: (\`email\`)`,
      { code: 'P2002', clientVersion, meta: { target: ['email'], message: `Key (email)=(${DUMMY_EMAIL})` } }
    );

    const res = await request(failingApp(err)).post('/api/v1/trips/intent');

    expect(res.status).toBe(500);
    const text = mem.text();
    expectNoDummies(text);
    const loggedErr = mem.records()[0].err as Record<string, unknown>;
    expect(loggedErr).toMatchObject({ type: 'PrismaClientKnownRequestError', code: 'P2002', clientVersion, meta: { target: ['email'] } });
    expect(String(loggedErr.message)).toContain('P2002');
    expect(String(loggedErr.stack)).toMatch(/^PrismaClientKnownRequestError: /);
  });

  it('a validation error, whose message renders the call arguments, is reduced to its class', () => {
    const mem = memoryLogger();
    const err = new Prisma.PrismaClientValidationError(
      `Invalid \`prisma.trip.findMany()\` invocation:\n{ where: { ownerId: "${DUMMY_USER}", originLat: ${DUMMY_LAT} } }\nArgument \`originLat\`: Invalid value provided.`,
      { clientVersion }
    );
    mem.log.error({ err }, 'db failure');
    expectNoDummies(mem.text());
    expect(mem.records()[0].err).toMatchObject({ type: 'PrismaClientValidationError', clientVersion });
  });

  it('Prisma error and warn events go through the app logger with their target only', () => {
    const mem = memoryLogger();
    const listeners: Record<string, (e: PrismaLogEventLike) => void> = {};
    attachPrismaLogging({ $on: (event, cb) => void (listeners[event] = cb) }, mem.log);

    listeners.error({ target: 'quaint::connector', message: `insert failed for ${DUMMY_EMAIL} at ${DUMMY_LAT}` });
    listeners.warn({ target: 'prisma:client', message: `postgresql://dummy:${DUMMY_KEY}@db.example.test/app` });

    expectNoDummies(mem.text());
    expect(mem.records()).toMatchObject([
      { level: 50, prismaTarget: 'quaint::connector' },
      { level: 40, prismaTarget: 'prisma:client' },
    ]);
  });

  it('the Prisma client emits log events instead of writing to stdout', () => {
    const source = readFileSync(fileURLToPath(new URL('../db/prisma.ts', import.meta.url)), 'utf8');
    expect(source).toContain("{ emit: 'event', level: 'error' }");
    expect(source).toContain('attachPrismaLogging(client, logger)');
    expect(source).not.toMatch(/log:\s*\[\s*'/);
  });
});

describe('Phase D: messages and boot logs', () => {
  it('scrubs credentials, query strings, bearer tokens, JWTs and session ids from text', () => {
    expect(scrubLogText(`postgresql://app:${DUMMY_KEY}@db.example.test:5432/app`)).toBe(`postgresql://${LOG_REDACTED}@db.example.test:5432/app`);
    expect(scrubLogText(credentialUrl('postgresql', 'app', 'pa:ss@word', 'db.example.test/app'))).toBe(`postgresql://${LOG_REDACTED}@db.example.test/app`);
    expect(scrubLogText(`GET https://p.example.test/v1/forecast?lat=${DUMMY_LAT}&appid=${DUMMY_KEY} failed`)).toBe(
      `GET https://p.example.test/v1/forecast?${LOG_REDACTED} failed`
    );
    expect(scrubLogText(`Failed to parse URL from p.example.test/v1?key=${DUMMY_KEY}`)).toBe(`Failed to parse URL from p.example.test/v1?${LOG_REDACTED}`);
    expect(scrubLogText(`connect ECONNREFUSED 10.0.0.5:5432 host=db password=${DUMMY_KEY} sslmode=require`)).toBe(
      `connect ECONNREFUSED 10.0.0.5:5432 host=db password=${LOG_REDACTED} sslmode=require`
    );
    expect(scrubLogText(`Authorization: Bearer ${DUMMY_KEY}`)).toBe(`Authorization: Bearer ${LOG_REDACTED}`);
    expect(scrubLogText(`token ${DUMMY_JWT} rejected`)).toBe(`token ${LOG_REDACTED} rejected`);
    expect(scrubLogText(`/api/v1/trips/${DUMMY_SESSION}/itinerary`)).toBe(`/api/v1/trips/intent_${LOG_REDACTED}/itinerary`);
  });

  it('leaves ordinary diagnostic text alone', () => {
    for (const text of [
      'connect ECONNREFUSED 127.0.0.1:5432',
      'Gemini HTTP error 503',
      'Is the value set? x = 1',
      'OSRM route is malformed at routes.0.geometry: Required',
      'Unique constraint failed on the fields: (`email`)',
    ]) {
      expect(scrubLogText(text)).toBe(text);
    }
  });

  it('scrubs the message string, interpolation arguments and error messages and stacks in final output', () => {
    const mem = memoryLogger();
    mem.log.warn(`request to https://p.example.test/x?key=${DUMMY_KEY} failed`);
    mem.log.warn('upstream %s', `Bearer ${DUMMY_KEY}`);
    mem.log.error({ err: new Error(`login for ${DUMMY_SESSION} with ${DUMMY_JWT}`) }, 'failure');
    const text = mem.text();
    expectNoDummies(text);
    expect(text).not.toContain(DUMMY_JWT);
    expect(text).toContain('https://p.example.test/x?[REDACTED]');
  });

  it('the boot log describes the database target without credentials, host or name', () => {
    expect(describeDatabaseTarget(`postgresql://app:${DUMMY_KEY}@db.example.test:5432/app?sslmode=require`)).toEqual({
      databaseProtocol: 'postgresql',
      databaseHost: 'remote',
    });
    expect(describeDatabaseTarget(credentialUrl('postgresql', 'u', 'p', 'localhost:5432/app'))).toEqual({ databaseProtocol: 'postgresql', databaseHost: 'local' });
    expect(describeDatabaseTarget(`not a url ${DUMMY_KEY}`)).toEqual({ databaseProtocol: 'unknown', databaseHost: 'unparseable' });
    const index = readFileSync(fileURLToPath(new URL('../index.ts', import.meta.url)), 'utf8');
    expect(index).not.toMatch(/\$\{config\.DATABASE_URL/);
    expect(index).not.toMatch(/\$\{e instanceof Error \? e\.message/);
  });
});

describe('Phase E: logger structure', () => {
  it('redacts credentials inside class instances, toJSON results, Maps and Sets', () => {
    class ClientConfig {
      headers = { Authorization: `Bearer ${DUMMY_KEY}` };
      retries = 2;
    }
    class Serializable {
      toJSON() {
        return { apiKey: DUMMY_KEY, region: 'west' };
      }
    }
    const mem = memoryLogger();
    mem.log.info(
      {
        cfg: new ClientConfig(),
        ser: new Serializable(),
        plainToJson: { toJSON: () => ({ token: DUMMY_KEY }) },
        map: new Map<string, unknown>([
          ['token', DUMMY_KEY],
          ['nested', { refreshToken: DUMMY_KEY }],
          ['city', 'Pune'],
        ]),
        set: new Set([{ password: DUMMY_KEY }, 'kept']),
      },
      'structures'
    );
    const text = mem.text();
    expectNoDummies(text);
    const [record] = mem.records();
    expect(record.cfg).toEqual({ headers: { Authorization: LOG_REDACTED }, retries: 2 });
    expect(record.ser).toEqual({ apiKey: LOG_REDACTED, region: 'west' });
    expect(record.map).toEqual({ token: LOG_REDACTED, nested: { refreshToken: LOG_REDACTED }, city: 'Pune' });
    expect(record.set).toEqual([{ password: LOG_REDACTED }, 'kept']);
  });

  it('logs a URL object as origin and path only', () => {
    const mem = memoryLogger();
    mem.log.info({ target: new URL(`https://dummy:${DUMMY_KEY}@p.example.test/v1/forecast?lat=${DUMMY_LAT}&appid=${DUMMY_KEY}#x`) }, 'url');
    expectNoDummies(mem.text());
    expect(mem.records()[0].target).toBe('https://p.example.test/v1/forecast');
  });

  it('redacts child-logger bindings', () => {
    const mem = memoryLogger();
    mem.log.child({ token: DUMMY_KEY, sessionId: DUMMY_SESSION, route: '/x' }).info('child');
    expectNoDummies(mem.text());
    expect(mem.records()[0]).toMatchObject({ token: LOG_REDACTED, sessionId: LOG_REDACTED, route: '/x' });
  });

  it('redacts nested bindings of a grandchild logger, keeping safe ones', () => {
    const mem = memoryLogger();
    mem.log
      .child({ component: 'trips', auth: { authorization: `Bearer ${DUMMY_KEY}` } })
      .child({ requestKey: `trip_intent:${DUMMY_SESSION}`, ctx: { userPassword: DUMMY_KEY, lat: 'kept-field' } })
      .info('grandchild');
    expectNoDummies(mem.text());
    expect(mem.records()[0]).toMatchObject({
      component: 'trips',
      auth: { authorization: LOG_REDACTED },
      requestKey: `trip_intent:intent_${LOG_REDACTED}`,
      ctx: { userPassword: LOG_REDACTED, lat: 'kept-field' },
    });
  });

  it.each([
    'refresh_token',
    'sessionId',
    'jwt',
    'bearer',
    'passwordHash',
    'pwd',
    'privateKey',
    'accessKey',
    'x-goog-api-key',
    'csrfToken',
    'clientSecret',
    'REDIS_URL',
  ])('redacts the key %s', (key) => {
    const mem = memoryLogger();
    mem.log.info({ deep: { [key]: DUMMY_KEY } }, 'key variant');
    expect(mem.text()).not.toContain(DUMMY_KEY);
  });

  it('reduces a raw HTTP request to method and path, and never traverses a socket', () => {
    const mem = memoryLogger();
    const req = new IncomingMessage(new Socket());
    req.method = 'GET';
    req.url = `/api/v1/trips/${DUMMY_SESSION}?lat=${DUMMY_LAT}`;
    req.headers = { authorization: `Bearer ${DUMMY_KEY}`, cookie: `safarai_refresh=${DUMMY_KEY}` };
    mem.log.info({ req, nested: { sock: new Socket(), emitter: new EventEmitter() } }, 'raw request');
    expectNoDummies(mem.text());
    const [record] = mem.records();
    expect(record.req).toEqual({ method: 'GET', path: `/api/v1/trips/intent_${LOG_REDACTED}` });
    expect(record.nested).toEqual({ sock: '[Socket]', emitter: '[EventEmitter]' });
  });

  it('the HTTP request log (pino-http child bindings) keeps method, path and status only', async () => {
    const mem = memoryLogger();
    const app = express();
    app.use(pinoHttp({ logger: mem.log, serializers: httpLogSerializers }));
    app.get('/api/v1/trips/:id', (_req, res) => {
      res.cookie('safarai_refresh', DUMMY_KEY, { httpOnly: true });
      res.json({ ok: true });
    });

    await request(app)
      .get(`/api/v1/trips/${DUMMY_SESSION}`)
      .query({ lat: DUMMY_LAT, lon: DUMMY_LON })
      .set('Authorization', `Bearer ${DUMMY_KEY}`)
      .set('Cookie', `safarai_refresh=${DUMMY_KEY}`);

    expectNoDummies(mem.text());
    expect(mem.records()[0]).toMatchObject({
      req: { method: 'GET', path: `/api/v1/trips/intent_${LOG_REDACTED}` },
      res: { statusCode: 200 },
    });
  });

  it('fails closed: a value that cannot be redacted is never logged raw and never throws into the caller', () => {
    const hostile = {
      apiKey: DUMMY_KEY,
      get boom(): string {
        throw new Error('getter failure');
      },
    };
    expect(redactLogObjectOrPlaceholder({ hostile })).toEqual({ logRedactionFailed: true });
    const mem = memoryLogger();
    expect(() => mem.log.info({ hostile }, 'hostile')).not.toThrow();
    expect(mem.text()).not.toContain(DUMMY_KEY);
    expect(mem.records()[0]).toMatchObject({ logRedactionFailed: true, msg: 'hostile' });
  });

  it('keeps Date, Buffer, Error causes and AggregateError members in final output', () => {
    const mem = memoryLogger();
    const err = new Error('outer', { cause: Object.assign(new Error('inner cause'), { apiKey: DUMMY_KEY }) });
    const agg = new AggregateError([new Error('first member'), new Error('second member')], 'several');
    mem.log.error({ err, agg, when: new Date('2026-10-30T00:00:00.000Z'), buf: Buffer.from('ab') }, 'kept');
    const text = mem.text();
    expect(text).not.toContain(DUMMY_KEY);
    for (const expected of ['outer', 'inner cause', 'first member', 'second member', '2026-10-30T00:00:00.000Z', '"type":"Buffer"']) {
      expect(text).toContain(expected);
    }
  });
});

describe('Phase F: fatal process errors', () => {
  const fakeProcess = () => {
    const proc = Object.assign(new EventEmitter(), { exit: vi.fn() });
    return proc;
  };

  it('logs an uncaught exception through the redacting logger, then exits with code 1', () => {
    const mem = memoryLogger();
    const proc = fakeProcess();
    installFatalErrorHandlers(proc, mem.log);

    proc.emit('uncaughtException', Object.assign(new Error(`crash for ${DUMMY_SESSION}`), { command: { name: 'set', args: [DUMMY_USER] } }));

    expect(proc.exit).toHaveBeenCalledWith(1);
    expectNoDummies(mem.text());
    expect(mem.records()[0]).toMatchObject({ level: 60, kind: 'uncaughtException', err: { command: { name: 'set' } } });
  });

  it('treats an unhandled rejection as fatal, logging a non-Error reason by type only', () => {
    const mem = memoryLogger();
    const proc = fakeProcess();
    installFatalErrorHandlers(proc, mem.log);

    proc.emit('unhandledRejection', { sessionId: DUMMY_SESSION, latitude: DUMMY_LAT });

    expect(proc.exit).toHaveBeenCalledWith(1);
    expectNoDummies(mem.text());
    expect(mem.records()[0]).toMatchObject({ level: 60, kind: 'unhandledRejection', reasonType: 'object' });
  });

  it('still exits when logging itself fails', () => {
    const proc = fakeProcess();
    installFatalErrorHandlers(proc, {
      fatal: () => {
        throw new Error('log sink down');
      },
    } as never);
    expect(() => proc.emit('uncaughtException', new Error('boom'))).toThrow('log sink down');
    expect(proc.exit).toHaveBeenCalledWith(1);
  });

  it('the server entry point installs the handlers', () => {
    const index = readFileSync(fileURLToPath(new URL('../index.ts', import.meta.url)), 'utf8');
    expect(index).toContain('installFatalErrorHandlers(process, logger)');
  });
});
