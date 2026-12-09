'use client';

import { useEffect, useState } from 'react';
import { parseLastPlannedTrip, type LastPlannedTrip } from './dashboard';

const STORAGE_KEY = 'safarai_last_active_trip';
const UPDATED_EVENT = 'safarai_active_trip_updated';

export function clearLastPlannedTrip() {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Storage may be unavailable in privacy mode.
  }
  window.dispatchEvent(new Event(UPDATED_EVENT));
}

/**
 * The trip last planned in this browser (R1-G1), kept in sync with planning pages and other tabs. Only the
 * facts that plan stored; null when there is none or storage is unavailable.
 */
export function useLastPlannedTrip(): LastPlannedTrip | null {
  const [trip, setTrip] = useState<LastPlannedTrip | null>(null);

  useEffect(() => {
    const sync = () => {
      try {
        setTrip(parseLastPlannedTrip(localStorage.getItem(STORAGE_KEY)));
      } catch {
        // Storage unavailable (e.g. blocked site data): no trip context.
        setTrip(null);
      }
    };
    sync();
    window.addEventListener(UPDATED_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(UPDATED_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  return trip;
}
