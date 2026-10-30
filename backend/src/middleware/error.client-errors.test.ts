import { describe, it, expect, vi, afterEach } from 'vitest';
import express from 'express';
import request from 'supertest';
import { z } from 'zod';
import { createApp } from '../app.js';
import { INTERNAL_ERROR_MESSAGE, NotFoundError, clientErrorStatus, errorHandler, logger } from './error.middleware.js';

// Phase 2 (adversarial review M1): a client error raised by Express or its middleware keeps its 4xx status.
// Before, a malformed percent-encoded route parameter (Express's URIError, status 400) was answered as a 500
// and logged in full as an internal error, writing attacker-supplied text to the error log. Inputs are dummies.

/** An app whose only route throws `err`, with the real error handler. */
function appThrowing(err: unknown) {
  const app = express();
  app.get('/boom', () => {
    throw err;
  });
  app.use(errorHandler);
  return app;
}

/** A route with a parameter, like the station and trip routes, with the real error handler. */
function appWithParam() {
  const app = express();
  app.get('/items/:id', (req, res) => {
    res.json({ success: true, id: req.params.id });
  });
  app.use(errorHandler);
  return app;
}

const withStatus = (fields: Record<string, unknown>, message = 'dummy internal detail /srv/app/x.ts DUMMY_SECRET') =>
  Object.assign(new Error(message), fields);

afterEach(() => {
  vi.restoreAllMocks();
});

