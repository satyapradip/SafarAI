import { describe, it, expect, vi, afterEach, beforeAll } from 'vitest';
import request from 'supertest';
import type { Express } from 'express';
import { planSection, routeResultSchema } from '@safarai/types';
import { createApp } from '../app.js';
import { routingService } from '../services/routing.service.js';
import { AppError } from '../middleware/error.middleware.js';
import { ElevationClient } from '../domain/routing/elevation-client.js';
import { CorridorFinder } from '../domain/routing/corridor-finder.js';
import { NOW, canonicalRoute } from '../providers/routing/__fixtures__/routing.js';

// Hermetic: no Redis connection from importing the app. Vitest hoists vi.mock above the imports.
vi.mock('../db/redis.js', () => ({
  redis: { get: async () => null, set: async () => 'OK', del: async () => 0, exists: async () => 0, isConnected: false },
}));

const routeSection = planSection(routeResultSchema);
const body = {
  origin: { name: 'Test Origin', latitude: 19.0657, longitude: 72.8688 },
  destination: { name: 'Test Destination', latitude: 18.5913, longitude: 73.7389 },
};

let app: Express;
beforeAll(() => {
  app = createApp();
});
afterEach(() => {
  vi.restoreAllMocks();
});

const failed = (code: 'ROUTE_PROVIDER_UNAVAILABLE' | 'NO_ROUTE_FOUND' | 'INVALID_PROVIDER_RESPONSE') => ({
  route: { status: 'FAILED' as const, error: { code, message: `test ${code}`, retryable: code === 'ROUTE_PROVIDER_UNAVAILABLE' } },
  source: 'PROVIDERS' as const,
  attempts: [{ provider: 'osrm', result: 'TIMEOUT' as const, tries: 2, httpStatus: null, detail: 'OSRM route service timed out after 3500 ms' }],
});
const ready = () => ({
  route: { status: 'READY' as const, data: canonicalRoute(), completedAt: NOW.toISOString() },
  source: 'PROVIDERS' as const,
  attempts: [{ provider: 'osrm', result: 'ROUTE' as const, tries: 1, httpStatus: null, detail: null }],
});

describe('POST /api/v1/routes/calculate', () => {
  it('returns 200 with a READY route section and the attempts', async () => {
    const calculate = vi.spyOn(routingService, 'calculate').mockResolvedValue(ready());
    const res = await request(app).post('/api/v1/routes/calculate').send(body);
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(routeSection.safeParse(res.body.data.route).success).toBe(true);
    expect(res.body.data.route.status).toBe('READY');
    expect(res.body.data.attempts).toHaveLength(1);
    // Waypoint names do not reach the routing service; they do not change the route.
    expect(calculate).toHaveBeenCalledWith({
      origin: { latitude: 19.0657, longitude: 72.8688 },
      destination: { latitude: 18.5913, longitude: 73.7389 },
      profile: null,
    });
  });

  it.each([
    ['NO_ROUTE_FOUND', 422],
    ['INVALID_PROVIDER_RESPONSE', 502],
    ['ROUTE_PROVIDER_UNAVAILABLE', 503],
  ] as const)('returns FAILED %s as HTTP %i with the route section in error.details', async (code, status) => {
    vi.spyOn(routingService, 'calculate').mockResolvedValue(failed(code));
    const res = await request(app).post('/api/v1/routes/calculate').send(body);
    expect(res.status).toBe(status);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe(code);
    expect(routeSection.safeParse(res.body.error.details.route).success).toBe(true);
    expect(res.body.error.details.attempts[0]).toMatchObject({ provider: 'osrm', result: 'TIMEOUT' });
    expect(JSON.stringify(res.body)).not.toMatch(/api_key|https?:\/\//);
  });

  it('returns UNAVAILABLE PROVIDER_NOT_CONFIGURED as HTTP 503', async () => {
    vi.spyOn(routingService, 'calculate').mockResolvedValue({
      route: { status: 'UNAVAILABLE', reason: { code: 'PROVIDER_NOT_CONFIGURED', message: 'No routing provider is configured', dependsOn: null } },
      source: 'NONE',
      attempts: [],
    });
    const res = await request(app).post('/api/v1/routes/calculate').send(body);
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe('PROVIDER_NOT_CONFIGURED');
    expect(routeSection.safeParse(res.body.error.details.route).success).toBe(true);
  });

  it('passes a requested profile through, and an unsupported one is a 422', async () => {
    const calculate = vi
      .spyOn(routingService, 'calculate')
      .mockRejectedValue(new AppError('ROUTE_PROFILE_UNSUPPORTED', 422, 'Route profile SCENIC is not supported'));
    const res = await request(app).post('/api/v1/routes/calculate').send({ ...body, profile: 'SCENIC' });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('ROUTE_PROFILE_UNSUPPORTED');
    expect(calculate.mock.calls[0][0].profile).toBe('SCENIC');
  });

  it('rejects malformed requests with 400 before routing', async () => {
    const calculate = vi.spyOn(routingService, 'calculate');
    for (const bad of [{}, { ...body, origin: { name: 'X1', latitude: 99, longitude: 0 } }, { ...body, profile: 'TELEPORT' }, { ...body, vehicle: 'x' }]) {
      const res = await request(app).post('/api/v1/routes/calculate').send(bad);
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    }
    expect(calculate).not.toHaveBeenCalled();
  });
});

describe('POST /api/v1/routes/plan (legacy, through the routing boundary)', () => {
  const plan = {
    origin: { latitude: 19.0657, longitude: 72.8688 },
    destination: { latitude: 18.5913, longitude: 73.7389 },
    currentSocPercent: 85,
    batteryCapacityKwh: 40.5,
    baseConsumptionKwhKm: 0.14,
    ambientTemperatureC: 28,
    hvacActive: false,
    payloadKg: 150,
  };

  it.each([
    ['NO_ROUTE_FOUND', 422],
    ['INVALID_PROVIDER_RESPONSE', 502],
    ['ROUTE_PROVIDER_UNAVAILABLE', 503],
  ] as const)('fails with the canonical %s (HTTP %i), never a synthetic route', async (code, status) => {
    vi.spyOn(routingService, 'calculate').mockResolvedValue(failed(code));
    const res = await request(app).post('/api/v1/routes/plan').send(plan);
    expect(res.status).toBe(status);
    expect(res.body.error.code).toBe(code);
  });

  it('reports provider totals and null elevation when the elevation provider gives nothing', async () => {
    vi.spyOn(routingService, 'calculate').mockResolvedValue(ready());
    vi.spyOn(ElevationClient, 'fetchElevations').mockResolvedValue(null);
    vi.spyOn(CorridorFinder, 'findChargingStops').mockResolvedValue([]);
    const res = await request(app).post('/api/v1/routes/plan').send(plan);
    expect(res.status).toBe(200);
    expect(res.body.data.totalDistanceKm).toBe(150);
    expect(res.body.data.totalDurationMinutes).toBe(150);
    expect(res.body.data.elevationProfile).toBeNull();
    expect(res.body.data.breakdown.elevationNetEnergyKwh).toBeNull();
    // Without terrain the charging decision is UNKNOWN, never a confirmed "not required".
    expect(res.body.data.energyAssessment).toEqual({ terrain: 'NOT_MODELLED', chargingRequirement: 'UNKNOWN' });
    expect(res.body.data.isChargingRequired).toBeNull();
    expect(res.body.data.routePolylineGeoJson.coordinates).toEqual(canonicalRoute().geometry.coordinates);
  });
});
