import { describe, it, expect } from 'vitest';
import type { BatteryHealthResponse, TripDto } from '@safarai/types';
import {
  DASHBOARD_LOAD_FAILED,
  DASHBOARD_NO_TRIPS,
  DASHBOARD_NO_TRIPS_BODY,
  DASHBOARD_NO_VEHICLE_BODY,
  DASHBOARD_PLAN_EXPIRED,
  batterySummary,
  firstName,
  formatDistanceKm,
  formatDurationMinutes,
  formatRecordedDate,
  greetingFor,
  parseLastPlannedTrip,
  recentTripRows,
  sectionState,
  storedSessionStatus,
  storedTripDetailsHref,
  summarizeVehicle,
} from './dashboard';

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
    expect(DASHBOARD_NO_TRIPS).toBe('No recorded trips yet.');
    expect(DASHBOARD_NO_TRIPS_BODY).toMatch(/Planning a trip does not record one yet/);
    expect(DASHBOARD_NO_VEHICLE_BODY).toMatch(/cannot be added in SafarAI yet/);
    expect(DASHBOARD_LOAD_FAILED).toMatch(/Nothing is shown in its place/);
  });
});

// DEC-063: the dashboard reads GET /vehicles, GET /trips and battery health. These pin what it may show.
const vehicle = {
  id: 'v1',
  userId: 'u1',
  make: 'Tata',
  model: 'Nexon EV',
  year: 2024,
  batteryCapacityKwh: 40.5,
  usableCapacityKwh: 0,
  currentSocPercent: 80,
  preferredConnector: 'CCS2',
  baseConsumptionKwhKm: 0.15,
  odometerKm: 0,
};

describe('vehicle summary', () => {
  it('keeps only make, model, year and rated capacity (SOC, connector, consumption, odometer may be schema defaults)', () => {
    const summary = summarizeVehicle(vehicle);
    expect(summary).toEqual({ id: 'v1', title: 'Tata Nexon EV', year: 2024, ratedCapacityKwh: 40.5 });
    expect(Object.keys(summary)).not.toEqual(expect.arrayContaining(['currentSocPercent']));
  });

  it('does not show an invalid year or capacity as a value', () => {
    expect(summarizeVehicle({ ...vehicle, year: 0, batteryCapacityKwh: 0 })).toMatchObject({ year: null, ratedCapacityKwh: null });
    expect(summarizeVehicle({ ...vehicle, make: ' ', model: '' }).title).toBe('Vehicle');
  });
});

const trip = (id: string, createdAt: string, extra: Partial<TripDto> = {}): TripDto => ({
  id,
  userId: 'u1',
  vehicleId: 'v1',
  vehicleModel: 'Tata Nexon EV',
  startLocationName: 'Pune',
  endLocationName: 'Lonavala',
  startLatitude: 18.52,
  startLongitude: 73.85,
  endLatitude: 18.75,
  endLongitude: 73.4,
  distanceKm: 64.2,
  durationMinutes: 95,
  energyUsedKwh: 9.1,
  avgSpeedKmh: 40,
  costIncurred: 120,
  iceCostBaseline: 600,
  netFinancialSavings: 480,
  co2SavedKg: 11,
  status: 'COMPLETED',
  createdAt,
  startedAt: null,
  endedAt: null,
  ...extra,
});

describe('recent trips', () => {
  it('lists the newest first, limited, without cost, savings or CO2 fields', () => {
    const rows = recentTripRows([trip('a', '2026-10-01T10:00:00Z'), trip('b', '2026-10-20T10:00:00Z'), trip('c', '2026-10-10T10:00:00Z')], 2);
    expect(rows.map((r) => r.id)).toEqual(['b', 'c']);
    expect(rows[0]).toEqual({
      id: 'b',
      from: 'Pune',
      to: 'Lonavala',
      recordedAt: '2026-10-20T10:00:00Z',
      distanceKm: 64.2,
      durationMinutes: 95,
      vehicleModel: 'Tata Nexon EV',
      statusLabel: null,
      liveHref: null,
    });
  });

  it('shows unknown (null) metrics as not recorded, never as 0 (DEC-068)', () => {
    const [row] = recentTripRows([trip('a', '2026-10-01T10:00:00Z', { distanceKm: null, durationMinutes: null, vehicleId: null })]);
    expect(row).toMatchObject({ distanceKm: null, durationMinutes: null });
  });

  it('labels planned, active and paused journeys and links them to the live page; finished logs have no link', () => {
    const rows = recentTripRows(
      [
        trip('p', '2026-10-04T10:00:00Z', { status: 'PLANNED' }),
        trip('a', '2026-10-03T10:00:00Z', { status: 'ACTIVE' }),
        trip('z', '2026-10-02T10:00:00Z', { status: 'PAUSED' }),
        trip('x', '2026-10-01T10:00:00Z', { status: 'CANCELLED' }),
      ],
      10
    );
    expect(rows.map((r) => [r.statusLabel, r.liveHref])).toEqual([
      ['Ready to start', '/trips/p/live'],
      ['In progress', '/trips/a/live'],
      ['Paused', '/trips/z/live'],
      ['Cancelled', null],
    ]);
  });

  it('keeps a recorded zero and leaves an invalid duration unavailable', () => {
    const [row] = recentTripRows([trip('a', '2026-10-01T10:00:00Z', { distanceKm: 0, durationMinutes: Number.NaN, startLocationName: ' ' })]);
    expect(row).toMatchObject({ distanceKm: 0, durationMinutes: null, from: 'Unknown start' });
  });

  it('formats distance, duration and date', () => {
    expect(formatDistanceKm(1234.4)).toBe('1,234 km');
    expect(formatDurationMinutes(45)).toBe('45 min');
    expect(formatDurationMinutes(120)).toBe('2 h');
    expect(formatDurationMinutes(125)).toBe('2 h 05 min');
    expect(formatRecordedDate('not a date')).toBe('');
  });
});

