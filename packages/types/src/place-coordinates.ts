/**
 * Coordinate validation for place results (Phase 1). A provider result without usable coordinates is
 * omitted, never placed at 0,0 or at a default point such as the centre of India: an invented position
 * would enter trip planning as a real origin or destination (CLAUDE.md non-negotiable 1).
 */

export interface LatLng {
  latitude: number;
  longitude: number;
}

/**
 * One coordinate as providers return it: a finite number, or a numeric string. Missing, blank and
 * non-numeric values are null, never 0.
 */
export function parseCoordinateValue(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

/**
 * Whether a point is usable as a place: both values finite and in range. Exactly 0,0 is rejected: it is
 * the classic "missing coordinate" sentinel, not a place a traveler in India plans a trip to.
 */
export function isValidLatLng(
  point: { latitude: unknown; longitude: unknown } | null | undefined
): point is LatLng {
  if (!point) return false;
  const { latitude, longitude } = point;
  if (typeof latitude !== 'number' || typeof longitude !== 'number') return false;
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return false;
  if (latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) return false;
  return !(latitude === 0 && longitude === 0);
}

/** Parses a provider latitude/longitude pair; null unless both are present, numeric and valid. */
export function toValidLatLng(latitude: unknown, longitude: unknown): LatLng | null {
  const point = {
    latitude: parseCoordinateValue(latitude),
    longitude: parseCoordinateValue(longitude),
  };
  return isValidLatLng(point) ? point : null;
}

/** A non-blank provider text value, trimmed; undefined when absent. Never a default such as "India". */
export function providerText(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : undefined;
}
