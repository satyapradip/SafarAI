import { describe, it, expect, vi, beforeAll, afterEach } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import type { Express } from 'express';
import { createApp } from '../app.js';
import { config } from '../config/index.js';
import { logger } from '../middleware/error.middleware.js';
import { sosService } from '../services/sos.service.js';
import { socketService } from '../realtime/socket.js';
import { mockSosPersistence } from '../db/__fixtures__/fake-sos-prisma.js';

// Hermetic: no Redis connection from importing the app. Vitest hoists vi.mock above the imports.
vi.mock('../db/redis.js', () => ({
  redis: { get: async () => null, set: async () => 'OK', del: async () => 0, exists: async () => 0, isConnected: false },
}));

// Phase 2: no SOS request path writes the traveler's coordinates to the application log: a recorded
// alert, a rejected request (400) and a server failure (500). Coordinates are dummies; no dispatch exists
// and the internal support emit is stubbed.

const USER = 'aaaaaaaa-0000-4000-8000-00000000000a';
const auth = `Bearer ${jwt.sign({ sub: USER, email: `${USER}@test.invalid`, role: 'TRAVELER', fleetId: null }, config.JWT_SECRET, { expiresIn: '5m' })}`;
const COORDS = { latitude: 18.78451, longitude: 73.37522 };
const COORD_PATTERN = /18\.78451|73\.37522|latitude|longitude/;

let app: Express;
beforeAll(() => {
  app = createApp();
});
afterEach(() => {
  vi.restoreAllMocks();
});

/** Every argument passed to the application logger, at every level, as one string. */
function spyOnAllLogs() {
  const spies = (['trace', 'debug', 'info', 'warn', 'error', 'fatal'] as const).map((level) =>
    vi.spyOn(logger, level).mockImplementation(() => undefined)
  );
  return () => JSON.stringify(spies.flatMap((s) => s.mock.calls), (_k, v) => (v instanceof Error ? { message: v.message } : v));
}

describe('SOS request logs carry no coordinates', () => {
  it('a recorded alert', async () => {
    mockSosPersistence();
    const emit = vi.spyOn(socketService, 'emitSosNewRequest');
    const logged = spyOnAllLogs();

    const res = await request(app).post('/api/v1/sos').set('Authorization', auth).send({ ...COORDS, vehicleMode: 'EV' });

    expect(res.status).toBeLessThan(300);
    expect(res.body.data.dispatch.state).toBe('NOT_CONNECTED');
    expect(emit).not.toHaveBeenCalled();
    expect(logged()).toContain(res.body.data.incidentId);
    expect(logged()).not.toMatch(COORD_PATTERN);
  });

  it('a rejected request (validation error)', async () => {
    const logged = spyOnAllLogs();

    const res = await request(app).post('/api/v1/sos').set('Authorization', auth).send({ latitude: 95.78451, longitude: 73.37522 });

    expect(res.status).toBe(400);
    expect(logged()).not.toMatch(/95\.78451|73\.37522|latitude|longitude/);
  });

  it('a server failure while recording', async () => {
    vi.spyOn(sosService, 'createSosIncident').mockRejectedValue(new Error('incident store failure'));
    const logged = spyOnAllLogs();

    const res = await request(app).post('/api/v1/sos').set('Authorization', auth).send({ ...COORDS, vehicleMode: 'EV' });

    expect(res.status).toBe(500);
    expect(logged()).toContain('incident store failure');
    expect(logged()).toContain('/api/v1/sos');
    expect(logged()).not.toMatch(COORD_PATTERN);
  });
});
