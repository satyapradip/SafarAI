import http from 'http';
import { createApp } from './app.js';
import { config } from './config/index.js';
import { logger } from './middleware/error.middleware.js';
import { socketService } from './realtime/socket.js';
import { initDatabase } from './db/prisma.js';

const app = createApp();
const server = http.createServer(app);

// Initialize Socket.io Server
socketService.init(server);

server.listen(config.PORT, async () => {
  logger.info(`⚡ SafarAI Backend API server running on port ${config.PORT} [${config.NODE_ENV}]`);
  logger.info(`🔌 Database target: ${config.DATABASE_URL.replace(/:[^:@]+@/, ':****@')}`);
  logger.info(`🌐 Environment: ${config.NODE_ENV}`);
  logger.info(`📡 Health Check available at: http://localhost:${config.PORT}/api/v1/health`);

  try {
    await initDatabase();
    logger.info('✅ Database connected and schema synchronized successfully');
  } catch (e) {
    logger.warn(`⚠️ Database initialization warning: ${e instanceof Error ? e.message : String(e)}`);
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
