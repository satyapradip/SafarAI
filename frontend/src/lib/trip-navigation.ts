import type { LastPlannedTrip } from './dashboard';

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

/** The summary page of the stored trip; null unless it has a real id. No figures travel in the URL. */
export function tripSummaryHref(trip: LastPlannedTrip | null): string | null {
  const id = realTripId(trip);
  return id ? `/trips/${encodeURIComponent(id)}/summary` : null;
}
