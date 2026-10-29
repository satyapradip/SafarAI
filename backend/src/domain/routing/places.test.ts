import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest';
import request from 'supertest';
import type { Express } from 'express';
import { CorridorPlaceDtoSchema, type HighwayPlaceDto } from '@safarai/types';
import { PlacesService, toCorridorPlace } from '../../services/places.service.js';
import { HIGHWAY_PLACES_SEED } from '../../db/seed-places.js';
import { createApp } from '../../app.js';
import { config } from '../../config/index.js';

// Hermetic: no Redis connection from importing the app. Vitest hoists vi.mock above the imports.
vi.mock('../../db/redis.js', () => ({
  redis: { get: async () => null, set: async () => 'OK', del: async () => 0, exists: async () => 0, isConnected: false },
}));

describe('PlacesService: Tourism, Food & Stays Discovery (Sub-Phase 3B)', () => {
  const service = new PlacesService(HIGHWAY_PLACES_SEED);

  // Mumbai (19.0760, 72.8777) to Pune (18.5204, 73.8567)
  const mumbaiPuneQuery = {
    originLat: 19.0760,
    originLng: 72.8777,
    destLat: 18.5204,
    destLng: 73.8567,
    maxDetourKm: 25,
  };

  it('should find highway places situated along the Mumbai - Pune corridor', () => {
    const places = service.findCorridorPlaces(mumbaiPuneQuery);
    expect(places.length).toBeGreaterThanOrEqual(4);

    const names = places.map((p) => p.name);
    expect(names).toContain('Kinara Village Dhaba');
    expect(names).toContain('Sunny Da Dhaba');
    expect(names).toContain('Rama Krishna Pure Veg Family Restaurant');
  });

  it('should strictly filter for PURE_VEG options and exclude non-veg dhabas', () => {
    const places = service.findCorridorPlaces({
      ...mumbaiPuneQuery,
      dietary: 'PURE_VEG',
    });

    expect(places.length).toBeGreaterThan(0);
    places.forEach((place) => {
      expect(['PURE_VEG', 'JAIN_FRIENDLY']).toContain(place.dietary);
    });

    const names = places.map((p) => p.name);
    expect(names).toContain('Rama Krishna Pure Veg Family Restaurant');
    expect(names).not.toContain('Kinara Village Dhaba');
    expect(names).not.toContain('Sunny Da Dhaba');
  });

  it('should filter strictly by category (VIEWPOINT)', () => {
    const places = service.findCorridorPlaces({
      ...mumbaiPuneQuery,
      category: 'VIEWPOINT',
    });

    expect(places.length).toBeGreaterThan(0);
    places.forEach((place) => {
      expect(place.category).toBe('VIEWPOINT');
    });

    const names = places.map((p) => p.name);
    expect(names).toContain('Tiger’s Leap & Sunset Valley Lookout');
  });

  it('should filter places by minimum rating threshold', () => {
    const places = service.findCorridorPlaces({
      ...mumbaiPuneQuery,
      minRating: 4.7,
    });

    expect(places.length).toBeGreaterThan(0);
    places.forEach((place) => {
      expect(place.rating).toBeGreaterThanOrEqual(4.7);
    });
  });

  it('should filter places with guaranteed clean washrooms', () => {
    const places = service.findCorridorPlaces({
      ...mumbaiPuneQuery,
      cleanWashroomOnly: true,
    });

    expect(places.length).toBeGreaterThan(0);
    places.forEach((place) => {
      expect(place.amenities).toContain('CLEAN_WASHROOM');
      expect(place.cleanlinessScore).toBeGreaterThanOrEqual(4.0);
    });
  });

  it('should order places sequentially along the travel direction from origin to destination', () => {
    const places = service.findCorridorPlaces(mumbaiPuneQuery);
    expect(places.length).toBeGreaterThanOrEqual(2);

    let prevDist = -1;
    places.forEach((place) => {
      const dist = service.haversineDistanceKm(
        mumbaiPuneQuery.originLat,
        mumbaiPuneQuery.originLng,
        place.location.latitude,
        place.location.longitude
      );
      expect(dist).toBeGreaterThanOrEqual(prevDist);
      prevDist = dist;
    });
  });

  it('should return an empty list gracefully for routes far away with zero matches', () => {
    // Port Blair to Nicobar coordinates
    const remoteQuery = {
      originLat: 11.6234,
      originLng: 92.7265,
      destLat: 9.1550,
      destLng: 92.7560,
      maxDetourKm: 15,
    };

    const places = service.findCorridorPlaces(remoteQuery);
    expect(places).toEqual([]);
  });
});

