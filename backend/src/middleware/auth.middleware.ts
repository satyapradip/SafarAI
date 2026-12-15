import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { idleDeadlineMs } from '../services/session-idle.js';
import { TokenPayload, UserRole, UserRoleEnum } from '@safarai/types';
import { config } from '../config/index.js';
import { prisma } from '../db/prisma.js';
import { redis } from '../db/redis.js';
import { ForbiddenError, ServiceUnavailableError, UnauthorizedError } from './error.middleware.js';

/** Claims every access token must carry (R1-D). A token without them is rejected, not partially trusted. */
const accessTokenClaimsSchema = z.object({
  sub: z.string().uuid(),
  email: z.string().optional(),
  role: z.nativeEnum(UserRoleEnum),
  fleetId: z.string().nullable().optional(),
  iat: z.number(),
  exp: z.number(),
  idleUntil: z.number().int().positive().optional(),
});

export class InvalidAccessTokenError extends Error {
  constructor(public readonly reason: 'EXPIRED' | 'INVALID') {
    super(reason === 'EXPIRED' ? 'Access token has expired' : 'Invalid access token');
  }
}

/**
 * Verifies an access token: HS256 signature with the access secret (a refresh token never passes), expiry,
 * and the required claims. Throws InvalidAccessTokenError. Shared by HTTP and Socket.IO authentication.
 */
export function verifyAccessToken(token: string): { payload: TokenPayload; issuedAtSec: number; expiresAtMs: number } {
  let decoded: unknown;
  try {
    decoded = jwt.verify(token, config.JWT_SECRET, { algorithms: ['HS256'] });
  } catch (err) {
    throw new InvalidAccessTokenError(err instanceof jwt.TokenExpiredError ? 'EXPIRED' : 'INVALID');
  }
  const claims = accessTokenClaimsSchema.safeParse(decoded);
  if (!claims.success) {
    throw new InvalidAccessTokenError('INVALID');
  }
  const { sub, email, role, fleetId, iat, exp } = claims.data;
  const expiresAtMs = Math.min(exp * 1000, idleDeadlineMs(claims.data));
  if (Date.now() >= expiresAtMs) throw new InvalidAccessTokenError('EXPIRED');
  return { payload: { sub, email: email ?? '', role, fleetId, iat, exp }, issuedAtSec: iat, expiresAtMs };
}

/**
 * Session revocation (R1-D). When a refresh-token replay is detected every session of the user is revoked
 * by recording the revocation time: any access or refresh token issued at or before it is refused. Access
 * tokens carry no per-token id, so logging out of one device cannot revoke that device's access token early;
 * it stays valid until it expires (JWT_ACCESS_EXPIRES_IN, 15 minutes by default).
 */
const userRevocationKey = (userId: string) => `denylist:user_family:${userId}`;

export async function revokeAllSessionsOfUser(userId: string, nowSec = Date.now() / 1000): Promise<void> {
  // Kept for the refresh-token lifetime: no token issued before this moment can outlive it.
  await redis.set(userRevocationKey(userId), String(nowSec), 'EX', 86400 * 7);
}

/** Whether a token issued at `issuedAtSec` for `userId` predates a recorded revocation of the user's sessions. */
export async function isIssuedBeforeRevocation(userId: string, issuedAtSec: number): Promise<boolean> {
  const revokedAt = Number(await redis.get(userRevocationKey(userId)));
  return Number.isFinite(revokedAt) && revokedAt > 0 && issuedAtSec <= revokedAt;
}

function bearerToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  return authHeader.slice('Bearer '.length);
}

/** Verified identity for a request, or the reason it was refused. */
async function resolveUser(token: string): Promise<TokenPayload> {
  let verified;
  try {
    verified = verifyAccessToken(token);
  } catch (err) {
    throw new UnauthorizedError(
      err instanceof InvalidAccessTokenError && err.reason === 'EXPIRED' ? 'Access token has expired' : 'Invalid access token'
    );
  }
  if (await isIssuedBeforeRevocation(verified.payload.sub, verified.issuedAtSec)) {
    throw new UnauthorizedError('Session has been revoked');
  }
  return verified.payload;
}

export function authenticate(req: Request, _res: Response, next: NextFunction): void {
  const token = bearerToken(req);
  if (!token) {
    next(new UnauthorizedError('Missing or invalid Authorization header'));
    return;
  }
  resolveUser(token).then(
    (user) => {
      req.user = user;
      next();
    },
    (err) => next(err)
  );
}

/**
 * Attaches a verified identity when a valid token is present. An absent or invalid token means "guest".
 * A revocation check that cannot be completed (503) is passed on: the caller is not silently downgraded to
 * a guest while the session state is unknown.
 */
export function optionalAuthenticate(req: Request, _res: Response, next: NextFunction): void {
  const token = bearerToken(req);
  if (!token) {
    next();
    return;
  }
  resolveUser(token).then(
    (user) => {
      req.user = user;
      next();
    },
    (err) => (err instanceof ServiceUnavailableError ? next(err) : next()) // Invalid token: guest
  );
}

/** The client-facing role of a stored account (DRIVER is stored for TRAVELER). */
const clientRole = (role: string): string => (role === 'DRIVER' ? 'TRAVELER' : role);

/**
 * Role-based authorization (R1-D). The token's role must allow the route, and the role is then confirmed
 * against the persisted account, so a stale token cannot keep a role the account no longer has.
 * Authenticated but not permitted is 403 (re-authenticating would not help); a failed lookup is 503.
 */
export function requireRole(allowedRoles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const user = req.user;
    if (!user) {
      next(new UnauthorizedError('Authentication required'));
      return;
    }
    if (!allowedRoles.includes(user.role)) {
      next(new ForbiddenError());
      return;
    }
    prisma.user
      .findUnique({ where: { id: user.sub }, select: { role: true } })
      .then(
        (stored) => {
          if (!stored) {
            next(new UnauthorizedError('Authentication required'));
          } else if (!allowedRoles.includes(clientRole(stored.role) as UserRole)) {
            next(new ForbiddenError());
          } else {
            next();
          }
        },
        () => next(new ServiceUnavailableError('AUTH_UNAVAILABLE', 'Authorization is temporarily unavailable'))
      );
  };
}
