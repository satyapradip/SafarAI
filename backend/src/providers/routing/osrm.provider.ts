import { z } from 'zod';
import type { RouteProfile } from '@safarai/types';
import { classifyHttpStatus, requestWithRetry } from './http.js';
import { osrmManeuver } from './maneuver.js';
import { finalizeRoute, textOrNull, type RouteDraft } from './normalize.js';
import { endpointNamespace } from './route-cache.js';
import type {
  ProviderAttempt,
  RouteNormalizationSettings,
  RoutingProvider,
  RoutingQuery,
  RoutingRuntime,
} from './routing-provider.js';

const finite = z.number().finite();
const nonNegative = finite.nonnegative();
const position = z.tuple([finite, finite]);

/** OSRM `route` service response (documented API, `geometries=geojson&steps=true`). */
const osrmStepSchema = z.object({
  distance: nonNegative,
  duration: nonNegative,
  name: z.string().optional(),
  maneuver: z.object({
    type: z.string(),
    modifier: z.string().optional(),
    location: position,
  }),
});

const osrmRouteSchema = z.object({
  distance: nonNegative,
  duration: nonNegative,
  geometry: z.object({ type: z.literal('LineString'), coordinates: z.array(position) }),
  legs: z
    .array(
      z.object({
        distance: nonNegative,
        duration: nonNegative,
        steps: z.array(osrmStepSchema),
      }),
    )
    .min(1),
});

const osrmEnvelopeSchema = z.object({ code: z.string(), message: z.string().optional(), routes: z.array(z.unknown()).optional() });

/** OSRM codes that mean "answered, but there is no route between these points". */
const NO_ROUTE_CODES = new Set(['NoRoute', 'NoSegment']);

export const OSRM_PROVIDER_ID = 'osrm';

export interface OsrmProviderOptions {
  /** Explicit OSRM base URL. Empty = not configured; there is no implicit public server. */
  baseUrl: string;
  timeoutMs?: number;
  settings: RouteNormalizationSettings;
  runtime: RoutingRuntime;
}

export class OsrmRouteProvider implements RoutingProvider {
  readonly id = OSRM_PROVIDER_ID;
  readonly supportedProfiles: readonly RouteProfile[] = [];
  readonly cacheNamespace: string;

  constructor(private readonly options: OsrmProviderOptions) {
    this.cacheNamespace = endpointNamespace(options.baseUrl);
  }

  isConfigured(): boolean {
    return this.options.baseUrl.trim() !== '';
  }

  async calculateRoute(query: RoutingQuery, deadlineAt: number): Promise<ProviderAttempt> {
    if (!this.isConfigured()) {
      return { ok: false, failure: { kind: 'NOT_CONFIGURED', detail: 'OSRM_API_URL is not set' }, tries: 0 };
    }
    const base = this.options.baseUrl.trim().replace(/\/+$/, '');
    const coords = `${query.origin.longitude},${query.origin.latitude};${query.destination.longitude},${query.destination.latitude}`;
    const result = await requestWithRetry(
      {
        url: `${base}/route/v1/driving/${coords}?overview=full&geometries=geojson&steps=true&alternatives=false`,
        init: { method: 'GET', headers: { Accept: 'application/json', 'User-Agent': 'SafarAI-EV-Planner/1.0' } },
        timeoutMs: this.options.timeoutMs ?? 3500,
        deadlineAt,
        safeTarget: 'OSRM route service',
      },
      this.options.runtime,
    );
    if (!result.ok) return result;
    const { exchange, tries } = result;

    const envelope = osrmEnvelopeSchema.safeParse(exchange.json);
    // OSRM reports "no route" with HTTP 400 and a code; check the code before the status.
    if (envelope.success && NO_ROUTE_CODES.has(envelope.data.code)) {
      return { ok: false, failure: { kind: 'NO_ROUTE', detail: `OSRM returned ${envelope.data.code}` }, tries };
    }
    const statusFailure = classifyHttpStatus(exchange.status, 'OSRM route service');
    if (statusFailure) return { ok: false, failure: statusFailure, tries };
    if (!envelope.success) {
      return { ok: false, failure: { kind: 'INVALID_RESPONSE', detail: 'OSRM response is not a route-service envelope' }, tries };
    }
    if (envelope.data.code !== 'Ok') {
      return { ok: false, failure: { kind: 'INVALID_RESPONSE', detail: `OSRM returned code ${envelope.data.code}` }, tries };
    }
    if (!envelope.data.routes || envelope.data.routes.length === 0) {
      return { ok: false, failure: { kind: 'NO_ROUTE', detail: 'OSRM returned no routes' }, tries };
    }

    const parsed = osrmRouteSchema.safeParse(envelope.data.routes[0]);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      return {
        ok: false,
        failure: { kind: 'INVALID_RESPONSE', detail: `OSRM route is malformed at ${issue.path.join('.')}: ${issue.message}` },
        tries,
      };
    }
    const route = parsed.data;
    const draft: RouteDraft = {
      provider: OSRM_PROVIDER_ID,
      sourceType: 'OPEN_DATA_API',
      providerRouteId: null,
      coordinates: route.geometry.coordinates,
      distanceMeters: route.distance,
      durationSeconds: route.duration,
      legs: route.legs.map((leg) => ({
        distanceMeters: leg.distance,
        durationSeconds: leg.duration,
        steps: leg.steps.map((step) => ({
          distanceMeters: step.distance,
          durationSeconds: step.duration,
          location: step.maneuver.location,
          maneuver: osrmManeuver(step.maneuver.type, step.maneuver.modifier),
          // OSRM returns no instruction text; it is not composed here.
          instruction: null,
          roadName: textOrNull(step.name),
        })),
      })),
      rawPayloadHash: exchange.bodyHash,
    };
    const finalized = finalizeRoute(draft, query, this.options.settings, this.options.runtime.now());
    return finalized.ok ? { ok: true, route: finalized.route, tries } : { ok: false, failure: finalized.failure, tries };
  }
}
