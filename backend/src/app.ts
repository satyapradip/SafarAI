import express, { Express } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import pinoHttp from 'pino-http';
import { config } from './config/index.js';
import { logger, errorHandler, NotFoundError, httpLogSerializers } from './middleware/error.middleware.js';
import { envelopeMiddleware } from './middleware/envelope.middleware.js';
import { apiRoutes } from './routes/index.js';

import { configuredRecoveryMailer, type RecoveryMailer } from './services/recovery-mail.js';

export function createApp(options: { recoveryMailer?: RecoveryMailer } = {}): Express {
  const app = express();
  app.locals.recoveryMailer = options.recoveryMailer ?? configuredRecoveryMailer();

  // Client IP for rate limiting: forwarded headers are trusted only through the configured proxy hops.
  if (config.TRUST_PROXY_HOPS > 0) {
    app.set('trust proxy', config.TRUST_PROXY_HOPS);
  }

  // Security & HTTP Hardening
  app.use(
    helmet({
      contentSecurityPolicy: config.NODE_ENV === 'production',
      crossOriginEmbedderPolicy: false,
    })
  );

  // CORS Configuration with Credentials for httpOnly Cookies
  app.use(
    cors({
      origin: config.CORS_ORIGIN,
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'X-Request-Id'],
    })
  );

  // Request id + canonical response envelope meta
  app.use(envelopeMiddleware);

  // Structured HTTP Request Logging
  app.use(
    pinoHttp({
      logger,
      autoLogging: config.NODE_ENV !== 'test',
      // Method, path and status only: no query string (coordinates) and no headers (Set-Cookie carries the
      // refresh token).
      serializers: httpLogSerializers,
    })
  );

  // Body and Cookie Parsing
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true, limit: '1mb' }));
  app.use(cookieParser());

  // Mount API v1 Routes
  app.use('/api/v1', apiRoutes);

  // 404 Catch-All
  app.use((req) => {
    throw new NotFoundError(`Endpoint ${req.method} ${req.path}`);
  });

  // Centralized Error Handling
  app.use(errorHandler);

  return app;
}
