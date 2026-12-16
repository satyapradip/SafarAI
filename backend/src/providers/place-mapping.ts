import { providerText, toValidLatLng } from '@safarai/types';
interface LocationHub {
  name: string;
  state?: string;
  latitude: number;
  longitude: number;
  isGeocoded: true;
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
      toValidLatLng(p?.geometry?.location?.lat, p?.geometry?.location?.lng) ??
      toValidLatLng(p?.lat, p?.lng);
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

/** Photon GeoJSON features as place results: a feature without valid coordinates or a name is omitted. */
export function mapPhotonFeatures(json: unknown): LocationHub[] {
  const features = (json as { features?: unknown } | null)?.features;
  if (!Array.isArray(features)) return [];
  const hubs: LocationHub[] = [];
  // Only these properties are read, and any may be missing.
  for (const f of features as {
    properties?: { name?: string; city?: string; district?: string; state?: string };
    geometry?: { coordinates?: unknown };
  }[]) {
    const coords = f?.geometry?.coordinates;
    // GeoJSON order is [longitude, latitude].
    const point = Array.isArray(coords) ? toValidLatLng(coords[1], coords[0]) : null;
    const props = f?.properties ?? {};
    const nameParts = [props.name, props.city, props.district].map(providerText).filter(Boolean);
    if (!point || nameParts.length === 0) continue;
    hubs.push({
      name: nameParts.join(', '),
      state: providerText(props.state),
      latitude: point.latitude,
      longitude: point.longitude,
      isGeocoded: true,
    });
  }
  return hubs;
}
