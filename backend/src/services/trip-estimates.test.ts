import { describe, it, expect } from 'vitest';
import { ROUGH_ROAD_FACTOR } from '@safarai/types';
import { greatCircleKm, roughRoadDistanceKm, estimateRouteCost } from './trip-estimates.js';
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

describe('estimated route energy and fuel cost', () => {
  it('converts kWh/100 km and km/L independently', () => {
    expect(estimateRouteCost('EV', 100, '16', '10')).toEqual({ quantity: 16, costInr: 160 });
    expect(estimateRouteCost('EV', 100, '16', '')).toEqual({ quantity: 16, costInr: null });
    expect(estimateRouteCost('PETROL', 120, '15', '100')).toEqual({ quantity: 8, costInr: 800 });
    expect(estimateRouteCost('EV', 100, '16', '0')).toEqual({ quantity: 16, costInr: 0 });
  });
  it.each(['', '0', '-1', 'unknown', 'Infinity'])(
    'rejects missing or invalid efficiency %j',
    (input) => {
      expect(estimateRouteCost('PETROL', 120, input, '100')).toBeNull();
    }
  );
  it('preserves unknown prices and refuses invalid distances and overflow', () => {
    expect(estimateRouteCost('EV', 0, '16', '10')).toBeNull();
    expect(estimateRouteCost('EV', Number.NaN, '16', '10')).toBeNull();
    expect(estimateRouteCost('PETROL', 1, '15', '-1')?.costInr).toBeNull();
    expect(estimateRouteCost('EV', Number.MAX_VALUE, '100', '10')).toBeNull();
  });
});
