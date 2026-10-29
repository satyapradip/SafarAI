import { describe, it, expect } from 'vitest';
import {
  DRIVE_TIME_UNKNOWN,
  ROUGH_DISTANCE_EXPLANATION,
  ROUGH_DISTANCE_LABEL,
  ROUGH_ROAD_FACTOR,
  greatCircleKm,
  roughRoadDistanceKm,
} from './trip-estimates';

// Phase 1: the wizard's distance preview is a labelled rough estimate and there is no drive time
// before the route is planned (previously distance / 60 km/h, shown as "Drive Time").

const mumbai = { latitude: 19.076, longitude: 72.8777 };
const pune = { latitude: 18.5204, longitude: 73.8567 };

describe('roughRoadDistanceKm', () => {
  it('is the great-circle distance × 1.25, rounded', () => {
    const gc = greatCircleKm(mumbai, pune);
    expect(gc).toBeGreaterThan(115);
    expect(gc).toBeLessThan(125);
    expect(roughRoadDistanceKm(mumbai, pune)).toBe(Math.round(gc * ROUGH_ROAD_FACTOR));
  });

  it('is null for the same place, with no 10 km floor', () => {
    expect(roughRoadDistanceKm(mumbai, mumbai)).toBeNull();
    expect(roughRoadDistanceKm(mumbai, { latitude: 19.0761, longitude: 72.8778 })).toBeNull();
  });

  it('is null when an endpoint has invalid coordinates', () => {
    expect(roughRoadDistanceKm(mumbai, { latitude: 0, longitude: 0 })).toBeNull();
    expect(roughRoadDistanceKm({ latitude: NaN, longitude: 72 }, pune)).toBeNull();
    expect(roughRoadDistanceKm(mumbai, { latitude: 95, longitude: 72 })).toBeNull();
    expect(roughRoadDistanceKm(null, pune)).toBeNull();
  });
});

describe('estimate copy', () => {
  it('labels the distance as a rough straight-line estimate, not a route', () => {
    expect(ROUGH_DISTANCE_LABEL).toMatch(/rough estimate/i);
    expect(ROUGH_DISTANCE_EXPLANATION).toMatch(/straight-line/i);
    expect(ROUGH_DISTANCE_EXPLANATION).toMatch(/not a planned route/i);
  });

  it('states the same factor the calculation uses', () => {
    expect(ROUGH_DISTANCE_EXPLANATION).toBe(`Straight-line distance × ${ROUGH_ROAD_FACTOR}, not a planned route`);
  });

  it('states drive time as unknown until the route is planned', () => {
    expect(DRIVE_TIME_UNKNOWN).toMatch(/calculated when the route is planned/);
    expect(DRIVE_TIME_UNKNOWN).not.toMatch(/\d/);
  });
});
