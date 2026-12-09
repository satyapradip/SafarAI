import { describe, it, expect } from 'vitest';
import { toCorridorStation, toStationDto, type StationRow } from './station.mapper.js';

const NOW = new Date('2026-01-01T12:00:00.000Z');

// Deterministic fixture (NOT real station data).
function row(overrides: Partial<StationRow> = {}): StationRow {
  const t = new Date('2026-01-01T00:00:00.000Z');
  return {
    id: 's1',
    adminUserId: null,
    provider: null,
    providerStationId: null,
    name: 'Fixture',
    networkName: 'Fixture Net',
    address: 'test fixture',
    latitude: 12.9,
    longitude: 77.5,
    location: null,
    maxPowerKw: null,
    status: 'ACTIVE',
    bookingCapability: 'UNKNOWN',
    sourceType: 'USER_REPORTED',
    sourceName: 'unit-test-fixture',
    fetchedAt: t,
    sourceUpdatedAt: null,
    lastVerifiedAt: null,
    expiresAt: null,
    reliabilityScore: null,
    createdAt: t,
    updatedAt: t,
    connectors: [],
    availabilities: [],
    reviews: [],
    ...overrides,
  } as unknown as StationRow;
}

const obs = (o: Record<string, unknown>) =>
  ({
    id: 'a1',
    stationId: 's1',
    connectorId: null,
    state: 'AVAILABLE',
    availableCount: 2,
    totalCount: 4,
    sourceType: 'OCPI',
    sourceName: 'fixture-cpo',
    sourceRecordId: null,
    fetchedAt: new Date('2026-01-01T11:59:00.000Z'),
    observedAt: new Date('2026-01-01T11:59:00.000Z'),
    expiresAt: null,
    confidence: null,
    rawPayloadHash: null,
    ...o,
  }) as never;

describe('toStationDto - UNKNOWN semantics', () => {
  it('reports every dynamic fact as UNKNOWN (null) when nothing is recorded', () => {
    const dto = toStationDto(row(), NOW);
    expect(dto.connectorTypes).toEqual([]);
    expect(dto.tariffPerKwh).toBeNull();
    expect(dto.maxPowerKw).toBeNull();
    expect(dto.totalSlots).toBeNull();
    expect(dto.availableSlots).toBeNull();
    expect(dto.availability).toMatchObject({ state: 'UNKNOWN', freshness: 'UNKNOWN', provenance: null });
    expect(dto.averageRating).toBeNull();
    expect(dto.totalReviews).toBe(0);
  });

  it('derives connector types and the lowest known tariff from connectors', () => {
    const c = (id: string, type: string, tariff: number | null) => ({
      id,
      connectorType: type,
      powerKw: null,
      tariffPerKwh: tariff,
      quantity: null,
    });
    const dto = toStationDto(
      row({ connectors: [c('1', 'CCS2', 22), c('2', 'TYPE2', null), c('3', 'CCS2', 18)] as never }),
      NOW,
    );
    expect(dto.connectorTypes).toEqual(['CCS2', 'TYPE2']);
    expect(dto.tariffPerKwh).toBe(18);
  });

  it('uses a fresh availability observation with its provenance', () => {
    const dto = toStationDto(row({ availabilities: [obs({})] as never }), NOW);
    expect(dto.availability.state).toBe('AVAILABLE');
    expect(dto.availableSlots).toBe(2);
    expect(dto.totalSlots).toBe(4);
    expect(dto.availability.freshness).toBe('FRESH');
    expect(dto.availability.provenance?.sourceType).toBe('OCPI');
  });

  it('ages out observations without an expiry and rejects future readings', () => {
    const observed = (offset: number) => toStationDto(row({
      availabilities:[obs({observedAt:new Date(NOW.getTime() + offset), expiresAt:null})] as never,
    }), NOW).availability;
    expect(observed(-5 * 60_000).freshness).toBe('FRESH');
    expect(observed(-5 * 60_000 - 1).freshness).toBe('STALE');
    expect(observed(1)).toMatchObject({state:'UNKNOWN',freshness:'UNKNOWN',availableCount:null});
  });

  it('degrades an expired observation to UNKNOWN instead of presenting it as current', () => {
    const dto = toStationDto(
      row({ availabilities: [obs({ expiresAt: new Date('2026-01-01T11:00:00.000Z') })] as never }),
      NOW,
    );
    expect(dto.availability.state).toBe('UNKNOWN');
    expect(dto.availability.freshness).toBe('EXPIRED');
    expect(dto.availableSlots).toBeNull();
  });

  it('preserves null lastVerifiedAt and null maxPowerKw instead of guessing from updatedAt or connectors', () => {
    const dto = toStationDto(
      row({
        lastVerifiedAt: null,
        maxPowerKw: null,
        connectors: [{ id: 'c1', connectorType: 'CCS2', sourceType: 'OCPI', powerKw: 60, tariffPerKwh: null, quantity: 2 }] as never,
      }),
      NOW,
    );
    expect(dto.lastVerifiedAt).toBeNull();
    expect(dto.maxPowerKw).toBeNull();
    expect(dto.totalSlots).toBeNull();
    expect(dto.availableSlots).toBeNull();
  });

  it('maps corridor stations with source provenance per connector and degraded expired availability', () => {
    const corridor = toCorridorStation(
      row({
        connectors: [{ id: 'c1', connectorType: 'CCS2', sourceType: 'USER_REPORTED', powerKw: null, tariffPerKwh: null, quantity: null }] as never,
        availabilities: [obs({ expiresAt: new Date('2026-01-01T11:30:00.000Z') })] as never,
      }),
      NOW,
    );
    expect(corridor.connectors).toEqual([{ connectorType: 'CCS2', sourceType: 'USER_REPORTED' }]);
    expect(corridor.availability).toMatchObject({ state: 'UNKNOWN', freshness: 'EXPIRED', availableCount: null });
    expect(corridor.lastVerifiedAt).toBeNull();
  });
});
