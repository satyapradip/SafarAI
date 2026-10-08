import { describe, it, expect } from 'vitest';
import {
  TripStatusEnum,
  tripStatusSchema,
  tripSchema,
  createTripSchema,
  canTransitionTripStatus,
  allowedTripStatusTransitions,
  isTerminalTripStatus,
  TRIP_STATUS_TRANSITIONS,
  type TripStatus,
} from '../index.js';

const ALL = Object.values(TripStatusEnum) as TripStatus[];

/** ARCHITECTURE §37, transcribed independently of the implementation. */
const VALID: [TripStatus, TripStatus][] = [
  ['DRAFT', 'PLANNING'],
  ['PLANNING', 'PLANNED'],
  ['PLANNING', 'DRAFT'],
  ['PLANNED', 'ACTIVE'],
  ['ACTIVE', 'PAUSED'],
  ['PAUSED', 'ACTIVE'],
  ['ACTIVE', 'COMPLETED'],
  ['DRAFT', 'CANCELLED'],
  ['PLANNED', 'CANCELLED'],
  ['PAUSED', 'CANCELLED'],
];

describe('TripStatus enum', () => {
  it('has exactly the seven §37 states', () => {
    expect([...ALL].sort()).toEqual(
      ['ACTIVE', 'CANCELLED', 'COMPLETED', 'DRAFT', 'PAUSED', 'PLANNED', 'PLANNING'].sort(),
    );
    expect(tripStatusSchema.safeParse('ARCHIVED').success).toBe(false);
  });
});

describe('canTransitionTripStatus', () => {
  it.each(VALID)('allows %s -> %s', (from, to) => {
    expect(canTransitionTripStatus(from, to)).toBe(true);
  });

  it('allows exactly the 10 listed transitions and no others (exhaustive 7x7)', () => {
    const allowed = new Set(VALID.map(([f, t]) => `${f}>${t}`));
    for (const from of ALL) {
      for (const to of ALL) {
        expect(canTransitionTripStatus(from, to), `${from} -> ${to}`).toBe(allowed.has(`${from}>${to}`));
      }
    }
    expect(VALID).toHaveLength(10);
  });

  it.each<[TripStatus, TripStatus]>([
    ['DRAFT', 'PLANNED'], // must go through PLANNING
    ['DRAFT', 'ACTIVE'],
    ['PLANNING', 'ACTIVE'],
    ['PLANNING', 'CANCELLED'], // §37 has no cancel from PLANNING
    ['PLANNED', 'DRAFT'],
    ['PLANNED', 'PAUSED'],
    ['ACTIVE', 'CANCELLED'], // §37 has no cancel from ACTIVE
    ['ACTIVE', 'PLANNED'],
    ['PAUSED', 'COMPLETED'], // must resume first
  ])('rejects %s -> %s', (from, to) => {
    expect(canTransitionTripStatus(from, to)).toBe(false);
  });

  it('rejects every self-transition', () => {
    for (const s of ALL) expect(canTransitionTripStatus(s, s)).toBe(false);
  });

  it('PAUSED <-> ACTIVE is bidirectional', () => {
    expect(canTransitionTripStatus('ACTIVE', 'PAUSED')).toBe(true);
    expect(canTransitionTripStatus('PAUSED', 'ACTIVE')).toBe(true);
  });

  it('COMPLETED and CANCELLED are terminal: nothing leaves them', () => {
    for (const terminal of ['COMPLETED', 'CANCELLED'] as const) {
      expect(isTerminalTripStatus(terminal)).toBe(true);
      expect(allowedTripStatusTransitions(terminal)).toEqual([]);
      for (const to of ALL) expect(canTransitionTripStatus(terminal, to)).toBe(false);
    }
    for (const s of ['DRAFT', 'PLANNING', 'PLANNED', 'ACTIVE', 'PAUSED'] as const) {
      expect(isTerminalTripStatus(s)).toBe(false);
    }
  });

  it('is total over the enum and rejects unknown values without throwing', () => {
    expect(Object.keys(TRIP_STATUS_TRANSITIONS).sort()).toEqual([...ALL].sort());
    expect(canTransitionTripStatus('NOPE' as TripStatus, 'DRAFT')).toBe(false);
    expect(canTransitionTripStatus('DRAFT', 'NOPE' as TripStatus)).toBe(false);
  });
});

describe('tripSchema', () => {
  const uuid = '00000000-0000-4000-8000-000000000001';
  const trip = {
    id: uuid,
    userId: uuid,
    vehicleId: uuid,
    status: 'DRAFT',
    startLocationName: 'A',
    endLocationName: 'B',
    startLatitude: 12.97,
    startLongitude: 77.59,
    endLatitude: 13.08,
    endLongitude: 80.27,
    distanceKm: 350,
    durationMinutes: 400,
    energyUsedKwh: 60,
    avgSpeedKmh: 55,
    costIncurred: 500,
    iceCostBaseline: 2000,
    co2SavedKg: 40,
    createdAt: '2026-01-01T12:00:00.000Z',
  };

  it('accepts a valid trip for every status', () => {
    for (const status of ALL) expect(tripSchema.safeParse({ ...trip, status }).success).toBe(true);
  });
  it('requires a valid status', () => {
    const noStatus: Partial<typeof trip> = { ...trip };
    delete noStatus.status;
    expect(tripSchema.safeParse(noStatus).success).toBe(false);
    expect(tripSchema.safeParse({ ...trip, status: 'ARCHIVED' }).success).toBe(false);
  });
  it('rejects out-of-range coordinates', () => {
    expect(tripSchema.safeParse({ ...trip, startLatitude: 91 }).success).toBe(false);
    expect(tripSchema.safeParse({ ...trip, endLongitude: -181 }).success).toBe(false);
  });
  it('keeps createTripSchema unchanged: no status on input', () => {
    expect('status' in createTripSchema.shape).toBe(false);
  });
});
