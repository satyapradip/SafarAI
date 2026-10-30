import { isValidLatLng } from './place-coordinates';

/**
 * One device position request, made only after an explicit user action (never on page load). A fix with
 * invalid coordinates is rejected rather than used; no default position exists.
 */
export type DeviceLocationFailure = 'UNSUPPORTED' | 'DENIED' | 'UNAVAILABLE' | 'TIMEOUT' | 'INVALID';

export type DeviceLocationResult =
  | { ok: true; location: { latitude: number; longitude: number } }
  | { ok: false; reason: DeviceLocationFailure };

type GeolocationLike = Pick<Geolocation, 'getCurrentPosition'>;

// GeolocationPositionError codes (not available as globals in every runtime).
const PERMISSION_DENIED = 1;
const TIMEOUT = 3;

export function requestDeviceLocation(
  geolocation: GeolocationLike | undefined,
  options: PositionOptions = { timeout: 10000, maximumAge: 60000 }
): Promise<DeviceLocationResult> {
  if (!geolocation || typeof geolocation.getCurrentPosition !== 'function') {
    return Promise.resolve({ ok: false, reason: 'UNSUPPORTED' });
  }
  return new Promise((resolve) => {
    geolocation.getCurrentPosition(
      (pos) => {
        const location = { latitude: pos?.coords?.latitude, longitude: pos?.coords?.longitude };
        resolve(isValidLatLng(location) ? { ok: true, location } : { ok: false, reason: 'INVALID' });
      },
      (err) => {
        const code = err?.code;
        resolve({
          ok: false,
          reason: code === PERMISSION_DENIED ? 'DENIED' : code === TIMEOUT ? 'TIMEOUT' : 'UNAVAILABLE',
        });
      },
      options
    );
  });
}

export function deviceLocationMessage(reason: DeviceLocationFailure): string {
  switch (reason) {
    case 'UNSUPPORTED':
      return 'This browser cannot share your location.';
    case 'DENIED':
      return 'Location permission was denied. You can allow it in your browser settings and try again.';
    case 'TIMEOUT':
      return 'Finding your location took too long. Try again.';
    case 'INVALID':
      return 'Your device reported an invalid location, so it was not used.';
    default:
      return 'Your device could not determine its location. Try again.';
  }
}

/** Why the Copilot asks for location; shown next to the explicit "Share my location" control. */
export const COPILOT_LOCATION_EXPLANATION =
  'Sharing your location lets the assistant answer questions about places and chargers near you. It is requested only when you tap.';
