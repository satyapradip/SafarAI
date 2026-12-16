import { describe, it, expect, vi, afterEach } from 'vitest';
import { config } from '../../config/index.js';
import { TopographicSynthesizer } from './topographic-synthesizer.js';
import { ResilientRoutingProvider } from './resilient-routing-provider.js';
import { ElevationClient } from './elevation-client.js';
import { routingService, type RoutingOutcome } from '../../services/routing.service.js';
import { NOW, canonicalRoute } from '../../providers/routing/__fixtures__/routing.js';

const origin = { latitude: 19.0657, longitude: 72.8688 };
const destination = { latitude: 18.5913, longitude: 73.7389 };

const ready = (route = canonicalRoute()): RoutingOutcome => ({
  route: { status: 'READY', data: route, completedAt: NOW.toISOString() },
  source: 'PROVIDERS',
  attempts: [{ provider: route.provider, result: 'ROUTE', tries: 1, httpStatus: null, detail: null }],
});

/** A two-step provider route: 100 km in 1 h, then 50 km in 1 h, then a zero-length arrival. */
const steppedRoute = () =>
  canonicalRoute({
    distanceMeters: 150_000,
    durationSeconds: 7_200,
    legs: [
      {
        distanceMeters: 150_000,
        durationSeconds: 7_200,
        steps: [
          { distanceMeters: 100_000, durationSeconds: 3_600, location: [72.8688, 19.0657], maneuver: { type: 'DEPART', modifier: null }, instruction: null, roadName: null },
          { distanceMeters: 50_000, durationSeconds: 3_600, location: [73.3, 18.8], maneuver: { type: 'TURN', modifier: 'LEFT' }, instruction: 'Turn left', roadName: 'Ghat Rd' },
          { distanceMeters: 0, durationSeconds: 0, location: [73.7389, 18.5913], maneuver: { type: 'ARRIVE', modifier: null }, instruction: null, roadName: null },
        ],
      },
    ],
  });

afterEach(() => {
  vi.restoreAllMocks();
  ElevationClient.clearCache();
  ElevationClient.resetCircuitBreaker();
});

describe('TopographicSynthesizer', () => {
  it('computes great-circle distances', () => {
    const dist = TopographicSynthesizer.calculateHaversineDistanceKm(19.0657, 72.8688, 18.5913, 73.7389);
    expect(dist).toBeGreaterThan(100);
    expect(dist).toBeLessThan(110);
  });

  it('no longer synthesizes route geometry or elevation', () => {
    expect('generateSyntheticRoute' in TopographicSynthesizer).toBe(false);
    expect('synthesizeElevationMeters' in TopographicSynthesizer).toBe(false);
  });
});

