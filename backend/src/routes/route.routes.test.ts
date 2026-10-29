import { describe, it, expect, vi, afterEach, beforeAll } from 'vitest';
import request from 'supertest';
import type { Express } from 'express';
import { chargingSectionSchema, planSection, routeResultSchema } from '@safarai/types';
import { createApp } from '../app.js';
import { routingService } from '../services/routing.service.js';
import { AppError } from '../middleware/error.middleware.js';
import { ElevationClient } from '../domain/routing/elevation-client.js';
import { stationRepository } from '../repositories/index.js';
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
    const corridor = vi.spyOn(stationRepository, 'findIdsAlongCorridor');
    const res = await request(app).post('/api/v1/routes/plan').send(plan);
    expect(res.status).toBe(200);
    expect(res.body.data.totalDistanceKm).toBe(150);
    expect(res.body.data.totalDurationMinutes).toBe(150);
    expect(res.body.data.elevationProfile).toBeNull();
    expect(res.body.data.breakdown.elevationNetEnergyKwh).toBeNull();
    // Without terrain the charging decision is UNKNOWN, never a confirmed "not required".
    expect(res.body.data.energyAssessment).toEqual({ terrain: 'NOT_MODELLED', chargingRequirement: 'UNKNOWN' });
    expect(res.body.data.isChargingRequired).toBeNull();
    expect(res.body.data.charging).toMatchObject({ status: 'UNAVAILABLE', reason: { dependsOn: 'ENERGY' } });
    expect(corridor).not.toHaveBeenCalled();
    expect(res.body.data.routePolylineGeoJson.coordinates).toEqual(canonicalRoute().geometry.coordinates);
  });
});

describe('POST /api/v1/routes/plan with a 0% starting SOC', () => {
  const plan = {
    origin: { latitude: 19.0657, longitude: 72.8688 },
    destination: { latitude: 18.5913, longitude: 73.7389 },
    currentSocPercent: 0,
    batteryCapacityKwh: 40.5,
    baseConsumptionKwhKm: 0.14,
    ambientTemperatureC: 28,
    hvacActive: false,
    payloadKg: 150,
  };

  // Validation and planning only: nothing here claims a 0% vehicle can complete the journey.
  it.each([
    ['unavailable', null, { terrain: 'NOT_MODELLED', chargingRequirement: 'UNKNOWN' }, null],
    ['available', 100, { terrain: 'MODELLED', chargingRequirement: 'REQUIRED' }, true],
  ] as const)(
    'passes validation and plans, never as NOT_REQUIRED (elevation %s)',
    async (_label, elevation, assessment, isChargingRequired) => {
      vi.spyOn(routingService, 'calculate').mockResolvedValue(ready());
      vi.spyOn(ElevationClient, 'fetchElevations').mockImplementation(async (points) =>
        elevation === null ? null : points.map(() => elevation),
      );
      const corridor = vi.spyOn(stationRepository, 'findIdsAlongCorridor').mockResolvedValue([]);
      vi.spyOn(stationRepository, 'findManyByIds').mockResolvedValue([]);

      const res = await request(app).post('/api/v1/routes/plan').send(plan);
      expect(res.status).toBe(200);
      expect(res.body.data.departureSocPercent).toBe(0);
      expect(res.body.data.energyAssessment).toEqual(assessment);
      expect(res.body.data.isChargingRequired).toBe(isChargingRequired);
      // The charging section is always present and canonical (DEC-051); the below-reserve departure is
      // never NOT_REQUIRED. Connector compatibility is UNKNOWN, so no stop is ever recommended.
      expect(chargingSectionSchema.safeParse(res.body.data.charging).success).toBe(true);
      if (elevation === null) {
        expect(res.body.data.charging).toMatchObject({ status: 'UNAVAILABLE', reason: { code: 'DEPENDENCY_UNAVAILABLE', dependsOn: 'ENERGY' } });
        expect(corridor).not.toHaveBeenCalled();
      } else {
        expect(res.body.data.charging).toMatchObject({ status: 'READY', data: { outcome: 'COMPATIBILITY_UNKNOWN', candidates: [] } });
      }
      expect(res.body.data.chargingStops).toEqual([]);
      expect(res.body.data.planningPolicy.minimumArrivalSocPercent).toEqual({ value: 15, source: 'SYSTEM_DEFAULT' });
    },
  );

  it('keeps the route and energy results with HTTP 200 when the station query fails', async () => {
    vi.spyOn(routingService, 'calculate').mockResolvedValue(ready());
    vi.spyOn(ElevationClient, 'fetchElevations').mockImplementation(async (points) => points.map(() => 100));
    vi.spyOn(stationRepository, 'findIdsAlongCorridor').mockRejectedValue(new Error('db down'));

    const res = await request(app).post('/api/v1/routes/plan').send(plan);
    expect(res.status).toBe(200);
    expect(res.body.data.totalDistanceKm).toBeGreaterThan(0);
    expect(res.body.data.energyAssessment).toEqual({ terrain: 'MODELLED', chargingRequirement: 'REQUIRED' });
    expect(res.body.data.charging).toEqual({
      status: 'FAILED',
      error: { code: 'CHARGER_DATA_UNAVAILABLE', message: expect.any(String), retryable: true },
    });
    expect(res.body.data.chargingStops).toEqual([]);
  });
});

