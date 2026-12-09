import { randomUUID } from 'node:crypto';
import type { Express } from 'express';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { assertIntegrationTarget } from '../db/target-guard.js';

vi.mock('../realtime/socket.js', () => ({
  socketService: { emitStationOccupancyChanged: vi.fn() },
}));

// Exercise real HTTP authentication and Prisma persistence without a Redis connection.
vi.mock('../db/redis.js', () => ({
  redis: { get: async () => null, set: async () => 'OK', del: async () => 0, exists: async () => 0, isConnected: false },
}));

describe.skipIf(process.env.SAFARAI_INTEGRATION_DB !== '1')('station capacity on PostgreSQL', () => {
  const adminId = randomUUID();
  const outsiderId = randomUUID();
  const stationIds: string[] = [];
  const start = new Date(Date.now() + 3_600_000);
  const end = new Date(start.getTime() + 1_800_000);
  let prisma: (typeof import('../db/prisma.js'))['prisma'];
  let service: (typeof import('./station.service.js'))['stationService'];
  let lockClient: import('@prisma/client').PrismaClient;
  let vehicleId: string;
  let stationRepository: (typeof import('../repositories/index.js'))['stationRepository'];
  let app: Express;
  let signInAs: (id: string, role: 'TRAVELER' | 'STATION_ADMIN') => string;
  let emitStationOccupancyChanged: (typeof import('../realtime/socket.js'))['socketService']['emitStationOccupancyChanged'];

  beforeAll(async () => {
    assertIntegrationTarget(process.env);
    ({ prisma } = await import('../db/prisma.js'));
    const { PrismaClient } = await import('@prisma/client');
    lockClient = new PrismaClient();
    ({ stationRepository } = await import('../repositories/index.js'));
    ({ stationService: service } = await import('./station.service.js'));
    const { createApp } = await import('../app.js');
    const { config } = await import('../config/index.js');
    ({ socketService: { emitStationOccupancyChanged } } = await import('../realtime/socket.js'));
    app = createApp();
    signInAs = (id, role) => `Bearer ${jwt.sign({ sub: id, role }, config.JWT_SECRET, { expiresIn: '5m' })}`;
    await prisma.user.create({ data: {
      id: adminId, role: 'STATION_ADMIN', email: `${adminId}@example.test`, passwordHash: 'fixture', name: 'Capacity QA',
    } });
    await prisma.user.create({ data: {
      id: outsiderId, role: 'TRAVELER', email: `${outsiderId}@example.test`, passwordHash: 'fixture', name: 'Outsider QA',
    } });
    const vehicle = await prisma.vehicle.create({ data: {
      userId: adminId, make: 'Fixture', model: 'EV', year: 2026, batteryCapacityKwh: 50,
    } });
    vehicleId = vehicle.id;
  }, 20_000);

  afterAll(async () => {
    if (!prisma) return;
    try {
      await prisma.chargingStation.deleteMany({ where: { id: { in: stationIds } } });
      await prisma.user.deleteMany({ where: { id: { in: [adminId, outsiderId] } } });
    } finally {
      await Promise.all([prisma.$disconnect(), lockClient?.$disconnect()]);
    }
  }, 20_000);

  async function station(totalSlots: number, statuses: ('BOOKED' | 'ACTIVE' | 'CANCELLED')[]) {
    const created = await service.createStation(adminId, {
      name: 'Capacity QA station', networkName: 'Fixture', address: 'Capacity test address',
      latitude: 12.9, longitude: 77.5, connectorTypes: ['CCS2'], maxPowerKw: 50, tariffPerKwh: 10,
      totalSlots, status: 'ACTIVE',
    });
    stationIds.push(created.id);
    await prisma.chargingSession.createMany({ data: statuses.map((status) => ({
      stationId: created.id, userId: adminId, vehicleId, slotStartTime: start, slotEndTime: end, status,
    })) });
    return created.id;
  }

  async function exactHold(holdId: string) {
    const [record] = await prisma.$queryRaw<{ status: string; updatedAt: string }[]>`
      SELECT status::text, updated_at::text AS "updatedAt"
      FROM charging_sessions WHERE id = ${holdId}::uuid
    `;
    return record;
  }

  async function expectWaiter(tx: import('@prisma/client').Prisma.TransactionClient) {
    await vi.waitFor(async () => {
      const [observed] = await tx.$queryRaw<{ waiting: boolean }[]>`
        SELECT EXISTS (
          SELECT 1 FROM pg_stat_activity
          WHERE wait_event_type = 'Lock' AND pg_backend_pid() = ANY(pg_blocking_pids(pid))
        ) AS waiting
      `;
      expect(observed.waiting).toBe(true);
    }, { timeout: 1_500, interval: 25 });
  }

  const currentCapacity = async (stationId: string) => (await service.getStationById(stationId)).totalSlots;

  it('admits one of two travelers for the last bay and accepts the adjacent interval', async () => {
    const stationId = await station(1, []);
    const otherVehicle = await prisma.vehicle.create({ data: {
      userId: outsiderId, make: 'Fixture', model: 'Second EV', year: 2026, batteryCapacityKwh: 50,
    } });
    const write = (owner: string, vehicle: string, from: Date) => service.bookSlot(owner, stationId, {
      vehicleId: vehicle, slotStartTime: from.toISOString(), durationMinutes: 30,
    });
    const results = await Promise.allSettled([write(adminId, vehicleId, start), write(outsiderId, otherVehicle.id, start)]);
    expect(results.filter(result => result.status === 'fulfilled')).toHaveLength(1);
    expect(results.find(result => result.status === 'rejected')).toMatchObject({ reason: { statusCode: 409 } });
    await write(outsiderId, otherVehicle.id, end);
    expect(await prisma.chargingSession.count({ where: { stationId, status: 'BOOKED' } })).toBe(2);
  });

  it('serializes identical submissions even when two bays are free', async () => {
    const stationId = await station(2, []);
    const write = () => service.bookSlot(adminId, stationId, { vehicleId, slotStartTime: start.toISOString(), durationMinutes: 30 });
    const results = await Promise.allSettled([write(), write()]);
    expect(results.filter(result => result.status === 'fulfilled')).toHaveLength(1);
    expect(results.find(result => result.status === 'rejected')).toMatchObject({ reason: { statusCode: 409 } });
    expect(await prisma.chargingSession.count({ where: { stationId, status: 'BOOKED' } })).toBe(1);
  });

  it('serializes a booking against a reduction without exceeding committed capacity', async () => {
    const stationId = await station(2, ['BOOKED']);
    const outcomes = await Promise.allSettled([
      service.bookSlot(adminId, stationId, { vehicleId, slotStartTime: new Date(+start + 60_000).toISOString(), durationMinutes: 30 }),
      service.updateStation(adminId, stationId, { totalSlots: 1 }),
    ]);
    expect(outcomes.map(({ status }) => status).sort()).toEqual(['fulfilled', 'rejected']);
    const rejection = outcomes.find((result) => result.status === 'rejected');
    expect(rejection).toMatchObject({ status: 'rejected', reason: { statusCode: 409 } });
    const count = await prisma.chargingSession.count({ where: { stationId, status: 'BOOKED' } });
    expect(count).toBe(await currentCapacity(stationId));
  }, 20_000);

  it('allows only one concurrent cancellation and stores one terminal state', async () => {
    const stationId = await station(1, ['BOOKED']);
    const hold = await prisma.chargingSession.findFirstOrThrow({
      where: { stationId, userId: adminId },
      select: { id: true },
    });

    vi.mocked(emitStationOccupancyChanged).mockClear();
    const outcomes = await Promise.allSettled([
      service.cancelBooking(adminId, hold.id),
      service.cancelBooking(adminId, hold.id),
    ]);
    expect(outcomes.map(({ status }) => status).sort()).toEqual(['fulfilled', 'rejected']);
    expect(outcomes.find((outcome) => outcome.status === 'rejected'))
      .toMatchObject({ status: 'rejected', reason: { statusCode: 400 } });
    expect(await prisma.chargingSession.findUnique({ where: { id: hold.id }, select: { status: true } }))
      .toEqual({ status: 'CANCELLED' });
    expect(emitStationOccupancyChanged).toHaveBeenCalledTimes(1);
    expect(emitStationOccupancyChanged).toHaveBeenCalledWith(stationId, null, 'ACTIVE');
  }, 20_000);

  it.each([
    { name: 'one millisecond before the slot', offset: -1, succeeds: true },
    { name: 'one microsecond before the slot', offset: -0.001, succeeds: true },
    { name: 'at the slot start', offset: 0, succeeds: false },
    { name: 'one microsecond after the start', offset: 0.001, succeeds: false },
    { name: 'one millisecond after the start', offset: 1, succeeds: false },
    { name: 'during the slot', offset: 900_000, succeeds: false },
    { name: 'after the slot ends', offset: 1_800_001, succeeds: false },
  ])('enforces the database cutoff $name', async ({ offset, succeeds }) => {
    const stationId = await station(1, ['BOOKED']);
    const before = await prisma.chargingSession.findFirstOrThrow({ where: { stationId } });
    const exactBefore = await exactHold(before.id);
    // Control only the clock reading. The owner lock and conditional write are real PostgreSQL calls.
    const [time] = await prisma.$queryRaw<{ decisionNow: string }[]>`
      SELECT (${start}::timestamptz + ${Math.round(offset * 1000)}::integer * interval '1 microsecond')::text AS "decisionNow"
    `;
    const clock = vi.spyOn(stationRepository, 'holdDecisionTime').mockResolvedValue(time.decisionNow);
    try {
      const cancellation = service.cancelBooking(adminId, before.id);
      if (succeeds) await expect(cancellation).resolves.toMatchObject({ success: true });
      else await expect(cancellation).rejects.toMatchObject({ statusCode: 400 });
      const after = await prisma.chargingSession.findUniqueOrThrow({ where: { id: before.id } });
      expect(after.status).toBe(succeeds ? 'CANCELLED' : 'BOOKED');
      if (!succeeds) expect(after.updatedAt).toEqual(before.updatedAt);
      expect(await exactHold(before.id)).toEqual(
        succeeds ? { status: 'CANCELLED', updatedAt: time.decisionNow } : exactBefore,
      );
    } finally {
      clock.mockRestore();
    }
  }, 20_000);

  it('keeps one bay within capacity when cancellation races a new hold', async () => {
    const stationId = await station(1, ['BOOKED']);
    const original = await prisma.chargingSession.findFirstOrThrow({ where: { stationId } });

    const [cancelled, created] = await Promise.allSettled([
      service.cancelBooking(adminId, original.id),
      service.bookSlot(adminId, stationId, { vehicleId, slotStartTime: start.toISOString(), durationMinutes: 30 }),
    ]);

    expect(cancelled.status).toBe('fulfilled');
    const stored = await prisma.chargingSession.findUniqueOrThrow({ where: { id: original.id } });
    expect(stored.status).toBe('CANCELLED');
    if (created.status === 'rejected') expect(created.reason).toMatchObject({ statusCode: 409 });
    const active = await prisma.chargingSession.count({ where: { stationId, status: 'BOOKED' } });
    expect(active).toBe(created.status === 'fulfilled' ? 1 : 0);
  }, 20_000);

  it('rejects a lock waiter that started while eligible but acquires the row after the cutoff', async () => {
    const stationId = await station(1, ['BOOKED']);
    const hold = await prisma.chargingSession.findFirstOrThrow({ where: { stationId } });
    await prisma.$executeRaw`
      UPDATE charging_sessions
      SET slot_start_time = clock_timestamp() + interval '3 seconds',
          updated_at = clock_timestamp()
      WHERE id = ${hold.id}::uuid
    `;
    const before = await exactHold(hold.id);
    let cancellation: Promise<PromiseSettledResult<unknown>[]> | undefined;
    try {
      await lockClient.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM charging_sessions WHERE id = ${hold.id}::uuid FOR UPDATE`;
        cancellation = Promise.allSettled([service.cancelBooking(adminId, hold.id)]);
        await expectWaiter(tx);

        const [eligible] = await tx.$queryRaw<{ future: boolean }[]>`
          SELECT slot_start_time > clock_timestamp() AS future FROM charging_sessions WHERE id = ${hold.id}::uuid
        `;
        expect(eligible.future).toBe(true);
        await tx.$queryRaw`
          SELECT 1 AS finished FROM (
            SELECT pg_sleep(GREATEST(EXTRACT(EPOCH FROM (slot_start_time - clock_timestamp())), 0)::double precision)
            FROM charging_sessions WHERE id = ${hold.id}::uuid
          ) AS cutoff
        `;
        const [elapsed] = await tx.$queryRaw<{ reached: boolean }[]>`
          SELECT slot_start_time <= clock_timestamp() AS reached FROM charging_sessions WHERE id = ${hold.id}::uuid
        `;
        expect(elapsed.reached).toBe(true);
      }, { timeout: 8_000 });
    } finally {
      if (cancellation) await cancellation;
    }
    expect(await cancellation).toEqual([expect.objectContaining({ status: 'rejected', reason: expect.objectContaining({ statusCode: 400 }) })]);
    expect(await exactHold(hold.id)).toEqual(before);
  }, 20_000);

  it('keeps a real hold unchanged for an outsider and permits only the owner to cancel', async () => {
    const stationId = await station(1, ['BOOKED']);
    const hold = await prisma.chargingSession.findFirstOrThrow({ where: { stationId } });
    const before = await exactHold(hold.id);

    await expect(service.cancelBooking(outsiderId, hold.id)).rejects.toMatchObject({ statusCode: 404 });
    expect(await exactHold(hold.id)).toEqual(before);
    await expect(service.cancelBooking(adminId, hold.id)).resolves.toMatchObject({ success: true });
    const cancelled = await exactHold(hold.id);
    expect(cancelled.status).toBe('CANCELLED');
    await expect(service.cancelBooking(adminId, hold.id)).rejects.toMatchObject({ statusCode: 400 });
    expect(await exactHold(hold.id)).toEqual(cancelled);
  }, 20_000);

  it('enforces authenticated cancellation ownership and identifier handling over HTTP on real rows', async () => {
    const stationId = await station(1, ['BOOKED']);
    const hold = await prisma.chargingSession.findFirstOrThrow({ where: { stationId } });
    const before = await exactHold(hold.id);
    const endpoint = '/api/v1/stations/bookings';
    const owner = signInAs(adminId, 'STATION_ADMIN');
    const outsider = signInAs(outsiderId, 'TRAVELER');

    const guest = await request(app).delete(`${endpoint}/${hold.id}`);
    expect(guest.status).toBe(401);
    const denied = await request(app).delete(`${endpoint}/${hold.id}`).set('Authorization', outsider);
    expect(denied.status).toBe(404);
    expect(denied.body).toMatchObject({ success: false, error: { code: 'NOT_FOUND' } });
    expect(await exactHold(hold.id)).toEqual(before);

    for (const invalidId of ['invalid', randomUUID()]) {
      const missing = await request(app).delete(`${endpoint}/${invalidId}`).set('Authorization', owner);
      expect(missing.status).toBe(404);
      expect(missing.body.error).toMatchObject({ code: denied.body.error.code, message: denied.body.error.message });
      expect(await exactHold(hold.id)).toEqual(before);
    }

    const accepted = await request(app).delete(`${endpoint}/${hold.id}`).set('Authorization', owner);
    expect(accepted.status).toBe(200);
    expect(accepted.body).toMatchObject({ success: true, data: { success: true } });
    const cancelled = await exactHold(hold.id);
    expect(cancelled.status).toBe('CANCELLED');

    const repeated = await request(app).delete(`${endpoint}/${hold.id}`).set('Authorization', owner);
    expect(repeated.status).toBe(400);
    expect(repeated.body).toMatchObject({ success: false, error: { code: 'BAD_REQUEST' } });
    expect(await exactHold(hold.id)).toEqual(cancelled);
  }, 20_000);

  it('admits a competing booking when cancellation commits while it waits for the station', async () => {
    const stationId = await station(1, ['BOOKED']);
    const hold = await prisma.chargingSession.findFirstOrThrow({ where: { stationId } });
    let booking: Promise<PromiseSettledResult<unknown>[]> | undefined;
    try {
      await lockClient.$transaction(async (tx) => {
        expect(await stationRepository.lockForUpdate(stationId, tx)).toBe(true);
        booking = Promise.allSettled([
          service.bookSlot(adminId, stationId, { vehicleId, slotStartTime: start.toISOString(), durationMinutes: 30 }),
        ]);
        await expectWaiter(tx);
        await expect(service.cancelBooking(adminId, hold.id)).resolves.toMatchObject({ success: true });
      }, { timeout: 8_000 });
    } finally {
      if (booking) await booking;
    }
    expect(await booking).toEqual([expect.objectContaining({ status: 'fulfilled' })]);
    expect((await exactHold(hold.id)).status).toBe('CANCELLED');
    expect(await prisma.chargingSession.count({ where: { stationId, status: 'BOOKED' } })).toBe(1);
    expect(await currentCapacity(stationId)).toBe(1);
  }, 20_000);

  it('rejects a competing booking while the original hold is still locked and un-cancelled', async () => {
    const stationId = await station(1, ['BOOKED']);
    const hold = await prisma.chargingSession.findFirstOrThrow({ where: { stationId } });
    const originalLock = stationRepository.lockForUpdate.bind(stationRepository);
    let stationLocked!: () => void;
    const stationHasLock = new Promise<void>((resolve) => { stationLocked = resolve; });
    let releaseBooking!: () => void;
    const bookingMayReadCapacity = new Promise<void>((resolve) => { releaseBooking = resolve; });
    const observeStation = vi.spyOn(stationRepository, 'lockForUpdate').mockImplementationOnce(async (id, db) => {
      const locked = await originalLock(id, db);
      stationLocked();
      await bookingMayReadCapacity;
      return locked;
    });
    let cancellation: Promise<PromiseSettledResult<unknown>[]> | undefined;
    let booking: Promise<PromiseSettledResult<unknown>[]> | undefined;
    try {
      await lockClient.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM charging_sessions WHERE id = ${hold.id}::uuid FOR UPDATE`;
        booking = Promise.allSettled([
          service.bookSlot(adminId, stationId, { vehicleId, slotStartTime: start.toISOString(), durationMinutes: 30 }),
        ]);
        await Promise.race([stationHasLock, booking.then(() => { throw new Error('Booking finished before the station lock barrier'); })]);
        cancellation = Promise.allSettled([service.cancelBooking(adminId, hold.id)]);
        await expectWaiter(tx);
        releaseBooking();
        expect(await booking).toEqual([expect.objectContaining({ status: 'rejected', reason: expect.objectContaining({ statusCode: 409 }) })]);
      }, { timeout: 8_000 });
    } finally {
      releaseBooking();
      observeStation.mockRestore();
      if (booking) await booking;
      if (cancellation) await cancellation;
    }
    expect(await cancellation).toEqual([expect.objectContaining({ status: 'fulfilled' })]);
    expect((await exactHold(hold.id)).status).toBe('CANCELLED');
    expect(await prisma.chargingSession.count({ where: { stationId, status: 'BOOKED' } })).toBe(0);
    expect(await currentCapacity(stationId)).toBe(1);
  }, 20_000);

  it('keeps the largest existing overlap under simultaneous reductions', async () => {
    const stationId = await station(4, ['BOOKED', 'ACTIVE', 'BOOKED', 'CANCELLED']);
    const [valid, rejected] = await Promise.allSettled([
      service.updateStation(adminId, stationId, { totalSlots: 3 }),
      service.updateStation(adminId, stationId, { totalSlots: 2, name: 'Invalid reduction' }),
    ]);
    expect(valid.status).toBe('fulfilled');
    expect(rejected).toMatchObject({ status: 'rejected', reason: { statusCode: 409 } });
    expect(await currentCapacity(stationId)).toBe(3);
    expect(await prisma.stationAvailability.count({ where: { stationId } })).toBe(2);
    expect(await prisma.chargingStation.findUnique({ where: { id: stationId }, select: { name: true } }))
      .toEqual({ name: 'Capacity QA station' });
  }, 20_000);
});
