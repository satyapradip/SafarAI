import type { RouteProfile, RouteResult } from '@safarai/types';

/**
 * Provider-neutral routing boundary (ARCHITECTURE §7, §26; RULES §6; DEC-048).
 *
 * A provider adapter turns one provider's API into a validated canonical `RouteResult`, or a
 * classified failure. It never fills in missing data: no straight lines, no zero distances, no
 * placeholder instructions. The domain never sees provider response types.
 */

export interface GeoPoint {
  latitude: number;
  longitude: number;
}

/** What a route is calculated for. Every field here changes route semantics (and the cache key). */
export interface RoutingQuery {
  origin: GeoPoint;
  destination: GeoPoint;
  /** null = the provider's default route; a named profile is never silently ignored. */
  profile: RouteProfile | null;
}

/** Why a provider attempt produced no route. Each kind maps to exactly one canonical outcome. */
export const ProviderFailureKindEnum = {
  /** Required configuration (credentials, base URL) is absent. Not attempted. */
  NOT_CONFIGURED: 'NOT_CONFIGURED',
  TIMEOUT: 'TIMEOUT',
  NETWORK: 'NETWORK',
  /** 401/403: the provider rejected our credentials. Not retried. */
  AUTH: 'AUTH',
  /** 429. Not retried. */
  RATE_LIMITED: 'RATE_LIMITED',
  HTTP_5XX: 'HTTP_5XX',
  /** Any other 4xx, including the provider rejecting the request. Not retried. */
  HTTP_4XX: 'HTTP_4XX',
  /** The provider answered and found no route between the points. */
  NO_ROUTE: 'NO_ROUTE',
  /** Malformed, incomplete or implausible response. Not retried. */
  INVALID_RESPONSE: 'INVALID_RESPONSE',
  /** The overall routing deadline ran out before this provider answered (or was asked). */
  DEADLINE_EXCEEDED: 'DEADLINE_EXCEEDED',
} as const;
export type ProviderFailureKind = (typeof ProviderFailureKindEnum)[keyof typeof ProviderFailureKindEnum];

/** Failures worth one retry (ARCHITECTURE §26: transient only). */
export const TRANSIENT_FAILURES: readonly ProviderFailureKind[] = ['TIMEOUT', 'NETWORK', 'HTTP_5XX'];

export interface ProviderFailure {
  kind: ProviderFailureKind;
  /** Safe to log: never contains credentials or full request URLs. */
  detail: string;
  httpStatus?: number;
}

export type ProviderAttempt =
  | { ok: true; route: RouteResult; tries: number }
  | { ok: false; failure: ProviderFailure; tries: number };

/** Injected effects, so adapters are deterministic under test. */
export interface RoutingRuntime {
  fetch: typeof fetch;
  now: () => Date;
  sleep: (ms: number) => Promise<void>;
  /** Uniform [0, 1); used only for retry jitter. */
  random: () => number;
  /** Run `fn` after `ms`; returns a cancel function. Used for per-attempt timeouts. */
  schedule: (ms: number, fn: () => void) => () => void;
}

export const defaultRoutingRuntime: RoutingRuntime = {
  fetch: (input, init) => globalThis.fetch(input, init),
  now: () => new Date(),
  sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  random: Math.random,
  schedule: (ms, fn) => {
    const timer = setTimeout(fn, ms);
    return () => clearTimeout(timer);
  },
};

/** Settings every adapter applies to the routes it returns. */
export interface RouteNormalizationSettings {
  /** Provenance `expiresAt` = fetch time + this; also the cache TTL. At most 1800 s. */
  ttlSeconds: number;
  /** Max geodesic distance between a geometry endpoint and the requested point. */
  endpointToleranceMeters: number;
}

export interface RoutingProvider {
  /** Stable provider identity; also `RouteResult.provider` and `provenance.sourceName`. */
  readonly id: string;
  /** Endpoint namespace for cache keys (hash of the normalized base URL; never a secret). */
  readonly cacheNamespace: string;
  /** Profiles this provider can honour. Empty = provider default only. */
  readonly supportedProfiles: readonly RouteProfile[];
  isConfigured(): boolean;
  /**
   * Calculate a route, finishing by `deadlineAt` (epoch ms on the runtime clock): attempts and
   * retries are cut short at the deadline and reported as DEADLINE_EXCEEDED.
   */
  calculateRoute(query: RoutingQuery, deadlineAt: number): Promise<ProviderAttempt>;
}
