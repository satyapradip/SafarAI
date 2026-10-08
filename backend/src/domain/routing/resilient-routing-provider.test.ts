import { describe, it, expect, vi, afterEach } from 'vitest';
import { TopographicSynthesizer } from './topographic-synthesizer.js';
import { ResilientRoutingProvider } from './resilient-routing-provider.js';
import { OlaMapsClient } from './ola-maps-client.js';
import { OsrmClient, OsrmRouteResult } from './osrm-client.js';
import { ElevationClient } from './elevation-client.js';
import { redis } from '../../db/redis.js';

const origin = { latitude: 19.0657, longitude: 72.8688 };
const destination = { latitude: 18.5913, longitude: 73.7389 };

/** A provider-shaped OSRM response (test fixture, not real route data). */
const liveRoute: OsrmRouteResult = {
  distanceMeters: 150_000,
  durationSeconds: 9_000,
  coordinates: [
    [72.8688, 19.0657],
    [73.3, 18.8],
    [73.7389, 18.5913],
  ],
  steps: [
    {
      distance: 75_000,
      duration: 4_500,
      geometry: { coordinates: [[72.8688, 19.0657], [73.3, 18.8]] },
      name: 'Expressway',
      maneuver: { type: 'depart', location: [72.8688, 19.0657] },
    },
    {
      distance: 75_000,
      duration: 4_500,
      geometry: { coordinates: [[73.3, 18.8], [73.7389, 18.5913]] },
      name: 'Expressway',
      maneuver: { type: 'arrive', location: [73.7389, 18.5913] },
    },
  ],
};

function stubProviders(route: OsrmRouteResult | null) {
  vi.spyOn(OlaMapsClient, 'fetchRoute').mockResolvedValue(null);
  vi.spyOn(OsrmClient, 'fetchRoute').mockResolvedValue(route);
  vi.spyOn(ElevationClient, 'fetchElevations').mockResolvedValue([10, 600, 560]);
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('TopographicSynthesizer Unit Tests', () => {
  it('calculates Haversine distance between Mumbai BKC and Pune correctly', () => {
    const dist = TopographicSynthesizer.calculateHaversineDistanceKm(19.0657, 72.8688, 18.5913, 73.7389);
    expect(dist).toBeGreaterThan(100);
    expect(dist).toBeLessThan(120);
  });

  it('synthesizes elevation estimates across Western Ghats (deferred elevation fallback)', () => {
    const coastalElev = TopographicSynthesizer.synthesizeElevationMeters(19.0, 72.85);
    const ghatsPeak = TopographicSynthesizer.synthesizeElevationMeters(18.75, 73.45);
    const plateau = TopographicSynthesizer.synthesizeElevationMeters(18.55, 73.85);

    expect(coastalElev).toBeLessThan(100);
    expect(ghatsPeak).toBeGreaterThan(450);
    expect(plateau).toBeGreaterThan(400);
  });

  it('no longer offers synthetic route generation', () => {
    expect('generateSyntheticRoute' in TopographicSynthesizer).toBe(false);
  });
});

describe('ResilientRoutingProvider containment', () => {
  it('fails explicitly with ROUTE_UNAVAILABLE when no live provider returns a route', async () => {
    vi.spyOn(redis, 'get').mockResolvedValue(null);
    const setSpy = vi.spyOn(redis, 'set');
    stubProviders(null);

    await expect(ResilientRoutingProvider.getRouteWithElevations(origin, destination)).rejects.toMatchObject({
      code: 'ROUTE_UNAVAILABLE',
      statusCode: 503,
    });
    // Nothing (in particular no synthetic route) is written to the route cache.
    expect(setSpy).not.toHaveBeenCalled();
  });

  it('ignores a cached route written by the removed synthetic fallback', async () => {
    const legacySynthetic = {
      totalDistanceKm: 140,
      totalDurationMinutes: 130,
      coordinates: [[72.8688, 19.0657], [73.7389, 18.5913]],
      steps: [],
      tierUsed: 'SYNTHESIZER',
    };
    vi.spyOn(redis, 'get').mockResolvedValue(JSON.stringify(legacySynthetic));
    const setSpy = vi.spyOn(redis, 'set');
    stubProviders(null);

    await expect(ResilientRoutingProvider.getRouteWithElevations(origin, destination)).rejects.toMatchObject({
      code: 'ROUTE_UNAVAILABLE',
    });
    expect(setSpy).not.toHaveBeenCalled();
  });

  it('serves a cached route that came from a live provider', async () => {
    const cachedLive = {
      totalDistanceKm: 150,
      totalDurationMinutes: 150,
      coordinates: liveRoute.coordinates,
      steps: [],
      tierUsed: 'LIVE_API',
    };
    vi.spyOn(redis, 'get').mockResolvedValue(JSON.stringify(cachedLive));
    const osrm = vi.spyOn(OsrmClient, 'fetchRoute');

    const output = await ResilientRoutingProvider.getRouteWithElevations(origin, destination);
    expect(output.tierUsed).toBe('CACHE');
    expect(output.totalDistanceKm).toBe(150);
    expect(osrm).not.toHaveBeenCalled();
  });

  it('returns and caches the live provider route unchanged', async () => {
    vi.spyOn(redis, 'get').mockResolvedValue(null);
    const setSpy = vi.spyOn(redis, 'set').mockResolvedValue('OK');
    stubProviders(liveRoute);

    const output = await ResilientRoutingProvider.getRouteWithElevations(origin, destination);
    expect(output.tierUsed).toBe('LIVE_API');
    expect(output.coordinates).toEqual(liveRoute.coordinates);
    expect(output.totalDistanceKm).toBe(150);
    expect(output.totalDurationMinutes).toBe(150);
    expect(output.steps).toHaveLength(2);

    expect(setSpy).toHaveBeenCalledTimes(1);
    const cached = JSON.parse(setSpy.mock.calls[0][1]);
    expect(cached.tierUsed).toBe('LIVE_API');
  });

  it("derives segment speed from the provider's totals when it returns geometry without steps", async () => {
    vi.spyOn(redis, 'get').mockResolvedValue(null);
    vi.spyOn(redis, 'set').mockResolvedValue('OK');
    stubProviders({ ...liveRoute, steps: [] });

    const output = await ResilientRoutingProvider.getRouteWithElevations(origin, destination);
    // 150 km in 2.5 h => 60 km/h, not an invented constant speed.
    for (const step of output.steps) {
      expect(step.averageSpeedKmh).toBe(60);
    }
  });
});
