import { describe, it, expect, vi, afterEach } from 'vitest';
import { planSection, routeResultSchema } from '@safarai/types';
import { RoutingService, createRoutingService, routeOutcomeError, routingService } from './routing.service.js';
import { ResilientRoutingProvider } from '../domain/routing/resilient-routing-provider.js';
import { InMemoryRouteCacheStore, routeCacheKey, type RouteCacheStore } from '../providers/routing/route-cache.js';
import { OsrmRouteProvider } from '../providers/routing/osrm.provider.js';
import { OlaMapsRouteProvider } from '../providers/routing/ola-maps.provider.js';
import type { ProviderAttempt, ProviderFailureKind, RoutingProvider } from '../providers/routing/routing-provider.js';
import { NOW, QUERY, SETTINGS, canonicalRoute, osrmOk, scriptedRuntime } from '../providers/routing/__fixtures__/routing.js';

const routeSection = planSection(routeResultSchema);

class FakeProvider implements RoutingProvider {
  readonly supportedProfiles = [] as const;
  readonly cacheNamespace = 'test-ns';
  calls = 0;
  constructor(
    readonly id: string,
    private readonly reply: ProviderAttempt | 'NOT_CONFIGURED',
  ) {}
  isConfigured() {
    return this.reply !== 'NOT_CONFIGURED';
  }
  async calculateRoute(): Promise<ProviderAttempt> {
    this.calls++;
    if (this.reply === 'NOT_CONFIGURED') throw new Error('an unconfigured provider must not be called');
    return this.reply;
  }
}

const ok = (id = 'osrm'): ProviderAttempt => ({
  ok: true,
  tries: 1,
  route: canonicalRoute({ provider: id, provenance: { ...canonicalRoute().provenance, sourceName: id } }),
});
const fail = (kind: ProviderFailureKind, tries = 1): ProviderAttempt => ({ ok: false, tries, failure: { kind, detail: `test ${kind}` } });

const DEADLINE_MS = 8000;
const serviceAt = (providers: RoutingProvider[], cache: RouteCacheStore, now: () => Date) => service(providers, cache, now);
const service = (providers: RoutingProvider[], cache: RouteCacheStore = new InMemoryRouteCacheStore(), now: () => Date = () => NOW) =>
  new RoutingService({ providers, cache, ...SETTINGS, deadlineMs: DEADLINE_MS, now });

afterEach(() => {
  vi.restoreAllMocks();
});

