import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

const REQUEST_ID_PATTERN = /^[A-Za-z0-9._-]{1,64}$/;

/**
 * Assigns a request id and finalises the canonical API envelope: every JSON body shaped
 * `{ success: boolean, ... }` gets `meta.requestId` and `meta.timestamp` (existing
 * pagination meta is preserved). Bodies that are not envelopes (e.g. health probes) are untouched.
 */
export function envelopeMiddleware(req: Request, res: Response, next: NextFunction): void {
  const incoming = req.header('x-request-id');
  const requestId = incoming && REQUEST_ID_PATTERN.test(incoming) ? incoming : randomUUID();
  res.locals.requestId = requestId;
  res.setHeader('X-Request-Id', requestId);

  const originalJson = res.json.bind(res);
  res.json = (body?: unknown): Response => {
    if (body && typeof body === 'object' && typeof (body as { success?: unknown }).success === 'boolean') {
      const existing = (body as { meta?: Record<string, unknown> }).meta ?? {};
      return originalJson({
        ...(body as object),
        meta: { ...existing, requestId, timestamp: new Date().toISOString() },
      });
    }
    return originalJson(body);
  };
  next();
}
