import { describe, it, expect } from 'vitest';
import { tripIntentSchema, TripIntentRequest } from '@safarai/types';

describe('TripIntentSchema Validation Tests (Phase 2)', () => {
  it('should successfully parse a valid EV TripIntentRequest', () => {
    const validEvPayload: TripIntentRequest = {
      mode: 'EV',
      origin: {
        name: 'Mumbai, Maharashtra',
        latitude: 19.076,
        longitude: 72.8777,
      },
      destination: {
        name: 'Panaji, Goa',
        latitude: 15.2993,
        longitude: 74.124,
      },
      startDate: '2026-09-10',
      durationDays: 3,
      groupType: 'COUPLE',
      travelerCount: 2,
      budgetTier: 'BALANCED',
      dietaryPreferences: ['LOCAL_FLAVORS', 'PURE_VEG'],
      interests: ['NATURE', 'BEACHES'],
      evParams: {
        vehicleModel: 'Tata Nexon EV Max',
        batteryCapacityKwh: 40.5,
        startingSocPercent: 90,
        targetArrivalSocPercent: 15,
        acComfortLevel: 'NORMAL',
      },
    };

    const parsed = tripIntentSchema.parse(validEvPayload);
    expect(parsed.mode).toBe('EV');
    expect(parsed.durationDays).toBe(3);
    expect(parsed.evParams?.startingSocPercent).toBe(90);
  });

  it('should successfully parse a valid Petrol/Tourist TripIntentRequest', () => {
    const validPetrolPayload: TripIntentRequest = {
      mode: 'PETROL',
      origin: {
        name: 'New Delhi, Delhi',
        latitude: 28.6139,
        longitude: 77.209,
      },
      destination: {
        name: 'Jaipur, Rajasthan',
        latitude: 26.9124,
        longitude: 75.7873,
      },
      startDate: '2026-09-12',
      durationDays: 2,
      groupType: 'FAMILY',
      travelerCount: 4,
      budgetTier: 'LUXURY',
      dietaryPreferences: ['LOCAL_FLAVORS'],
      interests: ['HERITAGE', 'FOOD'],
      touristParams: {
        vehicleFuelType: 'PETROL',
        fuelMileageKmpl: 15.5,
        travelPace: 'BALANCED',
        scenicCorridorPreference: 'COASTAL',
      },
    };

    const parsed = tripIntentSchema.parse(validPetrolPayload);
    expect(parsed.mode).toBe('PETROL');
    expect(parsed.travelerCount).toBe(4);
    expect(parsed.touristParams?.vehicleFuelType).toBe('PETROL');
  });

  it('should reject invalid coordinates outside globe bounds', () => {
    const invalidCoords = {
      mode: 'EV',
      origin: { name: 'Invalid', latitude: 195, longitude: 72.8 },
      destination: { name: 'Goa', latitude: 15.2, longitude: 74.1 },
      startDate: '2026-09-10',
      durationDays: 2,
      groupType: 'SOLO',
      travelerCount: 1,
      budgetTier: 'BUDGET',
      dietaryPreferences: ['ANY'],
      interests: ['NATURE'],
    };

    expect(() => tripIntentSchema.parse(invalidCoords)).toThrow();
  });

  it('should reject out-of-range duration (> 7 days)', () => {
    const invalidDuration = {
      mode: 'PETROL',
      origin: { name: 'Mumbai', latitude: 19.0, longitude: 72.8 },
      destination: { name: 'Goa', latitude: 15.2, longitude: 74.1 },
      startDate: '2026-09-10',
      durationDays: 14, // Max allowed in wizard is 7
      groupType: 'FRIENDS',
      travelerCount: 4,
      budgetTier: 'BUDGET',
      dietaryPreferences: ['LOCAL_FLAVORS'],
      interests: ['ADVENTURE'],
    };

    expect(() => tripIntentSchema.parse(invalidDuration)).toThrow();
  });
});
