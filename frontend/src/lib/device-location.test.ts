import { describe, it, expect, vi } from 'vitest';
import { deviceLocationMessage, requestDeviceLocation } from './device-location';

function geolocation(impl: (ok: PositionCallback, fail: PositionErrorCallback) => void) {
  return { getCurrentPosition: vi.fn((ok: PositionCallback, fail?: PositionErrorCallback | null) => impl(ok, fail!)) };
}

const position = (latitude: unknown, longitude: unknown) =>
  ({ coords: { latitude, longitude }, timestamp: 0 }) as unknown as GeolocationPosition;

const error = (code: number) => ({ code }) as GeolocationPositionError;

describe('requestDeviceLocation', () => {
  it('returns a valid fix', async () => {
    const geo = geolocation((ok) => ok(position(18.52, 73.85)));
    expect(await requestDeviceLocation(geo)).toEqual({ ok: true, location: { latitude: 18.52, longitude: 73.85 } });
    expect(geo.getCurrentPosition).toHaveBeenCalledTimes(1);
  });

  it('is unsupported without a geolocation API, and makes no request', async () => {
    expect(await requestDeviceLocation(undefined)).toEqual({ ok: false, reason: 'UNSUPPORTED' });
  });

  it.each([
    [1, 'DENIED'],
    [2, 'UNAVAILABLE'],
    [3, 'TIMEOUT'],
  ])('maps error code %i to %s', async (code, reason) => {
    const geo = geolocation((_ok, fail) => fail(error(code)));
    expect(await requestDeviceLocation(geo)).toEqual({ ok: false, reason });
  });

  it.each([
    [0, 0],
    [Number.NaN, 73],
    [95, 73],
    [undefined, undefined],
  ])('rejects an invalid fix (%s, %s) instead of using it', async (lat, lng) => {
    const geo = geolocation((ok) => ok(position(lat, lng)));
    expect(await requestDeviceLocation(geo)).toEqual({ ok: false, reason: 'INVALID' });
  });
});

describe('deviceLocationMessage', () => {
  it('explains each failure, including how to recover from a denial', () => {
    expect(deviceLocationMessage('DENIED')).toMatch(/denied.*browser settings/);
    expect(deviceLocationMessage('UNSUPPORTED')).toMatch(/cannot share/);
    expect(deviceLocationMessage('TIMEOUT')).toMatch(/too long/);
    expect(deviceLocationMessage('INVALID')).toMatch(/not used/);
    expect(deviceLocationMessage('UNAVAILABLE')).toMatch(/could not determine/);
  });
});
