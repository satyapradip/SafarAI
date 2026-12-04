import { describe, expect, it } from 'vitest';
import type { TripDto } from '@safarai/types';
import { parseTripGroup, parseTripSort, tripGroupCounts, tripHistoryRow, tripHistoryRows } from './trip-history';

const trip = (over: Partial<TripDto> = {}): TripDto => ({
  id: 't1',
  userId: 'u1',
  vehicleId: null,
  status: 'COMPLETED',
  startLocationName: 'Pune',
  endLocationName: 'Nashik',
  startLatitude: 18.5,
  startLongitude: 73.8,
  endLatitude: 20,
  endLongitude: 73.7,
  distanceKm: 212.4,
  durationMinutes: 235,
  energyUsedKwh: 30.1,
  avgSpeedKmh: 54,
  costIncurred: 400,
  iceCostBaseline: 1800,
  netFinancialSavings: 1400,
  co2SavedKg: 31,
  createdAt: '2026-11-01T10:00:00.000Z',
  startedAt: null,
  endedAt: null,
  ...over,
});

describe('trip history rows', () => {
  it('shows unknown metrics as null, never zero', () => {
    const row = tripHistoryRow(trip({ status: 'PLANNED', distanceKm: null, durationMinutes: null, energyUsedKwh: null, avgSpeedKmh: null }));
    expect(row.distanceKm).toBeNull();
    expect(row.durationMinutes).toBeNull();
    expect(row.energyUsedKwh).toBeNull();
    expect(row.avgSpeedKmh).toBeNull();
  });

  it('keeps recorded zero distance, energy and speed', () => {
    expect(tripHistoryRow(trip({ distanceKm: 0, energyUsedKwh: 0, avgSpeedKmh: 0 }))).toMatchObject({
      distanceKm: 0,
      energyUsedKwh: 0,
      avgSpeedKmh: 0,
    });
  });

  it('never carries cost, savings or CO2 claims', () => {
    const serialized = JSON.stringify(tripHistoryRow(trip()));
    expect(serialized).not.toContain('1400');
    expect(serialized).not.toContain('1800');
    expect(serialized).not.toMatch(/co2|cost|saving/i);
  });

  it.each([
    ['PLANNED', 'Ready to start', 'IN_PROGRESS', 'Start trip'],
    ['ACTIVE', 'In progress', 'IN_PROGRESS', 'Open live trip'],
    ['PAUSED', 'Paused', 'IN_PROGRESS', 'Resume trip'],
    ['COMPLETED', 'Completed', 'COMPLETED', null],
    ['CANCELLED', 'Cancelled', 'CANCELLED', null],
    ['DRAFT', 'Status not recorded', null, null],
  ] as const)('%s → %s, group %s, action %s', (status, label, group, action) => {
    const row = tripHistoryRow(trip({ status }));
    expect(row.statusLabel).toBe(label);
    expect(row.group).toBe(group);
    expect(row.liveActionLabel).toBe(action);
    expect(row.liveHref).toBe(action ? '/trips/t1/live' : null);
  });

  it('a legacy DRAFT log is never offered a lifecycle action', () => {
    expect(tripHistoryRow(trip({ status: 'DRAFT' })).liveHref).toBeNull();
  });

  it('encodes the id in the live link and falls back for blank names', () => {
    const row = tripHistoryRow(trip({ id: 'a/b', status: 'ACTIVE', startLocationName: '  ', endLocationName: '' }));
    expect(row.liveHref).toBe('/trips/a%2Fb/live');
    expect(row.from).toBe('Unknown start');
    expect(row.to).toBe('Unknown destination');
  });
});

describe('filter and sort', () => {
  const trips = [
    trip({ id: 'a', status: 'COMPLETED', createdAt: '2026-10-01T00:00:00.000Z' }),
    trip({ id: 'b', status: 'ACTIVE', createdAt: '2026-11-01T00:00:00.000Z' }),
    trip({ id: 'c', status: 'CANCELLED', createdAt: '2026-10-15T00:00:00.000Z' }),
    trip({ id: 'd', status: 'DRAFT', createdAt: 'bad date' }),
  ];

  it('sorts newest or oldest first with unparseable dates last', () => {
    expect(tripHistoryRows(trips).map((r) => r.id)).toEqual(['b', 'c', 'a', 'd']);
    expect(tripHistoryRows(trips, 'ALL', 'OLDEST').map((r) => r.id)).toEqual(['a', 'c', 'b', 'd']);
  });

  it('filters by group; DRAFT logs appear only under All', () => {
    expect(tripHistoryRows(trips, 'IN_PROGRESS').map((r) => r.id)).toEqual(['b']);
    expect(tripHistoryRows(trips, 'COMPLETED').map((r) => r.id)).toEqual(['a']);
    expect(tripHistoryRows(trips, 'CANCELLED').map((r) => r.id)).toEqual(['c']);
    expect(tripGroupCounts(trips)).toEqual({ ALL: 4, IN_PROGRESS: 1, COMPLETED: 1, CANCELLED: 1 });
  });

  it('tolerates a missing list', () => {
    expect(tripHistoryRows(undefined)).toEqual([]);
    expect(tripGroupCounts(null).ALL).toBe(0);
  });

  it('parses URL values defensively', () => {
    expect(parseTripGroup('COMPLETED')).toBe('COMPLETED');
    expect(parseTripGroup('nope')).toBe('ALL');
    expect(parseTripGroup(null)).toBe('ALL');
    expect(parseTripSort('OLDEST')).toBe('OLDEST');
    expect(parseTripSort('x')).toBe('NEWEST');
  });
});
