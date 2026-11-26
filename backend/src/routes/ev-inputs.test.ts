import { describe, it, expect, vi, afterEach, beforeAll, beforeEach } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import type { Express } from 'express';
import { createApp } from '../app.js';
import { config } from '../config/index.js';
import { redis } from '../db/redis.js';
import { aiPlanningService } from '../services/ai-planning.service.js';
import { ResilientRoutingProvider } from '../domain/routing/resilient-routing-provider.js';

// Hermetic in-memory Redis (intent sessions). Vitest hoists vi.mock above the imports.
vi.mock('../db/redis.js', () => {
  const store = new Map<string, string>();
  return {
    redis: {
      store,
      get: async (key: string) => store.get(key) ?? null,
      set: async (key: string, value: string) => {
        store.set(key, value);
        return 'OK';
      },
      del: async (key: string) => (store.delete(key) ? 1 : 0),
      exists: async (key: string) => (store.has(key) ? 1 : 0),
      isConnected: false,
    },
  };
});

// R1-G5 (D5): EV planning inputs are never silently defaulted. An intent's vehicle facts come only from the
// intent; the request body never fills a gap. Missing EV facts answer 400 with a machine-readable reason.

const USER_A = 'aaaaaaaa-0000-4000-8000-00000000000a';
const asA = `Bearer ${jwt.sign({ sub: USER_A, role: 'TRAVELER' }, config.JWT_SECRET, { expiresIn: '5m' })}`;
const endpoints = {
  origin: { name: 'Mumbai', latitude: 19.07, longitude: 72.87 },
  destination: { name: 'Pune', latitude: 18.52, longitude: 73.85 },
};
const intent = (extra: Record<string, unknown>) => ({ ...endpoints, startDate: '2026-11-15', ...extra });

let app: Express;
beforeAll(() => {
  app = createApp();
});
beforeEach(() => {
  (redis as unknown as { store: Map<string, string> }).store.clear();
});
afterEach(() => {
  vi.restoreAllMocks();
});

async function createIntent(body: Record<string, unknown>): Promise<string> {
  const res = await request(app).post('/api/v1/trips/intent').set('Authorization', asA).send(body);
  expect(res.status).toBe(200);
  return res.body.data.sessionId as string;
}

describe('POST /itinerary/plan: intent hydration', () => {
  it('an EV intent without vehicle facts is refused (400 EV_INPUT_REQUIRED); body facts never fill the gap', async () => {
    const sessionId = await createIntent(intent({ mode: 'EV' }));
    const route = vi.spyOn(ResilientRoutingProvider, 'getRouteWithElevations');

    const res = await request(app)
      .post('/api/v1/itinerary/plan')
      .set('Authorization', asA)
      .send({ intentSessionId: sessionId, ...endpoints, mode: 'EV', batteryCapacityKwh: 40.5, startingSocPercent: 85 });

    expect(res.status).toBe(400);
    expect(res.body.error.details).toEqual({ reason: 'EV_INPUT_REQUIRED', missing: ['batteryCapacityKwh', 'startingSocPercent'] });
    expect(route).not.toHaveBeenCalled();
  });

  it('an EV intent with the traveler\'s own facts plans with exactly those facts', async () => {
    const sessionId = await createIntent(
      intent({ mode: 'EV', evParams: { vehicleModel: 'My EV', batteryCapacityKwh: 60, startingSocPercent: 64 } })
    );
    const planned = vi.spyOn(aiPlanningService, 'planItinerary').mockResolvedValue({} as never);

    await request(app)
      .post('/api/v1/itinerary/plan')
      .set('Authorization', asA)
      .send({ intentSessionId: sessionId, ...endpoints, batteryCapacityKwh: 40.5, startingSocPercent: 85 });

    expect(planned).toHaveBeenCalledWith(expect.objectContaining({ mode: 'EV', batteryCapacityKwh: 60, startingSocPercent: 64 }));
  });

  it('a petrol intent needs no vehicle facts', async () => {
    const sessionId = await createIntent(intent({ mode: 'PETROL' }));
    const planned = vi.spyOn(aiPlanningService, 'planItinerary').mockResolvedValue({} as never);

    const res = await request(app).post('/api/v1/itinerary/plan').set('Authorization', asA).send({ intentSessionId: sessionId, ...endpoints });

    expect(res.status).toBe(200);
    expect(planned).toHaveBeenCalledWith(expect.objectContaining({ mode: 'PETROL', batteryCapacityKwh: undefined, startingSocPercent: undefined }));
  });
});

describe('POST /itinerary/plan: trip details from the stored plan and the request (DEC-072)', () => {
  const ev = { mode: 'EV', evParams: { vehicleModel: 'My EV', batteryCapacityKwh: 60, startingSocPercent: 64 } };
  const drivingConditions = { ambientTemperatureC: 38, hvacActive: false, payloadKg: 200 };

  it('the stored start date and departure time are used, and the driving conditions pass through validated', async () => {
    const sessionId = await createIntent(intent({ ...ev, departureTime: '06:15' }));
    const planned = vi.spyOn(aiPlanningService, 'planItinerary').mockResolvedValue({} as never);

    const res = await request(app)
      .post('/api/v1/itinerary/plan')
      .set('Authorization', asA)
      .send({ intentSessionId: sessionId, ...endpoints, startDate: '1999-01-01', drivingConditions });

    expect(res.status).toBe(200);
    expect(planned).toHaveBeenCalledWith(expect.objectContaining({ startDate: '2026-11-15', departureTime: '06:15', drivingConditions }));
  });

  it('driving conditions outside their limits are a 400, and nothing is planned', async () => {
    const sessionId = await createIntent(intent(ev));
    const planned = vi.spyOn(aiPlanningService, 'planItinerary');

    const res = await request(app)
      .post('/api/v1/itinerary/plan')
      .set('Authorization', asA)
      .send({ intentSessionId: sessionId, ...endpoints, drivingConditions: { ...drivingConditions, ambientTemperatureC: 99 } });

    expect(res.status).toBe(400);
    expect(planned).not.toHaveBeenCalled();
  });

  it.each(['not-a-real-date', '2026-02-31'])('a trip intent with the start date %s is refused when it is created', async (startDate) => {
    const res = await request(app).post('/api/v1/trips/intent').set('Authorization', asA).send({ ...endpoints, ...ev, startDate });

    expect(res.status).toBe(400);
  });
});

describe('POST /routes/plan: guests', () => {
  const routeBody = {
    ...endpoints,
    ambientTemperatureC: 28,
    hvacActive: true,
    targetCabinTempC: 22,
    payloadKg: 150,
  };

  it('a guest without explicit facts is refused with the missing list; no vehicle id is needed or invented', async () => {
    const route = vi.spyOn(ResilientRoutingProvider, 'getRouteWithElevations');

    const res = await request(app).post('/api/v1/routes/plan').send(routeBody);

    expect(res.status).toBe(400);
    expect(res.body.error.details).toEqual({ reason: 'EV_INPUT_REQUIRED', missing: ['batteryCapacityKwh', 'currentSocPercent'] });
    expect(route).not.toHaveBeenCalled();
  });

  it('a guest with explicit capacity and SOC reaches the routing boundary', async () => {
    const route = vi.spyOn(ResilientRoutingProvider, 'getRouteWithElevations').mockRejectedValue(new Error('routing stubbed'));

    await request(app).post('/api/v1/routes/plan').send({ ...routeBody, batteryCapacityKwh: 40, currentSocPercent: 70 });

    expect(route).toHaveBeenCalledTimes(1);
  });
});
