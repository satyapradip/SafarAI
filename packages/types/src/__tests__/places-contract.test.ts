import { describe, it, expect } from 'vitest';
import {
  CorridorPlaceDtoSchema,
  CorridorPlacesQuerySchema,
  HighwayPlaceSchema,
  PlaceAmenityTagSchema,
  corridorPlaceSchema,
} from '../index.js';
import { corridorPlace } from './plan-fixtures.js';

/**
 * DEC-053: runtime place output carries no unverified EV charger claim. Test data only (not a real place).
 */
const place = () => ({
  id: 'test-place-1',
  name: 'Test Dhaba',
  category: 'DHABA' as const,
  highway: 'NH 48',
  corridor: 'Test Corridor',
  location: { latitude: 18.7, longitude: 73.4, address: 'Test address' },
  rating: 4.3,
  reviewCount: 120,
  cleanlinessScore: 4.1,
  dietary: 'PURE_VEG' as const,
  amenities: ['CLEAN_WASHROOM', 'PARKING'] as ('CLEAN_WASHROOM' | 'PARKING')[],
  photoUrl: 'https://example.invalid/photo.jpg',
  priceRange: 'MODERATE' as const,
  avgDetourMinutes: 2,
  detourDistanceKm: 0.5,
  description: 'Roadside dhaba (test data).',
  // R1-G4 (D1): every runtime place is labelled demo seed data.
  dataOrigin: 'DEMO_SEED' as const,
});

describe('CorridorPlaceDtoSchema (runtime place output, DEC-053)', () => {
  it('accepts a place with legitimate non-charging amenities and existing fields', () => {
    const parsed = CorridorPlaceDtoSchema.parse({ ...place(), specialtyDishes: ['Thali'] });
    expect(parsed.amenities).toEqual(['CLEAN_WASHROOM', 'PARKING']);
    expect(parsed.specialtyDishes).toEqual(['Thali']);
  });

  it('requires the DEMO_SEED origin label: an unlabelled or "verified" place is rejected (R1-G4)', () => {
    const { dataOrigin: _origin, ...unlabelled } = place();
    void _origin;
    expect(CorridorPlaceDtoSchema.safeParse(unlabelled).success).toBe(false);
    expect(CorridorPlaceDtoSchema.safeParse({ ...place(), dataOrigin: 'VERIFIED' }).success).toBe(false);
  });

  it('accepts a null (UNKNOWN) description', () => {
    expect(CorridorPlaceDtoSchema.parse({ ...place(), description: null }).description).toBeNull();
  });

  it('rejects hasEvCharger instead of ignoring it', () => {
    expect(CorridorPlaceDtoSchema.safeParse({ ...place(), hasEvCharger: true }).success).toBe(false);
    expect(CorridorPlaceDtoSchema.safeParse({ ...place(), hasEvCharger: false }).success).toBe(false);
  });

  it('rejects evChargerDetails', () => {
    expect(CorridorPlaceDtoSchema.safeParse({ ...place(), evChargerDetails: '60 kW CCS2' }).success).toBe(false);
  });

  it('rejects an EV_CHARGING amenity', () => {
    expect(CorridorPlaceDtoSchema.safeParse({ ...place(), amenities: ['PARKING', 'EV_CHARGING'] }).success).toBe(false);
    expect(PlaceAmenityTagSchema.safeParse('EV_CHARGING').success).toBe(false);
    expect(PlaceAmenityTagSchema.safeParse('CLEAN_WASHROOM').success).toBe(true);
  });

  it('still requires a description key (null, not absent)', () => {
    const { description: _omitted, ...withoutDescription } = place();
    void _omitted;
    expect(CorridorPlaceDtoSchema.safeParse(withoutDescription).success).toBe(false);
  });

  it('is a different contract from the canonical corridorPlaceSchema: neither shape parses as the other', () => {
    expect(corridorPlaceSchema.safeParse(corridorPlace(1, 'HOTEL')).success).toBe(true);
    expect(CorridorPlaceDtoSchema.safeParse(corridorPlace(1, 'HOTEL')).success).toBe(false);
    expect(corridorPlaceSchema.safeParse(place()).success).toBe(false);
  });
});

describe('HighwayPlaceSchema (seed-facing, unchanged seed)', () => {
  it('still represents a seed record with its unverified charger fields', () => {
    const seedRecord = {
      ...place(),
      hasEvCharger: true,
      evChargerDetails: 'test charger text',
      amenities: ['PARKING', 'EV_CHARGING'],
    };
    expect(HighwayPlaceSchema.parse(seedRecord)).toMatchObject({ hasEvCharger: true, amenities: ['PARKING', 'EV_CHARGING'] });
    // ... and that record is not a runtime place.
    expect(CorridorPlaceDtoSchema.safeParse(seedRecord).success).toBe(false);
  });
});

describe('CorridorPlacesQuerySchema: the obsolete hasEvCharger filter (DEC-053)', () => {
  const query = { originLat: '19', originLng: '72.8', destLat: '18.5', destLng: '73.8' };

  it('accepts a query without hasEvCharger, keeping the other filters', () => {
    const parsed = CorridorPlacesQuerySchema.parse({ ...query, cleanWashroomOnly: 'true', dietary: 'PURE_VEG' });
    expect(parsed).toMatchObject({ cleanWashroomOnly: true, dietary: 'PURE_VEG' });
  });

  it.each(['true', 'false', true, false, ''])('rejects hasEvCharger=%j with a clear message', (value) => {
    const result = CorridorPlacesQuerySchema.safeParse({ ...query, hasEvCharger: value });
    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.error.issues[0].path).toEqual(['hasEvCharger']);
    expect(result.error.issues[0].message).toMatch(/not supported.*no verified EV charger facts/);
  });
});
