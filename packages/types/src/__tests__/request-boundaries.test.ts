import { describe, expect, it } from 'vitest';
import {
  batteryLogIngestSchema, CompleteTripSchema, CorridorPlacesQuerySchema, CorridorSafetyQuerySchema,
  PlanItineraryRequestSchema, PostTripSummaryQuerySchema, stationFilterQuerySchema,
} from '../index.js';

describe('geographic request boundaries', () => {
  const corridor = { originLat: '0', originLng: '0', destLat: '90', destLng: '-180' };

  it.each(['', '   ', '91', '1e999', null, false, ['0']].map((value) => ({ value })))(
    'rejects a non-geographic latitude $value for corridor and station requests', ({ value }) => {
      const query = { ...corridor, originLat: value };
      expect(CorridorPlacesQuerySchema.safeParse(query).success).toBe(false);
      expect(CorridorSafetyQuerySchema.safeParse(query).success).toBe(false);
      expect(stationFilterQuerySchema.safeParse({ latitude: value, longitude: '0' }).success).toBe(false);
    },
  );

  it('keeps zero coordinates and accepts inclusive geographic boundaries', () => {
    for (const schema of [CorridorPlacesQuerySchema, CorridorSafetyQuerySchema]) {
      expect(schema.parse(corridor)).toMatchObject({ originLat: 0, originLng: 0, destLat: 90, destLng: -180 });
      expect(schema.safeParse({ ...corridor, destLng: '181' }).success).toBe(false);
    }
    expect(stationFilterQuerySchema.parse({ latitude: '0', longitude: '0' })).toMatchObject({ latitude: 0, longitude: 0 });
  });

  it('rejects impossible and non-finite itinerary coordinates', () => {
    const origin = { name: 'Origin', latitude: 0, longitude: 0 };
    const destination = { name: 'Destination', latitude: 90, longitude: 180 };
    expect(PlanItineraryRequestSchema.safeParse({ origin, destination }).success).toBe(true);
    expect(PlanItineraryRequestSchema.safeParse({ origin: { ...origin, latitude: Infinity }, destination }).success).toBe(false);
    expect(PlanItineraryRequestSchema.safeParse({ origin, destination: { ...destination, longitude: 181 } }).success).toBe(false);
  });
});

describe('known and unknown measurements', () => {
  it('keeps explicit zero, omits unknowns and rejects blank summary numbers', () => {
    expect(PostTripSummaryQuerySchema.parse({ energyUsedKwh: '0' })).toEqual({ energyUsedKwh: 0 });
    expect(PostTripSummaryQuerySchema.parse({})).toEqual({});
    expect(PostTripSummaryQuerySchema.safeParse({ energyUsedKwh: ' ' }).success).toBe(false);
    expect(CompleteTripSchema.safeParse({ tripId: 'record', distanceKm: 0, durationMinutes: 1.5 }).success).toBe(false);
  });

  it('rejects a fast-charge count above total cycles while keeping a recorded zero', () => {
    const log = { sohPercent: 90, avgTemperatureC: 30, totalChargeCycles: 0 };
    expect(batteryLogIngestSchema.safeParse({ ...log, fastChargeCount: 1 }).success).toBe(false);
    expect(batteryLogIngestSchema.parse({ ...log, fastChargeCount: 0 }).fastChargeCount).toBe(0);
  });
});
