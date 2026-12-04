import http from 'http';
import { createApp } from './app.js';
import { config } from './config/index.js';
import { logger } from './middleware/error.middleware.js';
import { socketService } from './realtime/socket.js';
import { initDatabase, prisma } from './db/prisma.js';
import { redis } from './db/redis.js';
import { describeDatabaseTarget } from './db/db-logging.js';
import { installFatalErrorHandlers, installShutdownHandlers } from './process-handlers.js';
import { sosService } from './services/sos.service.js';

// Uncaught exceptions and unhandled rejections are logged through the redacting logger, then the process
// exits (code 1); it never continues in an undefined state.
installFatalErrorHandlers(process, logger);

const app = createApp();
const server = http.createServer(app);

// Initialize Socket.io Server
const io = socketService.init(server);
let incidentCleanup: Promise<void> | null = null;
const purgeExpiredIncidents = () => {
  if (incidentCleanup) return;
  incidentCleanup = sosService.purgeExpired().catch(() => {
    logger.warn('Expired incident cleanup is temporarily unavailable');
  }).finally(() => { incidentCleanup = null; });
};
const incidentCleanupTimer = setInterval(purgeExpiredIncidents, 15 * 60_000);
incidentCleanupTimer.unref();

server.listen(config.PORT, async () => {
  logger.info(`⚡ SafarAI Backend API server running on port ${config.PORT} [${config.NODE_ENV}]`);
  // Protocol and local/remote only: never the connection string, user, host or database name.
  logger.info(describeDatabaseTarget(config.DATABASE_URL), '🔌 Database target configured');
  logger.info(`🌐 Environment: ${config.NODE_ENV}`);
  logger.info(`📡 Health Check available at: http://localhost:${config.PORT}/api/v1/health`);

  if (redis.fallback === 'none') {
    // Production: no in-memory fallback. Until Redis answers, /health/ready reports NOT_READY and requests
    // that need it fail with 503; the process stays alive (liveness) and reconnects with backoff.
    logger.info('🧱 Redis has no in-memory fallback in this environment; readiness waits for Redis');
  }
  try {
    await initDatabase();
    // initDatabase only connects; it does not migrate or synchronize the schema.
    logger.info('✅ Database connected');
  } catch (e) {
    // The error object, not its interpolated message: the logger reduces a Prisma error to its code.
    logger.warn({ err: e }, '⚠️ Database initialization warning');
  }
});

// Graceful Shutdown
installShutdownHandlers(process, logger, async () => {
  clearInterval(incidentCleanupTimer);
  try {
    // Socket.IO closes upgraded connections and drains its attached HTTP server.
    await io.close();
  } finally {
    try {
      redis.close();
    } finally {
      await incidentCleanup;
      await prisma.$disconnect();
    }
  }
});