describe('section state', () => {
  it('never shows an error or a pending load as empty', () => {
    expect(sectionState({ isPending: true, isError: false, count: 0 })).toBe('loading');
    expect(sectionState({ isPending: false, isError: true, count: 0 })).toBe('error');
    expect(sectionState({ isPending: true, isError: true, count: 0 })).toBe('error');
    expect(sectionState({ isPending: false, isError: false, count: 0 })).toBe('empty');
    expect(sectionState({ isPending: false, isError: false, count: 2 })).toBe('ready');
  });
});

describe('battery summary', () => {
  const estimate = {
    healthStatus: 'ESTIMATED',
    vehicleId: 'v1',
    currentSohPercent: 96.4,
    historicalLogs: [{}, {}],
  } as unknown as BatteryHealthResponse;

  it('shows health only as an estimate from recorded logs', () => {
    expect(batterySummary(estimate, false)).toEqual({ kind: 'ESTIMATED', sohPercent: 96.4, logCount: 2 });
  });

  it('is unknown without logs or with an implausible value, and unavailable on failure', () => {
    expect(batterySummary({ ...estimate, historicalLogs: [] } as unknown as BatteryHealthResponse, false)).toEqual({ kind: 'UNKNOWN' });
    expect(batterySummary({ healthStatus: 'UNKNOWN' } as unknown as BatteryHealthResponse, false)).toEqual({ kind: 'UNKNOWN' });
    expect(batterySummary({ ...estimate, currentSohPercent: 140 } as unknown as BatteryHealthResponse, false)).toEqual({ kind: 'UNKNOWN' });
    expect(batterySummary(undefined, false)).toEqual({ kind: 'UNKNOWN' });
    expect(batterySummary(estimate, true)).toEqual({ kind: 'UNAVAILABLE' });
  });
});

// Regression (browser QA 2026-11-01): the card offered "View trip" / "Open live trip" for a stored plan whose
// trip-intent session no longer existed; both led to "Unable to load itinerary".
describe('stored plan session status', () => {
  it('maps the session check to what the card may offer', () => {
    expect(storedSessionStatus({ hasSessionId: false, isPending: true, notFound: false, failed: false })).toBe('NONE');
    expect(storedSessionStatus({ hasSessionId: true, isPending: true, notFound: false, failed: false })).toBe('CHECKING');
    expect(storedSessionStatus({ hasSessionId: true, isPending: false, notFound: false, failed: false })).toBe('AVAILABLE');
    expect(storedSessionStatus({ hasSessionId: true, isPending: false, notFound: true, failed: true })).toBe('EXPIRED');
    expect(storedSessionStatus({ hasSessionId: true, isPending: false, notFound: false, failed: true })).toBe('UNKNOWN');
    expect(DASHBOARD_PLAN_EXPIRED).toMatch(/kept for 24 hours/);
  });
});

describe('greeting and stored-trip link', () => {
  it('greets by local time and first name', () => {
    expect(greetingFor(new Date(2026, 10, 1, 8))).toBe('Good morning');
    expect(greetingFor(new Date(2026, 10, 1, 13))).toBe('Good afternoon');
    expect(greetingFor(new Date(2026, 10, 1, 21))).toBe('Good evening');
    expect(greetingFor(new Date(2026, 10, 1, 2))).toBe('Good evening');
    expect(firstName('  QA Browser Tester ')).toBe('QA');
    expect(firstName(undefined)).toBe('');
  });

  it('links the stored trip only with a real id and both endpoints', () => {
    const base = { originName: 'Pune', destinationName: 'Lonavala', originCoords: [18.52, 73.85] as [number, number], destCoords: [18.75, 73.4] as [number, number] };
    expect(storedTripDetailsHref({ ...base, tripId: 'abc' })).toMatch(/^\/trips\/abc\?intentSession=abc&/);
    expect(storedTripDetailsHref({ ...base, tripId: 'demo' })).toBeNull();
    expect(storedTripDetailsHref({ ...base })).toBeNull();
    expect(storedTripDetailsHref({ ...base, tripId: 'abc', destCoords: undefined })).toBeNull();
    expect(storedTripDetailsHref(null)).toBeNull();
  });
});
