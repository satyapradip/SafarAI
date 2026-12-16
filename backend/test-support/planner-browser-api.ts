// Loopback-only acceptance fixture. Run from a clean checkout with tsx; never deployed.
async function main() {
  Object.assign(process.env, {
    NODE_ENV: 'test', DEMO_MODE: 'false', SAFARAI_INTEGRATION_DB: '',
    DATABASE_URL: 'postgresql://disabled@127.0.0.1:1/safarai_test_disabled', DIRECT_URL: 'postgresql://disabled@127.0.0.1:1/safarai_test_disabled',
    REDIS_URL: 'redis://127.0.0.1:1', OPEN_CHARGE_MAP_API_KEY: '', OLA_MAPS_API_KEY: '', MISTRAL_API_KEY: '', GEMINI_API_KEY: '', OPENWEATHER_API_KEY: '',
    CORS_ORIGIN: 'http://127.0.0.1:3196',
  });
  let unexpectedCalls = 0;
  const unexpected = () => { unexpectedCalls++; throw new Error('Unexpected dependency call in planner fixture'); };
  globalThis.fetch = async () => unexpected();
  Object.assign(process.env,{INDIA_DIRECTORY_ENABLED: 'false', OLA_DISCOVERY_ENABLED:'false',CHARGING_SYNC_ENABLED:'false',
    OCPI_TOKEN:'',OCPI_LOCATIONS_URL:'',OSM_OVERPASS_URL:'',ELEVATION_FALLBACK_URL:''});
  const { prisma } = await import('../src/db/prisma.js');
  prisma.$use(async () => unexpected());
  const { createApp } = await import('../src/app.js');
  const { routingService } = await import('../src/services/routing.service.js');
  const { canonicalRoute } = await import('../src/providers/routing/__fixtures__/routing.js');
  const { ElevationClient } = await import('../src/domain/routing/elevation-client.js');
  const { stationRepository } = await import('../src/repositories/index.js');
  const { weatherService } = await import('../src/services/weather.service.js');
  routingService.calculate = async ({ origin, destination }) => {
    const distanceMeters = origin.longitude < destination.longitude ? 120_000 : 100_000;
    const start: [number, number] = [origin.longitude, origin.latitude];
    const end: [number, number] = [destination.longitude, destination.latitude];
    const route = canonicalRoute({
      geometry: { type: 'LineString', coordinates: [start, end] },
      bounds: [Math.min(start[0], end[0]), Math.min(start[1], end[1]), Math.max(start[0], end[0]), Math.max(start[1], end[1])],
      distanceMeters, durationSeconds: 7200, legs: [{ distanceMeters, durationSeconds: 7200, steps: [] }],
    }, new Date());
    return { route: { status: 'READY', data: route, completedAt: new Date().toISOString() }, source: 'PROVIDERS', attempts: [] };
  };
  ElevationClient.fetchElevations = async (points) => points.map(() => 100);
  stationRepository.findIdsAlongCorridor = async () => [];
  stationRepository.findManyByIds = async () => [];
  weatherService.getCorridorWeather = async () => ({ status: 'UNAVAILABLE', reason: 'PROVIDER_UNAVAILABLE' });
  const express = (await import('express')).default;
  const fixture = express();
  fixture.get('/fixture-status', (_req, res) => res.json({ unexpectedCalls }));
  const app = createApp();
  const writes = new Set(['/auth/refresh', '/trips/intent', '/stations/discover','/routes/estimate','/places/search','/routes/calculate', '/routes/plan', '/itinerary/plan']);
  fixture.use((req, res, next) => {
    const path = req.path.replace(/^\/api\/v1(?=\/)/, '');
    if (path !== req.path && (
      (req.method === 'POST' && writes.has(path)) ||
      (req.method === 'GET' && /^\/trips\/intent\/intent_[\w-]+$/.test(path))
    )) return app(req, res, next);
    unexpectedCalls++;
    res.sendStatus(404);
  });
  fixture.listen(3197, '127.0.0.1', () => process.stdout.write('Planner fixture ready on loopback\n'));
}
void main().catch(() => { process.stderr.write('Planner fixture startup failed\n'); process.exitCode = 1; });
