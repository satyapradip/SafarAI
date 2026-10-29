/**
 * SafarAI Ola Maps Integration Provider
 * Live Ola Places autocomplete/geocoding with fallback resilience. Map tiles do not come
 * from Ola: Ola documents no z/x/y raster tile endpoint (only vector styles for MapLibre
 * and single static images), so the Leaflet maps use OpenStreetMap raster tiles.
 */

import { providerText, toValidLatLng } from './place-coordinates';

/**
 * Ola Maps key, read only from NEXT_PUBLIC_OLA_MAPS_API_KEY. There is no
 * built-in fallback: when unset, Ola place search is disabled and returns
 * no Ola results.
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
  /** The provider's region term; undefined when the provider gives none (never a default). */
  state?: string;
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
 * Ola Places Autocomplete predictions as place results. A prediction without valid coordinates or a
 * name is omitted: it is never placed at 0,0, named after the query, or given a default state.
 */
export function mapAutocompletePredictions(data: unknown): OlaPlacePrediction[] {
  const body = (data ?? {}) as { predictions?: unknown; results?: unknown };
  const predictions = body.predictions ?? body.results;
  if (!Array.isArray(predictions)) return [];
  const places: OlaPlacePrediction[] = [];
  for (const p of predictions.slice(0, 8) as OlaAutocompleteResult[]) {
    const point =
      toValidLatLng(p?.geometry?.location?.lat, p?.geometry?.location?.lng) ?? toValidLatLng(p?.lat, p?.lng);
    const name = providerText(p?.description) ?? providerText(p?.name);
    if (!point || !name) continue;
    const terms = Array.isArray(p.terms) ? p.terms : [];
    places.push({
      name,
      state: terms.length > 1 ? providerText(terms[terms.length - 2]?.value) : undefined,
      latitude: point.latitude,
      longitude: point.longitude,
      placeId: providerText(p.place_id),
    });
  }
  return places;
}

/** Ola Geocoding results as place results, under the same omission rules as autocomplete. */
export function mapGeocodeResults(data: unknown): OlaPlacePrediction[] {
  const body = (data ?? {}) as { results?: unknown; geocodingResults?: unknown };
  const results = body.results ?? body.geocodingResults;
  if (!Array.isArray(results)) return [];
  const places: OlaPlacePrediction[] = [];
  for (const r of results.slice(0, 6) as OlaGeocodeResult[]) {
    const point = toValidLatLng(r?.geometry?.location?.lat, r?.geometry?.location?.lng);
    const name = providerText(r?.formatted_address) ?? providerText(r?.name);
    if (!point || !name) continue;
    places.push({ name, latitude: point.latitude, longitude: point.longitude });
  }
  return places;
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
      const places = mapAutocompletePredictions(await res.json());
      if (places.length > 0) return places;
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
      const places = mapGeocodeResults(await geoRes.json());
      if (places.length > 0) return places;
    }
  } catch {
    // Failover to secondary geocoder
  }

  return [];
}