describe('POST /api/v1/routes/plan departing below the reserve on a regenerative descent', () => {
  // Steep ghat descent (~1300 m over 15 km) in a small EV, departing at 0% with a 10% reserve.
  const ghatRoute = canonicalRoute({
    geometry: { type: 'LineString', coordinates: [[76.695, 11.4102], [76.67, 11.49], [76.644, 11.568]] },
    bounds: [76.644, 11.4102, 76.695, 11.568],
    distanceMeters: 15_000,
    durationSeconds: 1_500,
    legs: [
      {
        distanceMeters: 15_000,
        durationSeconds: 1_500,
        steps: [
          {
            distanceMeters: 15_000,
            durationSeconds: 1_500,
            location: [76.695, 11.4102],
            maneuver: { type: 'DEPART', modifier: null },
            instruction: null,
            roadName: 'Test Ghat Road',
          },
        ],
      },
    ],
  });
  const plan = {
    origin: { latitude: 11.4102, longitude: 76.695 },
    destination: { latitude: 11.568, longitude: 76.644 },
    currentSocPercent: 0,
    batteryCapacityKwh: 19.2,
    baseConsumptionKwhKm: 0.13,
    ambientTemperatureC: 25,
    hvacActive: false,
    payloadKg: 150,
    safetyMarginPercent: 10,
  };

  it('plans normally and reports REQUIRED, never NOT_REQUIRED, although the estimate recovers above the reserve', async () => {
    vi.spyOn(routingService, 'calculate').mockResolvedValue({ ...ready(), route: { ...ready().route, data: ghatRoute } });
    const elevations = vi
      .spyOn(ElevationClient, 'fetchElevations')
      .mockImplementation(async (points) => (points.length === 2 ? [2200, 900] : null));
    vi.spyOn(stationRepository, 'findIdsAlongCorridor').mockResolvedValue([]);
    vi.spyOn(stationRepository, 'findManyByIds').mockResolvedValue([]);

    const res = await request(app).post('/api/v1/routes/plan').send(plan);
    expect(res.status).toBe(200);
    expect(elevations).toHaveBeenCalledTimes(1);
    expect(res.body.data.totalDistanceKm).toBe(15);
    expect(res.body.data.departureSocPercent).toBe(0);
    expect(res.body.data.elevationProfile).toMatchObject({ totalElevationLossMeters: 1300 });
    // Precondition: regeneration lifts the arrival estimate above the reserve.
    expect(res.body.data.projectedArrivalSocPercent).toBeGreaterThan(10);
    expect(res.body.data.energyAssessment).toEqual({ terrain: 'MODELLED', chargingRequirement: 'REQUIRED' });
    expect(res.body.data.isChargingRequired).toBe(true);
    // The planner agrees (DEC-051): a breach, so stations are queried; with unknown connector
    // compatibility they are candidates only, never stops.
    expect(res.body.data.charging).toMatchObject({ status: 'READY', data: { outcome: 'COMPATIBILITY_UNKNOWN' } });
    expect(res.body.data.planningPolicy.minimumArrivalSocPercent).toEqual({ value: 10, source: 'USER_SELECTED' });
    expect(res.body.data.chargingStops).toEqual([]);
  });
});

describe('supported connectors are validated, never normalized (DEC-052)', () => {
  const plan = {
    origin: { latitude: 19.0657, longitude: 72.8688 },
    destination: { latitude: 18.5913, longitude: 73.7389 },
    currentSocPercent: 60,
    batteryCapacityKwh: 40.5,
    baseConsumptionKwhKm: 0.14,
    ambientTemperatureC: 28,
    hvacActive: false,
    payloadKg: 150,
  };
  const itinerary = { ...body, mode: 'EV', batteryCapacityKwh: 40.5, startingSocPercent: 85 };

  it.each([
    ['an empty list', []],
    ['a lowercase connector', ['ccs2']],
    ['an unknown connector', ['TESLA']],
    ['a duplicate', ['CCS2', 'CCS2']],
  ])('rejects %s with the standard 400 before routing', async (_label, supportedConnectors) => {
    const calculate = vi.spyOn(routingService, 'calculate');
    for (const [path, payload] of [
      ['/api/v1/routes/plan', plan],
      ['/api/v1/itinerary/plan', itinerary],
    ] as const) {
      const res = await request(app).post(path).send({ ...payload, supportedConnectors });
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    }
    expect(calculate).not.toHaveBeenCalled();
  });
});

describe('POST /api/v1/itinerary/plan energy input validation', () => {
  const itinerary = { ...body, mode: 'EV', batteryCapacityKwh: 40.5, startingSocPercent: 85 };

  it.each([
    ['batteryCapacityKwh', 0],
    ['batteryCapacityKwh', -40],
    ['startingSocPercent', -1],
    ['startingSocPercent', 101],
    ['startingSocPercent', 500],
  ] as const)('rejects %s = %d with the standard 400 before routing', async (field, value) => {
    const calculate = vi.spyOn(routingService, 'calculate');
    const res = await request(app)
      .post('/api/v1/itinerary/plan')
      .send({ ...itinerary, [field]: value });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details).toEqual([expect.objectContaining({ field })]);
    expect(calculate).not.toHaveBeenCalled();
  });
});
