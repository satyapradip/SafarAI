import { describe, it, expect } from 'vitest';
import { endpointNamespace, readCachedRoute, routeCacheKey, ROUTE_CACHE_KEY_PREFIX } from './route-cache.js';

const NS = endpointNamespace('https://osrm.test');
import { NOW, QUERY, canonicalRoute } from './__fixtures__/routing.js';

const expected = { providerId: 'osrm', query: QUERY, now: NOW, endpointToleranceMeters: 5000 };
const read = (value: unknown, overrides: Partial<typeof expected> = {}) =>
  readCachedRoute(typeof value === 'string' ? value : JSON.stringify(value), { ...expected, ...overrides });

describe('routeCacheKey', () => {
  it('is versioned, names the provider, and never uses the legacy cache:route prefix', () => {
    const key = routeCacheKey('osrm', NS, QUERY);
    expect(key.startsWith(`${ROUTE_CACHE_KEY_PREFIX}:osrm:`)).toBe(true);
    expect(key).toMatch(/^route:v1:osrm:[0-9a-f]{16}:[0-9a-f]{64}$/);
    expect(key.startsWith('cache:route:')).toBe(false);
  });

  it('separates providers, profiles and points that differ at the fifth decimal', () => {
    const base = routeCacheKey('osrm', NS, QUERY);
    expect(routeCacheKey('ola-maps', NS, QUERY)).not.toBe(base);
    expect(routeCacheKey('osrm', NS, { ...QUERY, profile: 'SCENIC' })).not.toBe(base);
    expect(routeCacheKey('osrm', NS, { ...QUERY, origin: { ...QUERY.origin, latitude: QUERY.origin.latitude + 0.00001 } })).not.toBe(base);
    expect(routeCacheKey('osrm', NS, { ...QUERY, destination: { ...QUERY.destination, longitude: QUERY.destination.longitude + 0.00001 } })).not.toBe(base);
    // Swapping origin and destination is a different route.
    expect(routeCacheKey('osrm', NS, { ...QUERY, origin: QUERY.destination, destination: QUERY.origin })).not.toBe(base);
  });

  it('treats sub-precision noise (and -0) as the same request', () => {
    const noisy = { ...QUERY, origin: { latitude: QUERY.origin.latitude + 0.000001, longitude: QUERY.origin.longitude } };
    expect(routeCacheKey('osrm', NS, noisy)).toBe(routeCacheKey('osrm', NS, QUERY));
    const zero = { origin: { latitude: 0, longitude: 0 }, destination: { latitude: 1, longitude: 1 }, profile: null };
    expect(routeCacheKey('osrm', NS, { ...zero, origin: { latitude: -0, longitude: -0.000001 } })).toBe(routeCacheKey('osrm', NS, zero));
  });
});

describe('endpointNamespace', () => {
  it('separates provider endpoints, so two OSRM servers never share a cached route', () => {
    expect(endpointNamespace('https://osrm-a.test')).not.toBe(endpointNamespace('https://osrm-b.test'));
    expect(endpointNamespace('https://osrm.test/v1')).not.toBe(endpointNamespace('https://osrm.test/v2'));
    expect(routeCacheKey('osrm', endpointNamespace('https://osrm-a.test'), QUERY)).not.toBe(
      routeCacheKey('osrm', endpointNamespace('https://osrm-b.test'), QUERY),
    );
  });

  it('normalizes equivalent spellings of the same endpoint', () => {
    const base = endpointNamespace('https://osrm.test/route-api');
    for (const same of ['HTTPS://OSRM.TEST/route-api', 'https://osrm.test/route-api/', '  https://osrm.test/route-api//  ', 'https://osrm.test/route-api?x=1#y']) {
      expect(endpointNamespace(same), same).toBe(base);
    }
  });

  it('never puts the URL, credentials or a query-string secret into the key', () => {
    const withSecrets = 'https://user:p4ss@osrm.test/api?api_key=SECRET';
    const key = routeCacheKey('osrm', endpointNamespace(withSecrets), QUERY);
    expect(key).not.toMatch(/SECRET|p4ss|user|osrm.test/);
    expect(endpointNamespace(withSecrets)).toMatch(/^[0-9a-f]{16}$/);
  });
});

describe('readCachedRoute', () => {
  it('serves a valid live entry as CACHE with its original provenance and fetch time', () => {
    const fetchedAt = new Date(NOW.getTime() - 10 * 60_000);
    const stored = canonicalRoute({}, fetchedAt);
    const check = read(stored);
    expect(check.ok).toBe(true);
    if (!check.ok) return;
    expect(check.route.servedFrom).toBe('CACHE');
    expect(check.route.provenance).toEqual(stored.provenance);
    expect(check.route.provenance.fetchedAt).toBe(fetchedAt.toISOString());
  });

  it.each([
    ['expired', canonicalRoute({}, new Date(NOW.getTime() - 31 * 60_000))],
    ['expiring exactly now', canonicalRoute({}, new Date(NOW.getTime() - 30 * 60_000))],
    ['fetched in the future', canonicalRoute({}, new Date(NOW.getTime() + 60_000))],
    ['lifetime beyond 30 min', canonicalRoute({}, NOW, 3600)],
    ['stored as CACHE', canonicalRoute({ servedFrom: 'CACHE' })],
    ['another provider', canonicalRoute({ provider: 'ola-maps' })],
    ['provenance naming another source', { ...canonicalRoute(), provenance: { ...canonicalRoute().provenance, sourceName: 'someone-else' } }],
    ['no expiry', { ...canonicalRoute(), provenance: { ...canonicalRoute().provenance, expiresAt: null } }],
    ['no provenance', (() => { const r: Record<string, unknown> = { ...canonicalRoute() }; delete r.provenance; return r; })()],
    ['a different profile', canonicalRoute({ profile: 'SCENIC' })],
    ['an extra field', { ...canonicalRoute(), elevation: [10, 20] }],
  ])('rejects an entry that is %s', (_label, entry) => {
    expect(read(entry).ok).toBe(false);
  });

  it('rejects malformed JSON and legacy pre-DEC-048 entries', () => {
    expect(read('{not json').ok).toBe(false);
    const legacy = {
      totalDistanceKm: 150,
      totalDurationMinutes: 150,
      coordinates: [[72.8688, 19.0657], [73.7389, 18.5913]],
      steps: [{ startElevationMeters: 15, endElevationMeters: 650 }],
      tierUsed: 'LIVE_API',
    };
    expect(read(legacy).ok).toBe(false);
  });

  it('rejects an entry whose geometry does not connect the requested points', () => {
    const elsewhere = { origin: { latitude: 28.6, longitude: 77.2 }, destination: QUERY.destination, profile: null };
    expect(read(canonicalRoute(), { query: elsewhere }).ok).toBe(false);
  });
});
