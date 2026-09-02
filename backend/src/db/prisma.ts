import { PrismaClient } from '@prisma/client';
import { config } from '../config/index.js';

declare global {
  // eslint-disable-next-line no-var
  var prisma: PrismaClient | undefined;
}

export const prisma =
  global.prisma ||
  new PrismaClient({
    log: config.NODE_ENV === 'development' ? ['query', 'error', 'warn'] : ['error'],
  });

if (config.NODE_ENV !== 'production') {
  global.prisma = prisma;
}

/**
 * Ensures the PostgreSQL database enums natively support TRAVELER without requiring manual migrations.
 */
export async function syncDatabaseEnums(): Promise<void> {
  try {
    await prisma.$executeRawUnsafe(`ALTER TYPE "UserRole" ADD VALUE IF NOT EXISTS 'TRAVELER';`);
  } catch {
    // Enums are already up-to-date or managed externally
  }
}
