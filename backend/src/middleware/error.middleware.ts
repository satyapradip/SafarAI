import { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';
import { ApiErrorResponse } from '@safarai/types';
import pino from 'pino';

/**
 * Credential-bearing fields that must never reach a log line, wherever they appear in a logged object
 * (Phase 2). A backstop: code should not log them in the first place. Paths are pino `redact` syntax.
 */
export const LOG_REDACT_PATHS = [
  'password',
  '*.password',
  'token',
  '*.token',
  'accessToken',
  '*.accessToken',
  'refreshToken',
  '*.refreshToken',
  'apiKey',
  '*.apiKey',
  'api_key',
  '*.api_key',
  'authorization',
  '*.authorization',
  '*.headers.authorization',
  '*.headers.cookie',
  '*.headers["set-cookie"]',
  'cookie',
  '*.cookie',
];

export const logger = pino({
  level: process.env.LOG_LEVEL || 'info',
  redact: { paths: LOG_REDACT_PATHS, censor: '[REDACTED]' },
  transport:
    process.env.NODE_ENV === 'development'
      ? {
          target: 'pino-pretty',
          options: {
            colorize: true,
            translateTime: 'SYS:standard',
            ignore: 'pid,hostname',
          },
        }
      : undefined,
});

/**
 * The request as the HTTP log records it: method and path only (Phase 2). The query string is dropped
 * because it carries coordinates (station search, itinerary and live-trip endpoints) and other request
 * data; headers are never logged.
 */
export function requestLogSerializer(req: { method?: string; url?: string }): { method?: string; path: string } {
  const url = req.url ?? '';
  const queryStart = url.indexOf('?');
  const path = queryStart === -1 ? url : url.slice(0, queryStart);
  // A trip-intent session id (`intent_` + 122 random bits) grants read access to a guest's trip, like a
  // bearer token (services/trip-access.service.ts), so it is masked in logged paths.
  return { method: req.method, path: path.replace(/(^|\/)intent_[^/]+/g, '$1intent_[REDACTED]') };
}

/**
 * The response as the HTTP log records it: status code only (Phase 2). pino-http's default response
 * serializer logs every response header, including `Set-Cookie`, which carries the refresh token on
 * register, login and refresh.
 */
export function responseLogSerializer(res: { statusCode?: number }): { statusCode?: number } {
  return { statusCode: res.statusCode };
}

/** The serializers the HTTP request logger uses (app.ts). */
export const httpLogSerializers = { req: requestLogSerializer, res: responseLogSerializer };

export class AppError extends Error {
  constructor(
    public readonly code: string,
    public readonly statusCode: number,
    message: string,
    public readonly details?: unknown
  ) {
    super(message);
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export class NotFoundError extends AppError {
  constructor(resource: string, id?: string) {
    super('NOT_FOUND', 404, id ? `${resource} with id ${id} not found` : `${resource} not found`);
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = 'Authentication required') {
    super('UNAUTHORIZED', 401, message);
  }
}

export class ForbiddenError extends AppError {
  constructor(message = 'You do not have permission to perform this action') {
    super('FORBIDDEN', 403, message);
  }
}

export class BadRequestError extends AppError {
  constructor(message: string, details?: unknown) {
    super('BAD_REQUEST', 400, message, details);
  }
}

export class ConflictError extends AppError {
  constructor(message: string) {
    super('CONFLICT', 409, message);
  }
}

/** A required upstream provider produced no usable data. Never replaced with synthetic data. */
export class ServiceUnavailableError extends AppError {
  constructor(code: string, message: string) {
    super(code, 503, message);
  }
}

/** The only message an unhandled (non-AppError) failure ever returns to a client (R1-E). */
export const INTERNAL_ERROR_MESSAGE = 'An unexpected internal error occurred';

/** Request-body failures raised by express.json() / body-parser, mapped to safe client errors. */
const BODY_PARSER_ERRORS: Record<string, { status: number; code: string; message: string }> = {
  'entity.parse.failed': { status: 400, code: 'VALIDATION_ERROR', message: 'Request body is not valid JSON' },
  'entity.too.large': { status: 413, code: 'PAYLOAD_TOO_LARGE', message: 'Request body is too large' },
  'encoding.unsupported': { status: 415, code: 'UNSUPPORTED_MEDIA_TYPE', message: 'Unsupported request encoding' },
  'charset.unsupported': { status: 415, code: 'UNSUPPORTED_MEDIA_TYPE', message: 'Unsupported request charset' },
  'request.aborted': { status: 400, code: 'BAD_REQUEST', message: 'Request was aborted' },
};

/** The fields of a Zod issue the error handler reports. */
interface ZodLikeIssue {
  path?: unknown;
  message?: string;
  code?: string;
}

export function errorHandler(
  err: Error,
  req: Request,
  res: Response,
  _next: NextFunction
): void {
  // Handle Zod Validation Errors. Duck-typed as well as `instanceof`, so a ZodError from another zod
  // copy (e.g. one bundled with @safarai/types) is still recognised.
  const zodLike = err as Error & { issues?: ZodLikeIssue[]; errors?: ZodLikeIssue[] };
  const isZodError = err instanceof ZodError || err.name === 'ZodError' || zodLike.issues !== undefined;
  if (isZodError) {
    const issues = zodLike.errors || zodLike.issues || [];
    const details = issues.map((e) => ({
      field: Array.isArray(e.path) ? e.path.join('.') : String(e.path || ''),
      message: e.message,
      code: e.code,
    }));
    // Provide explicit field validation summary so clients know exactly what parameter failed
    const summary = details.map((d) => (d.field ? `${d.field} (${d.message})` : d.message)).join(', ');
    const errorResponse: ApiErrorResponse = {
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: summary ? `Validation error: ${summary}` : 'Invalid request parameters',
        details,
        timestamp: new Date().toISOString(),
      },
    };
    res.status(400).json(errorResponse);
    return;
  }

  // Request-body parse failures: client errors, reported without parser internals or the raw body.
  const bodyError = BODY_PARSER_ERRORS[String((err as Error & { type?: unknown }).type)];
  if (bodyError) {
    const errorResponse: ApiErrorResponse = {
      success: false,
      error: { code: bodyError.code, message: bodyError.message, timestamp: new Date().toISOString() },
    };
    res.status(bodyError.status).json(errorResponse);
    return;
  }

  // Handle Custom AppError
  if (err instanceof AppError) {
    const errorResponse: ApiErrorResponse = {
      success: false,
      error: {
        code: err.code,
        message: err.message,
        details: err.details,
        timestamp: new Date().toISOString(),
      },
    };
    res.status(err.statusCode).json(errorResponse);
    return;
  }

  // Handle Unhandled Internal Server Errors. The client never receives the internal message, in any
  // environment (NODE_ENV defaults to development, so an environment check would leak in a misconfigured
  // deployment): it can carry ORM errors, SQL, file paths or provider responses. Details go to the log only.
  // The same masking as the HTTP log: no query string, no trip-intent session id.
  logger.error({ err, ...requestLogSerializer({ method: req.method, url: req.originalUrl }) }, 'Unhandled internal server error');

  const genericResponse: ApiErrorResponse = {
    success: false,
    error: {
      code: 'INTERNAL_SERVER_ERROR',
      message: INTERNAL_ERROR_MESSAGE,
      timestamp: new Date().toISOString(),
    },
  };
  res.status(500).json(genericResponse);
}
