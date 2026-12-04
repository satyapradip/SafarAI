import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { assertIntegrationTarget } from '../db/target-guard.js';

vi.mock('../realtime/socket.js', () => ({
  socketService: { emitStationOccupancyChanged: vi.fn() },
}));

describe.skipIf(process.env.SAFARAI_INTEGRATION_DB !== '1')('station capacity on PostgreSQL', () => {
  const adminId = randomUUID();
  const stationIds: string[] = [];
  const start = new Date(Date.now() + 3_600_000);
  const end = new Date(start.getTime() + 1_800_000);
  let prisma: (typeof import('../db/prisma.js'))['prisma'];
  let service: (typeof import('./station.service.js'))['stationService'];
  let vehicleId: string;

  beforeAll(async () => {
    assertIntegrationTarget(process.env);
    ({ prisma } = await import('../db/prisma.js'));
    ({ stationService: service } = await import('./station.service.js'));
    await prisma.user.create({ data: {
      id: adminId, role: 'STATION_ADMIN', email: `${adminId}@example.test`, passwordHash: 'fixture', name: 'Capacity QA',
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
      await prisma.user.deleteMany({ where: { id: adminId } });
    } finally {
      await prisma.$disconnect();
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

  const currentCapacity = async (stationId: string) => (await service.getStationById(stationId)).totalSlots;

  it('serializes a booking against a reduction without exceeding committed capacity', async () => {
    const stationId = await station(2, ['BOOKED']);
    const outcomes = await Promise.allSettled([
      service.bookSlot(adminId, stationId, { vehicleId, slotStartTime: start.toISOString(), durationMinutes: 30 }),
      service.updateStation(adminId, stationId, { totalSlots: 1 }),
    ]);
    expect(outcomes.map(({ status }) => status).sort()).toEqual(['fulfilled', 'rejected']);
    const rejection = outcomes.find((result) => result.status === 'rejected');
    expect(rejection).toMatchObject({ status: 'rejected', reason: { statusCode: 409 } });
    const count = await prisma.chargingSession.count({ where: { stationId, status: 'BOOKED' } });
    expect(count).toBe(await currentCapacity(stationId));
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
