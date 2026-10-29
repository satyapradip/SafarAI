import { createHash } from 'node:crypto';
import { routeResultSchema, type RouteResult } from '@safarai/types';
import { checkEndpoints } from './normalize.js';
import type { RoutingQuery } from './routing-provider.js';

/** Minimal key-value store the route cache needs (Redis in production, in-memory under test). */
export interface RouteCacheStore {
  get(key: string): Promise<string | null>;
  set(key: string, value: string, ttlSeconds: number): Promise<void>;
}

/** Route cache TTL ceiling (ARCHITECTURE §24: 5–30 min). */
export const MAX_ROUTE_CACHE_TTL_SECONDS = 1800;

/**
 * Key version. Bump it whenever the cached shape or the key's meaning changes; older entries are then
 * simply never read. Legacy `cache:route:*` entries (pre-DEC-048) are never read either.
 */
export const ROUTE_CACHE_KEY_PREFIX = 'route:v1';

/** Coordinate precision of the key: 5 decimals ≈ 1.1 m, so distinct places never share a route. */
const KEY_DECIMALS = 5;

const fixed = (value: number) => {
  const rounded = Number(value.toFixed(KEY_DECIMALS));
  return (Object.is(rounded, -0) ? 0 : rounded).toFixed(KEY_DECIMALS);
};

/**
 * Stable namespace for a provider endpoint: a hash of the normalized base URL (scheme and host
 * lower-cased; credentials, query, fragment and trailing slashes removed). Two servers never share
 * cached routes, and no URL or secret appears in a key.
 */
export function endpointNamespace(baseUrl: string): string {
  let normalized = baseUrl.trim();
  try {
    const url = new URL(normalized);
    normalized = `${url.protocol.toLowerCase()}//${url.host.toLowerCase()}${url.pathname.replace(/\/+$/, '')}`;
  } catch {
    normalized = normalized.replace(/[?#].*$/, '').replace(/\/+$/, '');
  }
  return createHash('sha256').update(normalized).digest('hex').slice(0, 16);
}

/**
 * Canonical cache key: provider, provider endpoint namespace, travel mode and every request field that
 * changes the route (origin, destination, profile). Waypoint names do not change the route and are
 * not part of it.
 */
export function routeCacheKey(providerId: string, namespace: string, query: RoutingQuery): string {
  const canonical = JSON.stringify({
    mode: 'driving',
    origin: [fixed(query.origin.latitude), fixed(query.origin.longitude)],
    destination: [fixed(query.destination.latitude), fixed(query.destination.longitude)],
    profile: query.profile,
  });
  return `${ROUTE_CACHE_KEY_PREFIX}:${providerId}:${namespace}:${createHash('sha256').update(canonical).digest('hex')}`;
}

export type CachedRouteCheck = { ok: true; route: RouteResult } | { ok: false; reason: string };

/**
 * Validate a cached entry before serving it. Only a canonical route this provider produced live,
 * with intact provenance and unexpired, is accepted; it is returned as served from CACHE with its
 * original provenance (the fetch time is not reset).
 */
export function readCachedRoute(
  raw: string,
  expected: { providerId: string; query: RoutingQuery; now: Date; endpointToleranceMeters: number },
): CachedRouteCheck {
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return { ok: false, reason: 'entry is not JSON' };
  }
  const parsed = routeResultSchema.safeParse(value);
  if (!parsed.success) return { ok: false, reason: 'entry is not a canonical route' };
  const route = parsed.data;

  if (route.servedFrom !== 'LIVE') return { ok: false, reason: `entry was stored as ${route.servedFrom}, not a live result` };
  if (route.provider !== expected.providerId || route.provenance.sourceName !== expected.providerId) {
    return { ok: false, reason: 'entry provenance does not name this provider' };
  }
  const fetchedAt = Date.parse(route.provenance.fetchedAt);
  const expiresAt = route.provenance.expiresAt ? Date.parse(route.provenance.expiresAt) : NaN;
  if (!Number.isFinite(expiresAt)) return { ok: false, reason: 'entry has no expiry' };
  if (fetchedAt > expected.now.getTime()) return { ok: false, reason: 'entry was fetched in the future' };
  if (expiresAt - fetchedAt > MAX_ROUTE_CACHE_TTL_SECONDS * 1000) return { ok: false, reason: 'entry lifetime exceeds the cache policy' };
  if (expected.now.getTime() >= expiresAt) return { ok: false, reason: 'entry has expired' };
  if (route.profile !== expected.query.profile) return { ok: false, reason: 'entry profile does not match the request' };

  const endpointProblem = checkEndpoints(route.geometry.coordinates, expected.query, expected.endpointToleranceMeters);
  if (endpointProblem) return { ok: false, reason: `entry is implausible for this request: ${endpointProblem}` };

  return { ok: true, route: { ...route, servedFrom: 'CACHE' } };
}

/** In-process store for tests (and nothing else). */
export class InMemoryRouteCacheStore implements RouteCacheStore {
  readonly entries = new Map<string, { value: string; ttlSeconds: number }>();

  async get(key: string): Promise<string | null> {
    return this.entries.get(key)?.value ?? null;
  }

  async set(key: string, value: string, ttlSeconds: number): Promise<void> {
    this.entries.set(key, { value, ttlSeconds });
  }
}
