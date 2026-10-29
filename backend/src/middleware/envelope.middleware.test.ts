import { describe, it, expect } from 'vitest';
import express from 'express';
import request from 'supertest';
import { apiMetaSchema } from '@safarai/types';
import { envelopeMiddleware } from './envelope.middleware.js';

function app() {
  const a = express();
  a.use(envelopeMiddleware);
  a.get('/ok', (_req, res) => res.json({ success: true, data: { v: 1 }, meta: { page: 2 } }));
  a.get('/err', (_req, res) => res.status(400).json({ success: false, error: { code: 'X', message: 'm' } }));
  a.get('/raw', (_req, res) => res.json({ hello: 'world' }));
  return a;
}

describe('envelopeMiddleware', () => {
  it('adds requestId and timestamp to success bodies and keeps existing meta', async () => {
    const res = await request(app()).get('/ok');
    expect(apiMetaSchema.safeParse(res.body.meta).success).toBe(true);
    expect(res.body.meta.page).toBe(2);
    expect(res.headers['x-request-id']).toBe(res.body.meta.requestId);
  });

  it('adds meta to error bodies', async () => {
    const res = await request(app()).get('/err');
    expect(res.body.success).toBe(false);
    expect(apiMetaSchema.safeParse(res.body.meta).success).toBe(true);
  });

  it('reuses a well-formed incoming X-Request-Id and rejects malformed ones', async () => {
    const good = await request(app()).get('/ok').set('X-Request-Id', 'abc-123');
    expect(good.body.meta.requestId).toBe('abc-123');
    const bad = await request(app()).get('/ok').set('X-Request-Id', 'bad id with spaces <script>');
    expect(bad.body.meta.requestId).not.toContain('<');
  });

  it('leaves non-envelope bodies untouched', async () => {
    const res = await request(app()).get('/raw');
    expect(res.body).toEqual({ hello: 'world' });
  });
});
