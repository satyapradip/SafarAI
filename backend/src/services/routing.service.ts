import type { RouteResult } from '@safarai/types';
import { config } from '../config/index.js';
import { AppError, logger } from '../middleware/error.middleware.js';
import { OlaMapsRouteProvider } from '../providers/routing/ola-maps.provider.js';
import {
  MAX_ROUTE_CACHE_TTL_SECONDS,
  readCachedRoute,
  routeCacheKey,
  type RouteCacheStore,
} from '../providers/routing/route-cache.js';
import {
  defaultRoutingRuntime,
  type ProviderFailureKind,
  type RoutingProvider,
  type RoutingQuery,
  type RoutingRuntime,
} from '../providers/routing/routing-provider.js';

/** Route section outcome (the persisted TripPlan `route` section shapes, ARCHITECTURE §7 / RULES §6.3). */
export type RouteSectionOutcome =
  | { status: 'READY'; data: RouteResult; completedAt: string }
  | {
      status: 'FAILED';
      error: { code: 'ROUTE_PROVIDER_UNAVAILABLE' | 'NO_ROUTE_FOUND' | 'INVALID_PROVIDER_RESPONSE'; message: string; retryable: boolean };
    }
  | { status: 'UNAVAILABLE'; reason: { code: 'PROVIDER_NOT_CONFIGURED'; message: string; dependsOn: null } };

/** One provider call, for diagnosis. Never contains credentials or request URLs. */
export interface RoutingAttemptRecord {
  provider: string;
  result: 'ROUTE' | ProviderFailureKind;
  tries: number;
  httpStatus: number | null;
  detail: string | null;
}

export interface RoutingOutcome {
  route: RouteSectionOutcome;
  /** How the result was obtained: a cache hit, live provider calls, or nothing attempted. */
  source: 'CACHE' | 'PROVIDERS' | 'NONE';
  attempts: RoutingAttemptRecord[];
}

/** HTTP status for each non-READY route outcome code (DEC-048). */
export const ROUTE_OUTCOME_HTTP_STATUS = {
  ROUTE_PROVIDER_UNAVAILABLE: 503,
  NO_ROUTE_FOUND: 422,
  INVALID_PROVIDER_RESPONSE: 502,
  PROVIDER_NOT_CONFIGURED: 503,
} as const;

export interface RoutingServiceOptions {
  /** In preference order: primary first. */
  providers: RoutingProvider[];
  cache: RouteCacheStore;
  ttlSeconds: number;
  endpointToleranceMeters: number;
  /** Overall budget for one calculation: cache reads, every provider attempt and every retry. */
  deadlineMs: number;
  now?: () => Date;
}

const OUTCOME_MESSAGES = {
  NO_ROUTE_FOUND: 'No route exists between the requested points',
  INVALID_PROVIDER_RESPONSE: 'The routing provider returned an invalid route',
  ROUTE_PROVIDER_UNAVAILABLE: 'No routing provider returned a route',
  PROVIDER_NOT_CONFIGURED: 'No routing provider is configured',
} as const;

/**
 * Route orchestration (ARCHITECTURE §7 order): fresh cache → primary provider → fallback provider →
 * explicit failure. Persisted routes and stale serving are deferred (DEC-048). A route is only ever a
 * validated provider result; nothing is estimated, synthesized or repaired here.
 */
export class RoutingService {
  private readonly now: () => Date;

  constructor(private readonly options: RoutingServiceOptions) {
    if (options.ttlSeconds < 1 || options.ttlSeconds > MAX_ROUTE_CACHE_TTL_SECONDS) {
      throw new Error(`route cache TTL must be 1..${MAX_ROUTE_CACHE_TTL_SECONDS} s`);
    }
    if (!(options.deadlineMs > 0)) throw new Error('routing deadline must be positive');
    this.now = options.now ?? (() => new Date());
  }

  async calculate(query: RoutingQuery): Promise<RoutingOutcome> {
    const deadlineAt = this.now().getTime() + this.options.deadlineMs;
    const configured = this.options.providers.filter((p) => p.isConfigured());
    if (configured.length === 0) {
      return {
        route: {
          status: 'UNAVAILABLE',
          reason: { code: 'PROVIDER_NOT_CONFIGURED', message: OUTCOME_MESSAGES.PROVIDER_NOT_CONFIGURED, dependsOn: null },
        },
        source: 'NONE',
        attempts: [],
      };
    }

    // A requested profile is honoured or refused; it is never silently dropped.
    if (query.profile !== null) {
      const capable = configured.filter((p) => p.supportedProfiles.includes(query.profile as NonNullable<RoutingQuery['profile']>));
      if (capable.length === 0) {
        throw new AppError(
          'ROUTE_PROFILE_UNSUPPORTED',
          422,
          `Route profile ${query.profile} is not supported by the configured routing providers`,
        );
      }
      return this.calculateWith(capable, query, deadlineAt);
    }
    return this.calculateWith(configured, query, deadlineAt);
  }

