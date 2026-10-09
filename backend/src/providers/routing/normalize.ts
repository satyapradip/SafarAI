import { routeResultSchema, type DataSourceType, type RouteResult } from '@safarai/types';
import { boundsOf, geodesicDistanceMeters, type LngLat } from './geo.js';
import type { CanonicalManeuver } from './maneuver.js';
import type { ProviderFailure, RouteNormalizationSettings, RoutingQuery } from './routing-provider.js';

/** A provider route after raw-schema validation, before canonical normalization. Values are provider values. */
export interface RouteDraft {
  provider: string;
  sourceType: DataSourceType;
  providerRouteId: string | null;
  coordinates: LngLat[];
  distanceMeters: number;
  durationSeconds: number;
  legs: Array<{
    distanceMeters: number;
    durationSeconds: number;
    steps: Array<{
      distanceMeters: number;
      durationSeconds: number;
      location: LngLat;
      maneuver: CanonicalManeuver;
      instruction: string | null;
      roadName: string | null;
    }>;
  }>;
  rawPayloadHash: string;
}

/** Below this, rounding of provider coordinates and distances cannot explain the difference. */
const DISTANCE_SLACK_METERS = 1;

const invalid = (detail: string): { ok: false; failure: ProviderFailure } => ({
  ok: false,
  failure: { kind: 'INVALID_RESPONSE', detail },
});

/** A non-empty provider string, or null. Never a placeholder. */
export const textOrNull = (value: string | null | undefined): string | null => {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
};

/**
 * Check that a returned route connects the requested points: both geometry endpoints must lie within
 * the tolerance of the requested origin/destination (road snapping moves them a little, a different
 * place moves them a lot). Implausible endpoints are rejected, never repaired.
 */
export function checkEndpoints(
  coordinates: readonly LngLat[],
  query: RoutingQuery,
  toleranceMeters: number,
): string | null {
  const first = coordinates[0];
  const last = coordinates[coordinates.length - 1];
  const fromOrigin = geodesicDistanceMeters(first, [query.origin.longitude, query.origin.latitude]);
  const toDestination = geodesicDistanceMeters(last, [query.destination.longitude, query.destination.latitude]);
  if (fromOrigin > toleranceMeters) {
    return `route starts ${Math.round(fromOrigin)} m from the requested origin (tolerance ${toleranceMeters} m)`;
  }
  if (toDestination > toleranceMeters) {
    return `route ends ${Math.round(toDestination)} m from the requested destination (tolerance ${toleranceMeters} m)`;
  }
  return null;
}

/**
 * Turn a validated provider draft into a canonical `RouteResult`: plausibility checks, bounds from
 * the geometry, integer metres/seconds, provenance, and a final check against the Step 1 contract.
 */
export function finalizeRoute(
  draft: RouteDraft,
  query: RoutingQuery,
  settings: RouteNormalizationSettings,
  fetchedAt: Date,
): { ok: true; route: RouteResult } | { ok: false; failure: ProviderFailure } {
  const { coordinates } = draft;
  if (coordinates.length < 2) return invalid('route geometry has fewer than two points');

  const endpointProblem = checkEndpoints(coordinates, query, settings.endpointToleranceMeters);
  if (endpointProblem) return invalid(endpointProblem);

  // A route cannot be shorter than the straight line between its own endpoints.
  const straightLine = geodesicDistanceMeters(coordinates[0], coordinates[coordinates.length - 1]);
  if (draft.distanceMeters + DISTANCE_SLACK_METERS < straightLine * 0.995) {
    return invalid(`route distance ${draft.distanceMeters} m is shorter than the ${Math.round(straightLine)} m between its endpoints`);
  }
  if (draft.distanceMeters > DISTANCE_SLACK_METERS && draft.durationSeconds <= 0) {
    return invalid('route has a distance but no duration');
  }
  if (draft.legs.length === 0) return invalid('route has no legs');

  const candidate = {
    provider: draft.provider,
    providerRouteId: draft.providerRouteId,
    servedFrom: 'LIVE' as const,
    profile: query.profile,
    geometry: { type: 'LineString' as const, coordinates },
    bounds: boundsOf(coordinates),
    distanceMeters: Math.round(draft.distanceMeters),
    durationSeconds: Math.round(draft.durationSeconds),
    legs: draft.legs.map((leg) => ({
      distanceMeters: Math.round(leg.distanceMeters),
      durationSeconds: Math.round(leg.durationSeconds),
      steps: leg.steps.map((step) => ({
        distanceMeters: step.distanceMeters,
        durationSeconds: step.durationSeconds,
        location: step.location,
        maneuver: step.maneuver,
        instruction: step.instruction,
        roadName: step.roadName,
      })),
    })),
    provenance: {
      sourceType: draft.sourceType,
      sourceName: draft.provider,
      sourceRecordId: draft.providerRouteId,
      fetchedAt: fetchedAt.toISOString(),
      observedAt: null,
      expiresAt: new Date(fetchedAt.getTime() + settings.ttlSeconds * 1000).toISOString(),
      confidence: null,
      rawPayloadHash: draft.rawPayloadHash,
    },
  };

  const parsed = routeResultSchema.safeParse(candidate);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return invalid(`route failed the canonical contract at ${first.path.join('.') || '(root)'}: ${first.message}`);
  }
  return { ok: true, route: parsed.data };
}
