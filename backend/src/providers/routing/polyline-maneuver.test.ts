import { describe, it, expect } from 'vitest';
import { decodePolyline } from './polyline.js';
import { olaManeuver, osrmManeuver } from './maneuver.js';

describe('decodePolyline', () => {
  it('decodes the reference polyline into [lng, lat] pairs', () => {
    // Reference example: (38.5, -120.2), (40.7, -120.95), (43.252, -126.453).
    expect(decodePolyline('_p~iF~ps|U_ulLnnqC_mqNvxq`@')).toEqual([
      [-120.2, 38.5],
      [-120.95, 40.7],
      [-126.453, 43.252],
    ]);
  });

  it('returns [] for an empty string and null for a truncated or malformed one', () => {
    expect(decodePolyline('')).toEqual([]);
    expect(decodePolyline('_p~iF~ps|U_ulL')).toBeNull();
    expect(decodePolyline('_p~iF')).toBeNull();
    expect(decodePolyline('\u0001\u0002')).toBeNull();
  });
});

describe('maneuver mapping', () => {
  it('maps the documented OSRM vocabulary and leaves anything else UNKNOWN', () => {
    expect(osrmManeuver('turn', 'sharp right')).toEqual({ type: 'TURN', modifier: 'SHARP_RIGHT' });
    expect(osrmManeuver('turn', 'uturn')).toEqual({ type: 'UTURN', modifier: null });
    expect(osrmManeuver('new name', 'straight')).toEqual({ type: 'CONTINUE', modifier: 'STRAIGHT' });
    expect(osrmManeuver('exit rotary', undefined)).toEqual({ type: 'ROUNDABOUT', modifier: null });
    expect(osrmManeuver('notification', undefined)).toEqual({ type: 'UNKNOWN', modifier: null });
    expect(osrmManeuver('turn', 'sideways')).toEqual({ type: 'TURN', modifier: null });
  });

  it('maps only unambiguous Ola tokens and leaves anything else UNKNOWN', () => {
    expect(olaManeuver('turn-slight-left')).toEqual({ type: 'TURN', modifier: 'SLIGHT_LEFT' });
    expect(olaManeuver('roundabout-right')).toEqual({ type: 'ROUNDABOUT', modifier: 'RIGHT' });
    expect(olaManeuver('uturn')).toEqual({ type: 'UTURN', modifier: null });
    expect(olaManeuver('straight')).toEqual({ type: 'CONTINUE', modifier: 'STRAIGHT' });
    expect(olaManeuver('ramp')).toEqual({ type: 'UNKNOWN', modifier: null });
    expect(olaManeuver('left-ish')).toEqual({ type: 'UNKNOWN', modifier: null });
    expect(olaManeuver(null)).toEqual({ type: 'UNKNOWN', modifier: null });
  });
});
