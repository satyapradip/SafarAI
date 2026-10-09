import { z } from 'zod';
import type { RouteProfile } from '@safarai/types';
import type { LngLat } from './geo.js';
import { classifyHttpStatus, requestWithRetry } from './http.js';
import { olaManeuver } from './maneuver.js';
import { finalizeRoute, textOrNull, type RouteDraft } from './normalize.js';
import { decodePolyline } from './polyline.js';
import { endpointNamespace } from './route-cache.js';
import type {
  ProviderAttempt,
  RouteNormalizationSettings,
  RoutingProvider,
  RoutingQuery,
  RoutingRuntime,
} from './routing-provider.js';

/*
 * Ola Maps Directions. The endpoint, method and response shapes are those the previous adapter
 * (domain/routing/ola-maps-client.ts) used; no other endpoint is assumed. Fields the provider may send
 * in two shapes (`{ value }` or a bare number, polyline string or `{ points }`) are accepted in both.
 * Anything required that is missing or malformed makes the whole response invalid.
 */

const finite = z.number().finite();
const nonNegative = finite.nonnegative();
const quantity = z.union([nonNegative, z.object({ value: nonNegative }).passthrough()]).transform((q) =>
  typeof q === 'number' ? q : q.value,
);
const polylineField = z.union([z.string(), z.object({ points: z.string() }).passthrough()]).transform((p) =>
  typeof p === 'string' ? p : p.points,
);
const latLngObject = z
  .object({ lat: finite, lng: finite.optional(), lon: finite.optional() })
  .passthrough()
  .refine((p) => p.lng !== undefined || p.lon !== undefined, 'location has no longitude');

const olaStepSchema = z
  .object({
    distance: quantity,
    duration: quantity,
    start_location: latLngObject.optional(),
    instructions: z.string().optional(),
    instruction: z.string().optional(),
    html_instructions: z.string().optional(),
    maneuver: z.union([z.string(), z.object({ type: z.string().optional() }).passthrough()]).optional(),
    polyline: polylineField.optional(),
  })
  .passthrough();

const olaRouteSchema = z
  .object({
    overview_polyline: polylineField.optional(),
    geometry: z
      .object({ coordinates: z.array(z.tuple([finite, finite])).optional(), points: z.string().optional() })
      .passthrough()
      .optional(),
    legs: z
      .array(z.object({ distance: quantity, duration: quantity, steps: z.array(olaStepSchema).optional() }).passthrough())
      .min(1),
  })
  .passthrough();

const olaEnvelopeSchema = z.object({ status: z.string().optional(), routes: z.array(z.unknown()) }).passthrough();

export const OLA_MAPS_PROVIDER_ID = 'ola-maps';

export interface OlaMapsProviderOptions {
  apiKey: string;
  baseUrl: string;
  timeoutMs?: number;
  settings: RouteNormalizationSettings;
  runtime: RoutingRuntime;
}

type OlaStep = z.infer<typeof olaStepSchema>;

const stepLocation = (step: OlaStep): LngLat | null => {
  if (step.start_location) {
    const lng = step.start_location.lng ?? step.start_location.lon;
    return lng === undefined ? null : [lng, step.start_location.lat];
  }
  if (step.polyline) {
    const decoded = decodePolyline(step.polyline);
    return decoded && decoded.length > 0 ? decoded[0] : null;
  }
  return null;
};

const stepInstruction = (step: OlaStep): string | null =>
  textOrNull(step.instructions) ?? textOrNull(step.instruction) ?? textOrNull(step.html_instructions?.replace(/<[^>]*>?/gm, ''));

const stepManeuverText = (step: OlaStep): string | null =>
  typeof step.maneuver === 'string' ? textOrNull(step.maneuver) : textOrNull(step.maneuver?.type);

export class OlaMapsRouteProvider implements RoutingProvider {
  readonly id = OLA_MAPS_PROVIDER_ID;
  readonly supportedProfiles: readonly RouteProfile[] = [];
  /** Endpoint only: the API key is never part of a cache key. */
  readonly cacheNamespace: string;

  constructor(private readonly options: OlaMapsProviderOptions) {
    this.cacheNamespace = endpointNamespace(options.baseUrl);
  }

  isConfigured(): boolean {
    return this.options.apiKey.trim() !== '' && this.options.baseUrl.trim() !== '';
  }

