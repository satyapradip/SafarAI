import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  NO_TRIP_SELECTED,
  TRIP_SESSION_UNAVAILABLE,
  TripPlanUnavailableError,
  intentLoadFailure,
  parseStoredTrip,
  resolveTripEndpoints,
} from './trip-session';

// R1-F: the itinerary page plans only between endpoints the traveler chose, and an expired or inaccessible
// intent session is reported with a recovery path instead of being replaced by other values.

const noUrl = { originName: null, originLat: null, originLng: null, destName: null, destLat: null, destLng: null };
const stored = {
  origin: { name: 'Bengaluru', latitude: 12.97, longitude: 77.59 },
  destination: { name: 'Mysuru', latitude: 12.3, longitude: 76.64 },
};

describe('resolveTripEndpoints: no default corridor', () => {
  it('returns null when neither the URL nor a stored trip supplies both endpoints', () => {
    expect(resolveTripEndpoints(noUrl, null)).toBeNull();
    expect(resolveTripEndpoints({ ...noUrl, originLat: '19', originLng: '72' }, null)).toBeNull();
  });

  it('uses explicit URL coordinates, with their names', () => {
    const r = resolveTripEndpoints(
      { originName: 'A%20Town', originLat: '19.1', originLng: '72.9', destName: null, destLat: '18.5', destLng: '73.7' },
      null
    );
    expect(r).toEqual({
      origin: { name: 'A Town', latitude: 19.1, longitude: 72.9 },
      destination: { name: 'Destination', latitude: 18.5, longitude: 73.7 },
    });
  });

  it('falls back to the trip stored on this device, never to a built-in route', () => {
    expect(resolveTripEndpoints(noUrl, stored)).toEqual(stored);
  });

  it.each([
    ['non-numeric', { ...noUrl, originLat: 'abc', originLng: '72', destLat: '18', destLng: '73' }],
    ['out of range', { ...noUrl, originLat: '95', originLng: '72', destLat: '18', destLng: '73' }],
  ])('ignores %s URL coordinates', (_label, url) => {
    expect(resolveTripEndpoints(url, null)).toBeNull();
  });
});

describe('parseStoredTrip', () => {
  it('reads a well-formed stored trip and rejects anything else', () => {
    expect(
      parseStoredTrip(JSON.stringify({ originCoords: [12.97, 77.59], destCoords: [12.3, 76.64], originName: 'Bengaluru', destinationName: 'Mysuru' }))
    ).toEqual(stored);
    expect(parseStoredTrip(null)).toBeNull();
    expect(parseStoredTrip('{not json')).toBeNull();
    expect(parseStoredTrip(JSON.stringify({ originCoords: ['x', 1], destCoords: [1, 2] }))).toBeNull();
  });
});

describe('intentLoadFailure: an unavailable session is explicit', () => {
  it('404 (expired, unknown or another account\'s session) is SESSION_UNAVAILABLE with a recovery message', () => {
    const err = intentLoadFailure({ statusCode: 404, message: 'Trip intent session not found' });
    expect(err).toBeInstanceOf(TripPlanUnavailableError);
    expect(err).toMatchObject({ reason: 'SESSION_UNAVAILABLE', message: TRIP_SESSION_UNAVAILABLE });
    expect(TRIP_SESSION_UNAVAILABLE).toMatch(/Nothing has been planned/);
  });

  it('401 asks the traveler to sign in', () => {
    expect(intentLoadFailure({ statusCode: 401 })).toMatchObject({ reason: 'SIGN_IN_REQUIRED' });
  });

  it('other failures are returned unchanged (their own safe message is shown)', () => {
    const network = { statusCode: 0, message: 'Network connection failed' };
    expect(intentLoadFailure(network)).toBe(network);
  });

  it('the no-selection message says nothing was planned', () => {
    expect(NO_TRIP_SELECTED).toMatch(/nothing has been planned/i);
  });
});

describe('source guards (R1-F)', () => {
  const read = (rel: string) => readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8');

  // DEC-065: trip results read the plan only from its intent session (no URL or device fallback endpoints).
  it('trip results have no default corridor and never swallow a failed intent lookup', () => {
    const page = read('../app/trips/[id]/page.tsx');
    expect(page).not.toMatch(/Mumbai BKC|Pune Hinjewadi|19\.0657|18\.5913|resolveTripEndpoints|parseStoredTrip/);
    expect(page).not.toMatch(/Continue with default corridor/);
    // An expired / other account's session (404) and a refused one (401) each get their own state and way out.
    expect(page).toMatch(/if \(status === 404 \|\| status === 401\)/);
    expect(page).toContain('TRIP_SESSION_UNAVAILABLE');
    expect(page).toMatch(/href=\{`\/login\?next=\$\{encodeURIComponent\(`\/trips\/\$\{tripId\}`\)\}`\}/);
    expect(page).toMatch(/href=\{replan \?\? '\/trips\/plan'\}/);
    // Any other failure keeps its message and offers a retry.
    expect(page).toMatch(/onClick=\{\(\) => void intentQuery\.refetch\(\)\}/);
  });

  it('both SOS surfaces offer a sign-in path through the shared failure mapping', () => {
    for (const rel of ['../app/(dashboard)/sos/page.tsx', '../components/copilot/QuickSOSButton.tsx']) {
      const src = read(rel);
      expect(src).toMatch(/describeSosRecordFailure\(err\)/);
      // DEC-070: the sign-in link returns the traveler to /sos afterwards.
      expect(src).toMatch(/href=\{loginHrefFor\('\/sos'\)\}/);
    }
  });

  it('the API client never puts a raw non-JSON error body into a user-facing message', () => {
    const client = read('./api-client.ts');
    expect(client).not.toMatch(/rawText\.slice/);
  });

  it('the booking page never presents a local slot hold as a charger reservation', () => {
    const page = read('../app/(dashboard)/stations/[id]/book/page.tsx');
    expect(page).not.toMatch(/Guaranteed Reservation|confirmed on the network|Scan QR|initiate power|Charging Bay Locked/);
    expect(page).toMatch(/not a charger reservation/);
  });
});
