/**
 * Trip itinerary request inputs (R1-F). A route is planned only between endpoints the traveler actually
 * chose: an intent session, explicit URL coordinates, or the last trip stored on this device. There is no
 * default corridor (the page previously planned Mumbai BKC → Pune Hinjewadi when nothing was chosen), and
 * an expired or inaccessible intent session is reported, never replaced by other values.
 */

export interface TripEndpoint {
  name: string;
  latitude: number;
  longitude: number;
}

export type TripPlanUnavailableReason = 'SESSION_UNAVAILABLE' | 'SIGN_IN_REQUIRED' | 'NO_TRIP_SELECTED' | 'EV_INPUT_REQUIRED';

export const TRIP_SESSION_UNAVAILABLE =
  'This trip plan session is no longer available. Sessions expire after 24 hours, and one saved while signed in opens only from that account. Nothing has been planned. Start a new trip plan.';

export const TRIP_SESSION_SIGN_IN_REQUIRED =
  'Sign in to open this trip plan session. Nothing has been planned.';

export const NO_TRIP_SELECTED = 'No trip was selected, so nothing has been planned. Start a new trip plan.';

/**
 * R1-G5 (D5): an EV itinerary needs the traveler's own battery capacity and starting battery level. Without
 * them nothing is planned; no default vehicle (previously 40.5 kWh at 85 %) is substituted.
 */
export const EV_ITINERARY_FACTS_REQUIRED =
  'This EV trip has no battery capacity or starting battery level, so its energy and charging stops cannot be planned. Nothing has been planned. Start a new trip plan and choose your vehicle and current battery level.';

/** The EV facts of an itinerary request, only when both were given; otherwise EV_INPUT_REQUIRED. */
export function requireEvItineraryFacts(evParams: { batteryCapacityKwh?: number; startingSocPercent?: number } | null | undefined): {
  batteryCapacityKwh: number;
  startingSocPercent: number;
} {
  if (evParams?.batteryCapacityKwh === undefined || evParams?.startingSocPercent === undefined) {
    throw new TripPlanUnavailableError('EV_INPUT_REQUIRED', EV_ITINERARY_FACTS_REQUIRED);
  }
  return { batteryCapacityKwh: evParams.batteryCapacityKwh, startingSocPercent: evParams.startingSocPercent };
}

/** A trip that cannot be planned for a reason the traveler can act on. */
export class TripPlanUnavailableError extends Error {
  constructor(
    public readonly reason: TripPlanUnavailableReason,
    message: string
  ) {
    super(message);
    this.name = 'TripPlanUnavailableError';
  }
}

const statusOf = (err: unknown): unknown =>
  typeof err === 'object' && err !== null && 'statusCode' in err ? (err as { statusCode: unknown }).statusCode : undefined;

/**
 * A failed `GET /trips/intent/:id`. A missing, expired or other account's session (404) and a refused
 * session (401) become TripPlanUnavailableError; any other failure (network, server) is returned unchanged
 * so its own message is shown.
 */
export function intentLoadFailure(err: unknown): unknown {
  const status = statusOf(err);
  if (status === 404) return new TripPlanUnavailableError('SESSION_UNAVAILABLE', TRIP_SESSION_UNAVAILABLE);
  if (status === 401) return new TripPlanUnavailableError('SIGN_IN_REQUIRED', TRIP_SESSION_SIGN_IN_REQUIRED);
  return err;
}

/** A coordinate pair from URL query strings, only when both parse and are in range. */
function urlPoint(name: string | null, lat: string | null, lng: string | null, fallbackName: string): TripEndpoint | null {
  if (!lat || !lng) return null;
  const latitude = Number(lat);
  const longitude = Number(lng);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  if (latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) return null;
  return { name: name ? decodeURIComponent(name) : fallbackName, latitude, longitude };
}

/**
 * The trip's endpoints from the URL, or from the last trip stored on this device; null when neither
 * supplies both. Never a default corridor.
 */
export function resolveTripEndpoints(
  url: { originName: string | null; originLat: string | null; originLng: string | null; destName: string | null; destLat: string | null; destLng: string | null },
  stored: { origin: TripEndpoint; destination: TripEndpoint } | null
): { origin: TripEndpoint; destination: TripEndpoint } | null {
  const origin = urlPoint(url.originName, url.originLat, url.originLng, 'Origin') ?? stored?.origin ?? null;
  const destination = urlPoint(url.destName, url.destLat, url.destLng, 'Destination') ?? stored?.destination ?? null;
  return origin && destination ? { origin, destination } : null;
}

/** The last trip this device stored (`safarai_last_active_trip`), only if well-formed. */
export function parseStoredTrip(raw: string | null): { origin: TripEndpoint; destination: TripEndpoint } | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return null;
    const p = parsed as { originCoords?: unknown; destCoords?: unknown; originName?: unknown; destinationName?: unknown };
    const pair = (v: unknown): [number, number] | null =>
      Array.isArray(v) && v.length === 2 && v.every((n) => typeof n === 'number' && Number.isFinite(n)) ? [v[0], v[1]] : null;
    const o = pair(p.originCoords);
    const d = pair(p.destCoords);
    if (!o || !d) return null;
    return {
      origin: { name: typeof p.originName === 'string' && p.originName ? p.originName : 'Origin', latitude: o[0], longitude: o[1] },
      destination: {
        name: typeof p.destinationName === 'string' && p.destinationName ? p.destinationName : 'Destination',
        latitude: d[0],
        longitude: d[1],
      },
    };
  } catch {
    return null;
  }
}