  async calculateRoute(query: RoutingQuery, deadlineAt: number): Promise<ProviderAttempt> {
    if (!this.isConfigured()) {
      return { ok: false, failure: { kind: 'NOT_CONFIGURED', detail: 'OLA_MAPS_API_KEY is not set' }, tries: 0 };
    }
    const base = this.options.baseUrl.trim().replace(/\/+$/, '');
    const params = new URLSearchParams({
      origin: `${query.origin.latitude},${query.origin.longitude}`,
      destination: `${query.destination.latitude},${query.destination.longitude}`,
      mode: 'driving',
      alternatives: 'false',
      steps: 'true',
      api_key: this.options.apiKey.trim(),
    });
    const result = await requestWithRetry(
      {
        url: `${base}/directions?${params.toString()}`,
        init: {
          method: 'POST',
          headers: { Accept: 'application/json', 'User-Agent': 'SafarAI-OlaMaps-Provider/1.0', 'X-Request-Id': crypto.randomUUID() },
        },
        timeoutMs: this.options.timeoutMs ?? 5000,
        deadlineAt,
        // The key travels in the query string; failure details name the service only.
        safeTarget: 'Ola Maps directions',
      },
      this.options.runtime,
    );
    if (!result.ok) return result;
    const { exchange, tries } = result;

    const statusFailure = classifyHttpStatus(exchange.status, 'Ola Maps directions');
    if (statusFailure) return { ok: false, failure: statusFailure, tries };

    const envelope = olaEnvelopeSchema.safeParse(exchange.json);
    if (!envelope.success) {
      return { ok: false, failure: { kind: 'INVALID_RESPONSE', detail: 'Ola Maps response has no routes array' }, tries };
    }
    if (envelope.data.routes.length === 0) {
      return { ok: false, failure: { kind: 'NO_ROUTE', detail: `Ola Maps returned no routes (status ${envelope.data.status ?? 'unset'})` }, tries };
    }

    const parsed = olaRouteSchema.safeParse(envelope.data.routes[0]);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      return {
        ok: false,
        failure: { kind: 'INVALID_RESPONSE', detail: `Ola Maps route is malformed at ${issue.path.join('.')}: ${issue.message}` },
        tries,
      };
    }
    const route = parsed.data;

    let coordinates: LngLat[] | null = null;
    if (route.geometry?.coordinates && route.geometry.coordinates.length > 0) {
      coordinates = route.geometry.coordinates;
    } else {
      const encoded = route.overview_polyline ?? route.geometry?.points;
      coordinates = encoded ? decodePolyline(encoded) : null;
    }
    if (!coordinates || coordinates.length < 2) {
      // No straight-line substitute: a route without provider geometry is not a route.
      return { ok: false, failure: { kind: 'INVALID_RESPONSE', detail: 'Ola Maps route has no usable geometry' }, tries };
    }

    const legs: RouteDraft['legs'] = [];
    for (const [legIndex, leg] of route.legs.entries()) {
      const steps: RouteDraft['legs'][number]['steps'] = [];
      for (const [stepIndex, step] of (leg.steps ?? []).entries()) {
        const location = stepLocation(step);
        if (!location) {
          return {
            ok: false,
            failure: { kind: 'INVALID_RESPONSE', detail: `Ola Maps step ${legIndex}.${stepIndex} has no usable location` },
            tries,
          };
        }
        steps.push({
          distanceMeters: step.distance,
          durationSeconds: step.duration,
          location,
          maneuver: olaManeuver(stepManeuverText(step)),
          instruction: stepInstruction(step),
          // No road-name field is known for Ola steps; it is left unknown.
          roadName: null,
        });
      }
      legs.push({ distanceMeters: leg.distance, durationSeconds: leg.duration, steps });
    }

    const draft: RouteDraft = {
      provider: OLA_MAPS_PROVIDER_ID,
      sourceType: 'COMMERCIAL_API',
      providerRouteId: null,
      coordinates,
      // Ola reports totals per leg; the route total is their sum.
      distanceMeters: legs.reduce((sum, leg) => sum + leg.distanceMeters, 0),
      durationSeconds: legs.reduce((sum, leg) => sum + leg.durationSeconds, 0),
      legs,
      rawPayloadHash: exchange.bodyHash,
    };
    const finalized = finalizeRoute(draft, query, this.options.settings, this.options.runtime.now());
    return finalized.ok ? { ok: true, route: finalized.route, tries } : { ok: false, failure: finalized.failure, tries };
  }
}