const CHARGER_KEYS = ['hasEvCharger', 'evChargerDetails'];
const claimsCharger = (p: HighwayPlaceDto) => p.hasEvCharger === true || p.amenities.includes('EV_CHARGING');
const seedById = new Map(HIGHWAY_PLACES_SEED.map((p) => [p.id, p]));
/** One query per seed record, at its own location, so together they reach every seed place. */
const ALL_PLACES_QUERIES = HIGHWAY_PLACES_SEED.map(({ location: { latitude, longitude } }) => ({
  originLat: latitude,
  originLng: longitude,
  destLat: latitude,
  destLng: longitude,
  minRating: 0,
  maxDetourKm: 1,
}));
/** Results of the pre-DEC-053 service (HEAD 8819385) for these queries, checked side by side before the change. */
const MUMBAI_PUNE_ORDER = [
  'Tiger’s Leap & Sunset Valley Lookout',
  'Rama Krishna Pure Veg Family Restaurant',
  'Fariyas Resort & Hill Spa',
  'Kinara Village Dhaba',
  'Sunny Da Dhaba',
];
const MUMBAI_PUNE_CLEAN_WASHROOM_ORDER = MUMBAI_PUNE_ORDER.slice(1);

describe('Runtime places carry no unverified charger claim (DEC-053)', () => {
  const service = new PlacesService(HIGHWAY_PLACES_SEED);
  const served = () => {
    const byId = new Map(ALL_PLACES_QUERIES.flatMap((q) => service.findCorridorPlaces(q)).map((p) => [p.id, p]));
    return [...byId.values()];
  };

  it('serves every seed place, so the checks below cover the whole seed', () => {
    expect(served().map((p) => p.id).sort()).toEqual(HIGHWAY_PLACES_SEED.map((p) => p.id).sort());
    // The seed itself still holds the claims (it is unchanged), and records without one.
    expect(HIGHWAY_PLACES_SEED.some((p) => p.hasEvCharger)).toBe(true);
    expect(HIGHWAY_PLACES_SEED.some((p) => p.amenities.includes('EV_CHARGING'))).toBe(true);
    expect(HIGHWAY_PLACES_SEED.some((p) => !claimsCharger(p))).toBe(true);
  });

  it('exposes no charger field or EV_CHARGING amenity, and every place passes the strict runtime schema', () => {
    for (const place of served()) {
      for (const key of CHARGER_KEYS) expect(Object.keys(place)).not.toContain(key);
      expect(place.amenities as string[]).not.toContain('EV_CHARGING');
      expect(CorridorPlaceDtoSchema.safeParse(place).success).toBe(true);
    }
  });

  it('withholds the description (null) of every charger-flagged record and keeps every other one unchanged', () => {
    for (const place of served()) {
      const source = seedById.get(place.id);
      expect(source).toBeDefined();
      if (!source) continue;
      expect(place.description).toBe(claimsCharger(source) ? null : source.description);
      // The other amenities survive, in order.
      expect(place.amenities).toEqual(source.amenities.filter((a) => a !== 'EV_CHARGING'));
    }
  });

  it('never serves a seed charger detail or a charger-bearing description', () => {
    const body = JSON.stringify(served());
    for (const source of HIGHWAY_PLACES_SEED) {
      if (source.evChargerDetails) expect(body).not.toContain(source.evChargerDetails);
      if (claimsCharger(source)) expect(body).not.toContain(source.description);
    }
  });

  it('withholds the description for either indicator on its own (mutated seed records)', () => {
    const base = HIGHWAY_PLACES_SEED.find((p) => !claimsCharger(p));
    expect(base).toBeDefined();
    if (!base) return;
    const unsafeText = 'Test claim: 60 kW CCS2 charger on site, always available.';
    const flagOnly: HighwayPlaceDto = { ...base, id: 'flag-only', hasEvCharger: true, description: unsafeText };
    const amenityOnly: HighwayPlaceDto = {
      ...base,
      id: 'amenity-only',
      hasEvCharger: false,
      amenities: [...base.amenities, 'EV_CHARGING'],
      description: unsafeText,
    };
    const detailsOnly: HighwayPlaceDto = { ...base, id: 'details-only', evChargerDetails: 'Test 60 kW CCS2' };

    expect(toCorridorPlace(flagOnly).description).toBeNull();
    expect(toCorridorPlace(amenityOnly)).toMatchObject({ description: null, amenities: base.amenities });
    // Neither indicator: the description is kept; the details field is dropped all the same.
    const kept = toCorridorPlace(detailsOnly);
    expect(kept.description).toBe(base.description);
    expect(Object.keys(kept)).not.toContain('evChargerDetails');

    // Through the service, the unsafe text cannot pass through unchanged.
    const { latitude, longitude } = base.location;
    const out = new PlacesService([flagOnly, amenityOnly]).findCorridorPlaces({
      originLat: latitude,
      originLng: longitude,
      destLat: latitude,
      destLng: longitude,
      minRating: 0,
      maxDetourKm: 1,
    });
    expect(out.map((p) => p.id).sort()).toEqual(['amenity-only', 'flag-only']);
    expect(JSON.stringify(out)).not.toContain(unsafeText);
  });

  it('builds the DTO field by field: an unknown key on a source record is not passed through', () => {
    const withExtra = { ...HIGHWAY_PLACES_SEED[0], chargerNetwork: 'Test Network' } as HighwayPlaceDto;
    expect(Object.keys(toCorridorPlace(withExtra))).not.toContain('chargerNetwork');
  });

  it('keeps the existing filters and the origin-to-destination order', () => {
    // minRating 3.8 is the schema default, as the HTTP path applies it.
    const query = { originLat: 19.076, originLng: 72.8777, destLat: 18.5204, destLng: 73.8567, maxDetourKm: 25, minRating: 3.8 };
    expect(service.findCorridorPlaces(query).map((p) => p.name)).toEqual(MUMBAI_PUNE_ORDER);
    expect(service.findCorridorPlaces({ ...query, cleanWashroomOnly: true }).map((p) => p.name)).toEqual(
      MUMBAI_PUNE_CLEAN_WASHROOM_ORDER
    );
    expect(service.findCorridorPlaces({ ...query, dietary: 'PURE_VEG' }).map((p) => p.name)).toEqual([
      'Rama Krishna Pure Veg Family Restaurant',
    ]);
  });
});

