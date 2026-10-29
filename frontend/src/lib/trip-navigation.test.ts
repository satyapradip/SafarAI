import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseLastPlannedTrip } from './dashboard';
import { liveTripHref, realTripId, tripSummaryHref } from './trip-navigation';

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
      expect(src).toMatch(/liveTripHref\(activeTrip\)/);
    }
  );

  it('the sidebar summary link comes only from tripSummaryHref', () => {
    expect(read('../components/shared/Sidebar.tsx')).toMatch(/tripSummaryHref\(activeTrip\)/);
  });
});
