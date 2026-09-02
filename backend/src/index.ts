import http from 'http';
import { createApp } from './app.js';
import { config } from './config/index.js';
import { logger } from './middleware/error.middleware.js';
import { socketService } from './realtime/socket.js';
import { syncDatabaseEnums } from './db/prisma.js';

const app = createApp();
const server = http.createServer(app);

// Initialize Socket.io Server
socketService.init(server);

// Ensure PostgreSQL schema enums natively support TRAVELER
syncDatabaseEnums().catch((e) => logger.warn({ err: e }, 'Database enum sync skipped'));

server.listen(config.PORT, () => {
  logger.info(`⚡ SafarAI Backend API server running on port ${config.PORT} [${config.NODE_ENV}]`);
  logger.info(`🔌 Database connected to: ${config.DATABASE_URL.replace(/:[^:@]+@/, ':****@')}`);
  logger.info(`🌐 Environment: ${config.NODE_ENV}`);
  logger.info(`📡 Health Check available at: http://localhost:${config.PORT}/api/v1/health`);
});

// Graceful Shutdown
process.on('SIGTERM', () => {
  logger.info('SIGTERM received. Shutting down HTTP server gracefully...');
  server.close(() => {
    logger.info('HTTP server closed');
    process.exit(0);
  });
});
