import { randomUUID, createHash } from 'node:crypto';
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import request from 'supertest';
import type { Express } from 'express';
import { assertIntegrationTarget } from '../db/target-guard.js';

describe.skipIf(process.env.SAFARAI_INTEGRATION_DB !== '1')('password recovery on disposable PostgreSQL', () => {
  const email = `recovery-${randomUUID()}@example.test`;
  // Unique credentials per test account, with the uppercase letter and digit required by registration.
  const makeCredential = () => [randomUUID(), 'A', 1].join('');
  const initialPassword = makeCredential();
  const newPassword = makeCredential();
  const links: URL[] = [];
  let refuseDelivery = false;
  let app: Express;
  let prisma: (typeof import('../db/prisma.js'))['prisma'];

  beforeAll(async () => {
    assertIntegrationTarget(process.env);
    ({ prisma } = await import('../db/prisma.js'));
    const { createApp } = await import('../app.js');
    app = createApp({ recoveryMailer: {
      origin: 'https://staging.example.test', async deliver(to, link) {
        if (to !== email || refuseDelivery) throw new Error('Fixture delivery unavailable');
        links.push(link);
      },
    } });
  });
  afterAll(async () => {
    if (prisma) {
      await prisma.user.deleteMany({ where: { email } });
      await prisma.$disconnect();
    }
  });
  const ask = (address: string) => request(app).post('/api/v1/auth/forgot-password').send({ email: address });
  const reset = (token: string) => request(app).post('/api/v1/auth/reset-password').send({ token, password: newPassword });
  const login = (password: string) => request(app).post('/api/v1/auth/login').send({ email, password });

  it('handles delivery retry, expiry, replacement, concurrent consumption and identity revocation', async () => {
    const registered = await request(app).post('/api/v1/auth/register').send({ name: 'Recovery QA', email, password: initialPassword });
    expect(registered.status).toBe(201);
    const signed = await login(initialPassword);
    expect(signed.status).toBe(200);
    const cookie = String(signed.headers['set-cookie'][0]).split(';')[0];
    const oldAccess = signed.body.data.accessToken;
    const absent = await ask('missing@example.test');
    refuseDelivery = true;
    const failed = await ask(email);
    expect(failed.status).toBe(202);
    expect(failed.body.data).toEqual(absent.body.data);
    await vi.waitFor(async () => {
      const account = await prisma.user.findUniqueOrThrow({ where: { email }, select: { recoveryDigest: true } });
      expect(account.recoveryDigest === null).toBe(true);
    }, { timeout: 5000 });
    refuseDelivery = false;
    expect((await ask(email)).status).toBe(202);
    expect(links).toHaveLength(1);
    const first = links[0].hash.slice(1);
    expect(links[0].origin + links[0].pathname).toBe('https://staging.example.test/reset-password');
    expect((await prisma.user.findUniqueOrThrow({ where: { email } })).recoveryDigest)
      .toBe(createHash('sha256').update(first).digest('hex'));
    await prisma.user.update({ where: { email }, data: { recoveryExpiresAt: new Date(0) } });
    expect((await reset(first)).status).toBe(400);
    expect((await ask(email)).status).toBe(202);
    const token = links[1].hash.slice(1);
    expect((await reset(first)).status).toBe(400);
    const outcomes = await Promise.all([reset(token), reset(token)]);
    expect(outcomes.map(r => r.status).sort()).toEqual([200, 400]);
    expect((await reset(token)).status).toBe(400);
    expect((await login(initialPassword)).status).toBe(401);
    expect((await request(app).post('/api/v1/auth/refresh').set('Cookie', cookie)).status).toBe(401);
    expect((await request(app).get('/api/v1/auth/me').set('Authorization', 'Bearer ' + oldAccess)).status).toBe(401);
    const fresh = await login(newPassword);
    expect(fresh.status).toBe(200);
    expect((await request(app).get('/api/v1/auth/me').set('Authorization', 'Bearer ' + fresh.body.data.accessToken)).status).toBe(200);
    expect((await prisma.user.findUniqueOrThrow({ where: { email } })).recoveryDigest).toBeNull();
  }, 30_000);
});