describe('GET /api/v1/places/corridor', () => {
  let app: Express;
  beforeAll(() => {
    app = createApp();
  });
  // R1-G4 (D1): seed places are served only in explicit demo mode (production: 503, see
  // corridor-sources.test.ts).
  const configuredDemoMode = config.DEMO_MODE;
  beforeEach(() => {
    config.DEMO_MODE = true;
  });
  afterEach(() => {
    config.DEMO_MODE = configuredDemoMode;
  });
  const query = 'originLat=19.076&originLng=72.8777&destLat=18.5204&destLng=73.8567&maxDetourKm=25';

  it('returns runtime places with no charger field, EV_CHARGING amenity or charger description', async () => {
    const res = await request(app).get(`/api/v1/places/corridor?${query}`);
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect((res.body.data as { name: string }[]).map((p) => p.name)).toEqual(MUMBAI_PUNE_ORDER);
    for (const place of res.body.data as Record<string, unknown>[]) {
      expect(CorridorPlaceDtoSchema.safeParse(place).success).toBe(true);
      for (const key of CHARGER_KEYS) expect(Object.keys(place)).not.toContain(key);
      const source = seedById.get(String(place.id));
      expect(source).toBeDefined();
      if (source) expect(place.description).toBe(claimsCharger(source) ? null : source.description);
    }
  });

  it.each(['true', 'false'])('rejects hasEvCharger=%s with HTTP 400 VALIDATION_ERROR', async (value) => {
    const res = await request(app).get(`/api/v1/places/corridor?${query}&hasEvCharger=${value}`);
    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.data).toBeUndefined();
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details).toEqual([
      expect.objectContaining({ field: 'hasEvCharger', message: expect.stringMatching(/not supported/) }),
    ]);
  });

  it('rejects an empty or repeated hasEvCharger with HTTP 400 as well', async () => {
    for (const extra of ['hasEvCharger=', 'hasEvCharger=true&hasEvCharger=false']) {
      const res = await request(app).get(`/api/v1/places/corridor?${query}&${extra}`);
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    }
  });
});
