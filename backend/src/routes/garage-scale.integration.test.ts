import { randomUUID } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { writeFileSync } from 'node:fs';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { expect, it } from 'vitest';
import { assertIntegrationTarget } from '../db/target-guard.js';

// Only the disposable workflow supplies this output path after its restore and isolation checks.
it.skipIf(!process.env.SAFARAI_GARAGE_SAMPLE)('measures complete owner and fleet garage responses', async () => {
  expect(process.env.GITHUB_ACTIONS).toBe('true');
  assertIntegrationTarget(process.env);
  for (const key of ['DATABASE_URL', 'DIRECT_URL']) {
    const target = new URL(process.env[key]!);
    expect([target.hostname, target.pathname, target.username]).toEqual(['127.0.0.1', '/safarai_staging', 'safarai_runtime']);
  }
  const { prisma } = await import('../db/prisma.js');
  const { createApp } = await import('../app.js');
  const { config } = await import('../config/index.js');
  const app = createApp();
  const samples = [];
  try {
    for (const count of [5, 100, 1000]) {
      const fleet = count > 5 ? await prisma.fleet.create({ data: { name: 'Sample fleet', contactEmail: 'fleet@example.test' } }) : null;
      const userData = () => ({ name: 'Sample driver', email: randomUUID() + '@example.test', passwordHash: 'disabled', fleetId: fleet?.id });
      const owner = await prisma.user.create({ data: userData() });
      const actor = fleet ? await prisma.user.create({ data: { ...userData(), role: 'FLEET_MANAGER' } }) : owner;
      const rows = Array.from({ length: count }, (_, index) => ({
        id: randomUUID(), userId: owner.id, fleetId: fleet?.id, make: 'Fixture', model: 'Tourer ' + index,
        year: 2025, batteryCapacityKwh: 60, createdAt: new Date(Date.UTC(2026, 0, 1) + index),
      }));
      await prisma.vehicle.createMany({ data: rows });
      const role = fleet ? 'FLEET_MANAGER' : 'TRAVELER';
      const token = jwt.sign({ sub: actor.id, role, email: actor.email, fleetId: actor.fleetId }, config.JWT_SECRET, { expiresIn: '5m' });
      const get = (path: string) => request(app).get('/api/v1/vehicles' + path).set('Authorization', 'Bearer ' + token);
      const warm = await get('').expect(200);
      expect(warm.body.data.map((row: {id: string}) => row.id)).toEqual(rows.map(row => row.id).reverse());
      await get('/' + rows[0].id).expect(200);
      if (fleet) {
        const matrix = await request(app).get('/api/v1/battery/fleet/' + fleet.id).set('Authorization', 'Bearer ' + token).expect(200);
        expect(matrix.body.data.vehicles.map((v: {vehicleId: string}) => v.vehicleId).sort()).toEqual(rows.map(v => v.id).sort());
      }
      const elapsed = [];
      for (let i = 0; i < 20; i++) {
        const start = performance.now();
        const response = await get('').expect(200);
        elapsed.push(performance.now() - start);
        expect(response.body.data).toHaveLength(count);
      }
      elapsed.sort((a, b) => a - b);
      samples.push({ role, count, bytes: Buffer.byteLength(warm.text), reads: elapsed.length,
        p50Ms: Number(elapsed[9].toFixed(2)), p95Ms: Number(elapsed[18].toFixed(2)) });
    }
    writeFileSync(process.env.SAFARAI_GARAGE_SAMPLE!, JSON.stringify(samples));
  } finally {
    await prisma.$disconnect();
  }
}, 60_000);
