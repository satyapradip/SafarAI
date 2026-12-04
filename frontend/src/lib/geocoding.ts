/**
 * SafarAI Comprehensive Indian Hubs & Dynamic Geocoding Provider
 * Covers all major Indian metropolitan areas, expressways, state capitals,
 * tourist corridors, and provides live geocoding fallback for pinpoint accuracy.
 */

import { isValidLatLng, providerText, toValidLatLng } from './place-coordinates';

export interface LocationHub {
  name: string;
  /** Region of a curated hub, or the provider's own region term; undefined when none is known. */
  state?: string;
  latitude: number;
  longitude: number;
  isGeocoded?: boolean;
  /**
   * Where a search result came from (DEC-066), shown next to it: SafarAI's built-in list of places, the Ola Maps
   * Places API, or Photon (OpenStreetMap data) when Ola Maps found nothing. Set by `searchPlaces`.
   */
  source?: PlaceSource;
}

export type PlaceSource = 'SAFARAI_LIST' | 'OLA_MAPS' | 'OPENSTREETMAP';

export const PLACE_SOURCE_LABELS: Readonly<Record<PlaceSource, string>> = {
  SAFARAI_LIST: 'SafarAI place list',
  OLA_MAPS: 'Ola Maps',
  OPENSTREETMAP: 'OpenStreetMap (Photon)',
};

const tagged = (hubs: LocationHub[], source: PlaceSource): LocationHub[] => hubs.map((h) => ({ ...h, source: h.source ?? source }));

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

