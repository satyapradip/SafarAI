/**
 * Dashboard data (R0 containment). No trip, vehicle, battery or trip-history API exists yet, so the
 * dashboard shows no metrics. These empty states replace them; nothing is shown as a zero, which would
 * read as a measured value.
 */
export const DASHBOARD_NO_TRIPS = 'No trips yet.';

export const DASHBOARD_NO_ACCOUNT_DATA =
  'No vehicle, battery health or trip history is recorded for your account yet. Nothing is shown until real data exists.';

/** The last trip planned in this browser, with only the facts that plan stored. */
export interface LastPlannedTrip {
  originName: string;
  destinationName: string;
  originCoords?: [number, number];
  destCoords?: [number, number];
  tripId?: string;
  /** Provider route distance stored with the plan; undefined when not stored. */
  totalDistanceKm?: number;
}

function coordPair(lat: unknown, lng: unknown): [number, number] | undefined {
  const a = Number(lat);
  const b = Number(lng);
  return lat != null && lng != null && Number.isFinite(a) && Number.isFinite(b) ? [a, b] : undefined;
}

/**
 * Reads the stored last-planned trip. A trip without both names is not shown, and missing coordinates
 * or distance stay missing: no default location, name or distance is substituted.
 */
export function parseLastPlannedTrip(stored: string | null): LastPlannedTrip | null {
  if (!stored) return null;
  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(stored);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== 'object') return null;

  const originName = typeof parsed.originName === 'string' ? parsed.originName.trim() : '';
  const destRaw = parsed.destinationName ?? parsed.destName;
  const destinationName = typeof destRaw === 'string' ? destRaw.trim() : '';
  if (!originName || !destinationName) return null;

  const originCoords = Array.isArray(parsed.originCoords)
    ? coordPair(parsed.originCoords[0], parsed.originCoords[1])
    : coordPair(parsed.originLat, parsed.originLng);
  const destCoords = Array.isArray(parsed.destCoords)
    ? coordPair(parsed.destCoords[0], parsed.destCoords[1])
    : coordPair(parsed.destLat, parsed.destLng);

  const distance = Number(parsed.totalDistanceKm ?? parsed.distanceKm);
  const id = parsed.tripId ?? parsed.id;

  return {
    originName,
    destinationName,
    originCoords,
    destCoords,
    tripId: typeof id === 'string' && id.trim() ? id.trim() : undefined,
    totalDistanceKm: Number.isFinite(distance) && distance > 0 ? distance : undefined,
  };
}
