import { describe, it, expect } from 'vitest';
import {
  isNewerTripLocation,
  isNewerTripState,
  liveTransitionsFrom,
  startLiveTripRequestSchema,
  straightLineKm,
  tripLocationRequestSchema,
  tripTransitionRequestSchema,
} from '../index.js';

describe('live trip contract (DEC-068)', () => {
  it('client-requestable transitions follow ARCHITECTURE §37', () => {
    expect(liveTransitionsFrom('PLANNED')).toEqual(['ACTIVE', 'CANCELLED']);
    expect(liveTransitionsFrom('ACTIVE')).toEqual(['PAUSED', 'COMPLETED']);
    expect(liveTransitionsFrom('PAUSED')).toEqual(['ACTIVE', 'CANCELLED']);
    expect(liveTransitionsFrom('COMPLETED')).toEqual([]);
    expect(liveTransitionsFrom('CANCELLED')).toEqual([]);
    // Planning states are not client targets.
    expect(liveTransitionsFrom('PLANNING')).toEqual([]);
  });

  it('request schemas are strict: no client-supplied owner', () => {
    expect(startLiveTripRequestSchema.safeParse({ intentSessionId: 'intent_11111111-1111-4111-8111-111111111111', userId: 'x' }).success).toBe(false);
    expect(tripTransitionRequestSchema.safeParse({ to: 'ACTIVE', expectedVersion: 0, userId: 'x' }).success).toBe(false);
    expect(
      tripLocationRequestSchema.safeParse({ latitude: 1, longitude: 1, accuracyM: 5, recordedAt: '2026-11-02T10:00:00Z', tripId: 'x' }).success
    ).toBe(false);
  });

  it('location validation: ranges, positive bounded accuracy, ISO time with offset', () => {
    const ok = { latitude: 18.5, longitude: 73.8, accuracyM: 10, recordedAt: '2026-11-02T10:00:00+05:30' };
    expect(tripLocationRequestSchema.safeParse(ok).success).toBe(true);
    for (const bad of [
      { ...ok, latitude: 90.01 },
      { ...ok, longitude: 180.01 },
      { ...ok, accuracyM: 0 },
      { ...ok, accuracyM: 1001 },
      { ...ok, latitude: Number.NaN },
      { ...ok, recordedAt: '2026-11-02' },
    ]) {
      expect(tripLocationRequestSchema.safeParse(bad).success).toBe(false);
    }
  });

  it('straight-line distance is a great-circle distance', () => {
    expect(straightLineKm({ latitude: 0, longitude: 0 }, { latitude: 0, longitude: 1 })).toBeCloseTo(111.2, 0);
    expect(straightLineKm({ latitude: 18.5, longitude: 73.8 }, { latitude: 18.5, longitude: 73.8 })).toBe(0);
  });

  it('drops duplicate and out-of-order events', () => {
    expect(isNewerTripState(null, { stateVersion: 0 })).toBe(true);
    expect(isNewerTripState({ stateVersion: 2 }, { stateVersion: 2 })).toBe(false);
    expect(isNewerTripState({ stateVersion: 2 }, { stateVersion: 1 })).toBe(false);
    expect(isNewerTripState({ stateVersion: 2 }, { stateVersion: 3 })).toBe(true);
    const held = { recordedAt: '2026-11-02T10:00:05Z' };
    expect(isNewerTripLocation(held, { recordedAt: '2026-11-02T10:00:05Z' })).toBe(false);
    expect(isNewerTripLocation(held, { recordedAt: '2026-11-02T10:00:04Z' })).toBe(false);
    expect(isNewerTripLocation(held, { recordedAt: '2026-11-02T10:00:06Z' })).toBe(true);
  });
});
