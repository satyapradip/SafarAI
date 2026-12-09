import { describe, expect, it } from 'vitest';
import { estimateRouteCost } from './route-cost';

describe('estimated route energy and fuel cost', () => {
  it('converts kWh/100 km and km/L independently', () => {
    expect(estimateRouteCost('EV', 100, '16', '10')).toEqual({ quantity: 16, costInr: 160 });
    expect(estimateRouteCost('EV', 100, '16', '')).toEqual({ quantity: 16, costInr: null });
    expect(estimateRouteCost('PETROL', 120, '15', '100')).toEqual({ quantity: 8, costInr: 800 });
    expect(estimateRouteCost('EV', 100, '16', '0')).toEqual({ quantity: 16, costInr: 0 });
  });
  it.each(['', '0', '-1', 'unknown', 'Infinity'])('rejects missing or invalid efficiency %j', input => {
    expect(estimateRouteCost('PETROL', 120, input, '100')).toBeNull();
  });
  it('preserves unknown prices and refuses invalid distances and overflow', () => {
    expect(estimateRouteCost('EV', 0, '16', '10')).toBeNull();
    expect(estimateRouteCost('EV', Number.NaN, '16', '10')).toBeNull();
    expect(estimateRouteCost('PETROL', 1, '15', '-1')?.costInr).toBeNull();
    expect(estimateRouteCost('EV', Number.MAX_VALUE, '100', '10')).toBeNull();
  });
});
