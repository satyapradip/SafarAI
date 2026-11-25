import { describe, it, expect, vi, afterEach, beforeAll } from 'vitest';
import request from 'supertest';
import type { Express } from 'express';
import type { StationAvailabilityDto } from '@safarai/types';
import { createApp } from '../app.js';
import { isReportedAvailable, stationRepository, type StationRow } from '../repositories/index.js';

// Hermetic: no Redis connection from importing the app. Vitest hoists vi.mock above the imports.
vi.mock('../db/redis.js', () => ({
  redis: { get: async () => null, set: async () => 'OK', del: async () => 0, exists: async () => 0, isConnected: false },
}));

// Phase 2: "available only" admits only fresh, reported AVAILABLE observations. Previously any station with
// `availableSlots > 0` passed, including an UNKNOWN observation that carried a free count.

let app: Express;
beforeAll(() => {
  app = createApp();
});
afterEach(() => {
  vi.restoreAllMocks();
});

type Observation = {
  state: string;
  availableCount: number | null;
  expiresAt?: Date | null;
} | null;

/** A deterministic station (NOT real station data) with one station-level observation, or none. */
function stationRow(id: string, observation: Observation): StationRow {
  const now = new Date();
  return {
    id,
    adminUserId: null,
    provider: null,
    providerStationId: null,
    name: `Fixture ${id.slice(0, 4)}`,
    networkName: 'Fixture Net',
    address: 'test fixture',
    latitude: 12.9,
    longitude: 77.5,
    location: null,
    maxPowerKw: 50,
    status: 'ACTIVE',
    bookingCapability: 'UNKNOWN',
    sourceType: 'USER_REPORTED',
    sourceName: 'unit-test-fixture',
    fetchedAt: now,
    sourceUpdatedAt: null,
    lastVerifiedAt: null,
    expiresAt: null,
    reliabilityScore: null,
    createdAt: now,
    updatedAt: now,
    connectors: [{ id: `c-${id}`, stationId: id, connectorType: 'CCS2', powerKw: 50, tariffPerKwh: 18, createdAt: now, updatedAt: now }],
    availabilities: observation
      ? [
          {
            id: `obs-${id}`,
            stationId: id,
            connectorId: null,
            state: observation.state,
            availableCount: observation.availableCount,
            totalCount: 4,
            sourceType: 'OCPI',
            sourceName: 'fixture-cpo',
            sourceRecordId: null,
            fetchedAt: now,
            observedAt: now,
            expiresAt: observation.expiresAt ?? null,
            confidence: null,
            rawPayloadHash: null,
          },
        ]
      : [],
    reviews: [],
  } as unknown as StationRow;
}

const ID = (n: number) => `${String(n).repeat(8)}-0000-4000-8000-00000000000${n}`;
const past = () => new Date(Date.now() - 60_000);

describe('isReportedAvailable', () => {
  const base: StationAvailabilityDto = { state: 'AVAILABLE', availableCount: 2, totalCount: 4, freshness: 'FRESH', provenance: null };

  it('is true only for a fresh AVAILABLE observation with an unknown or positive free count', () => {
    expect(isReportedAvailable(base)).toBe(true);
    expect(isReportedAvailable({ ...base, availableCount: null })).toBe(true);
  });

  it('is false for a zero count, any other state, or a non-fresh observation, whatever the count says', () => {
    expect(isReportedAvailable({ ...base, availableCount: 0 })).toBe(false);
    for (const state of ['UNKNOWN', 'OCCUPIED', 'FAULTED', 'OFFLINE'] as const) {
      expect(isReportedAvailable({ ...base, state, availableCount: 3 }), state).toBe(false);
    }
    for (const freshness of ['STALE', 'EXPIRED', 'UNKNOWN', 'CONFLICTING', 'UNAVAILABLE'] as const) {
      expect(isReportedAvailable({ ...base, freshness }), freshness).toBe(false);
    }
  });
});

// A name search: a request needs a location or a search (Charging Stations phase).
describe('GET /stations?availableOnly=true', () => {
  it('returns only stations with fresh reported availability', async () => {
    const rows = [
      stationRow(ID(1), { state: 'AVAILABLE', availableCount: 2 }), // kept
      stationRow(ID(2), { state: 'AVAILABLE', availableCount: null }), // kept: count unknown, state reported
      stationRow(ID(3), { state: 'UNKNOWN', availableCount: 3 }), // previously passed through availableSlots > 0
      stationRow(ID(4), { state: 'OCCUPIED', availableCount: 0 }),
      stationRow(ID(5), { state: 'AVAILABLE', availableCount: 0 }),
      stationRow(ID(6), { state: 'AVAILABLE', availableCount: 2, expiresAt: past() }), // expired observation
      stationRow(ID(7), null), // no observation at all
      stationRow(ID(8), { state: 'OCCUPIED', availableCount: 2 }), // a free count on a non-AVAILABLE state
      stationRow(ID(9), { state: 'FAULTED', availableCount: 1 }),
      stationRow('aaaaaaaa-0000-4000-8000-0000000000aa', { state: 'OFFLINE', availableCount: 1 }),
      stationRow('bbbbbbbb-0000-4000-8000-0000000000bb', { state: 'UNKNOWN', availableCount: null }),
    ];
    vi.spyOn(stationRepository, 'findMany').mockResolvedValue(rows);

    const res = await request(app).get('/api/v1/stations').query({ availableOnly: 'true', search: 'Fixture' });

    expect(res.status).toBe(200);
    const ids = (res.body.data as { id: string }[]).map((s) => s.id);
    expect(ids).toEqual([ID(1), ID(2)]);
  });

  // STALE is covered by the isReportedAvailable unit test above: the station mapper evaluates freshness
  // without a stale threshold (an unexpired observation is FRESH, an expired one EXPIRED), so the API
  // cannot produce a STALE availability today.

  it('does not filter when availableOnly is not requested', async () => {
    const rows = [stationRow(ID(1), { state: 'AVAILABLE', availableCount: 2 }), stationRow(ID(3), { state: 'UNKNOWN', availableCount: 3 })];
    vi.spyOn(stationRepository, 'findMany').mockResolvedValue(rows);

    const res = await request(app).get('/api/v1/stations').query({ search: 'Fixture' });

    expect(res.status).toBe(200);
    expect((res.body.data as { id: string }[]).map((s) => s.id)).toEqual([ID(1), ID(3)]);
  });
});
