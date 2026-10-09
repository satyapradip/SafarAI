import type { LngLat } from './geo.js';

/**
 * Decode an encoded polyline (Google/Ola format, precision 5) into [longitude, latitude] pairs.
 * Returns null for a truncated or malformed string instead of guessing the missing points.
 */
export function decodePolyline(encoded: string): LngLat[] | null {
  const coordinates: LngLat[] = [];
  let index = 0;
  let lat = 0;
  let lng = 0;

  const readValue = (): number | null => {
    let result = 0;
    let shift = 0;
    let byte: number;
    do {
      if (index >= encoded.length) return null;
      byte = encoded.charCodeAt(index++) - 63;
      if (byte < 0 || byte > 63) return null;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20);
    return (result & 1) !== 0 ? ~(result >> 1) : result >> 1;
  };

  while (index < encoded.length) {
    const dLat = readValue();
    const dLng = readValue();
    if (dLat === null || dLng === null) return null;
    lat += dLat;
    lng += dLng;
    coordinates.push([Math.round(lng) / 1e5, Math.round(lat) / 1e5]);
  }
  return coordinates;
}
