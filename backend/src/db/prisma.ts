import { PrismaClient } from '@prisma/client';
import { config } from '../config/index.js';
import { logger } from '../middleware/error.middleware.js';
import { attachPrismaLogging } from './db-logging.js';

/**
 * Prisma emits warnings and errors as events, logged through the app logger (db/db-logging.ts), never to
 * stdout: Prisma's own output bypasses log redaction and can render query argument values.
 */
function createPrismaClient() {
  const client = new PrismaClient({
    log: [
      { emit: 'event', level: 'warn' },
      { emit: 'event', level: 'error' },
    ],
  });
  attachPrismaLogging(client, logger);
  return client;
}

type AppPrismaClient = ReturnType<typeof createPrismaClient>;

declare global {
  // eslint-disable-next-line no-var
  var prisma: AppPrismaClient | undefined;
}

export const prisma = global.prisma || createPrismaClient();

if (config.NODE_ENV !== 'production') {
  global.prisma = prisma;
}

/**
 * Resilient initialization that connects to PostgreSQL with retry. Schema is managed by `prisma migrate`.
 */
export async function initDatabase(maxRetries = 5, delayMs = 1500): Promise<void> {
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      await prisma.$connect();
      return;
    } catch (err) {
      if (attempt === maxRetries) {
        throw err;
      }
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
}
