import type { LastPlannedTrip, StoredSessionStatus } from './dashboard';
import { isValidLatLng } from './place-coordinates';

/**
 * Navigation to the last planned trip (R1-G1). A link exists only for a real stored trip: no `'demo'`
 * trip id, no default distance (previously `|| 164`), no invented coordinates. Without a real trip the
 * link is absent, never a demo destination.
 */

/** Route-segment placeholders used by older links; none names a real trip. */
const PLACEHOLDER_TRIP_IDS = new Set(['demo', 'demo-trip', 'itinerary', 'live', 'active', 'custom-intent', 'plan-corridor']);

export function realTripId(trip: LastPlannedTrip | null): string | null {
  const id = trip?.tripId;
  return id && !PLACEHOLDER_TRIP_IDS.has(id) ? id : null;
}

/** The live view of the stored trip; null unless it has a real id and both stored endpoints. */
export function liveTripHref(trip: LastPlannedTrip | null): string | null {
  const id = realTripId(trip);
  if (!trip || !id || !trip.originCoords || !trip.destCoords) return null;
  const q = new URLSearchParams({
    originLat: String(trip.originCoords[0]),
    originLng: String(trip.originCoords[1]),
    destLat: String(trip.destCoords[0]),
    destLng: String(trip.destCoords[1]),
    originName: trip.originName,
    destName: trip.destinationName,
  });
  return `/trips/${encodeURIComponent(id)}/live?${q.toString()}`;
}

/** A route planner endpoint: a named point the traveler chose. */
export interface PlannerEndpoint {
  latitude: number;
  longitude: number;
  name: string;
}

/**
 * The trip-intent session id from the route planner's URL (`?intentSession=`, set by the trip setup
 * wizard); null when it is missing, blank or a placeholder. Without one the planner links nowhere: no
 * `plan-corridor` or `active` id stands in for a trip (Phase 1).
 */
export function realIntentSessionId(id: string | null | undefined): string | null {
  const trimmed = id?.trim();
  return trimmed && !PLACEHOLDER_TRIP_IDS.has(trimmed) ? trimmed : null;
}

function endpointParams(origin: PlannerEndpoint, destination: PlannerEndpoint): URLSearchParams {
  return new URLSearchParams({
    originLat: String(origin.latitude),
    originLng: String(origin.longitude),
    destLat: String(destination.latitude),
    destLng: String(destination.longitude),
    originName: origin.name,
    destName: destination.name,
  });
}

/** The itinerary of the planner's trip session; null without a real session id and valid endpoints. */
export function plannerItineraryHref(
  intentSessionId: string | null | undefined,
  origin: PlannerEndpoint,
  destination: PlannerEndpoint
): string | null {
  const id = realIntentSessionId(intentSessionId);
  if (!id || !isValidLatLng(origin) || !isValidLatLng(destination)) return null;
  const q = new URLSearchParams({ intentSession: id });
  endpointParams(origin, destination).forEach((value, key) => q.set(key, value));
  return `/trips/${encodeURIComponent(id)}?${q.toString()}`;
}

/** The live view of the planner's trip session; null without a real session id and valid endpoints. */
export function plannerLiveHref(
  intentSessionId: string | null | undefined,
  origin: PlannerEndpoint,
  destination: PlannerEndpoint,
  plan: { totalDistanceKm: number; totalDurationMinutes: number }
): string | null {
  const id = realIntentSessionId(intentSessionId);
  if (!id || !isValidLatLng(origin) || !isValidLatLng(destination)) return null;
  const q = endpointParams(origin, destination);
  q.set('totalDistanceKm', String(plan.totalDistanceKm));
  q.set('totalDurationMinutes', String(plan.totalDurationMinutes));
  return `/trips/${encodeURIComponent(id)}/live?${q.toString()}`;
}

/** Shown in place of a planner link when no trip session exists. */
export const PLANNER_SESSION_REQUIRED =
  'Not available for this plan: an itinerary and live navigation need a trip started in the trip setup wizard.';

/**
 * The live view, only for a stored trip whose plan session the backend confirmed still exists (DEC-064). An
 * expired (404), unchecked or uncheckable session gets no live link: the live view would have no plan.
 */
export function eligibleLiveTripHref(trip: LastPlannedTrip | null, session: StoredSessionStatus): string | null {
  return session === 'AVAILABLE' ? liveTripHref(trip) : null;
}

/** The summary page of the stored trip; null unless it has a real id. No figures travel in the URL. */
export function tripSummaryHref(trip: LastPlannedTrip | null): string | null {
  const id = realTripId(trip);
  return id ? `/trips/${encodeURIComponent(id)}/summary` : null;
}
