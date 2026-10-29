import { describe, it, expect } from 'vitest';
import {
  corridorPlaceSchema,
  corridorPlacesSchema,
  corridorWeatherSchema,
  safetyAdvisorySchema,
  weatherSnapshotSchema,
} from '../index.js';
import { advisory, corridorPlace, weatherCheckpoint } from './plan-fixtures.js';

describe('Corridor places', () => {
  it('has a single source of truth for the place type: a canonical category', () => {
    const place = corridorPlaceSchema.parse(corridorPlace(1, 'HOTEL'));
    expect(place.place.category).toBe('HOTEL');
    // The former separate `type` field no longer exists, so type and category cannot disagree.
    expect(corridorPlaceSchema.safeParse({ ...corridorPlace(1, 'HOTEL'), type: 'CAFE' }).success).toBe(false);
  });

  it('rejects a provider category that is not a canonical place type', () => {
    const p = corridorPlace(1, 'HOTEL');
    expect(corridorPlaceSchema.safeParse({ ...p, place: { ...p.place, category: 'lodging' } }).success).toBe(false);
  });

  it('rejects unknown keys in nested place, location and provenance (strict)', () => {
    const p = corridorPlace(1, 'HOTEL');
    expect(corridorPlaceSchema.safeParse({ ...p, place: { ...p.place, rating: 4.9 } }).success).toBe(false);
    expect(corridorPlaceSchema.safeParse({ ...p, place: { ...p.place, location: { ...p.place.location, alt: 5 } } }).success).toBe(
      false,
    );
    expect(
      corridorPlaceSchema.safeParse({ ...p, place: { ...p.place, provenance: { ...p.place.provenance, extra: 1 } } }).success,
    ).toBe(false);
  });

  it('rejects duplicate places', () => {
    expect(corridorPlacesSchema.safeParse({ places: [corridorPlace(1, 'HOTEL'), corridorPlace(1, 'HOTEL')] }).success).toBe(false);
  });
});

describe('Corridor weather', () => {
  it('identifies checkpoints by a stable, unique id', () => {
    expect(corridorWeatherSchema.safeParse({ checkpoints: [weatherCheckpoint('a'), weatherCheckpoint('b')], unavailableCheckpointCount: 0 }).success).toBe(true);
    expect(corridorWeatherSchema.safeParse({ checkpoints: [weatherCheckpoint('a'), weatherCheckpoint('a')], unavailableCheckpointCount: 0 }).success).toBe(false);
    const noId: Record<string, unknown> = weatherCheckpoint();
    delete noId.id;
    expect(corridorWeatherSchema.safeParse({ checkpoints: [noId], unavailableCheckpointCount: 0 }).success).toBe(false);
  });

  it('bounds precipitation probability to 0..100 and keeps an unreported value null', () => {
    const forecast = weatherCheckpoint().forecast;
    for (const ok of [0, 55.5, 100, null]) {
      expect(weatherSnapshotSchema.safeParse({ ...forecast, precipitationProbabilityPercent: ok }).success, String(ok)).toBe(true);
    }
    for (const bad of [-1, 100.1, 150]) {
      expect(weatherSnapshotSchema.safeParse({ ...forecast, precipitationProbabilityPercent: bad }).success, String(bad)).toBe(false);
    }
    const missing: Record<string, unknown> = { ...forecast };
    delete missing.precipitationProbabilityPercent;
    expect(weatherSnapshotSchema.safeParse(missing).success).toBe(false);
  });

  it('rejects unknown keys in an embedded forecast (strict)', () => {
    const c = weatherCheckpoint();
    expect(
      corridorWeatherSchema.safeParse({ checkpoints: [{ ...c, forecast: { ...c.forecast, uvIndex: 7 } }], unavailableCheckpointCount: 0 })
        .success,
    ).toBe(false);
  });
});

describe('Safety advisories', () => {
  it('rejects unknown keys in an embedded location (strict)', () => {
    expect(safetyAdvisorySchema.safeParse({ ...advisory(), location: { latitude: 12, longitude: 77, note: 'x' } }).success).toBe(
      false,
    );
  });
});
