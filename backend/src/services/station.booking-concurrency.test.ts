import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import type { StationRow } from '../repositories/index.js';

vi.mock('../db/redis.js', () => ({
  redis: { get: async () => null, set: async () => 'OK', del: async () => 0, exists: async () => 0, isConnected: false },
}));

const { emitStationOccupancyChanged, mockPrisma } = vi.hoisted(() => ({
  emitStationOccupancyChanged: vi.fn(),
  mockPrisma: {
    $transaction: vi.fn(),
    chargingSession: {
      updateMany: vi.fn(),
      findFirst: vi.fn(),
    },
  },
}));

vi.mock('../realtime/socket.js', () => ({
  socketService: {
    emitStationOccupancyChanged,
  },
}));

vi.mock('../db/prisma.js', () => ({
  prisma: mockPrisma,
}));

import { stationRepository } from '../repositories/index.js';
import { stationService } from './station.service.js';
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError, logger } from '../middleware/error.middleware.js';

const USER_A = 'aaaaaaaa-0000-4000-8000-00000000000a';
const ADMIN_A = 'aaaaaaaa-0000-4000-8000-0000000000aa';
const ADMIN_B = 'bbbbbbbb-0000-4000-8000-0000000000bb';
const STATION_ID = '5a5a5a5a-0000-4000-8000-000000000005';
const VEHICLE_ID = 'a0a0a0a0-0000-4000-8000-0000000000a1';
const BOOKING_ID = 'c0c0c0c0-0000-4000-8000-0000000000c1';

function makeStation(overrides: Partial<StationRow> = {}): StationRow {
  const now = new Date();
  return {
    id: STATION_ID,
    adminUserId: ADMIN_A,
    provider: null,
    providerStationId: null,
    name: 'Concurrency Fixture Station',
    networkName: 'Fixture Net',
    address: '123 Test Road',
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
    connectors: [
      { id: 'c1', stationId: STATION_ID, connectorType: 'CCS2', powerKw: 50, tariffPerKwh: 18, createdAt: now, updatedAt: now },
    ],
    availabilities: [
      {
        id: 'obs1',
        stationId: STATION_ID,
        connectorId: null,
        state: 'AVAILABLE',
        availableCount: 2,
        totalCount: 2,
        sourceType: 'OCPI',
        sourceName: 'fixture-cpo',
        sourceRecordId: null,
        fetchedAt: now,
        observedAt: now,
        expiresAt: null,
        confidence: null,
        rawPayloadHash: null,
      },
    ],
    reviews: [],
    ...overrides,
  } as unknown as StationRow;
}

const futureSlot = () => new Date(Date.now() + 60 * 60 * 1000).toISOString();