describe('ResilientRoutingProvider (legacy adapter over RoutingService)', () => {
  it('recovers a complete measured profile when primary elevation throws', async () => {
    const previous = config.ELEVATION_FALLBACK_URL;
    try {
      config.ELEVATION_FALLBACK_URL = 'https://example.test/backup-route';
      vi.spyOn(routingService, 'calculate').mockResolvedValue(ready(steppedRoute()));
      vi.spyOn(ElevationClient, 'fetchElevations').mockRejectedValue(Error('offline'));
      vi.spyOn(globalThis, 'fetch').mockImplementation(async (_url, init) => {
        const locations = (init!.body as URLSearchParams).get('locations')!.split('|');
        return Response.json({ status: 'OK', results: locations.map((point, i) => {
          const [lat, lng] = point.split(',').map(Number);
          return { location: { lat, lng }, elevation: 20 + i };
        }) });
      });
      const recovered = await ResilientRoutingProvider.getRouteWithElevations(origin, destination);
      expect(recovered.elevationAvailable).toBe(true);
      expect(recovered.steps.map((s) => s.endElevationMeters)).toEqual([21, 22]);
    } finally {
      config.ELEVATION_FALLBACK_URL = previous;
    }
  });
  it.each([
    [{ status: 'FAILED', error: { code: 'ROUTE_PROVIDER_UNAVAILABLE', message: 'x', retryable: true } }, 503],
    [{ status: 'FAILED', error: { code: 'NO_ROUTE_FOUND', message: 'x', retryable: false } }, 422],
    [{ status: 'FAILED', error: { code: 'INVALID_PROVIDER_RESPONSE', message: 'x', retryable: false } }, 502],
    [{ status: 'UNAVAILABLE', reason: { code: 'PROVIDER_NOT_CONFIGURED', message: 'x', dependsOn: null } }, 503],
  ] as const)('throws the canonical error for a %j route, fetching no elevation', async (section, statusCode) => {
    vi.spyOn(routingService, 'calculate').mockResolvedValue({ route: section, source: 'PROVIDERS', attempts: [] });
    const elevation = vi.spyOn(ElevationClient, 'fetchElevations');
    const code = section.status === 'FAILED' ? section.error.code : section.reason.code;
    await expect(ResilientRoutingProvider.getRouteWithElevations(origin, destination)).rejects.toMatchObject({ code, statusCode });
    expect(elevation).not.toHaveBeenCalled();
  });

  it('asks the routing service for the default profile only', async () => {
    const calculate = vi.spyOn(routingService, 'calculate').mockResolvedValue(ready());
    vi.spyOn(ElevationClient, 'fetchElevations').mockResolvedValue(null);
    await ResilientRoutingProvider.getRouteWithElevations(origin, destination);
    expect(calculate).toHaveBeenCalledWith({ origin, destination, profile: null });
  });

  it('reports the provider totals and geometry unchanged, and the canonical route', async () => {
    const route = steppedRoute();
    vi.spyOn(routingService, 'calculate').mockResolvedValue(ready(route));
    vi.spyOn(ElevationClient, 'fetchElevations').mockResolvedValue([10, 600, 560]);

    const output = await ResilientRoutingProvider.getRouteWithElevations(origin, destination);
    expect(output.route).toBe(route);
    expect(output.totalDistanceKm).toBe(150);
    expect(output.totalDurationMinutes).toBe(120);
    expect(output.coordinates).toEqual(route.geometry.coordinates);
    expect(output.tierUsed).toBe('LIVE_API');
  });

  it('builds energy segments from each provider step, skipping zero-length ones, with measured elevation', async () => {
    vi.spyOn(routingService, 'calculate').mockResolvedValue(ready(steppedRoute()));
    const elevation = vi.spyOn(ElevationClient, 'fetchElevations').mockResolvedValue([10, 600, 560]);

    const output = await ResilientRoutingProvider.getRouteWithElevations(origin, destination);
    expect(elevation).toHaveBeenCalledWith([
      [72.8688, 19.0657],
      [73.3, 18.8],
      [73.7389, 18.5913],
    ]);
    expect(output.elevationAvailable).toBe(true);
    expect(output.steps.map((s) => [s.distanceKm, s.durationMinutes, s.averageSpeedKmh])).toEqual([
      [100, 60, 100],
      [50, 60, 50],
    ]);
    expect(output.steps.map((s) => [s.startElevationMeters, s.endElevationMeters])).toEqual([
      [10, 600],
      [600, 560],
    ]);
  });

  it('merges many provider steps into at most 99 segments, measuring every boundary (no interpolation)', async () => {
    // 250 steps of 1 km / 60 s along a straight test line.
    const steps = Array.from({ length: 250 }, (_, i) => ({
      distanceMeters: 1000,
      durationSeconds: 60,
      location: [72.8688 + i * 0.0035, 19.0657 - i * 0.0019] as [number, number],
      maneuver: { type: 'CONTINUE' as const, modifier: null },
      instruction: null,
      roadName: null,
    }));
    const route = canonicalRoute({
      distanceMeters: 250_000,
      durationSeconds: 15_000,
      legs: [{ distanceMeters: 250_000, durationSeconds: 15_000, steps }],
    });
    vi.spyOn(routingService, 'calculate').mockResolvedValue(ready(route));
    const elevation = vi
      .spyOn(ElevationClient, 'fetchElevations')
      .mockImplementation(async (points) => points.map((_, i) => 100 + i));

    const output = await ResilientRoutingProvider.getRouteWithElevations(origin, destination);
    const requested = elevation.mock.calls[0][0];
    expect(output.steps.length).toBeLessThanOrEqual(99);
    expect(requested.length).toBe(output.steps.length + 1);
    expect(requested.length).toBeLessThanOrEqual(ElevationClient.MAX_POINTS);
    // Every boundary is a provider step location, and every elevation is the one measured there.
    const stepLocations = new Set(steps.map((s) => s.location.join(',')));
    for (const point of requested.slice(0, -1)) expect(stepLocations.has(point.join(','))).toBe(true);
    output.steps.forEach((s, i) => {
      expect(s.startElevationMeters).toBe(100 + i);
      expect(s.endElevationMeters).toBe(101 + i);
    });
    // Merging keeps the provider totals.
    expect(output.steps.reduce((sum, s) => sum + s.distanceKm, 0)).toBeCloseTo(250, 6);
    expect(output.steps.reduce((sum, s) => sum + s.durationMinutes, 0)).toBeCloseTo(250, 6);
  });

  it('keeps elevation null (never synthesized) when the elevation provider gives nothing', async () => {
    vi.spyOn(routingService, 'calculate').mockResolvedValue(ready(steppedRoute()));
    vi.spyOn(ElevationClient, 'fetchElevations').mockResolvedValue(null);

    const output = await ResilientRoutingProvider.getRouteWithElevations(origin, destination);
    expect(output.elevationAvailable).toBe(false);
    for (const step of output.steps) {
      expect(step.startElevationMeters).toBeNull();
      expect(step.endElevationMeters).toBeNull();
    }
  });

  it('treats an elevation list of the wrong length as unavailable', async () => {
    vi.spyOn(routingService, 'calculate').mockResolvedValue(ready(steppedRoute()));
    vi.spyOn(ElevationClient, 'fetchElevations').mockResolvedValue([10, 600]);
    expect((await ResilientRoutingProvider.getRouteWithElevations(origin, destination)).elevationAvailable).toBe(false);
  });

  it("shares the provider's totals out along the geometry when the route has no steps", async () => {
    const route = canonicalRoute({ legs: [{ distanceMeters: 150_000, durationSeconds: 9_000, steps: [] }] });
    vi.spyOn(routingService, 'calculate').mockResolvedValue(ready(route));
    vi.spyOn(ElevationClient, 'fetchElevations').mockResolvedValue(null);

    const output = await ResilientRoutingProvider.getRouteWithElevations(origin, destination);
    const totalKm = output.steps.reduce((sum, s) => sum + s.distanceKm, 0);
    const totalMin = output.steps.reduce((sum, s) => sum + s.durationMinutes, 0);
    expect(totalKm).toBeCloseTo(150, 1);
    expect(totalMin).toBeCloseTo(150, 1);
    // 150 km in 2.5 h => 60 km/h on every segment: the provider's speed, not an invented one.
    for (const step of output.steps) expect(step.averageSpeedKmh).toBe(60);
  });

  it('reports a cache-served route as CACHE', async () => {
    vi.spyOn(routingService, 'calculate').mockResolvedValue(ready(canonicalRoute({ servedFrom: 'CACHE' })));
    vi.spyOn(ElevationClient, 'fetchElevations').mockResolvedValue(null);
    expect((await ResilientRoutingProvider.getRouteWithElevations(origin, destination)).tierUsed).toBe('CACHE');
  });
});

