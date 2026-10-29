import { describe, it, expect, vi, afterEach } from 'vitest';
import { Writable } from 'node:stream';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import express from 'express';
import request from 'supertest';
import pino from 'pino';
import pinoHttp from 'pino-http';
import {
  LOG_REDACT_PATHS,
  httpLogSerializers,
  logger,
  requestLogSerializer,
  responseLogSerializer,
} from './error.middleware.js';
import { sosService } from '../services/sos.service.js';
import { weatherService } from '../services/weather.service.js';
import { config } from '../config/index.js';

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
  const log = pino({ level: 'info', redact: { paths: LOG_REDACT_PATHS, censor: '[REDACTED]' } }, sink);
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
        password: 'dummy-password',
        accessToken: 'dummy-access',
        refreshToken: 'dummy-refresh',
        nested: { apiKey: 'dummy-key', api_key: 'dummy-key-2', token: 'dummy-token' },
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

  it('the app logger uses the same redaction paths', () => {
    const src = readFileSync(fileURLToPath(new URL('./error.middleware.ts', import.meta.url)), 'utf8');
    expect(src).toMatch(/redact: \{ paths: LOG_REDACT_PATHS, censor: '\[REDACTED\]' \}/);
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
