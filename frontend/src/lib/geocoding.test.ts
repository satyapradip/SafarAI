import { describe, it, expect, vi, afterEach } from 'vitest';
import { COMPREHENSIVE_INDIAN_HUBS, mapPhotonFeatures } from './geocoding';
import { isValidLatLng } from './place-coordinates';

// Phase 1: the secondary geocoder never places a result at the centre of India (previously
// [78.9629, 20.5937]) or names it after the query, and no result gets a default "India" region.

const feature = (coordinates: unknown, properties: Record<string, unknown> = { name: 'Lonavala', state: 'Maharashtra' }) => ({
  geometry: { coordinates },
  properties,
});

describe('mapPhotonFeatures', () => {
  it('maps a valid GeoJSON feature ([lon, lat]) with the provider region', () => {
    expect(mapPhotonFeatures({ features: [feature([73.4062, 18.7546])] })).toEqual([
      { name: 'Lonavala', state: 'Maharashtra', latitude: 18.7546, longitude: 73.4062, isGeocoded: true },
    ]);
  });

  it('omits features with missing, malformed, out-of-range or 0,0 geometry', () => {
    const features = [
      { properties: { name: 'No geometry' } },
      feature(undefined),
      feature([73.4]),
      feature(['x', 'y']),
      feature([200, 18]),
      feature([0, 0]),
    ];
    const hubs = mapPhotonFeatures({ features });
    expect(hubs).toEqual([]);
    // The old default point never appears.
    expect(JSON.stringify(hubs)).not.toContain('78.9629');
  });

  it('omits a feature without any name part, and gives no region when the provider has none', () => {
    expect(mapPhotonFeatures({ features: [feature([73.4, 18.75], { country: 'India' })] })).toEqual([]);
    const [hub] = mapPhotonFeatures({ features: [feature([73.4, 18.75], { name: 'Khandala', country: 'India' })] });
    expect(hub.state).toBeUndefined();
  });

  it('tolerates bodies without a features array', () => {
    expect(mapPhotonFeatures({})).toEqual([]);
    expect(mapPhotonFeatures(null)).toEqual([]);
    expect(mapPhotonFeatures({ features: 'nope' })).toEqual([]);
  });
});

describe('curated hubs', () => {
  it('every hub has valid coordinates and a region', () => {
    for (const hub of COMPREHENSIVE_INDIAN_HUBS) {
      expect(isValidLatLng(hub), hub.name).toBe(true);
      expect(hub.state, hub.name).toBeTruthy();
    }
  });
});

describe('searchLocationsDynamic (fetch mocked, no Ola key)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it('returns only valid Photon results, never a default point', async () => {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      json: async () => ({ features: [feature(undefined, { name: 'Ghost' }), feature([76.6394, 12.2958], { name: 'Mysuru' })] }),
    }));
    vi.stubGlobal('fetch', fetchMock);
    vi.stubEnv('NEXT_PUBLIC_OLA_MAPS_API_KEY', '');
    vi.resetModules();
    const { searchLocationsDynamic } = await import('./geocoding');
    const results = await searchLocationsDynamic('zzqx unique place');
    // DEC-066: every result says where it came from (Photon = OpenStreetMap data).
    expect(results).toEqual([{ name: 'Mysuru', state: undefined, latitude: 12.2958, longitude: 76.6394, isGeocoded: true, source: 'OPENSTREETMAP' }]);
    expect(results.every((r) => isValidLatLng(r))).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('labels SafarAI list results and Ola Maps results with their source', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        json: async () => ({ predictions: [{ description: 'Hampi, Karnataka, India', geometry: { location: { lat: 15.335, lng: 76.46 } } }] }),
      }))
    );
    vi.stubEnv('NEXT_PUBLIC_OLA_MAPS_API_KEY', 'test-browser-key');
    vi.resetModules();
    const { searchPlaces, COMPREHENSIVE_INDIAN_HUBS } = await import('./geocoding');
    const list = await searchPlaces('');
    expect(list.results.length).toBeGreaterThan(0);
    expect(list.results.every((r) => r.source === 'SAFARAI_LIST')).toBe(true);
    expect(COMPREHENSIVE_INDIAN_HUBS.every((h) => h.source === undefined)).toBe(true); // the constant itself is untouched
    const ola = await searchPlaces('hampi');
    expect(ola.results.filter((r) => r.source === 'OLA_MAPS').length).toBeGreaterThan(0);
    expect(ola.results.every((r) => r.source === 'OLA_MAPS' || r.source === 'SAFARAI_LIST')).toBe(true);
  });
});

// UI slice 1: the wizard's place search tells a failed lookup apart from "no such place".
describe('searchPlaces (fetch mocked, no Ola key)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  async function load(fetchImpl: () => Promise<unknown>) {
    vi.stubGlobal('fetch', vi.fn(fetchImpl));
    vi.stubEnv('NEXT_PUBLIC_OLA_MAPS_API_KEY', '');
    vi.resetModules();
    return import('./geocoding');
  }

  it('reports a network failure with no results as providerFailed', async () => {
    const { searchPlaces } = await load(async () => {
      throw new TypeError('Failed to fetch');
    });
    expect(await searchPlaces('zzqx unique place')).toEqual({ results: [], providerFailed: true });
  });

  it('reports a non-OK provider reply as providerFailed', async () => {
    const { searchPlaces } = await load(async () => ({ ok: false, json: async () => ({}) }));
    expect(await searchPlaces('zzqx unique place')).toEqual({ results: [], providerFailed: true });
  });

  it('a successful empty reply is not a failure', async () => {
    const { searchPlaces } = await load(async () => ({ ok: true, json: async () => ({ features: [] }) }));
    expect(await searchPlaces('zzqx unique place')).toEqual({ results: [], providerFailed: false });
  });

  it('enough curated matches return without a live lookup', async () => {
    const { searchPlaces } = await load(async () => {
      throw new Error('must not be called');
    });
    const outcome = await searchPlaces('Kolkata');
    expect(outcome.providerFailed).toBe(false);
    expect(outcome.results.length).toBeGreaterThanOrEqual(3);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('searchLocationsDynamic still returns only the results', async () => {
    const { searchLocationsDynamic } = await load(async () => {
      throw new TypeError('Failed to fetch');
    });
    expect(await searchLocationsDynamic('zzqx unique place')).toEqual([]);
  });
});
