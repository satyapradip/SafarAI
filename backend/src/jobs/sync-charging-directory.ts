import { prisma } from '../db/prisma.js';
import { logger } from '../middleware/error.middleware.js';
import { syncOnce } from './charging-schedule.js';

const controller = new AbortController();
const abort = () => controller.abort();
process.once('SIGINT', abort);
process.once('SIGTERM', abort);
void syncOnce(controller.signal)
  .then((ok) => {
    if (!ok) process.exitCode = 1;
  })
  .catch(() => {
    logger.error('Charging directory worker failed before completing the scan');
    process.exitCode = 1;
  })
  .finally(async () => {
    process.off('SIGINT', abort);
    process.off('SIGTERM', abort);
    await prisma.$disconnect();
  });
