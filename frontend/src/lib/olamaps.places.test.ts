import { describe, it, expect, vi, afterEach } from 'vitest';
import { mapAutocompletePredictions, mapGeocodeResults } from './olamaps';

// Phase 1: Ola place results without valid coordinates or a name are omitted. A missing coordinate is
// never 0, a missing name is never the query, and a missing region is never "India". No network: fetch
// is replaced in every test that calls the search, and the key is a placeholder.

const valid = {
  description: 'Koramangala, Bengaluru, Karnataka, India',
  place_id: 'ola-place-1',
  geometry: { location: { lat: 12.9352, lng: 77.6245 } },
  terms: [{ value: 'Koramangala' }, { value: 'Bengaluru' }, { value: 'Karnataka' }, { value: 'India' }],
};

describe('mapAutocompletePredictions', () => {
  it('keeps a valid prediction with the provider region term', () => {
    expect(mapAutocompletePredictions({ predictions: [valid] })).toEqual([
      {
        name: 'Koramangala, Bengaluru, Karnataka, India',
        state: 'Karnataka',
        latitude: 12.9352,
        longitude: 77.6245,
        placeId: 'ola-place-1',
      },
    ]);
  });

  it('omits predictions with missing, malformed, out-of-range or 0,0 coordinates', () => {
    const bad = [
      { ...valid, geometry: undefined },
      { ...valid, geometry: { location: { lat: 12.9 } } },
      { ...valid, geometry: { location: { lat: 'n/a', lng: 77.6 } } },
      { ...valid, geometry: { location: { lat: 120, lng: 77.6 } } },
      { ...valid, geometry: { location: { lat: 0, lng: 0 } } },
      { ...valid, geometry: { location: { lat: '', lng: '' } } },
    ];
    expect(mapAutocompletePredictions({ predictions: bad })).toEqual([]);
  });

  it('falls back to top-level lat/lng only when they are valid', () => {
    const topLevel = { description: 'Hebbal', lat: '13.0358', lng: '77.597' };
    expect(mapAutocompletePredictions({ predictions: [topLevel] })).toEqual([
      { name: 'Hebbal', state: undefined, latitude: 13.0358, longitude: 77.597, placeId: undefined },
    ]);
    expect(mapAutocompletePredictions({ predictions: [{ description: 'Nowhere', lat: null, lng: null }] })).toEqual([]);
  });

  it('omits a prediction without a name instead of naming it after the query', () => {
    expect(mapAutocompletePredictions({ predictions: [{ ...valid, description: '', name: '  ' }] })).toEqual([]);
  });

  it('never invents a region when the provider gives none', () => {
    const [place] = mapAutocompletePredictions({ predictions: [{ ...valid, terms: [{ value: 'Koramangala' }] }] });
    expect(place.state).toBeUndefined();
    const [withoutTerms] = mapAutocompletePredictions({ predictions: [{ ...valid, terms: undefined }] });
    expect(withoutTerms.state).toBeUndefined();
  });

  it('reads `results` too and tolerates non-array or empty bodies', () => {
    expect(mapAutocompletePredictions({ results: [valid] })).toHaveLength(1);
    expect(mapAutocompletePredictions({ predictions: 'oops' })).toEqual([]);
    expect(mapAutocompletePredictions(null)).toEqual([]);
    expect(mapAutocompletePredictions(undefined)).toEqual([]);
  });
});

describe('mapGeocodeResults', () => {
  it('keeps valid results without a default region', () => {
    expect(
      mapGeocodeResults({ results: [{ formatted_address: 'MG Road, Bengaluru', geometry: { location: { lat: 12.9756, lng: 77.605 } } }] })
    ).toEqual([{ name: 'MG Road, Bengaluru', latitude: 12.9756, longitude: 77.605 }]);
  });

  it('omits results with missing or invalid coordinates or no name', () => {
    expect(
      mapGeocodeResults({
        geocodingResults: [
          { formatted_address: 'No geometry' },
          { formatted_address: 'Zero', geometry: { location: { lat: 0, lng: 0 } } },
          { formatted_address: 'Bad', geometry: { location: { lat: 12.9, lng: 'x' } } },
          { geometry: { location: { lat: 12.9, lng: 77.6 } } },
        ],
      })
    ).toEqual([]);
  });
});

describe('searchOlaPlaces (fetch mocked, placeholder key)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  async function loadWithKey() {
    vi.stubEnv('NEXT_PUBLIC_OLA_MAPS_API_KEY', 'placeholder-test-key');
    vi.resetModules();
    return import('./olamaps');
  }

  const json = (body: unknown) => ({ ok: true, json: async () => body }) as Response;

  it('returns only valid places from autocomplete', async () => {
    const fetchMock = vi.fn(async () => json({ predictions: [valid, { ...valid, geometry: { location: { lat: 0, lng: 0 } } }] }));
    vi.stubGlobal('fetch', fetchMock);
    const { searchOlaPlaces } = await loadWithKey();
    const places = await searchOlaPlaces('Koramangala');
    expect(places).toHaveLength(1);
    expect(places[0]).toMatchObject({ latitude: 12.9352, longitude: 77.6245 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('falls through to geocoding when every prediction is invalid, and returns nothing when that is invalid too', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(json({ predictions: [{ description: 'No coords' }] }))
      .mockResolvedValueOnce(json({ results: [{ formatted_address: 'Still none', geometry: {} }] }));
    vi.stubGlobal('fetch', fetchMock);
    const { searchOlaPlaces } = await loadWithKey();
    expect(await searchOlaPlaces('Somewhere')).toEqual([]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('makes no request without a key', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    vi.stubEnv('NEXT_PUBLIC_OLA_MAPS_API_KEY', '');
    vi.resetModules();
    const { searchOlaPlaces } = await import('./olamaps');
    expect(await searchOlaPlaces('Koramangala')).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