export const COMPREHENSIVE_INDIAN_HUBS: LocationHub[] = [
  // West Bengal & East
  { name: 'Kolkata Park Street', state: 'West Bengal', latitude: 22.5535, longitude: 88.3519 },
  { name: 'Kolkata Howrah Station', state: 'West Bengal', latitude: 22.5892, longitude: 88.3433 },
  { name: 'Kolkata Salt Lake', state: 'West Bengal', latitude: 22.5867, longitude: 88.4178 },
  { name: 'Kolkata Airport (CCU)', state: 'West Bengal', latitude: 22.6547, longitude: 88.4467 },
  { name: 'Siliguri Darjeeling Hub', state: 'West Bengal', latitude: 26.7271, longitude: 88.3953 },
  { name: 'Durgapur City Centre', state: 'West Bengal', latitude: 23.5204, longitude: 87.3119 },

  // Goa & Konkan
  { name: 'Goa Panaji City', state: 'Goa', latitude: 15.4909, longitude: 73.8278 },
  { name: 'Goa Candolim / Calangute', state: 'North Goa', latitude: 15.5186, longitude: 73.7667 },
  { name: 'Goa Margao City', state: 'South Goa', latitude: 15.2736, longitude: 73.958 },
  { name: 'Goa Dabolim Airport (GOI)', state: 'Goa', latitude: 15.3808, longitude: 73.8314 },
  { name: 'Goa Mopa Airport (GOX)', state: 'North Goa', latitude: 15.7667, longitude: 73.8667 },

  // Maharashtra
  { name: 'Mumbai BKC (Bandra Kurla)', state: 'Maharashtra', latitude: 19.0657, longitude: 72.8688 },
  { name: 'Mumbai Powai', state: 'Maharashtra', latitude: 19.129, longitude: 72.909 },
  { name: 'Navi Mumbai Vashi', state: 'Maharashtra', latitude: 19.0771, longitude: 72.9986 },
  { name: 'Lonavala / Khandala Ghats', state: 'Maharashtra', latitude: 18.7557, longitude: 73.4182 },
  { name: 'Pune Hinjewadi Tech Park', state: 'Maharashtra', latitude: 18.5913, longitude: 73.7389 },
  { name: 'Pune Shivaji Nagar', state: 'Maharashtra', latitude: 18.5204, longitude: 73.8567 },
  { name: 'Nagpur Zero Mile', state: 'Maharashtra', latitude: 21.1458, longitude: 79.0882 },
  { name: 'Nashik Panchavati', state: 'Maharashtra', latitude: 19.9975, longitude: 73.7898 },
  { name: 'Kolhapur Mahalaxmi', state: 'Maharashtra', latitude: 16.705, longitude: 74.2433 },
  { name: 'Mahabaleshwar Plateau', state: 'Maharashtra', latitude: 17.9237, longitude: 73.6586 },

  // Delhi NCR & North
  { name: 'Delhi Connaught Place', state: 'Delhi NCR', latitude: 28.6304, longitude: 77.2177 },
  { name: 'Delhi Aerocity (IGI Airport)', state: 'Delhi NCR', latitude: 28.5501, longitude: 77.1215 },
  { name: 'Gurugram Cyber Hub', state: 'Haryana', latitude: 28.4952, longitude: 77.0895 },
  { name: 'Noida Sector 62', state: 'Uttar Pradesh', latitude: 28.628, longitude: 77.3649 },
  { name: 'Agra Taj Mahal', state: 'Uttar Pradesh', latitude: 27.1751, longitude: 78.0421 },
  { name: 'Lucknow Gomti Nagar', state: 'Uttar Pradesh', latitude: 26.85, longitude: 80.9995 },
  { name: 'Varanasi Ghats (Kashi)', state: 'Uttar Pradesh', latitude: 25.3176, longitude: 82.9739 },
  { name: 'Chandigarh Sector 17', state: 'Punjab / Chandigarh', latitude: 30.7333, longitude: 76.7794 },
  { name: 'Amritsar Golden Temple', state: 'Punjab', latitude: 31.62, longitude: 74.8765 },
  { name: 'Shimla Mall Road', state: 'Himachal Pradesh', latitude: 31.1048, longitude: 77.1734 },
  { name: 'Manali Mall Road', state: 'Himachal Pradesh', latitude: 32.2396, longitude: 77.1887 },
  { name: 'Srinagar Dal Lake', state: 'Jammu & Kashmir', latitude: 34.0837, longitude: 74.7973 },
  { name: 'Rishikesh Laxman Jhula', state: 'Uttarakhand', latitude: 30.1245, longitude: 78.3282 },

  // Karnataka & South
  { name: 'Bengaluru Indiranagar', state: 'Karnataka', latitude: 12.9784, longitude: 77.6408 },
  { name: 'Bengaluru Electronic City', state: 'Karnataka', latitude: 12.8399, longitude: 77.677 },
  { name: 'Mysuru Palace', state: 'Karnataka', latitude: 12.3051, longitude: 76.6551 },
  { name: 'Mangaluru City', state: 'Karnataka', latitude: 12.9141, longitude: 74.856 },
  { name: 'Coorg Madikeri', state: 'Karnataka', latitude: 12.4244, longitude: 75.7382 },
  { name: 'Hyderabad HITEC City', state: 'Telangana', latitude: 17.4435, longitude: 78.3772 },
  { name: 'Chennai Marina Beach', state: 'Tamil Nadu', latitude: 13.05, longitude: 80.2824 },
  { name: 'Chennai OMR Tech Corridor', state: 'Tamil Nadu', latitude: 12.9249, longitude: 80.2272 },
  { name: 'Coimbatore RS Puram', state: 'Tamil Nadu', latitude: 11.0168, longitude: 76.9558 },
  { name: 'Madurai Meenakshi', state: 'Tamil Nadu', latitude: 9.9252, longitude: 78.1198 },
  { name: 'Kochi Marine Drive', state: 'Kerala', latitude: 9.9816, longitude: 76.2763 },
  { name: 'Thiruvananthapuram (Trivandrum)', state: 'Kerala', latitude: 8.5241, longitude: 76.9366 },
  { name: 'Kozhikode Beach', state: 'Kerala', latitude: 11.2588, longitude: 75.7804 },

  // Rajasthan & Gujarat
  { name: 'Jaipur Pink City', state: 'Rajasthan', latitude: 26.9124, longitude: 75.7873 },
  { name: 'Udaipur Lake Pichola', state: 'Rajasthan', latitude: 24.5854, longitude: 73.7125 },
  { name: 'Jodhpur Clock Tower', state: 'Rajasthan', latitude: 26.2918, longitude: 73.0234 },
  { name: 'Ahmedabad SG Highway', state: 'Gujarat', latitude: 23.0225, longitude: 72.5714 },
  { name: 'Surat Diamond City', state: 'Gujarat', latitude: 21.1702, longitude: 72.8311 },
  { name: 'Vadodara Alkapuri', state: 'Gujarat', latitude: 22.3072, longitude: 73.1812 },

  // Odisha, Andhra, Bihar, MP & Central
  { name: 'Bhubaneswar Master Canteen', state: 'Odisha', latitude: 20.2961, longitude: 85.8245 },
  { name: 'Puri Sea Beach', state: 'Odisha', latitude: 19.8135, longitude: 85.8312 },
  { name: 'Visakhapatnam Beach Road', state: 'Andhra Pradesh', latitude: 17.7126, longitude: 83.3175 },
  { name: 'Vijayawada Benz Circle', state: 'Andhra Pradesh', latitude: 16.5062, longitude: 80.648 },
  { name: 'Patna Gandhi Maidan', state: 'Bihar', latitude: 25.5941, longitude: 85.1376 },
  { name: 'Ranchi Main Road', state: 'Jharkhand', latitude: 23.3441, longitude: 85.3096 },
  { name: 'Bhopal VIP Road', state: 'Madhya Pradesh', latitude: 23.2599, longitude: 77.4126 },
  { name: 'Indore Vijay Nagar', state: 'Madhya Pradesh', latitude: 22.7196, longitude: 75.8577 },
  { name: 'Guwahati Dispur', state: 'Assam', latitude: 26.1445, longitude: 91.7362 },
];