describe('RoutingService', () => {
  it('returns UNAVAILABLE PROVIDER_NOT_CONFIGURED, attempting nothing, when no provider is configured', async () => {
    const cache = new InMemoryRouteCacheStore();
    const getSpy = vi.spyOn(cache, 'get');
    const outcome = await service([new FakeProvider('ola-maps', 'NOT_CONFIGURED'), new FakeProvider('osrm', 'NOT_CONFIGURED')], cache).calculate(QUERY);
    expect(outcome.route).toEqual({
      status: 'UNAVAILABLE',
      reason: { code: 'PROVIDER_NOT_CONFIGURED', message: 'No routing provider is configured', dependsOn: null },
    });
    expect(outcome.attempts).toEqual([]);
    expect(getSpy).not.toHaveBeenCalled();
    expect(routeSection.safeParse(outcome.route).success).toBe(true);
  });

  it('uses the primary provider and caches its validated route', async () => {
    const cache = new InMemoryRouteCacheStore();
    const live = ok('ola-maps');
    const primary = new FakeProvider('ola-maps', live);
    const fallback = new FakeProvider('osrm', ok());
    const outcome = await service([primary, fallback], cache).calculate(QUERY);
    expect(outcome.route.status).toBe('READY');
    expect(outcome.source).toBe('PROVIDERS');
    expect(fallback.calls).toBe(0);
    expect(routeSection.safeParse(outcome.route).success).toBe(true);
    const entry = cache.entries.get(routeCacheKey('ola-maps', 'test-ns', QUERY));
    expect(entry?.ttlSeconds).toBe(1800);
    // The cached value is exactly the canonical route: no elevation, no extra fields.
    expect(live.ok && JSON.parse(entry?.value ?? '{}')).toEqual(live.ok && live.route);
  });

  it('falls back to the next provider when the primary fails, recording both attempts', async () => {
    const outcome = await service([new FakeProvider('ola-maps', fail('TIMEOUT', 2)), new FakeProvider('osrm', ok())]).calculate(QUERY);
    expect(outcome.route.status === 'READY' && outcome.route.data.provider).toBe('osrm');
    expect(outcome.attempts.map((a) => [a.provider, a.result, a.tries])).toEqual([
      ['ola-maps', 'TIMEOUT', 2],
      ['osrm', 'ROUTE', 1],
    ]);
  });

  it.each([
    [['NO_ROUTE', 'NO_ROUTE'], 'NO_ROUTE_FOUND', false],
    [['INVALID_RESPONSE', 'INVALID_RESPONSE'], 'INVALID_PROVIDER_RESPONSE', false],
    [['NO_ROUTE', 'TIMEOUT'], 'ROUTE_PROVIDER_UNAVAILABLE', true],
    [['AUTH', 'RATE_LIMITED'], 'ROUTE_PROVIDER_UNAVAILABLE', true],
    [['HTTP_5XX', 'INVALID_RESPONSE'], 'ROUTE_PROVIDER_UNAVAILABLE', true],
  ] as const)('maps provider failures %j to FAILED %s', async (kinds, code, retryable) => {
    const cache = new InMemoryRouteCacheStore();
    const outcome = await service([new FakeProvider('ola-maps', fail(kinds[0])), new FakeProvider('osrm', fail(kinds[1]))], cache).calculate(QUERY);
    expect(outcome.route).toMatchObject({ status: 'FAILED', error: { code, retryable } });
    expect(routeSection.safeParse(outcome.route).success).toBe(true);
    expect(cache.entries.size).toBe(0);
  });

  it('a single configured provider decides the outcome alone', async () => {
    const outcome = await service([new FakeProvider('ola-maps', 'NOT_CONFIGURED'), new FakeProvider('osrm', fail('NO_ROUTE'))]).calculate(QUERY);
    expect(outcome.route).toMatchObject({ status: 'FAILED', error: { code: 'NO_ROUTE_FOUND' } });
    expect(outcome.attempts).toHaveLength(1);
  });

  it('serves a fresh cache hit with its original provenance, calling no provider', async () => {
    const cache = new InMemoryRouteCacheStore();
    const fetchedAt = new Date(NOW.getTime() - 5 * 60_000);
    const stored = canonicalRoute({}, fetchedAt);
    await cache.set(routeCacheKey('osrm', 'test-ns', QUERY), JSON.stringify(stored), 1800);
    const provider = new FakeProvider('osrm', ok());
    const outcome = await service([provider], cache).calculate(QUERY);
    expect(outcome.source).toBe('CACHE');
    expect(provider.calls).toBe(0);
    expect(outcome.route.status === 'READY' && outcome.route.data.servedFrom).toBe('CACHE');
    expect(outcome.route.status === 'READY' && outcome.route.data.provenance.fetchedAt).toBe(fetchedAt.toISOString());
  });

  it('checks every configured provider cache before calling any provider', async () => {
    const cache = new InMemoryRouteCacheStore();
    await cache.set(routeCacheKey('osrm', 'test-ns', QUERY), JSON.stringify(canonicalRoute()), 1800);
    const primary = new FakeProvider('ola-maps', ok('ola-maps'));
    const outcome = await service([primary, new FakeProvider('osrm', ok())], cache).calculate(QUERY);
    expect(outcome.source).toBe('CACHE');
    expect(primary.calls).toBe(0);
  });

  it('treats expired, invalid, unprovenanced and legacy entries as misses', async () => {
    const legacyKey = `cache:route:${QUERY.origin.latitude.toFixed(3)}_${QUERY.origin.longitude.toFixed(3)}:${QUERY.destination.latitude.toFixed(3)}_${QUERY.destination.longitude.toFixed(3)}`;
    for (const raw of [
      JSON.stringify(canonicalRoute({}, new Date(NOW.getTime() - 40 * 60_000))),
      '{"broken":',
      JSON.stringify({ ...canonicalRoute(), provenance: undefined }),
      JSON.stringify({ ...canonicalRoute(), provider: 'mystery' }),
    ]) {
      const cache = new InMemoryRouteCacheStore();
      await cache.set(routeCacheKey('osrm', 'test-ns', QUERY), raw, 1800);
      await cache.set(legacyKey, JSON.stringify({ tierUsed: 'LIVE_API', coordinates: [], steps: [] }), 1800);
      const provider = new FakeProvider('osrm', ok());
      const outcome = await service([provider], cache).calculate(QUERY);
      expect(outcome.source).toBe('PROVIDERS');
      expect(provider.calls).toBe(1);
    }
  });

  it('treats a cache read error as a miss and survives a cache write error', async () => {
    const cache: RouteCacheStore = {
      get: async () => {
        throw new Error('redis down');
      },
      set: async () => {
        throw new Error('redis down');
      },
    };
    const outcome = await service([new FakeProvider('osrm', ok())], cache).calculate(QUERY);
    expect(outcome.route.status).toBe('READY');
  });

  it('rejects an unsupported route profile explicitly instead of ignoring it', async () => {
    const provider = new FakeProvider('osrm', ok());
    await expect(service([provider]).calculate({ ...QUERY, profile: 'CHARGER_SAFE' })).rejects.toMatchObject({
      code: 'ROUTE_PROFILE_UNSUPPORTED',
      statusCode: 422,
    });
    expect(provider.calls).toBe(0);
  });

  it('rejects a cache TTL above 30 minutes', () => {
    expect(() => new RoutingService({ providers: [], cache: new InMemoryRouteCacheStore(), ttlSeconds: 3600, endpointToleranceMeters: 5000, deadlineMs: DEADLINE_MS })).toThrow();
  });

  it('end to end with a real adapter: invalid provider data is not cached and fails explicitly', async () => {
    const cache = new InMemoryRouteCacheStore();
    const scripted = scriptedRuntime([{ status: 200, body: { code: 'Ok', routes: [{ distance: 1 }] } }]);
    const osrm = new OsrmRouteProvider({ baseUrl: 'https://osrm.test', settings: SETTINGS, runtime: scripted.runtime });
    const outcome = await service([osrm], cache).calculate(QUERY);
    expect(outcome.route).toMatchObject({ status: 'FAILED', error: { code: 'INVALID_PROVIDER_RESPONSE' } });
    expect(cache.entries.size).toBe(0);

    const good = scriptedRuntime([{ status: 200, body: osrmOk() }]);
    const osrmOkProvider = new OsrmRouteProvider({ baseUrl: 'https://osrm.test', settings: SETTINGS, runtime: good.runtime });
    const second = await service([osrmOkProvider], cache).calculate(QUERY);
    expect(second.route.status).toBe('READY');
    expect(cache.entries.size).toBe(1);
  });
});

