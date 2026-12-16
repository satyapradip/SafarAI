import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from 'vitest';
import request from 'supertest';
import { randomUUID } from 'node:crypto';
import jwt from 'jsonwebtoken';
import type { Express } from 'express';
import { loadAfterIntegrationGuard } from './db/target-guard.js';

// Guard runs BEFORE dynamic import of app/config/prisma/services so dotenv.config() or PrismaClient
// can never initialize when SAFARAI_INTEGRATION_DB=1 has an unsafe or incomplete target.
const { optedIn: integrationDbOptIn, modules } = await loadAfterIntegrationGuard(
  process.env,
  async () => {
    const [
      { createApp },
      { prisma },
      { routingService },
      { ElevationClient },
      { canonicalRoute, NOW },
    ] = await Promise.all([
      import('./app.js'),
      import('./db/prisma.js'),
      import('./services/routing.service.js'),
      import('./domain/routing/elevation-client.js'),
      import('./providers/routing/__fixtures__/routing.js'),
    ]);
    return { createApp, prisma, routingService, ElevationClient, canonicalRoute, NOW };
  },
);

const { createApp, prisma, routingService, ElevationClient, canonicalRoute, NOW } = modules;

/**
 * Routing and elevation are external providers: these API tests stub them with labelled test data
 * (DEC-048) instead of calling live OSRM / Open-Elevation, which made them network-dependent. The
 * routing boundary itself is covered hermetically in providers/routing and services/routing.
 */
function stubRoutingProviders() {
  vi.spyOn(routingService, 'calculate').mockImplementation(async (query) => {
    const coordinates: [number, number][] = [
      [query.origin.longitude, query.origin.latitude],
      [(query.origin.longitude + query.destination.longitude) / 2, (query.origin.latitude + query.destination.latitude) / 2],
      [query.destination.longitude, query.destination.latitude],
    ];
    const lngs = coordinates.map((c) => c[0]);
    const lats = coordinates.map((c) => c[1]);
    const route = canonicalRoute({
      geometry: { type: 'LineString', coordinates },
      bounds: [Math.min(...lngs), Math.min(...lats), Math.max(...lngs), Math.max(...lats)],
      legs: [{ distanceMeters: 150_000, durationSeconds: 9_000, steps: [] }],
    });
    return { route: { status: 'READY', data: route, completedAt: NOW.toISOString() }, source: 'PROVIDERS', attempts: [] };
  });
  // Test elevations (rising terrain), one per requested point.
  vi.spyOn(ElevationClient, 'fetchElevations').mockImplementation(async (points) => points.map((_, i) => 500 + i * 100));
}

// Station endpoints read the Phase 1 tables. Until migration 0001 is applied to the configured
// database (BLOCKED: no local PostgreSQL/PostGIS available), these tests cannot run and are
// SKIPPED explicitly. They are NOT reported as passed.
const phase1SchemaReady =
  integrationDbOptIn &&
  (await prisma
    .$queryRaw<{ ok: string | null }[]>`SELECT to_regclass('public.station_connectors')::text AS ok`
    .then((rows) => rows[0]?.ok != null)
    .catch(() => false));
if (!phase1SchemaReady) {
  console.warn(
    '[BLOCKED] SAFARAI_INTEGRATION_DB=1 not set, Phase 1 schema (station_connectors) not found, or database unreachable; station API tests are SKIPPED, not passed.'
  );
}

// Login looks the user up in the `users` table, so a bad-credentials 401 can only be observed with
// that table reachable; without a database the lookup fails and the API correctly answers 500. The
// test is SKIPPED explicitly in that case (a clean CI checkout has no database), NOT reported as passed.
const usersTableReady =
  integrationDbOptIn &&
  (await prisma
    .$queryRaw<{ ok: string | null }[]>`SELECT to_regclass('public.users')::text AS ok`
    .then((rows) => rows[0]?.ok != null)
    .catch(() => false));
if (!usersTableReady) {
  console.warn(
    '[BLOCKED] SAFARAI_INTEGRATION_DB=1 not set, users table not found, or database unreachable; the bad-credentials login test is SKIPPED, not passed.'
  );
}

