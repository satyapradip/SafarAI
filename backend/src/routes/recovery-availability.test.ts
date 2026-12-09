import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../app.js';
import { loadConfig } from '../config/index.js';

describe('recovery availability and input validation', () => {
  const app = createApp();

  it('reports an unconfigured relay honestly without looking up the account', async () => {
    const result = await request(app).post('/api/v1/auth/forgot-password').send({ email: 'person@example.test' });
    expect(result.status).toBe(503);
    expect(result.headers['cache-control']).toBe('no-store');
  });

  it('enforces the auth origin policy and rejects incomplete or weak reset submissions', async () => {
    expect((await request(app).post('/api/v1/auth/forgot-password').set('Origin', 'https://unrelated.example.test')
      .send({ email: 'person@example.test' })).status).toBe(403);
    expect((await request(app).post('/api/v1/auth/reset-password').send({ token: 'invalid', password: 'short' })).status).toBe(400);
  });

  it('requires a trusted HTTPS frontend origin and complete server-side mail settings', () => {
    expect(loadConfig({ RECOVERY_EMAIL_FROM: 'qa@example.test' }).success).toBe(false);
    const options = { RECOVERY_EMAIL_FROM: 'qa@example.test', RECOVERY_SMTP_HOST: 'relay.example.test' };
    expect(loadConfig({ ...options, RECOVERY_PUBLIC_ORIGIN: 'http://example.test' }).success).toBe(false);
    expect(loadConfig({ ...options, RECOVERY_PUBLIC_ORIGIN: 'https://example.test' }).success).toBe(true);
  });
});
