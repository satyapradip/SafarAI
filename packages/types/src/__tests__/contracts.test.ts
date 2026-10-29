import { describe, it, expect } from 'vitest';
import { z } from 'zod';
import {
  apiResponseSchema,
  apiMetaSchema,
  provenanceSchema,
  evaluateFreshness,
  stationAvailabilitySchema,
  weatherSnapshotSchema,
  placeSchema,
  persistedRouteSchema,
  TurnByTurnManeuverSchema,
  vehicleSchema,
  userSchema,
} from '../index.js';

const NOW = new Date('2026-01-01T12:00:00.000Z');
const meta = { requestId: 'req-1', timestamp: NOW.toISOString() };
const prov = { sourceType: 'USER_REPORTED', sourceName: 'test', fetchedAt: NOW.toISOString() };
const uuid = '00000000-0000-4000-8000-000000000001';

describe('API envelope', () => {
  const schema = apiResponseSchema(z.object({ ok: z.boolean() }));

  it('accepts a success envelope with meta', () => {
    expect(schema.safeParse({ success: true, data: { ok: true }, meta }).success).toBe(true);
  });
  it('accepts an error envelope with meta', () => {
    expect(
      schema.safeParse({ success: false, error: { code: 'X', message: 'm' }, meta }).success,
    ).toBe(true);
  });
  it('rejects a body without meta (no competing legacy format)', () => {
    expect(schema.safeParse({ success: true, data: { ok: true } }).success).toBe(false);
  });
  it('rejects a success body carrying an error and vice versa', () => {
    expect(schema.safeParse({ success: true, error: { code: 'X', message: 'm' }, meta }).success).toBe(false);
    expect(schema.safeParse({ success: false, data: { ok: true }, meta }).success).toBe(false);
  });
  it('requires requestId and an ISO timestamp', () => {
    expect(apiMetaSchema.safeParse({ requestId: '', timestamp: NOW.toISOString() }).success).toBe(false);
    expect(apiMetaSchema.safeParse({ requestId: 'a', timestamp: 'yesterday' }).success).toBe(false);
  });
});

describe('provenance & freshness', () => {
  it('requires sourceType, sourceName and fetchedAt', () => {
    expect(provenanceSchema.safeParse(prov).success).toBe(true);
    expect(provenanceSchema.safeParse({ ...prov, sourceType: 'MADE_UP' }).success).toBe(false);
    expect(provenanceSchema.safeParse({ sourceType: 'OCPI', sourceName: 'x' }).success).toBe(false);
  });
  it('is UNKNOWN without provenance', () => {
    expect(evaluateFreshness(null, NOW)).toBe('UNKNOWN');
    expect(evaluateFreshness(undefined, NOW)).toBe('UNKNOWN');
  });
  it('is EXPIRED once expiresAt has passed', () => {
    expect(evaluateFreshness({ ...prov, expiresAt: '2026-01-01T11:00:00.000Z' }, NOW)).toBe('EXPIRED');
  });
  it('is STALE past the stale window and FRESH within it', () => {
    const p = { ...prov, observedAt: '2026-01-01T11:50:00.000Z' };
    expect(evaluateFreshness(p, NOW, 5 * 60_000)).toBe('STALE');
    expect(evaluateFreshness(p, NOW, 30 * 60_000)).toBe('FRESH');
  });
});

describe('UNKNOWN semantics', () => {
  it('station availability allows null counts and UNKNOWN state', () => {
    const r = stationAvailabilitySchema.safeParse({
      state: 'UNKNOWN',
      availableCount: null,
      totalCount: null,
      freshness: 'UNKNOWN',
      provenance: null,
    });
    expect(r.success).toBe(true);
  });
  it('rejects negative counts and invalid states', () => {
    const base = { state: 'AVAILABLE', availableCount: 1, totalCount: 2, freshness: 'FRESH', provenance: null };
    expect(stationAvailabilitySchema.safeParse({ ...base, availableCount: -1 }).success).toBe(false);
    expect(stationAvailabilitySchema.safeParse({ ...base, state: 'FREE' }).success).toBe(false);
  });
  it('weather measurements are nullable, never defaulted to 0', () => {
    const r = weatherSnapshotSchema.parse({
      latitude: 12,
      longitude: 77,
      forecastFor: NOW.toISOString(),
      temperatureC: null,
      precipitationMm: null,
      precipitationProbabilityPercent: null,
      windSpeedKmh: null,
      conditionCode: null,
      freshness: 'UNKNOWN',
      provenance: prov,
    });
    expect(r.temperatureC).toBeNull();
    expect(r.precipitationProbabilityPercent).toBeNull();
  });
});

describe('entity schemas', () => {
  it('place rejects out-of-range coordinates', () => {
    const base = {
      id: uuid, provider: 'p', providerPlaceId: '1', name: 'n', category: 'c',
      location: { latitude: 12, longitude: 77 }, provenance: prov,
    };
    expect(placeSchema.safeParse(base).success).toBe(true);
    expect(placeSchema.safeParse({ ...base, location: { latitude: 91, longitude: 77 } }).success).toBe(false);
  });
  it('persisted route requires provenance and non-negative metrics', () => {
    const base = {
      id: uuid, tripId: uuid, provider: 'p',
      origin: { latitude: 1, longitude: 1 }, destination: { latitude: 2, longitude: 2 },
      distanceMeters: 100, durationSeconds: 10, isSelected: true, provenance: prov,
      createdAt: NOW.toISOString(),
    };
    expect(persistedRouteSchema.safeParse(base).success).toBe(true);
    expect(persistedRouteSchema.safeParse({ ...base, distanceMeters: -1 }).success).toBe(false);
    expect(persistedRouteSchema.safeParse({ ...base, provenance: undefined }).success).toBe(false);
  });
  it('vehicle and user schemas validate core fields', () => {
    expect(
      vehicleSchema.safeParse({
        id: uuid, userId: uuid, make: 'm', model: 'x', year: 2024, batteryCapacityKwh: 40,
        usableCapacityKwh: 38, currentSocPercent: 80, preferredConnector: 'CCS2',
        baseConsumptionKwhKm: 0.15, odometerKm: 0, createdAt: NOW.toISOString(), updatedAt: NOW.toISOString(),
      }).success,
    ).toBe(true);
    expect(userSchema.safeParse({ id: uuid, name: 'a', email: 'bad', role: 'TRAVELER', createdAt: NOW.toISOString(), updatedAt: NOW.toISOString() }).success).toBe(false);
  });
});

describe('TurnByTurnManeuverSchema (Live HUD, DEC-048)', () => {
  it('keeps missing provider text null and accepts UNKNOWN; placeholders are not required', () => {
    expect(
      TurnByTurnManeuverSchema.safeParse({ instruction: null, maneuverType: 'UNKNOWN', distanceMeters: 0, roadName: null }).success,
    ).toBe(true);
    expect(
      TurnByTurnManeuverSchema.safeParse({ instruction: 'Turn left', maneuverType: 'TURN_LEFT', distanceMeters: 120, roadName: 'Test Rd' }).success,
    ).toBe(true);
    // Absent is not the same as unknown: the fields must be present (null when unknown).
    expect(TurnByTurnManeuverSchema.safeParse({ maneuverType: 'STRAIGHT', distanceMeters: 1 }).success).toBe(false);
    expect(TurnByTurnManeuverSchema.safeParse({ instruction: null, maneuverType: 'SIDEWAYS', distanceMeters: 1, roadName: null }).success).toBe(false);
  });
});
