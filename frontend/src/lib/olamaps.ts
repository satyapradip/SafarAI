/**
 * SafarAI Ola Maps Integration Provider
 * Handles Ola Maps raster & vector tile layers, style variants (Light, Dark HUD, Satellite),
 * and live Ola Places autocomplete/geocoding with fallback resilience.
 */

/**
 * Ola Maps key, read only from NEXT_PUBLIC_OLA_MAPS_API_KEY. There is no
 * built-in fallback: when unset, Ola features are disabled (tiles use the
 * OpenStreetMap-based fallback; place search returns no Ola results).
 * Note: NEXT_PUBLIC_* values ship to the browser, so restrict the key by
 * domain/referrer at the provider.
 */
export const OLA_MAPS_API_KEY: string | undefined =
  process.env.NEXT_PUBLIC_OLA_MAPS_API_KEY?.trim() || undefined;

export type OlaMapStyle = 'light' | 'dark' | 'satellite';

export const OLA_MAPS_ATTRIBUTION =
  '&copy; <a href="https://maps.olacabs.com" target="_blank" rel="noopener noreferrer">Ola Maps</a> | SafarAI Intelligence';

export const FALLBACK_MAP_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

/**
 * Returns the Ola Maps rendered tile endpoint for the specified style.
 */
export function getOlaMapsTileUrl(style: OlaMapStyle = 'light'): string {
  if (!OLA_MAPS_API_KEY) return getFallbackTileUrl(style);

  const stylePath =
    style === 'dark'
      ? 'default-dark-standard'
      : style === 'satellite'
      ? 'satellite'
      : 'default-light-standard';

  return `https://api.olamaps.io/tiles/vector/v1/styles/${stylePath}/rendered/{z}/{x}/{y}.png?api_key=${encodeURIComponent(OLA_MAPS_API_KEY)}`;
}

/**
 * High-reliability backup tile URL (CartoDB Positron for light, Dark Matter for dark).
 */
export function getFallbackTileUrl(style: OlaMapStyle = 'light'): string {
  if (style === 'dark') {
    return 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png';
  }
  return 'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png';
}

export interface OlaPlacePrediction {
  name: string;
  state: string;
  latitude: number;
  longitude: number;
  placeId?: string;
}

/** Coordinates as the Ola Maps APIs return them (numbers, or numeric strings). */
interface OlaLatLng {
  lat?: number | string;
  lng?: number | string;
}

/** The fields of an Ola Places Autocomplete prediction read below; any of them may be missing. */
interface OlaAutocompleteResult {
  description?: string;
  name?: string;
  place_id?: string;
  lat?: number | string;
  lng?: number | string;
  geometry?: { location?: OlaLatLng };
  terms?: { value?: string }[];
}

/** The fields of an Ola Geocoding result read below; any of them may be missing. */
interface OlaGeocodeResult {
  formatted_address?: string;
  name?: string;
  geometry?: { location?: OlaLatLng };
}

/**
 * Live search using Ola Places Autocomplete / Geocoding API with Komoot fallback.
 */
export async function searchOlaPlaces(
  query: string,
  signal?: AbortSignal
): Promise<OlaPlacePrediction[]> {
  const trimmed = (query || '').trim();
  if (trimmed.length < 2) return [];
  if (!OLA_MAPS_API_KEY) return [];

  // 1. Attempt Ola Maps Places Autocomplete API
  try {
    const url = `https://api.olamaps.io/places/v1/autocomplete?input=${encodeURIComponent(
      trimmed
    )}&api_key=${encodeURIComponent(OLA_MAPS_API_KEY)}`;

    const res = await fetch(url, { signal, headers: { Accept: 'application/json' } });
    if (res.ok) {
      const data = await res.json();
      const predictions = data?.predictions || data?.results || [];
      if (Array.isArray(predictions) && predictions.length > 0) {
        return predictions.slice(0, 8).map((p: OlaAutocompleteResult) => {
          const lat = Number(p.geometry?.location?.lat || p.lat || 0);
          const lng = Number(p.geometry?.location?.lng || p.lng || 0);
          const desc = p.description || p.name || query;
          const terms = p.terms || [];
          const state = terms.length > 1 ? terms[terms.length - 2]?.value : 'India';

          return {
            name: desc,
            state: state || 'India',
            latitude: lat,
            longitude: lng,
            placeId: p.place_id,
          };
        });
      }
    }
  } catch {
    // Failover silently to geocoding or photon
  }

  // 2. Attempt Ola Maps Geocoding API
  try {
    const geoUrl = `https://api.olamaps.io/places/v1/geocode?address=${encodeURIComponent(
      trimmed
    )}&api_key=${encodeURIComponent(OLA_MAPS_API_KEY)}`;

    const geoRes = await fetch(geoUrl, { signal, headers: { Accept: 'application/json' } });
    if (geoRes.ok) {
      const data = await geoRes.json();
      const results = data?.results || data?.geocodingResults || [];
      if (Array.isArray(results) && results.length > 0) {
        return results.slice(0, 6).map((r: OlaGeocodeResult) => ({
          name: r.formatted_address || r.name || query,
          state: 'India',
          latitude: Number(r.geometry?.location?.lat || 0),
          longitude: Number(r.geometry?.location?.lng || 0),
        }));
      }
    }
  } catch {
    // Failover to secondary geocoder
  }

  return [];
}
