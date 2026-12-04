import { afterEach, beforeEach, describe, it, expect, vi, beforeAll } from 'vitest';
import { mockSosPersistence } from '../db/__fixtures__/fake-sos-prisma.js';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import type { Express } from 'express';
import { createApp } from '../app.js';
import { config } from '../config/index.js';
import { socketService } from '../realtime/socket.js';

// Hermetic: no Redis connection from importing the app. Vitest hoists vi.mock above the imports.
vi.mock('../db/redis.js', () => ({
  redis: { get: async () => null, set: async () => 'OK', del: async () => 0, exists: async () => 0, isConnected: false },
}));

// R1-C: SOS incidents belong to the verified signed-in traveler. Recording an incident is not dispatch.

const USER_A = 'aaaaaaaa-0000-4000-8000-00000000000a';
const USER_B = 'bbbbbbbb-0000-4000-8000-00000000000b';
const token = (sub: string) =>
  `Bearer ${jwt.sign({ sub, email: `${sub}@test.invalid`, role: 'TRAVELER', fleetId: null }, config.JWT_SECRET, { expiresIn: '5m' })}`;
const asA = token(USER_A);
const asB = token(USER_B);
const sosBody = { latitude: 18.78, longitude: 73.3, vehicleMode: 'EV', notes: 'Car stopped on the shoulder' };

let app: Express;
beforeAll(() => {
  app = createApp();
});
let persistence: ReturnType<typeof mockSosPersistence>;
beforeEach(() => { persistence = mockSosPersistence(); });
afterEach(() => vi.restoreAllMocks());

describe('R1-C: SOS incidents', () => {
  it('an unauthenticated caller cannot record an incident, and nothing is emitted', async () => {
    const emit = vi.spyOn(socketService, 'emitSosNewRequest');

    const res = await request(app).post('/api/v1/sos').send(sosBody);

    expect(res.status).toBe(401);
    expect(emit).not.toHaveBeenCalled();
    emit.mockRestore();
  });

  it('a forged or expired token cannot record an incident', async () => {
    const forged = jwt.sign({ sub: USER_A, role: 'TRAVELER' }, 'not-the-server-secret-0123456789');
    const expired = jwt.sign({ sub: USER_A, role: 'TRAVELER' }, config.JWT_SECRET, { expiresIn: -10 });

    expect((await request(app).post('/api/v1/sos').set('Authorization', `Bearer ${forged}`).send(sosBody)).status).toBe(401);
    expect((await request(app).post('/api/v1/sos').set('Authorization', `Bearer ${expired}`).send(sosBody)).status).toBe(401);
  });

  it('an authenticated traveler records an incident: CREATED, dispatch NOT_CONNECTED, nothing invented', async () => {
    const res = await request(app).post('/api/v1/sos').set('Authorization', asA).send(sosBody);

    expect(res.status).toBe(201);
    expect(res.body.data.status).toBe('CREATED');
    expect(res.body.data.dispatch.state).toBe('NOT_CONNECTED');
    expect(res.body.data.location).toEqual({ latitude: 18.78, longitude: 73.3 });
    expect(JSON.stringify(res.body)).not.toMatch(/\beta\b|responder|assigned|\bdispatched\b|en route|rescue van|nearby help/i);
    // The owner is internal and never returned.
    expect(JSON.stringify(res.body)).not.toContain(USER_A);
  });

  it('a client-supplied identity in the body does not change the incident owner', async () => {
    const created = await request(app).post('/api/v1/sos').set('Authorization', asA).send({ ...sosBody, userId: USER_B, ownerUserId: USER_B });

    expect((await request(app).get(`/api/v1/sos/${created.body.data.incidentId}`).set('Authorization', asB)).status).toBe(404);
    expect((await request(app).get(`/api/v1/sos/${created.body.data.incidentId}`).set('Authorization', asA)).status).toBe(200);
  });

  it('User B cannot read User A\'s incident; the denial matches a missing incident', async () => {
    const created = await request(app).post('/api/v1/sos').set('Authorization', asA).send(sosBody);
    const id = created.body.data.incidentId as string;

    const other = await request(app).get(`/api/v1/sos/${id}`).set('Authorization', asB);
    const missing = await request(app).get('/api/v1/sos/99999999-0000-4000-8000-000000000099').set('Authorization', asB);

    expect(other.status).toBe(404);
    expect(other.body.error).toMatchObject({ code: 'NOT_FOUND' });
    expect(other.body.error.message).toBe(missing.body.error.message);
    expect(JSON.stringify(other.body)).not.toContain('18.78');
  });

  it('reading an incident requires authentication; a malformed id is 404', async () => {
    expect((await request(app).get('/api/v1/sos/99999999-0000-4000-8000-000000000099')).status).toBe(401);
    expect((await request(app).get('/api/v1/sos/not-a-uuid').set('Authorization', asA)).status).toBe(404);
  });

  it('the owner reads their incident', async () => {
    const created = await request(app).post('/api/v1/sos').set('Authorization', asA).send(sosBody);
    const res = await request(app).get(`/api/v1/sos/${created.body.data.incidentId}`).set('Authorization', asA);

    expect(res.status).toBe(200);
    expect(res.body.data.incidentId).toBe(created.body.data.incidentId);
    expect(res.body.data.dispatch.state).toBe('NOT_CONNECTED');
  });

  it('keeps an expired record inaccessible to its owner and never accepts a failed write', async () => {
    const created = await request(app).post('/api/v1/sos').set('Authorization', asA).send(sosBody);
    persistence.rows[0].expiresAt = new Date(0);
    expect((await request(app).get(`/api/v1/sos/${created.body.data.incidentId}`).set('Authorization', asA)).status).toBe(404);
    persistence.create.mockRejectedValueOnce(new Error('fixture storage unavailable'));
    const failed = await request(app).post('/api/v1/sos').set('Authorization', asA).send(sosBody);
    expect(failed.status).toBe(503);
    expect(failed.body.error.code).toBe('SOS_RECORD_UNAVAILABLE');
  });

  it('helplines stay public', async () => {
    const res = await request(app).get('/api/v1/sos/helplines');

    expect(res.status).toBe(200);
    expect(res.body.data.map((h: { number: string }) => h.number)).toContain('112');
  });
});
