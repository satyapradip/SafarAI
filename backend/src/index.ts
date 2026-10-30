import http from 'http';
import { createApp } from './app.js';
import { config } from './config/index.js';
import { logger } from './middleware/error.middleware.js';
import { socketService } from './realtime/socket.js';
import { initDatabase } from './db/prisma.js';
import { describeDatabaseTarget } from './db/db-logging.js';
import { installFatalErrorHandlers } from './process-handlers.js';

// Uncaught exceptions and unhandled rejections are logged through the redacting logger, then the process
// exits (code 1); it never continues in an undefined state.
installFatalErrorHandlers(process, logger);

const app = createApp();
const server = http.createServer(app);

// Initialize Socket.io Server
socketService.init(server);

server.listen(config.PORT, async () => {
  logger.info(`⚡ SafarAI Backend API server running on port ${config.PORT} [${config.NODE_ENV}]`);
  // Protocol and local/remote only: never the connection string, user, host or database name.
  logger.info(describeDatabaseTarget(config.DATABASE_URL), '🔌 Database target configured');
  logger.info(`🌐 Environment: ${config.NODE_ENV}`);
  logger.info(`📡 Health Check available at: http://localhost:${config.PORT}/api/v1/health`);

  try {
    await initDatabase();
    logger.info('✅ Database connected and schema synchronized successfully');
  } catch (e) {
    // The error object, not its interpolated message: the logger reduces a Prisma error to its code.
    logger.warn({ err: e }, '⚠️ Database initialization warning');
  }
});

// Graceful Shutdown
process.on('SIGTERM', () => {
  logger.info('SIGTERM received. Shutting down HTTP server gracefully...');
  server.close(() => {
    logger.info('HTTP server closed');
    process.exit(0);
  });
});
