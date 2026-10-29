/**
 * Live Trip truth states (R0 containment). No vehicle telemetry source is integrated, so battery level,
 * range, power draw and regeneration are never displayed or estimated on the Live Trip screen.
 */
export const LIVE_TELEMETRY_NOT_CONNECTED = 'Live vehicle telemetry is not connected.';

/**
 * Formats the routing provider's planned total duration. It is not a live ETA: the device position is
 * not matched to the route, so remaining time is unknown. Missing or invalid input → '—'.
 */
export function formatPlannedDuration(totalMinutes: number | null | undefined): string {
  if (typeof totalMinutes !== 'number' || !Number.isFinite(totalMinutes) || totalMinutes <= 0) return '—';
  const minutes = Math.round(totalMinutes);
  if (minutes >= 60) {
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    return `${h}h ${m}m`;
  }
  return `${minutes} mins`;
}

/**
 * Converts a device-reported speed (m/s, from the Geolocation API) to km/h. Returns null when the device
 * reports no speed: speed is never derived from position deltas, modelled or assumed.
 */
export function speedFromDevice(metersPerSecond: number | null | undefined): number | null {
  if (typeof metersPerSecond !== 'number' || !Number.isFinite(metersPerSecond) || metersPerSecond < 0) return null;
  return Math.round(metersPerSecond * 3.6);
}
