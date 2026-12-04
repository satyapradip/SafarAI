'use client';

import { useEffect, useState } from 'react';
import type { GeoPermissionState } from './emergency';

/**
 * The browser's current geolocation permission (DEC-070), kept up to date while the page is open. It only reads
 * the Permissions API; it never requests a position, so no browser prompt appears from it. Browsers without the
 * Permissions API (or that refuse the query) report 'unknown'; without geolocation at all, 'unsupported'.
 */
export function useGeolocationPermission(): GeoPermissionState {
  const [state, setState] = useState<GeoPermissionState>('unknown');

  useEffect(() => {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      setState('unsupported');
      return;
    }
    if (!navigator.permissions?.query) return;

    let status: PermissionStatus | null = null;
    let cancelled = false;
    const update = () => {
      if (!status || cancelled) return;
      const value = status.state;
      setState(value === 'granted' || value === 'prompt' || value === 'denied' ? value : 'unknown');
    };
    navigator.permissions
      .query({ name: 'geolocation' })
      .then((result) => {
        status = result;
        update();
        result.addEventListener('change', update);
      })
      .catch(() => {
        // Some browsers refuse the query; the state stays unknown rather than guessed.
      });
    return () => {
      cancelled = true;
      status?.removeEventListener('change', update);
    };
  }, []);

  return state;
}
