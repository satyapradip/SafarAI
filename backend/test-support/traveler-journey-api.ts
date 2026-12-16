// Loopback-only acceptance fixture. Run from a clean checkout with tsx; never deployed.
async function main() {
  const { randomBytes } = await import('node:crypto');
  Object.assign(process.env, {
    JWT_SECRET: randomBytes(32).toString('hex'),
    JWT_REFRESH_SECRET: randomBytes(32).toString('hex'),
    NODE_ENV: 'test',
    COPILOT_PROVIDER: 'local',
    MISTRAL_API_KEY: '',
    DEMO_MODE: 'false',
    SAFARAI_INTEGRATION_DB: '',
    DATABASE_URL: 'postgresql://disabled@127.0.0.1:1/safarai_test_disabled',
    DIRECT_URL: 'postgresql://disabled@127.0.0.1:1/safarai_test_disabled',
    REDIS_URL: 'redis://127.0.0.1:1',
    OPEN_CHARGE_MAP_API_KEY: '',
    OLA_MAPS_API_KEY: '',
    GEMINI_API_KEY: '',
    OPENWEATHER_API_KEY: '',
    CORS_ORIGIN: 'http://127.0.0.1:3196',
  });
  const { AsyncLocalStorage } = await import('node:async_hooks');
  const scenario = new AsyncLocalStorage<string>();
  let unexpectedCalls = 0;
  let routeCalls = 0;
  const unexpected = () => {
    unexpectedCalls++;
    throw new Error('Unexpected dependency call in planner fixture');
  };
  globalThis.fetch = async () => unexpected();
  Object.assign(process.env,{INDIA_DIRECTORY_ENABLED: 'false', OLA_DISCOVERY_ENABLED:'false',CHARGING_SYNC_ENABLED:'false',
    OCPI_TOKEN:'',OCPI_LOCATIONS_URL:'',OSM_OVERPASS_URL:'',ELEVATION_FALLBACK_URL:''});
  const { prisma } = await import('../src/db/prisma.js');
  const traveler = {
    id: '11111111-1111-4111-8111-111111111111',
    name: 'Fixture traveler',
    role: 'TRAVELER',
  };
  const vehicle = {
    id: '22222222-2222-4222-8222-222222222222',
    userId: traveler.id,
    make: 'Fixture',
    model: 'Tourer',
    year: 2025,
    batteryCapacityKwh: 80,
    usableCapacityKwh: 76,
    baseConsumptionKwhKm: 0.16,
    currentSocPercent: 50,
    preferredConnector: 'CCS2',
    odometerKm: 0,
  };
  prisma.$use(async ({ model, action, args }) => {
    if (model === 'Vehicle' && JSON.stringify(args.where).includes(traveler.id)) {
      if (action === 'findMany') return [vehicle];
      if (action === 'findFirst' && JSON.stringify(args.where).includes(vehicle.id)) return vehicle;
    }
    return unexpected();
  });
  const { createApp } = await import('../src/app.js');
  const { routingService } = await import('../src/services/routing.service.js');
  const { canonicalRoute } = await import('../src/providers/routing/__fixtures__/routing.js');
  const { ElevationClient } = await import('../src/domain/routing/elevation-client.js');
  const { stationRepository } = await import('../src/repositories/index.js');
  const { weatherService } = await import('../src/services/weather.service.js');
  routingService.calculate = async ({ origin, destination }) => {
    routeCalls++;
    if (scenario.getStore() === 'no-road') {
      return {
        route: { status: 'FAILED', error: { code: 'NO_ROUTE_FOUND', message: 'No road between the fixture endpoints', retryable: false } },
        source: 'PROVIDERS',
        attempts: [],
      };
    }
    if (scenario.getStore() === 'outage') throw new Error('Synthetic routing outage');
    const distanceMeters = origin.longitude < destination.longitude ? 120_000 : 100_000;
    const start: [number, number] = [origin.longitude, origin.latitude];
    const end: [number, number] = [destination.longitude, destination.latitude];
    const route = canonicalRoute(
      {
        geometry: { type: 'LineString', coordinates: [start, end] },
        bounds: [
          Math.min(start[0], end[0]),
          Math.min(start[1], end[1]),
          Math.max(start[0], end[0]),
          Math.max(start[1], end[1]),
        ],
        distanceMeters,
        durationSeconds: 7200,
        legs: [{ distanceMeters, durationSeconds: 7200, steps: [] }],
      },
      new Date()
    );
    return {
      route: { status: 'READY', data: route, completedAt: new Date().toISOString() },
      source: 'PROVIDERS',
      attempts: [],
    };
  };
  ElevationClient.fetchElevations = async (points) => points.map(() => 100);
  const STATION = '33333333-3333-4333-8333-333333333333';
  function stationRow(status = 'ACTIVE') {
    const now = new Date();
    return {
      id: STATION,
      adminUserId: null,
      provider: null,
      providerStationId: null,
      name: 'Fixture Station',
      networkName: 'Fixture Net',
      address: 'test fixture',
      latitude: 18.8285,
      longitude: 73.30385,
      location: null,
      maxPowerKw: 50,
      status,
      bookingCapability: 'UNKNOWN',
      sourceType: 'MANUAL_VERIFIED',
      sourceName: 'Acceptance feed',
      fetchedAt: now,
      sourceUpdatedAt: null,
      lastVerifiedAt: now,
      expiresAt: null,
      reliabilityScore: null,
      createdAt: now,
      updatedAt: now,
      connectors: [
        {
          id: '55555555-5555-4555-8555-555555555555',
          stationId: STATION,
          sourceType: 'MANUAL_VERIFIED',
          connectorType: 'CCS2',
          powerKw: 50,
          quantity: 1,
          tariffPerKwh: scenario.getStore() === 'old-observation' ? null : 18,
          createdAt: now,
          updatedAt: now,
        },
      ],
      availabilities: scenario.getStore() === 'unreported' ? [] : [
        {
          id: 'obs1',
          stationId: STATION,
          connectorId: null,
          state: 'AVAILABLE',
          availableCount: 4,
          totalCount: 4,
          sourceType: 'OCPI',
          sourceName: 'fixture-cpo',
          sourceRecordId: null,
          fetchedAt: now,
          observedAt:
            scenario.getStore() === 'old-observation' ? new Date(now.getTime() - 3600_000) : now,
          expiresAt: null,
          confidence: null,
          rawPayloadHash: null,
        },
      ],
      reviews: [],
    } as unknown as NonNullable<Awaited<ReturnType<typeof stationRepository.findById>>>;
  }

  stationRepository.findMany = async () => [stationRow()];
  stationRepository.findById = async (id) => (id === STATION ? stationRow() : null);
  stationRepository.findIdsAlongCorridor = async () => [{ id: STATION }];
  stationRepository.findManyByIds = async (ids) => (ids.includes(STATION) ? [stationRow()] : []);
  stationRepository.findWithinRadius = async () => [{ id: STATION, distanceMeters: 45000 }];
  stationRepository.findIdsWhere = async () => [STATION];
  weatherService.getCorridorWeather = async () => ({
    status: 'UNAVAILABLE',
    reason: 'PROVIDER_UNAVAILABLE',
  });
  const express = (await import('express')).default;
  const fixture = express();
  fixture.use((req, _res, next) =>
    scenario.run(req.header('x-fixture-scenario') ?? 'normal', next)
  );
  const counts: Record<string, number> = {};
  const jwt = (await import('jsonwebtoken')).default;
  const { config } = await import('../src/config/index.js');
  fixture.use((req, _res, next) => {
    counts[req.path] = (counts[req.path] ?? 0) + 1;
    next();
  });
  fixture.post('/api/v1/auth/refresh', (req, res) => {
    if (req.header('x-fixture-traveler') === 'guest') return res.sendStatus(401);
    const account =
      req.header('x-fixture-traveler') === 'second'
        ? { ...traveler, id: '44444444-4444-4444-8444-444444444444', name: 'Second traveler' }
        : traveler;
    return res.json({
      success: true,
      data: {
        accessToken: jwt.sign({ sub: account.id, role: account.role }, config.JWT_SECRET, {
          expiresIn: '15m',
        }),
        user: account,
      },
    });
  });
  fixture.get('/fixture-status', (_req, res) =>
    res.json({ unexpectedCalls, counts, routingFixtureCalls: routeCalls })
  );
  const app = createApp();
  const writes = new Set([
    '/auth/refresh',
    '/trips/intent',
    '/stations/discover','/routes/estimate','/places/search','/routes/calculate',
    '/routes/plan',
    '/itinerary/plan',
    '/copilot/query',
  ]);
  fixture.use((req, res, next) => {
    const path = req.path.replace(/^\/api\/v1(?=\/)/, '');
    if (
      path !== req.path &&
      ((req.method === 'POST' && writes.has(path)) ||
        (req.method === 'GET' &&
          (path === '/vehicles' ||
            /^\/copilot\/trips\/[\w-]+$/.test(path) ||
            /^\/stations(?:\/[\w-]+)?$/.test(path) ||
            /^\/trips\/intent\/intent_[\w-]+$/.test(path))))
    )
      return app(req, res, next);
    unexpectedCalls++;
    res.sendStatus(404);
  });
  fixture.listen(3198, '127.0.0.1', () =>
    process.stdout.write('Traveler fixture ready on loopback\n')
  );
}
void main().catch(() => {
  process.stderr.write('Planner fixture startup failed\n');
  process.exitCode = 1;
});
