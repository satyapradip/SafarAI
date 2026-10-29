import { isValidLatLng } from './place-coordinates';

/**
 * The trip setup wizard's distance preview (Phase 1). Before a route is planned SafarAI has no route
 * distance or duration: the backend routing engine owns both (CLAUDE.md non-negotiable 2). The wizard
 * shows only a rough distance, the great-circle distance × 1.25, labelled as such, and no drive time:
 * a duration from an assumed average speed would read as a routing result.
 */

/** Multiplier from great-circle distance to a rough road distance. An assumption, not a measurement. */
export const ROUGH_ROAD_FACTOR = 1.25;

/** Below this the endpoints are treated as the same place: no estimate is shown. */
const MIN_ESTIMATE_KM = 1;

export const ROUGH_DISTANCE_LABEL = 'Rough estimate';
/** Derived from `ROUGH_ROAD_FACTOR` so the wording cannot drift from the calculation. */
export const ROUGH_DISTANCE_EXPLANATION = `Straight-line distance × ${ROUGH_ROAD_FACTOR}, not a planned route`;
export const DRIVE_TIME_UNKNOWN = 'Drive time: calculated when the route is planned';

const EARTH_RADIUS_KM = 6371;
const toRadians = (degrees: number) => (degrees * Math.PI) / 180;

/** Great-circle (haversine) distance in km between two valid points. */
export function greatCircleKm(
  a: { latitude: number; longitude: number },
  b: { latitude: number; longitude: number }
): number {
  const dLat = toRadians(b.latitude - a.latitude);
  const dLon = toRadians(b.longitude - a.longitude);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(toRadians(a.latitude)) * Math.cos(toRadians(b.latitude)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

/**
 * The rough road distance in whole km, or null when it cannot be estimated: an endpoint without valid
 * coordinates, or endpoints at the same place. There is no minimum distance (previously a 10 km floor).
 */
export function roughRoadDistanceKm(
  origin: { latitude: unknown; longitude: unknown } | null | undefined,
  destination: { latitude: unknown; longitude: unknown } | null | undefined
): number | null {
  if (!isValidLatLng(origin) || !isValidLatLng(destination)) return null;
  const km = greatCircleKm(origin, destination) * ROUGH_ROAD_FACTOR;
  return km < MIN_ESTIMATE_KM ? null : Math.round(km);
}
