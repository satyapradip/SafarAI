import { randomUUID } from 'node:crypto';
import { vi } from 'vitest';
import { prisma } from '../prisma.js';

interface Incident {
  id: string;
  ownerUserId: string;
  createdAt: Date;
  expiresAt: Date;
  latitude: number;
  longitude: number;
}

export function mockSosPersistence() {
  const rows: Incident[] = [];
  const create = vi.spyOn(prisma.sosIncident, 'create').mockImplementation((async (args: { data: Omit<Incident, 'id'> }) => {
    const row = { id: randomUUID(), ...args.data };
    rows.push(row);
    return row;
  }) as never);
  vi.spyOn(prisma.sosIncident, 'findFirst').mockImplementation((async ({ where }: {
    where: { id: string; ownerUserId: string; expiresAt: { gt: Date } };
  }) => rows.find((row) => row.id === where.id && row.ownerUserId === where.ownerUserId && row.expiresAt > where.expiresAt.gt) ?? null) as never);
  return { rows, create };
}
