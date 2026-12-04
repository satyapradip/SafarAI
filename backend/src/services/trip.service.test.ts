import { afterEach, describe, it, expect, vi } from 'vitest';
import type { Trip as TripRow } from '@prisma/client';
import { Prisma } from '@prisma/client';
import { tripService, toTripDto } from './trip.service.js';
import { prisma } from '../db/prisma.js';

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

describe('durable trip operations', () => {
  const actor = { sub: 'aaaaaaaa-0000-4000-8000-00000000000a', role: 'TRAVELER' } as const;
  const vehicleId = 'a0a0a0a0-0000-4000-8000-0000000000a1';
  const requestId = 'aaaaaaaa-0000-4000-8000-00000000000b';
  const data = {
    vehicleId, requestId, startLocationName: 'Pune', endLocationName: 'Mumbai',
    startLatitude: 18.52, startLongitude: 73.85, endLatitude: 19.07, endLongitude: 72.87,
    distanceKm: 150, durationMinutes: 180, energyUsedKwh: 21, avgSpeedKmh: 50,
    costIncurred: 52, iceCostBaseline: 700, co2SavedKg: 20,
  };

  afterEach(() => vi.restoreAllMocks());

  function transaction() {
    const tx = {
      vehicle: { updateMany: vi.fn().mockResolvedValue({ count: 1 }) },
      trip: { create: vi.fn().mockResolvedValue(makeTripRow({ status: 'COMPLETED', vehicleId })) },
    };
    const run = async (callback: (client: typeof tx) => unknown) => callback(tx);
    vi.spyOn(prisma, '$transaction').mockImplementation(run as never);
    return tx;
  }

  it('writes the owned vehicle increment and trip log through the same transaction', async () => {
    const tx = transaction();
    expect((await tripService.createTrip(actor, data)).status).toBe('COMPLETED');
    expect(tx.vehicle.updateMany).toHaveBeenCalledWith({
      where: { id: vehicleId, userId: actor.sub }, data: { odometerKm: { increment: 150 } },
    });
    expect(tx.trip.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({
      vehicleId, userId: actor.sub, status: 'COMPLETED', id: expect.any(String),
    }) }));
    expect(tx.trip.create.mock.calls[0][0].data).not.toHaveProperty('requestId');
  });

  it('rejects foreign vehicles and fails the transaction if trip persistence fails', async () => {
    const tx = transaction();
    tx.vehicle.updateMany.mockResolvedValueOnce({ count: 0 });
    await expect(tripService.createTrip(actor, data)).rejects.toMatchObject({ statusCode: 404 });
    expect(tx.trip.create).not.toHaveBeenCalled();
    tx.trip.create.mockRejectedValueOnce(new Error('Trip insert failed'));
    await expect(tripService.createTrip(actor, data)).rejects.toMatchObject({ statusCode: 503 });
  });

  it('returns the original owned record when a repeated request key hits the unique constraint', async () => {
    const tx = transaction();
    const ownedRead = vi.spyOn(prisma.trip, 'findFirst').mockResolvedValue(makeTripRow({ status: 'COMPLETED', vehicleId }));
    const duplicate = new Prisma.PrismaClientKnownRequestError('Duplicate trip id', { code: 'P2002', clientVersion: 'test' });
    tx.trip.create.mockRejectedValueOnce(duplicate);

    expect((await tripService.createTrip(actor, data)).vehicleId).toBe(vehicleId);
    const id = tx.trip.create.mock.calls[0][0].data.id;
    expect(ownedRead).toHaveBeenCalledWith({ where: { id, userId: actor.sub }, include: { vehicle: true } });
    tx.trip.create.mockRejectedValueOnce(duplicate);
    ownedRead.mockResolvedValueOnce(null);
    await expect(tripService.createTrip(actor, data)).rejects.toMatchObject({ statusCode: 409 });
    expect(tx.trip.create.mock.calls[1][0].data.id).toBe(id);
  });

  it('scopes paginated history and missing detail to the caller', async () => {
    const list = vi.spyOn(prisma.trip, 'findMany').mockResolvedValue([makeTripRow({ status: 'DRAFT' })]);
    const detail = vi.spyOn(prisma.trip, 'findFirst').mockResolvedValue(null);
    expect(await tripService.getUserTrips(actor.sub, { limit: 2, offset: 4 })).toMatchObject([{ status: 'DRAFT', distanceKm: null }]);
    expect(list).toHaveBeenCalledWith({
      where: { userId: actor.sub }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      include: { vehicle: true }, take: 2, skip: 4,
    });
    await expect(tripService.getTripById(requestId, actor.sub)).resolves.toBeNull();
    expect(detail).toHaveBeenCalledWith({ where: { id: requestId, userId: actor.sub }, include: { vehicle: true } });
  });
});
