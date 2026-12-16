import {
  mapAutocompletePredictions,
  mapGeocodeResults,
  mapPhotonFeatures,
} from './place-mapping.js';
import { z } from 'zod';
import { latitudeQuerySchema, longitudeQuerySchema, type DiscoveryPoint } from '@safarai/types';
import { config } from '../config/index.js';
import { providerJson, coalesce } from './discovery-http.js';

const location = z.object({ lat: latitudeQuerySchema, lng: longitudeQuerySchema });
const text = z.string().trim().min(1).max(500);
const place = z.object({
  description: text.nullish(),
  name: text.nullish(),
  formatted_address: text.nullish(),
  place_id: text.nullish(),
  geometry: z.object({ location }).nullish(),
  lat: latitudeQuerySchema.nullish(),
  lng: longitudeQuerySchema.nullish(),
  types: z.array(z.string()).nullish(),
});
const array = z.array(z.unknown()).max(100);
const places = z
  .object({
    status: z.enum(['OK', 'ok', 'SUCCESS', 'ZERO_RESULTS', 'zero_results']).optional(),
    predictions: array.optional(),
    results: array.optional(),
    geocodingResults: array.optional(),
  })
  .refine(
    (r) =>
      r.predictions || r.results || r.geocodingResults || r.status?.toUpperCase() === 'ZERO_RESULTS'
  );
const numbers = z.number().finite().nonnegative().max(100_000_000);
const matrix = z.object({
  status: z.enum(['SUCCESS', 'OK']),
  rows: z.array(
    z.object({
      elements: z.array(
        z.object({
          status: z.string(),
          distance: numbers.nullish(),
          duration: numbers.nullish(),
        })
      ),
    })
  ),
});
function point(p: DiscoveryPoint) {
  return p.latitude + ',' + p.longitude;
}
function ola(path: string, params: Record<string, string>) {
  const url = new URL('https://api.olamaps.io/' + path);
  url.search = new URLSearchParams({
    ...params,
    api_key: config.OLA_MAPS_API_KEY.trim(),
  }).toString();
  return providerJson(url);
}
function pin(row: z.infer<typeof place>) {
  const name = row.name ?? row.formatted_address ?? row.description;
  const loc = row.geometry?.location ?? row;
  if (!name || loc.lat == null || loc.lng == null || (loc.lat === 0 && loc.lng === 0)) return null;
  return { name: name.slice(0, 200), latitude: loc.lat, longitude: loc.lng };
}
async function resolve(params: Record<string, string>, path: string, maxDetails: number) {
  const data = places.parse(await ola('places/v1/' + path, params));
  const rows = (data.predictions ?? data.results ?? data.geocodingResults ?? [])
    .slice(0, 8)
    .flatMap((r) => {
      const p = place.safeParse(r);
      return p.success ? [p.data] : [];
    });
  let budget = maxDetails;
  const settled = await Promise.allSettled(
    rows.map(async (p) => {
      // Some nearby responses contain generic places. A name alone is not charging evidence.
      if (params.types.startsWith('ola-') && !p.types?.includes(params.types)) return null;
      const direct = pin(p);
      if (direct || !p.place_id || budget-- <= 0) return direct;
      const detail = z
        .object({ result: place })
        .parse(await ola('places/v1/details', { place_id: p.place_id }));
      return pin({ ...detail.result, description: p.description });
    })
  );
  const hits = settled.flatMap((s) => (s.status === 'fulfilled' && s.value ? [s.value] : []));
  if (!hits.length && rows.length && maxDetails) throw new Error('Missing location');
  return hits;
}

export async function searchAddress(query: string) {
  if (config.OLA_MAPS_API_KEY.trim()) {
    try {
      const auto = mapAutocompletePredictions(
        places.parse(await ola('places/v1/autocomplete', { input: query }))
      );
      const results = auto.length
        ? auto
        : mapGeocodeResults(places.parse(await ola('places/v1/geocode', { address: query })));
      if (results.length)
        return results.map(({ name, state, latitude, longitude }) => ({
          name: name.slice(0, 200),
          state: state && !/^\d+$/.test(state) ? state.slice(0, 120) : undefined,
          latitude,
          longitude,
          source: 'OLA_MAPS' as const,
        }));
    } catch {
      /* Secondary geocoder below. */
    }
  }
  const url = new URL('https://photon.komoot.io/api/');
  url.search = new URLSearchParams({
    q: query,
    limit: '5',
    lat: '20.5937',
    lon: '78.9629',
  }).toString();
  const body = z.object({ features: array }).parse(await providerJson(url));
  return mapPhotonFeatures(body)
    .slice(0, 5)
    .map((p) => ({
      ...p,
      name: p.name.slice(0, 200),
      state: p.state?.slice(0, 120),
      source: 'OPENSTREETMAP' as const,
    }));
}

export function nearbyOla(origin: DiscoveryPoint, type: string) {
  return coalesce('places:' + type + point(origin), 0, () =>
    resolve({ layers: 'venue', types: type, location: point(origin) }, 'nearbysearch', 2)
  );
}

/** One origin for local comparisons or a matching origin per station for route access legs. */
export async function drivingLegs(from: DiscoveryPoint[], to: DiscoveryPoint[]) {
  const response = matrix.parse(
    await ola('routing/v1/distanceMatrix', {
      origins: from.map(point).join('|'),
      destinations: to.map(point).join('|'),
      mode: 'driving',
    })
  );
  if (
    response.rows.length !== from.length ||
    response.rows.some((r) => r.elements.length !== to.length)
  )
    throw new Error('Mismatched matrix');
  return to.map((_, i) => {
    const cell = response.rows[from.length === 1 ? 0 : i].elements[i];
    if (cell.status !== 'OK' || !cell.distance || !cell.duration) return null;
    return { meters: cell.distance, seconds: cell.duration };
  });
}