describe('SafarAI Backend API Integration Tests (Gate 2)', () => {
  let app: Express;

  beforeAll(() => {
    app = createApp();
  });

  afterAll(async () => {
    if (integrationDbOptIn) {
      await prisma.$disconnect();
    }
  });

  beforeEach(() => {
    stubRoutingProviders();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  // -------------------------------------------------------------
  // 1. System Health API
  // -------------------------------------------------------------
  describe('GET /api/v1/health', () => {
    it('should return 200 UP status and metadata envelope', async () => {
      const res = await request(app).get('/api/v1/health');

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.status).toBe('UP');
      expect(res.body.data.version).toBe('1.0.0');
      expect(res.body.data.services).toBeDefined();
      expect(res.body.data.timestamp).toBeDefined();
    });
  });

  // -------------------------------------------------------------
  // 2. Route Planning Engine API
  // -------------------------------------------------------------
  describe('POST /api/v1/routes/plan', () => {
    it('should calculate resilient route plan for valid EV parameters', async () => {
      const validPayload = {
        origin: { latitude: 18.922, longitude: 72.8346 }, // Gateway of India
        destination: { latitude: 18.5204, longitude: 73.8567 }, // Pune
        currentSocPercent: 85,
        batteryCapacityKwh: 40.5,
        baseConsumptionKwhKm: 0.14,
        ambientTemperatureC: 28,
        hvacActive: true,
        targetCabinTempC: 22,
        payloadKg: 150,
        safetyMarginPercent: 15,
      };

      const res = await request(app)
        .post('/api/v1/routes/plan')
        .send(validPayload);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.totalDistanceKm).toBeGreaterThan(0);
      expect(res.body.data.totalDurationMinutes).toBeGreaterThan(0);
      expect(res.body.data.waypoints).toBeInstanceOf(Array);
      expect(res.body.data.waypoints.length).toBeGreaterThan(0);
      expect(res.body.data.elevationProfile).toBeDefined();
      expect(res.body.data.breakdown).toBeDefined();
    }, 15000);

    it('should reject invalid route plan payload with 400 VALIDATION_ERROR', async () => {
      const invalidPayload = {
        origin: { latitude: 999, longitude: 72.8346 }, // Out of range latitude
        destination: { latitude: 18.5204, longitude: 73.8567 },
      };

      const res = await request(app)
        .post('/api/v1/routes/plan')
        .send(invalidPayload);

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
      expect(res.body.error.details).toBeDefined();
    });
  });

  // -------------------------------------------------------------
  // 3. Dual-Mode Trip Intent API
  // -------------------------------------------------------------
  describe('Dual-Mode Trip Intent Sessions', () => {
    let savedSessionId: string;

    it.each(['EV', 'PETROL'])('estimates a short %s journey without a ten-kilometre floor or mandatory stop', async (mode) => {
      const origin = { name: 'Place A', latitude: 20, longitude: 75 };
      const intent = { mode, origin, destination: { ...origin, name: 'Place B', latitude: 20.01 }, startDate: '2026-12-20' };
      const response = await request(app).post('/api/v1/trips/intent').send(intent);
      expect(response.status).toBe(200);
      // 0.01 degree latitude is about 1.112 km, or 1.39 km under the preliminary road multiplier.
      expect(response.body.data.distanceKmEstimated).toBeCloseTo(1.39, 2);
      expect(response.body.data.recommendedStopsCount).toBe(0);
      const same = await request(app).post('/api/v1/trips/intent').send({ ...intent, destination: origin });
      expect(same.status).toBe(400);
    });

    it('should create and cache a valid EV trip intent session', async () => {
      const intentPayload = {
        mode: 'EV',
        origin: {
          name: 'Mumbai, Maharashtra',
          latitude: 19.076,
          longitude: 72.8777,
        },
        destination: {
          name: 'Pune, Maharashtra',
          latitude: 18.5204,
          longitude: 73.8567,
        },
        startDate: '2026-09-10',
        durationDays: 2,
        groupType: 'SOLO',
        travelerCount: 1,
        budgetTier: 'BALANCED',
        dietaryPreferences: ['LOCAL_FLAVORS'],
        interests: ['NATURE', 'HERITAGE'],
        evParams: {
          vehicleModel: 'MG ZS EV',
          batteryCapacityKwh: 50.3,
          startingSocPercent: 95,
          targetArrivalSocPercent: 20,
          acComfortLevel: 'NORMAL',
        },
      };

      const res = await request(app)
        .post('/api/v1/trips/intent')
        .send(intentPayload);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.sessionId).toBeDefined();
      expect(res.body.data.distanceKmEstimated).toBeGreaterThan(0);
      expect(res.body.data.modeHeadline).toContain('Electric trip');
      expect(res.body.data.modeHeadline).not.toMatch(/guarantee/i);

      savedSessionId = res.body.data.sessionId;
    });

    it('should retrieve a cached trip intent session by sessionId', async () => {
      const res = await request(app).get(`/api/v1/trips/intent/${savedSessionId}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.sessionId).toBe(savedSessionId);
      expect(res.body.data.intent.mode).toBe('EV');
    });

    it('should return 404 NOT_FOUND for nonexistent session ID', async () => {
      const res = await request(app).get('/api/v1/trips/intent/intent_nonexistent_12345');

      expect(res.status).toBe(404);
      expect(res.body.success).toBe(false);
      expect(res.body.error.code).toBe('NOT_FOUND');
    });
  });

  // -------------------------------------------------------------
  // 4. Charging Stations Discovery API
  // -------------------------------------------------------------
  describe('Charging Stations API', () => {
    it.skipIf(!phase1SchemaReady)('finds a compatible charger past a dense cluster using the selected route radius', async () => {
      const { config } = await import('./config/index.js');
      const { stationRepository } = await import('./repositories/station.repository.js');
      const original = { ...config };
      const sourceName = randomUUID();
      const origin = { latitude: 26, longitude: 81 };
      const destination = { latitude: 26, longitude: 82 };
      const common = {
        sourceName, sourceType: 'USER_REPORTED' as const, networkName: 'IT', address: 'IT',
        longitude: 81.01, latitude: 26.001,
      };
      try {
        Object.assign(config, {
          OPEN_CHARGE_MAP_API_KEY: '', INDIA_DIRECTORY_ENABLED: 'false', OLA_DISCOVERY_ENABLED: 'false',
          OCPI_LOCATIONS_URL: undefined, OSM_OVERPASS_URL: undefined,
        });
        // More than either discovery budget, all closer than the compatible fixture.
        await prisma.chargingStation.createMany({
          data: Array.from({ length: 251 }, (_, i) => ({ ...common, name: 'Unknown plug ' + i })),
        });
        const station = await stationRepository.create({
          ...common, latitude: 26.07, name: 'Compatible ' + sourceName,
          connectors: [{ connectorType: 'CCS2' }],
        });
        const search = async (radiusKm: number, along: boolean) => {
          const result = await request(app).post('/api/v1/stations/discover').send({
            kind: 'chargers', origin, destination: along ? destination : undefined, radiusKm, connectors: ['CCS2'],
          });
          expect(result.status).toBe(200);
          expect(result.body.data.failedSources).toEqual([]);
          expect(result.body.data.unverifiedPlugs).toHaveLength(10);
          expect(result.body.data.unverifiedPlugs).toEqual(expect.arrayContaining([
            expect.objectContaining({ unverifiedPlug: true, connectors: [], roadMeters: null }),
          ]));
          return result.body.data.items;
        };
        const match = expect.objectContaining({ stationId: station.id, status: 'UNKNOWN' });
        expect(await search(10, false)).toContainEqual(match);
        expect(await search(10, true)).toContainEqual(match);
        expect(await search(5, true)).not.toContainEqual(match);
      } finally {
        Object.assign(config, original);
        await prisma.chargingStation.deleteMany({ where: { sourceName } });
      }
    }, 60_000);

    it.skipIf(!phase1SchemaReady)('merges concurrent public suggestions into one pending review without publishing', async () => {
      const { config } = await import('./config/index.js');
      const { redis } = await import('./db/redis.js');
      vi.spyOn(redis, 'get').mockResolvedValue(null);
      const token = jwt.sign({ sub: randomUUID(), role: 'TRAVELER' }, config.JWT_SECRET, { expiresIn: 60 });
      const name = 'Test point ' + randomUUID();
      const where = { provider: 'community', rawName: name };
      try {
        const submit = () => request(app).post('/api/v1/stations/reports')
          .set('Authorization', 'Bearer ' + token)
          .send({ latitude: 26, longitude: 81, name, publicAccess: true });
        const replies = await Promise.all([submit(), submit()]);
        expect(replies.map((reply) => reply.status)).toEqual([202, 202]);
        expect(await prisma.stationQuarantineRecord.count({
          where: { ...where, resolutionState: 'PENDING_REVIEW' },
        })).toBe(1);
        expect(await prisma.chargingStation.count({ where: { name } })).toBe(0);
      } finally {
        await prisma.stationQuarantineRecord.deleteMany({ where });
      }
    }, 60_000);

    it.skipIf(!phase1SchemaReady)('[needs Phase 1 schema] should list charging stations with 200 status', async () => {
      // A name search (no location) and a location search (PostGIS radius) both answer a list.
      const byName = await request(app).get('/api/v1/stations').query({ search: 'charg' });
      expect(byName.status).toBe(200);
      expect(byName.body.success).toBe(true);
      expect(Array.isArray(byName.body.data)).toBe(true);

      const nearby = await request(app).get('/api/v1/stations').query({ latitude: 18.52, longitude: 73.86, radiusKm: 50 });
      expect(nearby.status).toBe(200);
      expect(Array.isArray(nearby.body.data)).toBe(true);
    });

    it.skipIf(!phase1SchemaReady)('[needs Phase 1 schema] should reject a station list with neither location nor search', async () => {
      const res = await request(app).get('/api/v1/stations');

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
    });

    it.skipIf(!phase1SchemaReady)('[needs Phase 1 schema] should return 404 NOT_FOUND for nonexistent station ID', async () => {
      const res = await request(app).get('/api/v1/stations/00000000-0000-0000-0000-000000000999');

      expect(res.status).toBe(404);
      expect(res.body.success).toBe(false);
      expect(res.body.error.code).toBe('NOT_FOUND');
    });
  });

  // -------------------------------------------------------------
  // 5. Auth & RBAC Security Guarantees
  // -------------------------------------------------------------
  describe('Auth & RBAC Security', () => {
    it('should return 401 UNAUTHORIZED when accessing protected user session without token', async () => {
      const res = await request(app).get('/api/v1/auth/me');

      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
      expect(res.body.error.code).toBe('UNAUTHORIZED');
    });

    it('should return 401 UNAUTHORIZED when booking a slot without token', async () => {
      const res = await request(app)
        .post('/api/v1/stations/00000000-0000-0000-0000-000000000001/book')
        .send({
          vehicleId: '00000000-0000-0000-0000-000000000002',
          slotStartTime: new Date(Date.now() + 3600000).toISOString(),
          durationMinutes: 30,
        });

      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
      expect(res.body.error.code).toBe('UNAUTHORIZED');
    });

    it('should return 401 UNAUTHORIZED when fetching admin stations without token', async () => {
      const res = await request(app).get('/api/v1/stations/admin/mine');

      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
      expect(res.body.error.code).toBe('UNAUTHORIZED');
    });

    it('should return 401 UNAUTHORIZED when accessing driver battery health without token', async () => {
      const res = await request(app).get('/api/v1/battery/my');

      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
      expect(res.body.error.code).toBe('UNAUTHORIZED');
    });

    it('should return 401 UNAUTHORIZED when accessing fleet matrix without token', async () => {
      const res = await request(app).get('/api/v1/battery/fleet/00000000-0000-0000-0000-000000000001');

      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
      expect(res.body.error.code).toBe('UNAUTHORIZED');
    });

    it.skipIf(!usersTableReady)('[needs users table] should return 401 UNAUTHORIZED when login fails with bad credentials', async () => {
      const res = await request(app)
        .post('/api/v1/auth/login')
        .send({
          email: 'nonexistent@safarai.io',
          password: 'WrongPassword123!',
        });

      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
      expect(res.body.error.code).toBe('UNAUTHORIZED');
    });

    it('should reject registration with malformed email with 400 VALIDATION_ERROR', async () => {
      const res = await request(app)
        .post('/api/v1/auth/register')
        .send({
          name: 'Test Traveler',
          email: 'not-an-email',
          password: 'short',
          role: 'TRAVELER',
        });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    });
  });

  // -------------------------------------------------------------
  // 6. Cold Weather & Extreme Elevation Route Planning Physics
  // -------------------------------------------------------------
  describe('Extreme Route Simulation Physics', () => {
    it('should simulate battery consumption under sub-zero cold and maximum HVAC load', async () => {
      const coldWeatherPayload = {
        origin: { latitude: 34.0837, longitude: 74.7973 }, // Srinagar
        destination: { latitude: 34.2268, longitude: 77.5619 }, // Leh (Mountain Passes)
        currentSocPercent: 95,
        batteryCapacityKwh: 60.0,
        baseConsumptionKwhKm: 0.16,
        ambientTemperatureC: -5, // Below freezing
        hvacActive: true,
        targetCabinTempC: 22,
        payloadKg: 350, // 4 passengers + luggage
        safetyMarginPercent: 20,
      };

      const res = await request(app)
        .post('/api/v1/routes/plan')
        .send(coldWeatherPayload);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.netEnergyConsumedKwh).toBeGreaterThan(0);
      expect(res.body.data.breakdown.hvacAuxiliaryEnergyKwh).toBeGreaterThan(0);
      expect(res.body.data.elevationProfile.maxElevationMeters).toBeGreaterThan(0);
    }, 15000);
  });

  // -------------------------------------------------------------
  // 7. Global 404 Catch-All & Error Formatting
  // -------------------------------------------------------------
  describe('Global 404 Handler', () => {
    it('should return standard 404 error envelope for nonexistent route', async () => {
      const res = await request(app).get('/api/v1/unmapped-endpoint-path');

      expect(res.status).toBe(404);
      expect(res.body.success).toBe(false);
      expect(res.body.error.code).toBe('NOT_FOUND');
      expect(res.body.error.timestamp).toBeDefined();
    });
  });

  // -------------------------------------------------------------
  // 8. Phase 4: Unified AI Planning & Multi-Day Itinerary Engine
  // -------------------------------------------------------------
  describe('Phase 4: Multi-Day AI Planning & Weather APIs', () => {
    it('POST /api/v1/itinerary/plan should generate multi-day weather-aware itinerary', async () => {
      const payload = {
        origin: { name: 'Mumbai BKC', latitude: 19.0657, longitude: 72.8688 },
        destination: { name: 'Pune Hinjewadi', latitude: 18.5913, longitude: 73.7389 },
        mode: 'EV',
        durationDays: 2,
        travelerCount: 2,
        budgetTier: 'BALANCED',
        dietaryPreferences: ['PURE_VEG'],
        interests: ['NATURE', 'FOOD'],
        batteryCapacityKwh: 40.5,
        startingSocPercent: 85,
      };

      const res = await request(app)
        .post('/api/v1/itinerary/plan')
        .send(payload);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.totalDays).toBe(2);
      expect(res.body.data.days.length).toBe(2);
      expect(res.body.data.days[0].items.length).toBeGreaterThan(0);
      expect(res.body.data.routeGeometry).toBeDefined();
    }, 15000);

    it('GET /api/v1/itinerary/weather reports UNAVAILABLE (no invented weather) without a provider', async () => {
      const res = await request(app)
        .get('/api/v1/itinerary/weather')
        .query({
          originLat: 19.0657,
          originLng: 72.8688,
          destLat: 18.5913,
          destLng: 73.7389,
        });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.status).toBe('UNAVAILABLE');
      expect(res.body.data.avgTempC).toBeUndefined();
      expect(res.body.data.overallCondition).toBeUndefined();
    });

    it('POST /api/v1/itinerary/plan rejects EV planning without vehicle battery/SOC (no assumed vehicle)', async () => {
      const res = await request(app)
        .post('/api/v1/itinerary/plan')
        .send({
          origin: { name: 'Mumbai BKC', latitude: 19.0657, longitude: 72.8688 },
          destination: { name: 'Pune Hinjewadi', latitude: 18.5913, longitude: 73.7389 },
          mode: 'EV',
        });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.error.code).toBe('BAD_REQUEST');
    });
  });

  // -------------------------------------------------------------
  // 9. Demo trips are isolated behind DEMO_MODE (off by default)
  // -------------------------------------------------------------
  describe('Demo trip isolation', () => {
    it.each(['demo', 'demo-trip', 'live', 'active'])('GET /api/v1/trips/%s is not served as a demo trip', async (id) => {
      const res = await request(app).get(`/api/v1/trips/${id}`);
      expect(res.status).toBe(404);
      expect(res.body.error.code).toBe('NOT_FOUND');
    });

    it('does not plan an arbitrary trip id from query parameters', async () => {
      const res = await request(app)
        .get('/api/v1/trips/arbitrary-trip-id')
        .query({ originLat: 19.0657, originLng: 72.8688, destLat: 18.5913, destLng: 73.7389 });
      expect(res.status).toBe(404);
      expect(res.body.error.code).toBe('NOT_FOUND');
    });
  });
});