describe('RoutingService deadline and cache isolation', () => {
  it('stops calling providers once the overall deadline has passed, failing retryably', async () => {
    let clock = NOW.getTime();
    class SlowProvider extends FakeProvider {
      async calculateRoute(): Promise<ProviderAttempt> {
        this.calls++;
        clock += DEADLINE_MS; // used the whole budget
        return fail('TIMEOUT', 2);
      }
    }
    const primary = new SlowProvider('ola-maps', fail('TIMEOUT'));
    const fallback = new FakeProvider('osrm', ok());
    const outcome = await serviceAt([primary, fallback], new InMemoryRouteCacheStore(), () => new Date(clock)).calculate(QUERY);
    expect(fallback.calls).toBe(0);
    expect(outcome.route).toMatchObject({ status: 'FAILED', error: { code: 'ROUTE_PROVIDER_UNAVAILABLE', retryable: true } });
    expect(outcome.attempts.map((a) => [a.provider, a.result, a.tries])).toEqual([
      ['ola-maps', 'TIMEOUT', 2],
      ['osrm', 'DEADLINE_EXCEEDED', 0],
    ]);
  });

  it('bounds real adapters (with retries) by the deadline and invents nothing when it expires', async () => {
    // Every provider call would take 6 s of virtual time.
    const scripted = scriptedRuntime([{ status: 200, body: osrmOk() }], NOW, 6000);
    const settings = SETTINGS;
    const ola = new OlaMapsRouteProvider({ apiKey: 'test-key-not-real', baseUrl: 'https://ola.test', settings, runtime: scripted.runtime });
    const osrm = new OsrmRouteProvider({ baseUrl: 'https://osrm.test', settings, runtime: scripted.runtime });
    const cache = new InMemoryRouteCacheStore();
    const outcome = await serviceAt([ola, osrm], cache, scripted.runtime.now).calculate(QUERY);

    expect(scripted.clock() - NOW.getTime()).toBeLessThanOrEqual(DEADLINE_MS);
    expect(outcome.route).toMatchObject({ status: 'FAILED', error: { code: 'ROUTE_PROVIDER_UNAVAILABLE', retryable: true } });
    expect(outcome.attempts.map((a) => a.result)).toContain('DEADLINE_EXCEEDED');
    expect(cache.entries.size).toBe(0);
  });

  it("never serves one OSRM server's cached route for another", async () => {
    const cache = new InMemoryRouteCacheStore();
    const first = scriptedRuntime([{ status: 200, body: osrmOk() }]);
    const serverA = new OsrmRouteProvider({ baseUrl: 'https://osrm-a.test', settings: SETTINGS, runtime: first.runtime });
    expect((await service([serverA], cache).calculate(QUERY)).source).toBe('PROVIDERS');
    expect(cache.entries.size).toBe(1);

    const second = scriptedRuntime([{ status: 200, body: osrmOk() }]);
    const serverB = new OsrmRouteProvider({ baseUrl: 'https://osrm-b.test', settings: SETTINGS, runtime: second.runtime });
    const outcome = await service([serverB], cache).calculate(QUERY);
    expect(outcome.source).toBe('PROVIDERS');
    expect(second.calls()).toBe(1);
    expect(cache.entries.size).toBe(2);

    // The same server, by contrast, is a cache hit.
    const third = scriptedRuntime([{ status: 200, body: osrmOk() }]);
    const serverAAgain = new OsrmRouteProvider({ baseUrl: 'https://osrm-a.test/', settings: SETTINGS, runtime: third.runtime });
    expect((await service([serverAAgain], cache).calculate(QUERY)).source).toBe('CACHE');
    expect(third.calls()).toBe(0);
  });
});