describe('ElevationClient', () => {
  const coords: [number, number][] = [
    [72.8688, 19.0657],
    [73.3, 18.8],
  ];
  const reply = (body: unknown, status = 200) =>
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify(body), { status }));

  it('returns measured elevations', async () => {
    reply({ results: [{ elevation: 12 }, { elevation: 640 }] });
    expect(await ElevationClient.fetchElevations(coords)).toEqual([12, 640]);
  });

  it.each([
    ['a missing elevation (never 0)', { results: [{ elevation: 12 }, {}] }],
    ['a non-numeric elevation', { results: [{ elevation: 12 }, { elevation: 'high' }] }],
    ['too few results', { results: [{ elevation: 12 }] }],
    ['an empty result list', { results: [] }],
    ['no results array', {}],
  ])('returns null (UNAVAILABLE) for %s', async (_label, body) => {
    reply(body);
    expect(await ElevationClient.fetchElevations(coords)).toBeNull();
  });

  it('requests exactly the given points and returns them unchanged (no sampling, no interpolation)', async () => {
    const fetchSpy = reply({ results: [{ elevation: 12.5 }, { elevation: 640 }] });
    expect(await ElevationClient.fetchElevations(coords)).toEqual([12.5, 640]);
    const sent = JSON.parse(String((fetchSpy.mock.calls[0][1] as RequestInit).body));
    expect(sent.locations).toEqual([
      { latitude: 19.0657, longitude: 72.8688 },
      { latitude: 18.8, longitude: 73.3 },
    ]);
  });

  it('refuses more than MAX_POINTS points (null) instead of sampling and interpolating', async () => {
    const fetchSpy = reply({ results: [] });
    const many = Array.from({ length: ElevationClient.MAX_POINTS + 1 }, (_, i) => [72 + i * 0.01, 19] as [number, number]);
    expect(await ElevationClient.fetchElevations(many)).toBeNull();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('returns null when the provider fails', async () => {
    reply({}, 503);
    expect(await ElevationClient.fetchElevations(coords)).toBeNull();
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('offline'));
    expect(await ElevationClient.fetchElevations(coords)).toBeNull();
  });
});
