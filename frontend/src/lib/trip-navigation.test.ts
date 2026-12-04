import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseLastPlannedTrip } from './dashboard';
import {
  PLANNER_SESSION_REQUIRED,
  liveTripHref,
  plannerItineraryHref,
  plannerLiveHref,
  realIntentSessionId,
  realTripId,
  tripSummaryHref,
} from './trip-navigation';

// R1-G1 (D3): navigation to a trip's live view or summary exists only for a real stored trip. There is no
// 'demo' trip id, no default distance (previously `|| 164`) and no invented endpoint coordinates.

const stored = (fields: Record<string, unknown>) => parseLastPlannedTrip(JSON.stringify(fields));
const full = {
  tripId: 'intent_0b0b0b0b-0000-4000-8000-0000000000b2',
  originName: 'Bengaluru',
  destinationName: 'Mysuru',
  originCoords: [12.97, 77.59],
  destCoords: [12.3, 76.64],
};

describe('trip navigation links', () => {
  it('a real stored trip gets a summary link with no figures in the URL, and a live link with its own endpoints', () => {
    const trip = stored(full);

    expect(tripSummaryHref(trip)).toBe(`/trips/${encodeURIComponent(full.tripId)}/summary`);
    const live = liveTripHref(trip);
    expect(live).toMatch(new RegExp(`^/trips/${encodeURIComponent(full.tripId)}/live\\?`));
    const q = new URLSearchParams(live!.split('?')[1]);
    expect(q.get('originLat')).toBe('12.97');
    expect(q.get('destLng')).toBe('76.64');
    expect(q.get('originName')).toBe('Bengaluru');
    expect(q.has('distanceKm')).toBe(false);
  });

  it('no stored trip, or a trip without an id, gets no links (never a demo trip)', () => {
    expect(tripSummaryHref(null)).toBeNull();
    expect(liveTripHref(null)).toBeNull();
    const noId = stored({ ...full, tripId: undefined });
    expect(tripSummaryHref(noId)).toBeNull();
    expect(liveTripHref(noId)).toBeNull();
  });

  it.each(['demo', 'demo-trip', 'active', 'plan-corridor', 'live', 'itinerary', 'custom-intent'])(
    'the placeholder id %j is not a real trip',
    (tripId) => {
      const trip = stored({ ...full, tripId });
      expect(realTripId(trip)).toBeNull();
      expect(tripSummaryHref(trip)).toBeNull();
      expect(liveTripHref(trip)).toBeNull();
    }
  );

  it('a trip without stored endpoints gets no live link (no invented coordinates)', () => {
    const trip = stored({ ...full, originCoords: undefined, destCoords: undefined });
    expect(liveTripHref(trip)).toBeNull();
    expect(tripSummaryHref(trip)).not.toBeNull();
  });
});

describe('source guards: shared navigation (R1-G1)', () => {
  const read = (rel: string) => readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8');

  it.each(['../components/shared/Sidebar.tsx', '../components/shared/Navbar.tsx'])(
    '%s has no demo trip, default distance or invented coordinates',
    (rel) => {
      const src = read(rel);
      expect(src).not.toMatch(/\|\| *'demo'|\/trips\/demo|\|\| *164|19\.0657|72\.8688|15\.4909|73\.8278|ESG Carbon Pass/);
      // DEC-064: the live trip link needs the stored plan's session confirmed by the backend.
      expect(src).toMatch(/const \{ status: planSession \} = useStoredPlanSession\(activeTrip\);/);
      expect(src).toMatch(/eligibleLiveTripHref\(activeTrip, planSession\)/);
      expect(src).not.toMatch(/[^e]liveTripHref\(activeTrip\)/);
    }
  );

  // UI slice 1 (DEC-057): the summary page is always "unavailable" (no completed-trip record), so shared
  // navigation does not link to it at all. Previously the sidebar linked to it through tripSummaryHref.
  it.each(['../components/shared/Sidebar.tsx', '../components/shared/Navbar.tsx'])(
    '%s has no trip-summary link',
    (rel) => {
      const src = read(rel);
      expect(src).not.toMatch(/tripSummaryHref|\/summary|Trip summary/);
    }
  );
});

// Phase 1: the route planner links to an itinerary or live view only with a real trip session from the
// setup wizard. Previously a missing session became `/trips/plan-corridor` or `/trips/active/live`.
describe('route planner links', () => {
  const origin = { latitude: 12.9716, longitude: 77.5946, name: 'Bengaluru, Karnataka' };
  const destination = { latitude: 12.2958, longitude: 76.6394, name: 'Mysuru & Co' };
  const plan = { totalDistanceKm: 145.2, totalDurationMinutes: 190 };
  const session = 'intent_0b0b0b0b-0000-4000-8000-0000000000b2';

  it('has no session for a missing, blank or placeholder id', () => {
    for (const id of [null, undefined, '', '   ', 'plan-corridor', 'active', 'demo', 'live']) {
      expect(realIntentSessionId(id), String(id)).toBeNull();
      expect(plannerItineraryHref(id, origin, destination), String(id)).toBeNull();
      expect(plannerLiveHref(id, origin, destination, plan), String(id)).toBeNull();
    }
  });

  it('builds the itinerary link for a real session with encoded endpoints', () => {
    const href = plannerItineraryHref(session, origin, destination);
    expect(href).not.toBeNull();
    const url = new URL(href as string, 'http://localhost');
    expect(url.pathname).toBe(`/trips/${session}`);
    expect(url.searchParams.get('intentSession')).toBe(session);
    expect(url.searchParams.get('originLat')).toBe('12.9716');
    expect(url.searchParams.get('destLng')).toBe('76.6394');
    expect(url.searchParams.get('destName')).toBe('Mysuru & Co');
  });

  it('builds the live link for a real session and carries the planned route figures', () => {
    const url = new URL(plannerLiveHref(session, origin, destination, plan) as string, 'http://localhost');
    expect(url.pathname).toBe(`/trips/${session}/live`);
    expect(url.searchParams.get('totalDistanceKm')).toBe('145.2');
    expect(url.searchParams.get('totalDurationMinutes')).toBe('190');
    expect(url.pathname).not.toMatch(/plan-corridor|\/active\//);
  });

  it('has no link when an endpoint lacks valid coordinates', () => {
    const bad = { ...destination, latitude: 0, longitude: 0 };
    expect(plannerItineraryHref(session, origin, bad)).toBeNull();
    expect(plannerLiveHref(session, { ...origin, latitude: NaN }, destination, plan)).toBeNull();
  });

  it('explains why the links are unavailable', () => {
    expect(PLANNER_SESSION_REQUIRED).toMatch(/trip setup wizard/);
  });
});
