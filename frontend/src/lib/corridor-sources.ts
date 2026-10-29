/**
 * Corridor places and safety display (R1-G4, D1). No verified places or safety source exists: production
 * answers 503 (PLACES_PROVIDER_UNAVAILABLE / SAFETY_SOURCE_UNAVAILABLE), and explicit demo mode serves
 * SafarAI demo seed records labelled `dataOrigin: 'DEMO_SEED'`. Unavailable data is never shown as safe,
 * verified or "none found".
 */

export const DEMO_DATA_LABEL = 'Demo data · not verified';

export const PLACES_SOURCE_UNAVAILABLE =
  'No verified places source is configured, so SafarAI shows no corridor stops. This does not mean there are none.';

export const SAFETY_SOURCE_UNAVAILABLE =
  'No verified safety source is configured, so SafarAI shows no safety information for this route. This is not a statement that the route is safe or unsafe.';

export const SOURCE_LOAD_FAILED = 'This information could not be loaded. Nothing is shown in its place.';

export const DEMO_PLACES_NOTE =
  'SafarAI demo records. Ratings, review counts and cleanliness scores are demo values, not verified.';

export const DEMO_SAFETY_NOTE =
  'SafarAI demo records, not verified or live. No safety score, verdict or contact number is given for any place.';

export const ITINERARY_DEMO_NOTICE =
  'Corridor stops and advisories in this itinerary are SafarAI demo data, not verified.';

/** The API rejected the request because the source is not configured (503 with this code). */
export function isSourceUnavailable(err: unknown, code: 'PLACES_PROVIDER_UNAVAILABLE' | 'SAFETY_SOURCE_UNAVAILABLE'): boolean {
  if (typeof err !== 'object' || err === null) return false;
  const e = err as { statusCode?: unknown; code?: unknown };
  return e.statusCode === 503 && e.code === code;
}

/** The itinerary's corridor safety score: there is no safety source, so normally "Not available". */
export function safetyScoreLabel(score: number | null | undefined): string {
  return score === null || score === undefined ? 'Not available' : `${score} / 100`;
}
