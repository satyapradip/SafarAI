import { describe, it, expect, vi, afterEach } from 'vitest';
import { COMPREHENSIVE_INDIAN_HUBS } from './geocoding';
import { isValidLatLng } from './place-coordinates';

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
      text: async () => JSON.stringify({success:true,data:[{name:'Ghost'},{name:'Mysuru',latitude:12.2958,longitude:76.6394,source:'OPENSTREETMAP'}]}),
    }));
    vi.stubGlobal('fetch', fetchMock);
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
        text: async () => JSON.stringify({success:true,data:[{name:'Hampi',latitude:15.335,longitude:76.46,source:'OLA_MAPS'}]}),
      }))
    );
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
    const { searchPlaces } = await load(async () => ({ ok: true, text: async () => JSON.stringify({success:true,data:[]}) }));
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
