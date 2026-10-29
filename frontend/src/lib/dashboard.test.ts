import { describe, it, expect } from 'vitest';
import { DASHBOARD_NO_ACCOUNT_DATA, DASHBOARD_NO_TRIPS, parseLastPlannedTrip } from './dashboard';

describe('dashboard data (R0: no fabricated metrics)', () => {
  it('shows no trip when nothing is stored, the value is malformed, or a name is missing', () => {
    expect(parseLastPlannedTrip(null)).toBeNull();
    expect(parseLastPlannedTrip('not json')).toBeNull();
    expect(parseLastPlannedTrip(JSON.stringify({ originName: 'Kolkata' }))).toBeNull();
    expect(parseLastPlannedTrip(JSON.stringify({ destinationName: 'Digha', originCoords: [22.5, 88.3] }))).toBeNull();
  });

  it('never substitutes default coordinates, names, ids or a default distance', () => {
    const trip = parseLastPlannedTrip(JSON.stringify({ originName: 'Kolkata', destName: 'Digha' }));
    expect(trip).toEqual({
      originName: 'Kolkata',
      destinationName: 'Digha',
      originCoords: undefined,
      destCoords: undefined,
      tripId: undefined,
      totalDistanceKm: undefined,
    });
  });

  it('keeps only the facts the stored plan contains', () => {
    const trip = parseLastPlannedTrip(
      JSON.stringify({
        originName: 'Kolkata',
        destinationName: 'Digha',
        originCoords: [22.57, 88.36],
        destLat: 21.62,
        destLng: 87.51,
        tripId: 'trip-1',
        totalDistanceKm: 183.4,
      })
    );
    expect(trip).toEqual({
      originName: 'Kolkata',
      destinationName: 'Digha',
      originCoords: [22.57, 88.36],
      destCoords: [21.62, 87.51],
      tripId: 'trip-1',
      totalDistanceKm: 183.4,
    });
  });

  it('does not treat a zero or invalid distance as a measured value', () => {
    for (const d of [0, -4, 'abc', null]) {
      const trip = parseLastPlannedTrip(JSON.stringify({ originName: 'A', destinationName: 'B', totalDistanceKm: d }));
      expect(trip?.totalDistanceKm).toBeUndefined();
    }
  });

  it('uses explicit empty states instead of metrics', () => {
    expect(DASHBOARD_NO_TRIPS).toBe('No trips yet.');
    expect(DASHBOARD_NO_ACCOUNT_DATA).toMatch(/Nothing is shown until real data exists/);
  });
});
