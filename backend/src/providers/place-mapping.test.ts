import { describe, it, expect } from 'vitest';
import {
  mapAutocompletePredictions,
  mapGeocodeResults,
  mapPhotonFeatures,
} from './place-mapping.js';

// Phase 1: Ola place results without valid coordinates or a name are omitted. A missing coordinate is
// never 0, a missing name is never the query, and a missing region is never "India". No network: fetch
// is replaced in every test that calls the search, and the key is a placeholder.

const valid = {
  description: 'Koramangala, Bengaluru, Karnataka, India',
  place_id: 'ola-place-1',
  geometry: { location: { lat: 12.9352, lng: 77.6245 } },
  terms: [
    { value: 'Koramangala' },
    { value: 'Bengaluru' },
    { value: 'Karnataka' },
    { value: 'India' },
  ],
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
      {
        name: 'Hebbal',
        state: undefined,
        latitude: 13.0358,
        longitude: 77.597,
        placeId: undefined,
      },
    ]);
    expect(
      mapAutocompletePredictions({
        predictions: [{ description: 'Nowhere', lat: null, lng: null }],
      })
    ).toEqual([]);
  });

  it('omits a prediction without a name instead of naming it after the query', () => {
    expect(
      mapAutocompletePredictions({ predictions: [{ ...valid, description: '', name: '  ' }] })
    ).toEqual([]);
  });

  it('never invents a region when the provider gives none', () => {
    const [place] = mapAutocompletePredictions({
      predictions: [{ ...valid, terms: [{ value: 'Koramangala' }] }],
    });
    expect(place.state).toBeUndefined();
    const [withoutTerms] = mapAutocompletePredictions({
      predictions: [{ ...valid, terms: undefined }],
    });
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
      mapGeocodeResults({
        results: [
          {
            formatted_address: 'MG Road, Bengaluru',
            geometry: { location: { lat: 12.9756, lng: 77.605 } },
          },
        ],
      })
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

// Phase 1: the secondary geocoder never places a result at the centre of India (previously
// [78.9629, 20.5937]) or names it after the query, and no result gets a default "India" region.

const feature = (
  coordinates: unknown,
  properties: Record<string, unknown> = { name: 'Lonavala', state: 'Maharashtra' }
) => ({
  geometry: { coordinates },
  properties,
});

describe('mapPhotonFeatures', () => {
  it('maps a valid GeoJSON feature ([lon, lat]) with the provider region', () => {
    expect(mapPhotonFeatures({ features: [feature([73.4062, 18.7546])] })).toEqual([
      {
        name: 'Lonavala',
        state: 'Maharashtra',
        latitude: 18.7546,
        longitude: 73.4062,
        isGeocoded: true,
      },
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
    expect(mapPhotonFeatures({ features: [feature([73.4, 18.75], { country: 'India' })] })).toEqual(
      []
    );
    const [hub] = mapPhotonFeatures({
      features: [feature([73.4, 18.75], { name: 'Khandala', country: 'India' })],
    });
    expect(hub.state).toBeUndefined();
  });

  it('tolerates bodies without a features array', () => {
    expect(mapPhotonFeatures({})).toEqual([]);
    expect(mapPhotonFeatures(null)).toEqual([]);
    expect(mapPhotonFeatures({ features: 'nope' })).toEqual([]);
  });
});