describe('routeOutcomeError', () => {
  it.each([
    [{ status: 'FAILED', error: { code: 'ROUTE_PROVIDER_UNAVAILABLE', message: 'x', retryable: true } }, 503],
    [{ status: 'FAILED', error: { code: 'NO_ROUTE_FOUND', message: 'x', retryable: false } }, 422],
    [{ status: 'FAILED', error: { code: 'INVALID_PROVIDER_RESPONSE', message: 'x', retryable: false } }, 502],
    [{ status: 'UNAVAILABLE', reason: { code: 'PROVIDER_NOT_CONFIGURED', message: 'x', dependsOn: null } }, 503],
  ] as const)('maps %j to HTTP %i with the canonical code', (section, status) => {
    const error = routeOutcomeError(section, []);
    expect(error.statusCode).toBe(status);
    expect(error.code).toBe(section.status === 'FAILED' ? section.error.code : section.reason.code);
    expect(error.details).toEqual({ route: section, attempts: [] });
  });
});

describe('Ola Maps-only routing policy enforcement (Slice 2.4.2)', () => {
  it('createRoutingService registers only the Ola Maps provider', () => {
    const service = createRoutingService();
    const providers = (service as unknown as { options: { providers: RoutingProvider[] } }).options.providers;
    expect(providers).toHaveLength(1);
    expect(providers[0].id).toBe('ola-maps');
  });

  it('never falls back to OSRM even if OSRM_API_URL is configured when Ola Maps fails', async () => {
    const scripted = scriptedRuntime([
      { status: 500, body: 'Internal Server Error' },
      { status: 500, body: 'Internal Server Error' },
    ]);
    const service = createRoutingService(scripted.runtime, { apiKey: 'test-key' });
    const outcome = await service.calculate(QUERY);

    expect(outcome.route.status).toBe('FAILED');
    expect(outcome.attempts).toHaveLength(1);
    expect(outcome.attempts[0].provider).toBe('ola-maps');
    expect(outcome.attempts.some((a) => a.provider === 'osrm')).toBe(false);
  });

  it('fails downstream energy calculations with an explicit error when Ola Maps fails', async () => {
    vi.spyOn(routingService, 'calculate').mockResolvedValueOnce({
      route: {
        status: 'FAILED',
        error: { code: 'ROUTE_PROVIDER_UNAVAILABLE', message: 'No routing provider returned a route', retryable: true },
      },
      source: 'PROVIDERS',
      attempts: [{ provider: 'ola-maps', result: 'TIMEOUT', tries: 2, httpStatus: null, detail: 'timeout' }],
    });

    await expect(
      ResilientRoutingProvider.getRouteWithElevations(
        { latitude: 19.0657, longitude: 72.8688 },
        { latitude: 18.5913, longitude: 73.7389 }
      )
    ).rejects.toMatchObject({
      code: 'ROUTE_PROVIDER_UNAVAILABLE',
      statusCode: 503,
    });
  });
});