/** A place search: the results, and whether the live geocoder that was asked failed (error or non-OK reply). */
export interface PlaceSearchOutcome {
  results: LocationHub[];
  /**
   * True when the secondary geocoder was queried and failed, so an empty or short list may be a failure
   * rather than "no such place". The Ola lookup reports no failures (it falls through silently).
   */
  providerFailed: boolean;
}

/**
 * Searches local comprehensive hubs first, and falls back to dynamic geocoding
 * for any pinpoint address, locality, or village entered by the user.
 */
export async function searchLocationsDynamic(
  query: string,
  abortSignal?: AbortSignal
): Promise<LocationHub[]> {
  return (await searchPlaces(query, abortSignal)).results;
}

/** {@link searchLocationsDynamic}, also reporting a failed live lookup (used by the trip wizard's place search). */
export async function searchPlaces(query: string, abortSignal?: AbortSignal): Promise<PlaceSearchOutcome> {
  const trimmed = (query || '').trim().toLowerCase();
  if (!trimmed) {
    return { results: tagged(COMPREHENSIVE_INDIAN_HUBS.slice(0, 15), 'SAFARAI_LIST'), providerFailed: false };
  }

  // 1. Check local comprehensive dictionary
  const localMatches = tagged(COMPREHENSIVE_INDIAN_HUBS, 'SAFARAI_LIST').filter(
    (hub) =>
      hub.name.toLowerCase().includes(trimmed) ||
      (hub.state ?? '').toLowerCase().includes(trimmed)
  );

  // If we already have 3 or more high-quality local matches, return immediately
  if (localMatches.length >= 3) {
    return { results: localMatches.slice(0, 10), providerFailed: false };
  }

  // 2. Perform live lookup via Ola Maps Places API (primary)
  if (trimmed.length >= 2) {
    try {
      const { searchOlaPlaces } = await import('./olamaps');
      const olaResults = await searchOlaPlaces(query, abortSignal);
      if (olaResults && olaResults.length > 0) {
        const mappedOla: LocationHub[] = olaResults.filter((p) => isValidLatLng(p)).map((p) => ({
          name: p.name,
          state: p.state,
          latitude: p.latitude,
          longitude: p.longitude,
          isGeocoded: true,
          source: 'OLA_MAPS' as const,
        }));
        return { results: [...localMatches, ...mappedOla].slice(0, 10), providerFailed: false };
      }
    } catch {
      // Continue to secondary geocoder
    }
  }

  // 3. Fallback to Photon / Nominatim if Ola Maps query yields zero
  let providerFailed = false;
  if (trimmed.length >= 3) {
    try {
      const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(query)}&limit=5&lat=20.5937&lon=78.9629`;
      const res = await fetch(url, { signal: abortSignal });
      if (res.ok) {
        const geocodedHubs = tagged(mapPhotonFeatures(await res.json()), 'OPENSTREETMAP');

        // Combine local matches + geocoded results (deduplicating by coordinate proximity)
        const combined = [...localMatches];
        for (const geo of geocodedHubs) {
          const exists = combined.some(
            (c) =>
              Math.abs(c.latitude - geo.latitude) < 0.05 &&
              Math.abs(c.longitude - geo.longitude) < 0.05
          );
          if (!exists) {
            combined.push(geo);
          }
        }
        return { results: combined.slice(0, 10), providerFailed: false };
      }
      providerFailed = true;
    } catch {
      // In case of network timeout or offline, return local matches
      providerFailed = true;
    }
  }

  return { results: localMatches, providerFailed };
}
