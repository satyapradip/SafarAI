import { describe, it, expect } from 'vitest';
import { LIVE_TELEMETRY_NOT_CONNECTED, formatPlannedDuration, speedFromDevice } from './live-trip';

describe('live trip values (R0: no fabricated telemetry)', () => {
  it('states that vehicle telemetry is not connected', () => {
    expect(LIVE_TELEMETRY_NOT_CONNECTED).toBe('Live vehicle telemetry is not connected.');
  });

  it('reports speed only when the device provides it', () => {
    expect(speedFromDevice(25)).toBe(90);
    expect(speedFromDevice(0)).toBe(0);
    for (const v of [null, undefined, -1, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(speedFromDevice(v)).toBeNull();
    }
  });

  it('formats only a real planned duration and shows a dash otherwise', () => {
    expect(formatPlannedDuration(140)).toBe('2h 20m');
    expect(formatPlannedDuration(45)).toBe('45 mins');
    for (const v of [null, undefined, 0, -5, Number.NaN]) {
      expect(formatPlannedDuration(v)).toBe('—');
    }
  });
});