describe('client errors (4xx) raised by Express or its middleware', () => {
  it('answers a URIError with status 400 as 400 Bad Request, without logging it as a server error', async () => {
    const error = vi.spyOn(logger, 'error').mockImplementation(() => undefined);
    const err = Object.assign(new URIError("Failed to decode param '%ZZDUMMY_INPUT'"), { status: 400, statusCode: 400 });

    const res = await request(appThrowing(err)).get('/boom');

    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({ success: false, error: { code: 'BAD_REQUEST', message: 'Bad Request' } });
    expect(JSON.stringify(res.body)).not.toMatch(/DUMMY_INPUT|decode|stack|URIError/);
    expect(error).not.toHaveBeenCalled();
  });

  it('answers a malformed percent-encoded route parameter with 400, not 500', async () => {
    const error = vi.spyOn(logger, 'error').mockImplementation(() => undefined);

    const res = await request(appWithParam()).get('/items/%ZZDUMMY_INPUT');

    expect(res.status).toBe(400);
    expect(res.body.error).toMatchObject({ code: 'BAD_REQUEST', message: 'Bad Request' });
    expect(JSON.stringify(res.body)).not.toContain('DUMMY_INPUT');
    expect(error).not.toHaveBeenCalled();
    // A well-formed parameter is unaffected.
    expect((await request(appWithParam()).get('/items/abc%20def')).body).toMatchObject({ success: true, id: 'abc def' });
  });

  it.each([
    [{ status: 404 }, 404, 'NOT_FOUND', 'Not Found'],
    [{ statusCode: 405 }, 405, 'METHOD_NOT_ALLOWED', 'Method Not Allowed'],
    [{ status: 413, statusCode: 413 }, 413, 'PAYLOAD_TOO_LARGE', 'Payload Too Large'],
    [{ status: 429 }, 429, 'TOO_MANY_REQUESTS', 'Too Many Requests'],
    [{ status: 431 }, 431, 'REQUEST_HEADER_FIELDS_TOO_LARGE', 'Request Header Fields Too Large'],
    [{ status: 499 }, 499, 'CLIENT_ERROR', 'Client error'],
  ])('answers %o with %i and a standard message only', async (fields, status, code, message) => {
    const error = vi.spyOn(logger, 'error').mockImplementation(() => undefined);

    const res = await request(appThrowing(withStatus(fields))).get('/boom');

    expect(res.status).toBe(status);
    expect(res.body.error).toMatchObject({ code, message });
    expect(Object.keys(res.body.error).sort()).toEqual(['code', 'message', 'timestamp']);
    expect(JSON.stringify(res.body)).not.toMatch(/DUMMY_SECRET|\/srv\/app|stack/);
    expect(error).not.toHaveBeenCalled();
  });

  it.each([
    ['a numeric string', { status: '400' }],
    ['a fraction', { status: 400.5 }],
    ['NaN', { status: Number.NaN }],
    ['a 3xx status', { status: 302 }],
    ['a 5xx status', { status: 503 }],
    ['an out-of-range status', { statusCode: 600 }],
    ['a negative status', { status: -400 }],
    ['an invalid status shadowing a valid statusCode', { status: 'bad', statusCode: 400 }],
    ['no status', {}],
  ])('treats %s as an unexpected error: generic 500, logged safely', async (_label, fields) => {
    const error = vi.spyOn(logger, 'error').mockImplementation(() => undefined);

    const res = await request(appThrowing(withStatus(fields))).get('/boom');

    expect(res.status).toBe(500);
    expect(res.body.error).toMatchObject({ code: 'INTERNAL_SERVER_ERROR', message: INTERNAL_ERROR_MESSAGE });
    expect(JSON.stringify(res.body)).not.toMatch(/DUMMY_SECRET|\/srv\/app|stack/);
    expect(error).toHaveBeenCalledTimes(1);
  });

  it('keeps AppError and Zod handling ahead of the status check', async () => {
    const appErr = await request(appThrowing(new NotFoundError('Station', 'abc'))).get('/boom');
    expect(appErr.status).toBe(404);
    expect(appErr.body.error).toMatchObject({ code: 'NOT_FOUND', message: 'Station with id abc not found' });

    const zodErr = z.object({ id: z.string() }).safeParse({ id: 1 });
    const zodRes = await request(appThrowing(zodErr.success ? new Error('unreachable') : zodErr.error)).get('/boom');
    expect(zodRes.status).toBe(400);
    expect(zodRes.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('clientErrorStatus accepts only integer 400–499', () => {
    expect(clientErrorStatus({ status: 400 })).toBe(400);
    expect(clientErrorStatus({ statusCode: 451 })).toBe(451);
    for (const value of [null, undefined, 'x', 42, { status: 399 }, { status: 500 }, { status: '404' }, { status: 404.1 }]) {
      expect(clientErrorStatus(value)).toBeUndefined();
    }
  });
});

describe('real application: malformed station route (adversarial review H1 + M1)', () => {
  it('answers 400, logs no server error and does no scrubbing work on the attacker input', async () => {
    const error = vi.spyOn(logger, 'error');
    const app = createApp();
    // ~14 KB, under Node's default 16 KB header limit: the shape that made the old masking regex quadratic.
    const malformed = `/api/v1/stations/%ZZ${'a.'.repeat(7000)}`;

    const start = performance.now();
    const res = await request(app).get(malformed);
    const elapsed = performance.now() - start;

    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({ success: false, error: { code: 'BAD_REQUEST', message: 'Bad Request' } });
    expect(JSON.stringify(res.body)).not.toContain('a.a.a.');
    expect(error).not.toHaveBeenCalled();
    // Generous: the bounded-work proof is the absence of an error log above and the linear-time tests in
    // log-scrub.performance.test.ts. Before this fix the request took ~340 ms of synchronous scrubbing.
    expect(elapsed).toBeLessThan(5000);
  });

  it('keeps the event loop responsive while serving a burst of malformed requests', async () => {
    const app = createApp();
    const malformed = `/api/v1/stations/%ZZ${'a-'.repeat(7000)}`;
    let maxGap = 0;
    let last = performance.now();
    const ticker = setInterval(() => {
      const now = performance.now();
      maxGap = Math.max(maxGap, now - last);
      last = now;
    }, 5);

    const responses = await Promise.all(Array.from({ length: 10 }, () => request(app).get(malformed)));
    clearInterval(ticker);

    expect(responses.every((r) => r.status === 400)).toBe(true);
    // Before the fix each request blocked the loop for ~340 ms of scrubbing; the bound is loose for slow CI.
    expect(maxGap).toBeLessThan(1500);
  });
});
