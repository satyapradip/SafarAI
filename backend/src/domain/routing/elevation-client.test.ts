import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { ElevationClient, MIN_PLAUSIBLE_ELEVATION_M, MAX_PLAUSIBLE_ELEVATION_M } from './elevation-client.js';
import { RangePredictor, type RouteStepInput } from '../prediction/range-predictor.js';
import { ResilientRoutingProvider } from './resilient-routing-provider.js';
import { routingService } from '../../services/routing.service.js';

describe('ElevationClient (Slice 2.4.3 Reliability)', () => {
  const coords: [number, number][] = [
    [72.8688, 19.0657],
    [73.7389, 18.5913],
  ];

  const reply = (body: unknown, status = 200) =>
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(typeof body === 'string' ? body : JSON.stringify(body), { status }));

  beforeEach(() => {
    ElevationClient.clearCache();
    ElevationClient.resetCircuitBreaker();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    ElevationClient.clearCache();
    ElevationClient.resetCircuitBreaker();
  });

  it('1. accepts valid elevation responses and parses them accurately', async () => {
    reply({ results: [{ elevation: 12 }, { elevation: 640 }] });
    const result = await ElevationClient.fetchElevations(coords);
    expect(result).toEqual([12, 640]);
  });

  it('2. distinguishes valid sea-level zero elevation from missing data', async () => {
    reply({ results: [{ elevation: 0 }, { elevation: 5.5 }] });
    const result = await ElevationClient.fetchElevations(coords);
    expect(result).toEqual([0, 5.5]);
    expect(result?.[0]).toBe(0);
  });

  it('3. accepts valid negative elevation for below-sea-level terrestrial geography', async () => {
    reply({ results: [{ elevation: -12.4 }, { elevation: 100 }] });
    const result = await ElevationClient.fetchElevations(coords);
    expect(result).toEqual([-12.4, 100]);
  });

  it('4. rejects extreme DEM nodata sentinels (-9999, -32768, 99999) as UNAVAILABLE', async () => {
    for (const sentinel of [-9999, -32768, MIN_PLAUSIBLE_ELEVATION_M - 1, MAX_PLAUSIBLE_ELEVATION_M + 1, 99999]) {
      reply({ results: [{ elevation: 50 }, { elevation: sentinel }] });
      const result = await ElevationClient.fetchElevations(coords);
      expect(result).toBeNull();
    }
  });

  it('5. returns null (UNAVAILABLE) when elevation values are missing or null in result items', async () => {
    reply({ results: [{ elevation: 50 }, {}] });
    expect(await ElevationClient.fetchElevations(coords)).toBeNull();

    reply({ results: [{ elevation: 50 }, { elevation: null }] });
    expect(await ElevationClient.fetchElevations(coords)).toBeNull();
  });

  it('6. returns null (UNAVAILABLE) on partial responses with fewer results than requested points', async () => {
    reply({ results: [{ elevation: 50 }] });
    expect(await ElevationClient.fetchElevations(coords)).toBeNull();
  });

  it('7. detects reordered or misaligned coordinates from provider and rejects as UNAVAILABLE', async () => {
    // Return coordinates swapped compared to requested coords
    reply({
      results: [
        { latitude: 18.5913, longitude: 73.7389, elevation: 640 },
        { latitude: 19.0657, longitude: 72.8688, elevation: 12 },
      ],
    });
    expect(await ElevationClient.fetchElevations(coords)).toBeNull();
  });

  it('8. handles duplicate coordinates in request without crashing or misaligning', async () => {
    const dupCoords: [number, number][] = [
      [72.8688, 19.0657],
      [72.8688, 19.0657],
      [73.7389, 18.5913],
    ];
    reply({
      results: [
        { latitude: 19.0657, longitude: 72.8688, elevation: 12 },
        { latitude: 19.0657, longitude: 72.8688, elevation: 12 },
        { latitude: 18.5913, longitude: 73.7389, elevation: 640 },
      ],
    });
    const result = await ElevationClient.fetchElevations(dupCoords);
    expect(result).toEqual([12, 12, 640]);
  });

  it('9. rejects invalid or out-of-range coordinates prior to making network requests', async () => {
    const fetchSpy = reply({ results: [] });
    const invalidSets: [number, number][][] = [
      [[72.8688, 95.0], [73.7389, 18.5913]], // lat > 90
      [[72.8688, -95.0], [73.7389, 18.5913]], // lat < -90
      [[200.0, 19.0657], [73.7389, 18.5913]], // lon > 180
      [[-200.0, 19.0657], [73.7389, 18.5913]], // lon < -180
      [[NaN, 19.0657], [73.7389, 18.5913]],
      [[72.8688, Infinity], [73.7389, 18.5913]],
    ];

    for (const invalid of invalidSets) {
      expect(await ElevationClient.fetchElevations(invalid)).toBeNull();
      expect(fetchSpy).not.toHaveBeenCalled();
    }
  });

  it('10. handles empty coordinate requests cleanly without calling network', async () => {
    const fetchSpy = reply({ results: [] });
    expect(await ElevationClient.fetchElevations([])).toEqual([]);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('11. returns null (UNAVAILABLE) on non-JSON or malformed responses (e.g. HTML 503 error)', async () => {
    reply('<html><body>503 Service Unavailable</body></html>', 503);
    expect(await ElevationClient.fetchElevations(coords)).toBeNull();
  });

  it('12. handles abort/timeout cleanly and returns null without unhandled rejection', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(() => {
      const err = new Error('The operation was aborted');
      err.name = 'AbortError';
      return Promise.reject(err);
    });
    expect(await ElevationClient.fetchElevations(coords)).toBeNull();
  });

  it('13. HTTP 429 rate limit triggers immediate circuit-breaker cooldown without retrying', async () => {
    const fetchSpy = reply('Too Many Requests', 429);
    expect(await ElevationClient.fetchElevations(coords)).toBeNull();
    // 429 must not retry
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(ElevationClient.getCacheStats().inCooldown).toBe(true);

    // Immediate second call during cooldown should fast-fail without calling fetch
    expect(await ElevationClient.fetchElevations(coords)).toBeNull();
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it('14. HTTP 5xx errors retry once with backoff and enter cooldown after threshold', async () => {
    const fetchSpy = reply('Internal Server Error', 503);
    expect(await ElevationClient.fetchElevations(coords)).toBeNull();
    // 5xx retries once (tries = 2)
    expect(fetchSpy).toHaveBeenCalledTimes(2);
    // 1 failure event so far
    expect(ElevationClient.getCacheStats().inCooldown).toBe(false);

    // Second failure event triggers cooldown (threshold = 2)
    expect(await ElevationClient.fetchElevations(coords)).toBeNull();
    expect(ElevationClient.getCacheStats().inCooldown).toBe(true);

    // Third call fast-fails due to cooldown
    expect(await ElevationClient.fetchElevations(coords)).toBeNull();
    expect(fetchSpy).toHaveBeenCalledTimes(4); // 2 from first, 2 from second, 0 from third
  });

  it('15. serves identical coordinates from in-memory cache without repeating network calls', async () => {
    const fetchSpy = reply({ results: [{ elevation: 12 }, { elevation: 640 }] });
    const first = await ElevationClient.fetchElevations(coords);
    expect(first).toEqual([12, 640]);
    expect(fetchSpy).toHaveBeenCalledTimes(1);

    // Second call for identical coordinates must hit cache
    const second = await ElevationClient.fetchElevations(coords);
    expect(second).toEqual([12, 640]);
    expect(fetchSpy).toHaveBeenCalledTimes(1); // No new network call!
    expect(ElevationClient.getCacheStats().size).toBe(2);
  });

  it('16. expires cached coordinates after TTL', async () => {
    const fetchSpy = reply({ results: [{ elevation: 12 }, { elevation: 640 }] });
    await ElevationClient.fetchElevations(coords);
    expect(fetchSpy).toHaveBeenCalledTimes(1);

    // Simulate time jumping past CACHE_TTL_MS
    const originalDateNow = Date.now;
    try {
      Date.now = () => originalDateNow() + ElevationClient.CACHE_TTL_MS + 1000;
      await ElevationClient.fetchElevations(coords);
      expect(fetchSpy).toHaveBeenCalledTimes(2); // Expired -> refetched
    } finally {
      Date.now = originalDateNow;
    }
  });

  it('17. deduplicates concurrent identical in-flight requests', async () => {
    let resolveCall: (res: Response) => void;
    const fetchPromise = new Promise<Response>((resolve) => {
      resolveCall = resolve;
    });
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockReturnValue(fetchPromise);

    const call1 = ElevationClient.fetchElevations(coords);
    const call2 = ElevationClient.fetchElevations(coords);

    // Both calls are in flight concurrently; only 1 network call must be dispatched
    expect(fetchSpy).toHaveBeenCalledTimes(1);

    resolveCall!(new Response(JSON.stringify({ results: [{ elevation: 12 }, { elevation: 640 }] }), { status: 200 }));

    const [res1, res2] = await Promise.all([call1, call2]);
    expect(res1).toEqual([12, 640]);
    expect(res2).toEqual([12, 640]);
  });

  it('18. never fabricates 0 or default elevation when the provider fails', async () => {
    reply('Service Unavailable', 503);
    const result = await ElevationClient.fetchElevations(coords);
    expect(result).toBeNull();
    expect(result).not.toEqual([0, 0]);
  });

  it('19. stops RangePredictor from modeling terrain when elevation is unavailable (all-or-nothing)', () => {
    const stepsWithElevation: RouteStepInput[] = [
      {
        distanceKm: 10,
        durationMinutes: 10,
        averageSpeedKmh: 60,
        startElevationMeters: 100,
        endElevationMeters: 200,
        startCoordinate: [72.8688, 19.0657],
        endCoordinate: [73.7389, 18.5913],
      },
    ];

    const resultWithElevation = RangePredictor.simulateRoute({
      usableBatteryCapacityKwh: 60,
      currentSocPercent: 80,
      baseConsumptionKwhKm: 0.16,
      ambientTemperatureC: 25,
      hvacActive: false,
      payloadKg: 150,
      steps: stepsWithElevation,
    });
    expect(resultWithElevation.energyAssessment.terrain).toBe('MODELLED');
    expect(resultWithElevation.breakdown.elevationNetEnergyKwh).not.toBeNull();

    // Now with null elevation (failed lookup)
    const stepsWithoutElevation: RouteStepInput[] = [
      {
        ...stepsWithElevation[0],
        startElevationMeters: null,
        endElevationMeters: null,
      },
    ];

    const resultWithoutElevation = RangePredictor.simulateRoute({
      usableBatteryCapacityKwh: 60,
      currentSocPercent: 80,
      baseConsumptionKwhKm: 0.16,
      ambientTemperatureC: 25,
      hvacActive: false,
      payloadKg: 150,
      steps: stepsWithoutElevation,
    });
    expect(resultWithoutElevation.energyAssessment.terrain).toBe('NOT_MODELLED');
    expect(resultWithoutElevation.energyAssessment.chargingRequirement).toBe('UNKNOWN');
    expect(resultWithoutElevation.breakdown.elevationNetEnergyKwh).toBeNull();
    expect(resultWithoutElevation.elevationSummary).toBeNull();
  });

  it('20. correctly propagates elevation unavailability through ResilientRoutingProvider to downstream', async () => {
    vi.spyOn(routingService, 'calculate').mockResolvedValue({
      route: {
        status: 'READY',
        data: {
          id: 'route-test',
          distanceMeters: 10000,
          durationSeconds: 600,
          geometry: {
            type: 'LineString',
            coordinates: [
              [72.8688, 19.0657],
              [73.7389, 18.5913],
            ],
          },
          legs: [
            {
              distanceMeters: 10000,
              durationSeconds: 600,
              steps: [
                {
                  distanceMeters: 10000,
                  durationSeconds: 600,
                  location: [72.8688, 19.0657],
                  maneuver: 'DEPART',
                  instruction: 'Head east',
                  roadName: null,
                },
              ],
            },
          ],
          sourceType: 'COMMERCIAL_API',
          sourceName: 'ola-maps',
          servedFrom: 'LIVE',
          fetchedAt: new Date().toISOString(),
          expiresAt: new Date(Date.now() + 3600000).toISOString(),
          rawPayloadHash: 'hash',
        },
        completedAt: new Date().toISOString(),
      },
      source: 'PROVIDERS',
      attempts: [],
    });

    // Mock ElevationClient failing with 503
    reply('Service Unavailable', 503);

    const output = await ResilientRoutingProvider.getRouteWithElevations(
      { latitude: 19.0657, longitude: 72.8688 },
      { latitude: 18.5913, longitude: 73.7389 }
    );

    expect(output.elevationAvailable).toBe(false);
    expect(output.steps[0].startElevationMeters).toBeNull();
    expect(output.steps[0].endElevationMeters).toBeNull();
    // Route itself remains intact and accurate
    expect(output.totalDistanceKm).toBe(10);
  });
});
