import http from 'http';
import { createApp } from './app.js';
import { config } from './config/index.js';
import { logger } from './middleware/error.middleware.js';
import { socketService } from './realtime/socket.js';

const app = createApp();
const server = http.createServer(app);

// Initialize Socket.io Server
socketService.init(server);

server.listen(config.PORT, () => {
  logger.info(`⚡ SafarAI Backend REST & WebSocket Service listening on port ${config.PORT}`);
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
