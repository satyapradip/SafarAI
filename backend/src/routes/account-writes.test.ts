import { afterEach, describe, expect, it, vi } from 'vitest';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { createApp } from '../app.js';
import { config } from '../config/index.js';
import { prisma } from '../db/prisma.js';
import { VehicleRepository, vehicleRepository } from '../repositories/vehicle.repository.js';

vi.mock('../db/redis.js', () => ({
  redis: { get: async () => null, isConnected: false },
}));

const app = createApp();
const userId = 'aaaaaaaa-0000-4000-8000-00000000000a';
const id = 'a0a0a0a0-0000-4000-8000-0000000000a1';
const auth = `Bearer ${jwt.sign({ sub: userId, email: 'driver@example.test', role: 'TRAVELER' }, config.JWT_SECRET, { expiresIn: '5m' })}`;
const vehicle = { make: 'Fixture', model: 'EV', year: 2025, batteryCapacityKwh: 40.51 };

afterEach(() => vi.restoreAllMocks());

describe('account setup writes', () => {
  it('stores a deletion request only for the authenticated account and preserves its original timestamp', async () => {
    const path = '/api/v1/auth/me/privacy/deletion';
    const requestedAt = new Date('2026-12-04T01:02:03Z');
    const save = vi.spyOn(prisma.user, 'updateMany').mockResolvedValueOnce({ count: 1 }).mockResolvedValueOnce({ count: 0 });
    const read = vi.spyOn(prisma.user, 'findUnique').mockResolvedValue({ dataDeletionRequestedAt: requestedAt } as never);
    expect((await request(app).post(path)).status).toBe(401);
    for (let attempt = 0; attempt < 2; attempt++) {
      const result = await request(app).post(path).set('Authorization', auth).send({ userId: id });
      expect(result.status).toBe(202);
      expect(result.body.data).toEqual({ deletionRequestedAt: requestedAt.toISOString() });
    }
    expect(save).toHaveBeenCalledWith(expect.objectContaining({ where: { id: userId, dataDeletionRequestedAt: null } }));
    expect(read).toHaveBeenCalledWith({ where: { id: userId }, select: { dataDeletionRequestedAt: true } });
  });
  it('creates an owned vehicle with explicitly supplied rated capacity and rejects injected ownership', async () => {
    const create = vi.spyOn(vehicleRepository, 'create').mockResolvedValue({ ...vehicle, id, userId } as never);
    expect((await request(app).post('/api/v1/vehicles').send(vehicle)).status).toBe(401);
    expect((await request(app).post('/api/v1/vehicles').set('Authorization', auth).send({ ...vehicle, userId: id })).status).toBe(400);
    expect((await request(app).post('/api/v1/vehicles').set('Authorization', auth).send({ ...vehicle, batteryCapacityKwh: 0 })).status).toBe(400);
    const result = await request(app).post('/api/v1/vehicles').set('Authorization', auth).send(vehicle);
    expect(result.status).toBe(201);
    expect(create).toHaveBeenCalledOnce();
    expect(create).toHaveBeenCalledWith({ ...vehicle, userId });
  });

  it('scopes edits and deletes to the caller and preserves vehicle history', async () => {
    const update = vi.spyOn(vehicleRepository, 'updateOwned').mockResolvedValue(null);
    const remove = vi.spyOn(vehicleRepository, 'deleteOwned').mockResolvedValueOnce('NOT_FOUND').mockResolvedValueOnce('IN_USE').mockResolvedValueOnce('DELETED');
    const path = `/api/v1/vehicles/${id}`;
    expect((await request(app).patch(path).set('Authorization', auth).send({})).status).toBe(400);
    expect((await request(app).patch(path).set('Authorization', auth).send({ model: 'Updated' })).status).toBe(404);
    expect(update).toHaveBeenCalledOnce();
    expect(update).toHaveBeenCalledWith(id, userId, { model: 'Updated' });
    expect((await request(app).delete(path).set('Authorization', auth)).status).toBe(404);
    expect((await request(app).delete(path).set('Authorization', auth)).status).toBe(409);
    const deleted = await request(app).delete(path).set('Authorization', auth);
    expect(deleted.body.data).toEqual({ deleted: true });
    expect(remove.mock.calls).toEqual([[id, userId], [id, userId], [id, userId]]);
  });

  it('updates only the signed-in profile name', async () => {
    const now = new Date();
    const update = vi.spyOn(prisma.user, 'update').mockResolvedValue({
      id: userId, name: 'Driver', email: 'driver@example.test', role: 'DRIVER', createdAt: now, updatedAt: now,
    } as never);
    expect((await request(app).patch('/api/v1/auth/me').set('Authorization', auth).send({ name: 'Driver', role: 'STATION_ADMIN' })).status).toBe(400);
    const result = await request(app).patch('/api/v1/auth/me').set('Authorization', auth).send({ name: ' Driver ' });
    expect(result.body.data).toMatchObject({ id: userId, name: 'Driver', role: 'TRAVELER' });
    expect(update).toHaveBeenCalledOnce();
    expect(update).toHaveBeenCalledWith({ where: { id: userId }, data: { name: 'Driver' } });
  });

  it('checks vehicle usage under a vehicle-row lock before deletion', async () => {
    const tx = { $queryRaw: vi.fn().mockResolvedValue([{ id }]), vehicle: { deleteMany: vi.fn().mockResolvedValue({ count: 0 }) } };
    const db = { $transaction: async (run: (client: typeof tx) => unknown) => run(tx) };
    expect(await new VehicleRepository(db as never).deleteOwned(id, userId)).toBe('IN_USE');
    expect(tx.$queryRaw.mock.calls[0].slice(1)).toEqual([id, userId]);
    expect(tx.$queryRaw.mock.invocationCallOrder[0]).toBeLessThan(tx.vehicle.deleteMany.mock.invocationCallOrder[0]);
    expect(tx.vehicle.deleteMany).toHaveBeenCalledWith({ where: {
      id, userId, trips: { none: {} }, chargingSessions: { none: {} }, batteryHealthLogs: { none: {} }, sosRequests: { none: {} },
    } });
  });
});
