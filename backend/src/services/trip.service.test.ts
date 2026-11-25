import { describe, it, expect } from 'vitest';
import type { Trip as TripRow } from '@prisma/client';
import { toTripDto } from './trip.service.js';

const BASE_NOW = new Date('2026-11-02T10:00:00.000Z');

function makeTripRow(overrides: Partial<TripRow> & { vehicle?: { make: string; model: string } | null } = {}) {
  return {
    id: 'a1a1a1a1-0000-4000-8000-0000000000a1',
    userId: 'aaaaaaaa-0000-4000-8000-00000000000a',
    vehicleId: null,
    status: 'PLANNED',
    startLocationName: 'Pune',
    endLocationName: 'Mumbai',
    startLatitude: 18.52 as never,
    startLongitude: 73.85 as never,
    endLatitude: 19.07 as never,
    endLongitude: 72.87 as never,
    distanceKm: null,
    durationMinutes: null,
    energyUsedKwh: null,
    avgSpeedKmh: null,
    costIncurred: null,
    iceCostBaseline: null,
    co2SavedKg: null,
    sourceIntentId: 'intent_11111111-1111-4111-8111-111111111111',
    vehicleLabel: null,
    startSocPercent: 80,
    stateVersion: 0,
    startedAt: null,
    pausedAt: null,
    endedAt: null,
    lastLatitude: null,
    lastLongitude: null,
    lastAccuracyM: null,
    lastLocationAt: null,
    lastLocationReceivedAt: null,
    createdAt: BASE_NOW,
    updatedAt: BASE_NOW,
    vehicle: null,
    ...overrides,
  } as TripRow & { vehicle?: { make: string; model: string } | null };
}

describe('toTripDto (DEC-068)', () => {
  it('keeps unknown metrics as null (never 0) for planned and active live trips', () => {
    const dto = toTripDto(makeTripRow({ status: 'ACTIVE', startedAt: BASE_NOW }));
    expect(dto).toMatchObject({
      status: 'ACTIVE',
      vehicleId: null,
      distanceKm: null,
      durationMinutes: null,
      energyUsedKwh: null,
      avgSpeedKmh: null,
      costIncurred: null,
      iceCostBaseline: null,
      netFinancialSavings: null,
      co2SavedKg: null,
      startedAt: BASE_NOW.toISOString(),
      endedAt: null,
    });
    expect(dto.vehicleModel).toBeUndefined();
  });

  it('uses saved vehicle make/model over typed vehicleLabel, and falls back to vehicleLabel when vehicle is null', () => {
    const withSaved = toTripDto(
      makeTripRow({
        vehicleId: 'v1',
        vehicle: { make: 'Tata', model: 'Punch EV' },
        vehicleLabel: 'Ignored Typed Model',
      })
    );
    expect(withSaved.vehicleModel).toBe('Tata Punch EV');

    const withLabel = toTripDto(makeTripRow({ vehicleLabel: '  MG ZS EV  ' }));
    expect(withLabel.vehicleModel).toBe('MG ZS EV');

    const withBlankLabel = toTripDto(makeTripRow({ vehicleLabel: '   ' }));
    expect(withBlankLabel.vehicleModel).toBeUndefined();
  });

  it('preserves numeric 0 without coercing to null and computes netFinancialSavings cleanly', () => {
    const endedAt = new Date('2026-11-02T13:00:00.000Z');
    const freeCharge = toTripDto(
      makeTripRow({
        status: 'COMPLETED',
        distanceKm: 150 as never,
        durationMinutes: 180,
        energyUsedKwh: 22.5 as never,
        avgSpeedKmh: 50 as never,
        costIncurred: 0 as never,
        iceCostBaseline: 950 as never,
        co2SavedKg: 14.2 as never,
        startedAt: BASE_NOW,
        endedAt,
      })
    );
    expect(freeCharge.costIncurred).toBe(0);
    expect(freeCharge.iceCostBaseline).toBe(950);
    expect(freeCharge.netFinancialSavings).toBe(950);
    expect(freeCharge.endedAt).toBe(endedAt.toISOString());

    const partialCost = toTripDto(makeTripRow({ costIncurred: null, iceCostBaseline: 950 as never }));
    expect(partialCost.netFinancialSavings).toBeNull();
  });
});
