import { describe, it, expect } from 'vitest';
import { routeResultSchema, routeStepSchema, routeRequestSchema } from '../index.js';
import { routeResult } from './plan-fixtures.js';

describe('RouteResult', () => {
  it('accepts a provider route with geometry, SI metrics, steps and provenance', () => {
    const parsed = routeResultSchema.parse(routeResult());
    expect(parsed.distanceMeters).toBe(10_000);
    expect(parsed.durationSeconds).toBe(900);
    expect(parsed.legs[0].steps).toHaveLength(2);
    expect(parsed.provenance.sourceType).toBe('COMMERCIAL_API');
  });

  it('keeps missing road name and instruction as null and accepts an UNKNOWN maneuver', () => {
    const step = routeResultSchema.parse(routeResult()).legs[0].steps[1];
    expect(step.roadName).toBeNull();
    expect(step.instruction).toBeNull();
    expect(step.maneuver.type).toBe('UNKNOWN');
  });

  it('rejects empty strings as road names (no placeholders)', () => {
    const step = { ...routeResult().legs[0].steps[0], roadName: '' };
    expect(routeStepSchema.safeParse(step).success).toBe(false);
  });

  it('requires provenance', () => {
    const withoutProvenance: Record<string, unknown> = { ...routeResult() };
    delete withoutProvenance.provenance;
    expect(routeResultSchema.safeParse(withoutProvenance).success).toBe(false);
  });

  it('rejects invalid geometry', () => {
    const r = routeResult();
    expect(routeResultSchema.safeParse({ ...r, geometry: { ...r.geometry, coordinates: [[77, 12]] } }).success).toBe(false);
    // Latitude/longitude swapped out of range.
    expect(
      routeResultSchema.safeParse({ ...r, geometry: { ...r.geometry, coordinates: [[12, 200], [12.1, 77]] } }).success,
    ).toBe(false);
    // Geometry outside the declared bounds.
    expect(routeResultSchema.safeParse({ ...r, bounds: [77.0, 12.0, 77.05, 12.03] }).success).toBe(false);
  });

  it('rejects invalid metrics', () => {
    const r = routeResult();
    expect(routeResultSchema.safeParse({ ...r, distanceMeters: -1 }).success).toBe(false);
    expect(routeResultSchema.safeParse({ ...r, durationSeconds: 1.5 }).success).toBe(false);
    expect(routeResultSchema.safeParse({ ...r, legs: [] }).success).toBe(false);
  });

  it('carries no SOC, battery, charging, weather or place fields', () => {
    expect(routeResultSchema.safeParse({ ...routeResult(), startingSocPercent: 80 }).success).toBe(false);
    expect(routeResultSchema.safeParse({ ...routeResult(), chargingStops: [] }).success).toBe(false);
  });

  it('a route request assumes no profile', () => {
    const req = routeRequestSchema.parse({
      origin: { name: 'Test Origin', latitude: 12, longitude: 77 },
      destination: { name: 'Test Destination', latitude: 12.06, longitude: 77.1 },
    });
    expect(req.profile).toBeUndefined();
  });
});