  private async calculateWith(providers: RoutingProvider[], query: RoutingQuery, deadlineAt: number): Promise<RoutingOutcome> {
    for (const provider of providers) {
      const cached = await this.readCache(provider, query);
      if (cached) {
        return { route: this.ready(cached), source: 'CACHE', attempts: [] };
      }
    }

    const attempts: RoutingAttemptRecord[] = [];
    for (const provider of providers) {
      if (this.now().getTime() >= deadlineAt) {
        // Out of time: the remaining providers are not called, and the outcome stays retryable.
        attempts.push({
          provider: provider.id,
          result: 'DEADLINE_EXCEEDED',
          tries: 0,
          httpStatus: null,
          detail: 'not attempted: the routing deadline had passed',
        });
        continue;
      }
      const attempt = await provider.calculateRoute(query, deadlineAt);
      if (attempt.ok) {
        attempts.push({ provider: provider.id, result: 'ROUTE', tries: attempt.tries, httpStatus: null, detail: null });
        await this.writeCache(provider, query, attempt.route);
        return { route: this.ready(attempt.route), source: 'PROVIDERS', attempts };
      }
      const { failure } = attempt;
      attempts.push({
        provider: provider.id,
        result: failure.kind,
        tries: attempt.tries,
        httpStatus: failure.httpStatus ?? null,
        detail: failure.detail,
      });
      logger.warn(
        { provider: provider.id, kind: failure.kind, httpStatus: failure.httpStatus, tries: attempt.tries, detail: failure.detail },
        'Routing provider produced no route',
      );
    }
    return { route: this.failed(attempts), source: 'PROVIDERS', attempts };
  }

  private ready(route: RouteResult): RouteSectionOutcome {
    return { status: 'READY', data: route, completedAt: this.now().toISOString() };
  }

  /**
   * Every attempted provider said "no route" → NO_ROUTE_FOUND. Every one returned an invalid route →
   * INVALID_PROVIDER_RESPONSE. Any other mix (timeouts, the overall deadline, auth, rate limits,
   * 5xx…) → ROUTE_PROVIDER_UNAVAILABLE, which is the only retryable outcome.
   */
  private failed(attempts: RoutingAttemptRecord[]): RouteSectionOutcome {
    const results = attempts.map((a) => a.result);
    const code =
      results.length > 0 && results.every((r) => r === 'NO_ROUTE')
        ? 'NO_ROUTE_FOUND'
        : results.length > 0 && results.every((r) => r === 'INVALID_RESPONSE')
          ? 'INVALID_PROVIDER_RESPONSE'
          : 'ROUTE_PROVIDER_UNAVAILABLE';
    return {
      status: 'FAILED',
      error: { code, message: OUTCOME_MESSAGES[code], retryable: code === 'ROUTE_PROVIDER_UNAVAILABLE' },
    };
  }

  private async readCache(provider: RoutingProvider, query: RoutingQuery): Promise<RouteResult | null> {
    const key = routeCacheKey(provider.id, provider.cacheNamespace, query);
    let raw: string | null;
    try {
      raw = await this.options.cache.get(key);
    } catch (err) {
      logger.warn({ provider: provider.id, err: err instanceof Error ? err.message : String(err) }, 'Route cache read failed; treating as a miss');
      return null;
    }
    if (raw === null) return null;
    const check = readCachedRoute(raw, {
      providerId: provider.id,
      query,
      now: this.now(),
      endpointToleranceMeters: this.options.endpointToleranceMeters,
    });
    if (!check.ok) {
      logger.warn({ provider: provider.id, reason: check.reason }, 'Rejected a cached route; treating as a miss');
      return null;
    }
    return check.route;
  }

  private async writeCache(provider: RoutingProvider, query: RoutingQuery, route: RouteResult): Promise<void> {
    // Only validated live results reach this point; the cached value is exactly the canonical route.
    if (route.servedFrom !== 'LIVE') return;
    try {
      await this.options.cache.set(routeCacheKey(provider.id, provider.cacheNamespace, query), JSON.stringify(route), this.options.ttlSeconds);
    } catch (err) {
      logger.warn({ provider: provider.id, err: err instanceof Error ? err.message : String(err) }, 'Route cache write failed; returning the route uncached');
    }
  }
}

/** The canonical HTTP error for a route outcome that is not READY. */
export function routeOutcomeError(
  section: Exclude<RouteSectionOutcome, { status: 'READY' }>,
  attempts: RoutingAttemptRecord[],
): AppError {
  const { code, message } = section.status === 'FAILED' ? section.error : section.reason;
  return new AppError(code, ROUTE_OUTCOME_HTTP_STATUS[code], message, { route: section, attempts });
}

// The Redis client is loaded on first use, so importing this module (e.g. in unit tests with an
// injected store) opens no connection.
const loadRedis = async () => (await import('../db/redis.js')).redis;
const redisRouteCacheStore: RouteCacheStore = {
  get: async (key) => (await loadRedis()).get(key),
  set: async (key, value, ttlSeconds) => {
    await (await loadRedis()).set(key, value, 'EX', ttlSeconds);
  },
};

export interface CreateRoutingServiceOptions {
  apiKey?: string;
  baseUrl?: string;
}

export function createRoutingService(
  runtime: RoutingRuntime = defaultRoutingRuntime,
  overrides?: CreateRoutingServiceOptions,
): RoutingService {
  const settings = {
    ttlSeconds: config.ROUTE_CACHE_TTL_SECONDS,
    endpointToleranceMeters: config.ROUTE_ENDPOINT_TOLERANCE_METERS,
  };
  const apiKey = overrides?.apiKey ?? config.OLA_MAPS_API_KEY;
  const baseUrl = overrides?.baseUrl ?? config.OLA_MAPS_BASE_URL;
  if (config.OSRM_API_URL && config.OSRM_API_URL.trim() !== '') {
    logger.warn('OSRM_API_URL is configured, but SafarAI operates under an Ola Maps-only routing policy. OSRM fallback is disabled.');
  }
  return new RoutingService({
    providers: [
      new OlaMapsRouteProvider({ apiKey, baseUrl, settings, runtime }),
    ],
    cache: redisRouteCacheStore,
    ...settings,
    deadlineMs: config.ROUTE_DEADLINE_MS,
    now: runtime.now,
  });
}

export const routingService = createRoutingService();
