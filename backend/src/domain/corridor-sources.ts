import { config } from '../config/index.js';

/**
 * Corridor places and safety sources (R1-G4, D1).
 *
 * No verified places or safety provider is integrated. The only records SafarAI holds are the demo seed
 * arrays (`db/seed-places.ts`, `db/seed-safety.ts`), which have no source, observation time or freshness
 * (DOCS/DATA-SOURCES.md §1). They may be served only in explicit demo mode, labelled `dataOrigin:
 * 'DEMO_SEED'`. Outside demo mode (always in production: the config refuses DEMO_MODE there) the places
 * and safety sources are unavailable: the endpoints answer 503 and the itinerary and Copilot use no seed
 * record at all. Read on every call, so a test can switch modes through `config.DEMO_MODE`.
 */
export function corridorSeedSourcesEnabled(): boolean {
  return config.DEMO_MODE === true;
}

export const PLACES_UNAVAILABLE_MESSAGE =
  'No verified places source is configured, so corridor places are unavailable.';

export const SAFETY_UNAVAILABLE_MESSAGE =
  'No verified safety source is configured, so corridor safety information is unavailable. In an emergency, call 112.';