afterEach(() => {
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

// ---------------------------------------------------------------------------
// 1. bookSlot transaction locking & ordering
// ---------------------------------------------------------------------------

describe('bookSlot transaction boundaries and locking protocol', () => {
  it('acquires parent station FOR UPDATE lock before reading station, counting overlaps, and creating session inside tx', async () => {
    const callOrder: string[] = [];
    const station = makeStation();
    const tx = {
      vehicle: {
        findFirst: vi.fn(async () => {
          callOrder.push('tx.vehicle.findFirst');
          return { id: VEHICLE_ID, userId: USER_A };
        }),
      },
      chargingSession: {
        findMany: vi.fn(async () => {
          callOrder.push('tx.chargingSession.findMany');
          return [];
        }),
        create: vi.fn(async (args: { data: Record<string, unknown> }) => {
          callOrder.push('tx.chargingSession.create');
          return {
            ...args.data,
            id: BOOKING_ID,
            createdAt: new Date(),
            updatedAt: new Date(),
            station: { name: station.name },
            vehicle: { make: 'Tata', model: 'Nexon EV' },
          };
        }),
      },
    };
    mockPrisma.$transaction.mockImplementation(async (fn: (t: typeof tx) => unknown) => fn(tx));

    const lockSpy = vi.spyOn(stationRepository, 'lockForUpdate').mockImplementation(async (_id, db) => {
      callOrder.push('stationRepository.lockForUpdate');
      expect(db).toBe(tx);
      return true;
    });
    const findSpy = vi.spyOn(stationRepository, 'findById').mockImplementation(async (_id, db) => {
      callOrder.push('stationRepository.findById');
      expect(db).toBe(tx);
      return station;
    });

    const startIso = futureSlot();
    const expectedStart = new Date(startIso);
    const expectedEnd = new Date(expectedStart.getTime() + 30 * 60 * 1000);

    const dto = await stationService.bookSlot(USER_A, STATION_ID, {
      vehicleId: VEHICLE_ID,
      slotStartTime: startIso,
      durationMinutes: 30,
    });

    expect(dto.id).toBe(BOOKING_ID);
    expect(lockSpy).toHaveBeenCalledWith(STATION_ID, tx);
    expect(findSpy).toHaveBeenCalledWith(STATION_ID, tx);
    expect(callOrder).toEqual([
      'stationRepository.lockForUpdate',
      'stationRepository.findById',
      'tx.vehicle.findFirst',
      'tx.chargingSession.findMany',
      'tx.chargingSession.create',
    ]);
    expect(tx.chargingSession.findMany).toHaveBeenCalledWith({
      where: {
        stationId: STATION_ID,
        status: { in: ['BOOKED', 'ACTIVE'] },
        slotStartTime: { lt: expectedEnd },
        slotEndTime: { gt: expectedStart },
      },
      select: { vehicleId: true, slotStartTime: true, slotEndTime: true },
    });
  });

  it('rejects with NotFoundError when lockForUpdate finds no station and creates nothing', async () => {
    const tx = {
      vehicle: { findFirst: vi.fn() },
      chargingSession: { findMany: vi.fn(), create: vi.fn() },
    };
    mockPrisma.$transaction.mockImplementation(async (fn: (t: typeof tx) => unknown) => fn(tx));
    vi.spyOn(stationRepository, 'lockForUpdate').mockResolvedValue(false);
    const findSpy = vi.spyOn(stationRepository, 'findById');

    await expect(
      stationService.bookSlot(USER_A, STATION_ID, {
        vehicleId: VEHICLE_ID,
        slotStartTime: futureSlot(),
        durationMinutes: 30,
      }),
    ).rejects.toThrow(NotFoundError);

    expect(findSpy).not.toHaveBeenCalled();
    expect(tx.chargingSession.findMany).not.toHaveBeenCalled();
    expect(tx.chargingSession.create).not.toHaveBeenCalled();
    expect(emitStationOccupancyChanged).not.toHaveBeenCalled();
  });

  it('rejects with ConflictError when overlapping active bookings reach totalSlots and creates nothing', async () => {
    const station = makeStation(); // totalSlots = 2
    const slotStartTime = futureSlot();
    const existing = { slotStartTime: new Date(slotStartTime), slotEndTime: new Date(Date.parse(slotStartTime) + 30 * 60_000) };
    const tx = {
      vehicle: { findFirst: vi.fn(async () => ({ id: VEHICLE_ID, userId: USER_A })) },
      chargingSession: { findMany: vi.fn(async () => [existing, existing]), create: vi.fn() },
    };
    mockPrisma.$transaction.mockImplementation(async (fn: (t: typeof tx) => unknown) => fn(tx));
    vi.spyOn(stationRepository, 'lockForUpdate').mockResolvedValue(true);
    vi.spyOn(stationRepository, 'findById').mockResolvedValue(station);

    await expect(
      stationService.bookSlot(USER_A, STATION_ID, {
        vehicleId: VEHICLE_ID,
        slotStartTime,
        durationMinutes: 30,
      }),
    ).rejects.toThrow(ConflictError);

    expect(tx.chargingSession.create).not.toHaveBeenCalled();
    expect(emitStationOccupancyChanged).not.toHaveBeenCalled();
  });

  it('accepts a longer hold when existing adjacent holds never fill both bays', async () => {
    const station = makeStation();
    const start = new Date(futureSlot());
    const middle = new Date(start.getTime() + 1_800_000);
    const end = new Date(start.getTime() + 3_600_000);
    const tx = {
      vehicle: { findFirst: vi.fn().mockResolvedValue({ id: VEHICLE_ID, userId: USER_A }) },
      chargingSession: {
        findMany: vi.fn().mockResolvedValue([
          { slotStartTime: start, slotEndTime: middle }, { slotStartTime: middle, slotEndTime: end },
        ]),
        create: vi.fn(async ({ data }) => ({ ...data, id: BOOKING_ID, createdAt: start, updatedAt: start,
          station: { name: station.name }, vehicle: { make: 'Fixture', model: 'EV' } })),
      },
    };
    mockPrisma.$transaction.mockImplementation(async (fn: (t: typeof tx) => unknown) => fn(tx));
    vi.spyOn(stationRepository, 'lockForUpdate').mockResolvedValue(true);
    vi.spyOn(stationRepository, 'findById').mockResolvedValue(station);

    const recorded = await stationService.bookSlot(USER_A, STATION_ID, { vehicleId: VEHICLE_ID,
      slotStartTime: start.toISOString(), durationMinutes: 60 });
    expect(recorded.slotEndTime).toBe(end.toISOString());
    expect(tx.chargingSession.create).toHaveBeenCalledOnce();
  });

  it('rejects an unsupported duration before obtaining a station lock', async () => {
    await expect(stationService.bookSlot(USER_A, STATION_ID, { vehicleId: VEHICLE_ID,
      slotStartTime: futureSlot(), durationMinutes: -1 })).rejects.toThrow(BadRequestError);
    expect(mockPrisma.$transaction).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
// 2. Station update synchronization (updateStation / updateStationStatus)
// ---------------------------------------------------------------------------

describe('Station updates acquire parent lock and use tx consistently', () => {
  it('updateStation acquires FOR UPDATE lock before reading, authorizing, and updating inside tx', async () => {
    const callOrder: string[] = [];
    const tx = { __tx: true };
    const station = makeStation({ adminUserId: ADMIN_A });
    mockPrisma.$transaction.mockImplementation(async (fn: (t: typeof tx) => unknown) => fn(tx));

    vi.spyOn(stationRepository, 'lockForUpdate').mockImplementation(async (_id, db) => {
      callOrder.push('lockForUpdate');
      expect(db).toBe(tx);
      return true;
    });
    vi.spyOn(stationRepository, 'findById').mockImplementation(async (_id, db) => {
      callOrder.push('findById');
      expect(db).toBe(tx);
      return station;
    });
    vi.spyOn(stationRepository, 'update').mockImplementation(async (_id, _data, db) => {
      callOrder.push('update');
      expect(db).toBe(tx);
      return station;
    });
    vi.spyOn(stationRepository, 'appendAvailability').mockImplementation(async (_data, db) => {
      callOrder.push('appendAvailability');
      expect(db).toBe(tx);
      return {} as never;
    });

    await stationService.updateStation(ADMIN_A, STATION_ID, { totalSlots: 4 });

    expect(callOrder).toEqual(['lockForUpdate', 'findById', 'update', 'appendAvailability', 'findById']);
    expect(emitStationOccupancyChanged).toHaveBeenCalledOnce();
  });

  it('updateStationStatus acquires FOR UPDATE lock, enforces strict ownership, and aborts without mutation on ForbiddenError', async () => {
    const tx = { __tx: true };
    const station = makeStation({ adminUserId: ADMIN_A });
    mockPrisma.$transaction.mockImplementation(async (fn: (t: typeof tx) => unknown) => fn(tx));

    const lockSpy = vi.spyOn(stationRepository, 'lockForUpdate').mockResolvedValue(true);
    const findSpy = vi.spyOn(stationRepository, 'findById').mockResolvedValue(station);
    const updateSpy = vi.spyOn(stationRepository, 'update');

    await expect(
      stationService.updateStationStatus(ADMIN_B, STATION_ID, 'OFFLINE'),
    ).rejects.toThrow(ForbiddenError);

    expect(lockSpy).toHaveBeenCalledWith(STATION_ID, tx);
    expect(findSpy).toHaveBeenCalledWith(STATION_ID, tx);
    expect(updateSpy).not.toHaveBeenCalled();
    expect(emitStationOccupancyChanged).not.toHaveBeenCalled();
  });
});

describe('updateStation capacity protection', () => {
  const anchor = Date.now();
  const hour = (offset: number) => new Date(anchor + offset * 3_600_000);
  const hold = (start: number, end: number) => ({ slotStartTime: hour(start), slotEndTime: hour(end) });

  function mockReduction(holds: ReturnType<typeof hold>[]) {
    const station = makeStation();
    const tx = { chargingSession: { findMany: vi.fn().mockResolvedValue(holds) } };
    mockPrisma.$transaction.mockImplementation(async (run: (client: typeof tx) => unknown) => run(tx));
    const lock = vi.spyOn(stationRepository, 'lockForUpdate').mockResolvedValue(true);
    vi.spyOn(stationRepository, 'findById').mockResolvedValue(station);
    const update = vi.spyOn(stationRepository, 'update').mockResolvedValue(station);
    const append = vi.spyOn(stationRepository, 'appendAvailability').mockResolvedValue({} as never);
    return { tx, lock, update, append };
  }

  it.each([
    ['no holds', []],
    ['a single hold at the reduced limit', [hold(1, 2)]],
    ['adjacent holds at the reduced limit', [hold(1, 2), hold(2, 3)]],
  ] as const)('allows a reduction with %s', async (_case, holds) => {
    const { tx, lock, append } = mockReduction([...holds]);
    await stationService.updateStation(ADMIN_A, STATION_ID, { totalSlots: 1 });

    expect(lock).toHaveBeenCalledWith(STATION_ID, tx);
    expect(lock.mock.invocationCallOrder[0]).toBeLessThan(tx.chargingSession.findMany.mock.invocationCallOrder[0]);
    expect(tx.chargingSession.findMany).toHaveBeenCalledWith({
      where: { stationId: STATION_ID, status: { in: ['BOOKED', 'ACTIVE'] }, slotEndTime: { gt: expect.any(Date) } },
      select: { slotStartTime: true, slotEndTime: true },
    });
    expect(append).toHaveBeenCalledWith(expect.objectContaining({ totalCount: 1 }), tx);
  });

  it('rejects nested overlapping holds before changing either the station or availability', async () => {
    const { tx, update, append } = mockReduction([hold(1, 4), hold(2, 3), hold(4, 5)]);
    const replace = vi.spyOn(stationRepository, 'replaceConnectors');

    await expect(stationService.updateStation(ADMIN_A, STATION_ID, {
      totalSlots: 1, name: 'Changed station', tariffPerKwh: 15,
    })).rejects.toThrow(ConflictError);

    expect(tx.chargingSession.findMany).toHaveBeenCalledOnce();
    expect(update).not.toHaveBeenCalled();
    expect(replace).not.toHaveBeenCalled();
    expect(append).not.toHaveBeenCalled();
    expect(emitStationOccupancyChanged).not.toHaveBeenCalled();
  });

  it.each([0, -1, 1.5, 2_147_483_648, NaN])('rejects an invalid capacity of %s before opening a transaction', async (totalSlots) => {
    await expect(stationService.updateStation(ADMIN_A, STATION_ID, { totalSlots })).rejects.toThrow(BadRequestError);
    expect(mockPrisma.$transaction).not.toHaveBeenCalled();
  });

  it('propagates a failed transactional observation write without publishing a success event', async () => {
    const { tx, update, append } = mockReduction([]);
    append.mockRejectedValue(new Error('Observation write failed'));

    await expect(stationService.updateStation(ADMIN_A, STATION_ID, { totalSlots: 1 })).rejects.toThrow('Observation write failed');
    expect(update).toHaveBeenCalledWith(STATION_ID, expect.anything(), tx);
    expect(append).toHaveBeenCalledWith(expect.anything(), tx);
    expect(emitStationOccupancyChanged).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
// 3. Atomic cancelBooking conditional transition
// ---------------------------------------------------------------------------

describe('cancelBooking atomic conditional transition', () => {
  const decisionNow = '2026-12-06T10:00:00.000001Z';
  const tx = { $queryRaw: vi.fn(), $executeRaw: vi.fn(), chargingSession: { findFirst: vi.fn() } };

  beforeEach(() => {
    tx.$queryRaw.mockReset().mockResolvedValueOnce([{ id: BOOKING_ID }]).mockResolvedValueOnce([{ decisionNow }]);
    tx.$executeRaw.mockReset();
    tx.chargingSession.findFirst.mockReset();
    mockPrisma.chargingSession.findFirst.mockReset();
    mockPrisma.$transaction.mockImplementation((operation) => operation(tx));
  });

  it('locks the owner row, samples the database clock once and makes one strict conditional write', async () => {
    tx.$executeRaw.mockResolvedValue(1);
    mockPrisma.chargingSession.findFirst.mockResolvedValue({ stationId: STATION_ID, station: { status: 'ACTIVE' } });

    await expect(stationService.cancelBooking(USER_A, BOOKING_ID)).resolves.toMatchObject({ success: true });

    expect(tx.$queryRaw).toHaveBeenNthCalledWith(1, expect.arrayContaining([expect.stringContaining('FOR UPDATE')]), BOOKING_ID, USER_A);
    expect(tx.$queryRaw).toHaveBeenNthCalledWith(2, expect.arrayContaining([expect.stringContaining('clock_timestamp()')]));
    expect(tx.$queryRaw).toHaveBeenCalledTimes(2);
    expect(tx.$queryRaw.mock.invocationCallOrder[1]).toBeLessThan(tx.$executeRaw.mock.invocationCallOrder[0]);
    expect(tx.$executeRaw).toHaveBeenCalledTimes(1);
    expect(tx.$executeRaw).toHaveBeenCalledWith(
      expect.arrayContaining([
        expect.stringContaining("SET status = 'CANCELLED', updated_at = "),
        expect.stringContaining("AND status = 'BOOKED'"),
        expect.stringContaining('AND slot_start_time > '),
      ]),
      decisionNow, BOOKING_ID, USER_A, decisionNow,
    );
    expect(mockPrisma.chargingSession.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: BOOKING_ID, userId: USER_A },
    }));
    expect(emitStationOccupancyChanged).toHaveBeenCalledWith(STATION_ID, null, 'ACTIVE');
  });

  it('returns private 404 when the lock query finds no owned row', async () => {
    tx.$queryRaw.mockReset().mockResolvedValueOnce([]);
    await expect(stationService.cancelBooking(USER_A, BOOKING_ID)).rejects.toThrow(NotFoundError);
    expect(tx.$executeRaw).not.toHaveBeenCalled();
    expect(mockPrisma.chargingSession.findFirst).not.toHaveBeenCalled();
    expect(emitStationOccupancyChanged).not.toHaveBeenCalled();
  });

  it.each(['CANCELLED', 'ACTIVE', 'COMPLETED', 'BOOKED'] as const)(
    'does not notify if the ordered conditional write rejected the owned %s record',
    async (status) => {
      tx.$executeRaw.mockResolvedValue(0);
      tx.chargingSession.findFirst.mockResolvedValue({ status });
      const message = status === 'BOOKED'
        ? 'This hold can only be cancelled before its slot starts.'
        : `Cannot cancel booking in ${status} state.`;

      await expect(stationService.cancelBooking(USER_A, BOOKING_ID)).rejects.toThrow(new BadRequestError(message));

      expect(tx.chargingSession.findFirst).toHaveBeenCalledWith({
        where: { id: BOOKING_ID, userId: USER_A }, select: { status: true },
      });
      expect(mockPrisma.chargingSession.findFirst).not.toHaveBeenCalled();
      expect(emitStationOccupancyChanged).not.toHaveBeenCalled();
    },
  );

  it.each(['lookup', 'broadcast'])('acknowledges committed cancellation when %s fails', async (failure) => {
    tx.$executeRaw.mockResolvedValue(1);
    const warn = vi.spyOn(logger, 'warn').mockImplementation(() => undefined);
    if (failure === 'lookup') {
      mockPrisma.chargingSession.findFirst.mockRejectedValueOnce(new Error('fixture lookup failure'));
    } else {
      mockPrisma.chargingSession.findFirst.mockResolvedValueOnce({ stationId: STATION_ID, station: { status: 'ACTIVE' } });
      emitStationOccupancyChanged.mockImplementationOnce(() => { throw new Error('fixture broadcast failure'); });
    }
    await expect(stationService.cancelBooking(USER_A, BOOKING_ID)).resolves.toMatchObject({ success: true });
    expect(warn).toHaveBeenCalledWith('Station update could not be broadcast after hold cancellation');
  });
});
