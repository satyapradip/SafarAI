import { describe, it, expect } from 'vitest';
import { isValidLatLng, parseCoordinateValue, providerText, toValidLatLng } from './place-coordinates';

// Phase 1: a place without usable coordinates is omitted, never placed at 0,0 or a default point.

describe('parseCoordinateValue', () => {
  it('reads finite numbers and numeric strings', () => {
    expect(parseCoordinateValue(12.97)).toBe(12.97);
    expect(parseCoordinateValue('77.59')).toBe(77.59);
    expect(parseCoordinateValue(' -33.5 ')).toBe(-33.5);
  });

  it('treats missing, blank and non-numeric values as null, never 0', () => {
    for (const value of [undefined, null, '', '   ', 'abc', '12,5', NaN, Infinity, -Infinity, {}, [], true]) {
      expect(parseCoordinateValue(value), String(value)).toBeNull();
    }
  });
});

describe('isValidLatLng', () => {
  it('accepts in-range points', () => {
    expect(isValidLatLng({ latitude: 12.97, longitude: 77.59 })).toBe(true);
    expect(isValidLatLng({ latitude: -90, longitude: 180 })).toBe(true);
    expect(isValidLatLng({ latitude: 90, longitude: -180 })).toBe(true);
  });

  it('rejects out-of-range, non-finite, non-number and missing points', () => {
    expect(isValidLatLng({ latitude: 90.0001, longitude: 77 })).toBe(false);
    expect(isValidLatLng({ latitude: -91, longitude: 77 })).toBe(false);
    expect(isValidLatLng({ latitude: 12, longitude: 180.5 })).toBe(false);
    expect(isValidLatLng({ latitude: 12, longitude: -181 })).toBe(false);
    expect(isValidLatLng({ latitude: NaN, longitude: 77 })).toBe(false);
    expect(isValidLatLng({ latitude: '12.9', longitude: 77 })).toBe(false);
    expect(isValidLatLng({ latitude: undefined, longitude: 77 })).toBe(false);
    expect(isValidLatLng(null)).toBe(false);
    expect(isValidLatLng(undefined)).toBe(false);
  });

  it('rejects exactly 0,0, the missing-coordinate sentinel', () => {
    expect(isValidLatLng({ latitude: 0, longitude: 0 })).toBe(false);
    // One zero axis alone is a real place (equator or prime meridian).
    expect(isValidLatLng({ latitude: 0, longitude: 77.5 })).toBe(true);
    expect(isValidLatLng({ latitude: 51.5, longitude: 0 })).toBe(true);
  });
});

describe('toValidLatLng', () => {
  it('parses a valid provider pair, including numeric strings', () => {
    expect(toValidLatLng('12.97', 77.59)).toEqual({ latitude: 12.97, longitude: 77.59 });
  });

  it('is null when either value is missing, malformed or out of range', () => {
    expect(toValidLatLng(undefined, 77.59)).toBeNull();
    expect(toValidLatLng(12.97, undefined)).toBeNull();
    expect(toValidLatLng('north', 77.59)).toBeNull();
    expect(toValidLatLng(95, 77.59)).toBeNull();
    expect(toValidLatLng(0, 0)).toBeNull();
    expect(toValidLatLng('0', '0')).toBeNull();
  });
});

describe('providerText', () => {
  it('returns trimmed provider text and undefined for absent text, never a default', () => {
    expect(providerText('  Karnataka ')).toBe('Karnataka');
    expect(providerText('')).toBeUndefined();
    expect(providerText('   ')).toBeUndefined();
    expect(providerText(undefined)).toBeUndefined();
    expect(providerText(42)).toBeUndefined();
  });
});
