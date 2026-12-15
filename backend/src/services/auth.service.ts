import { credentials } from '../repositories/credentials.js';
import argon2 from 'argon2';
import jwt, { SignOptions } from 'jsonwebtoken';
import { randomUUID } from 'crypto';
import { Prisma } from '@prisma/client';
import {
  RegisterRequest,
  LoginRequest,
  AuthResponse,
  TokenPayload,
  UserDto,
  UserRole,
  UpdateProfileRequest,
  AccountPrivacyDto,
} from '@safarai/types';
import { prisma } from '../db/prisma.js';
import { redis } from '../db/redis.js';
import { config } from '../config/index.js';
import { z } from 'zod';
import { idleDeadlineMs, SESSION_IDLE_MS } from './session-idle.js';
import {
  ConflictError,
  UnauthorizedError,
  NotFoundError,
  ServiceUnavailableError,
} from '../middleware/error.middleware.js';
import { isIssuedBeforeRevocation, revokeAllSessionsOfUser } from '../middleware/auth.middleware.js';

/** Claims every refresh token must carry (R1-D). */
const refreshTokenClaimsSchema = z.object({
  sub: z.string().uuid(),
  jti: z.string().min(1),
  credentialVersion: z.number().int().nonnegative().default(0),
  iat: z.number(),
  exp: z.number(),
  idleUntil: z.number().int().positive().optional(),
});

export class AuthService {
  private formatUserDto(user: {
    id: string;
    name: string;
    email: string;
    role: UserRole | string;
    phoneNumber?: string | null;
    fleetId?: string | null;
    createdAt: Date;
    updatedAt: Date;
  }): UserDto {
    // Consumer architecture: surface DRIVER as TRAVELER to the consumer frontend
    const clientRole = (user.role === 'DRIVER' ? 'TRAVELER' : user.role) as UserRole;
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      role: clientRole,
      phoneNumber: user.phoneNumber,
      fleetId: user.fleetId,
      createdAt: user.createdAt.toISOString(),
      updatedAt: user.updatedAt.toISOString(),
    };
  }

  private generateAccessToken(user: { id: string; email: string; role: string; fleetId?: string | null }, issuedAt: number, idleUntil = Math.round(issuedAt * 1000) + SESSION_IDLE_MS): string {
    const clientRole = (user.role === 'DRIVER' ? 'TRAVELER' : user.role) as UserRole;
    const payload: TokenPayload = {
      sub: user.id,
      email: user.email,
      role: clientRole,
      fleetId: user.fleetId,
    };
    const options: SignOptions = {
      expiresIn: config.JWT_ACCESS_EXPIRES_IN as unknown as number,
    };
    return jwt.sign({ ...payload, iat: issuedAt, idleUntil }, config.JWT_SECRET, options);
  }

  private generateRefreshToken(user: { id: string; email: string; role: string; fleetId?: string | null; credentialVersion: number }, issuedAt: number, idleUntil = Math.round(issuedAt * 1000) + SESSION_IDLE_MS): {
    token: string;
    jti: string;
  } {
    const jti = randomUUID();
    const payload: TokenPayload = {
      sub: user.id,
      email: user.email,
      role: user.role as UserRole,
      fleetId: user.fleetId,
      jti,
    };
    const options: SignOptions = {
      expiresIn: config.JWT_REFRESH_EXPIRES_IN as unknown as number,
    };
    const token = jwt.sign({ ...payload, iat: issuedAt, idleUntil, credentialVersion: user.credentialVersion }, config.JWT_REFRESH_SECRET, options);
    return { token, jti };
  }

  async register(data: RegisterRequest): Promise<{ auth: AuthResponse; refreshToken: string }> {
    const issuedAt = Date.now() / 1000;
    const existing = await prisma.user.findUnique({
      where: { email: data.email.toLowerCase() },
    });

    if (existing) {
      throw new ConflictError('An account with this email address already exists');
    }

    const passwordHash = await argon2.hash(data.password, {
      type: argon2.argon2id,
      memoryCost: 65536,
      timeCost: 3,
      parallelism: 1,
    });

    // R1-D: self-registration always creates a TRAVELER (stored as DRIVER for the PostgreSQL enum). The
    // request's role is never read and no fleet is ever attached; tokens are issued from the stored row.
    const user = await prisma.user.create({
      data: {
        name: data.name,
        email: data.email.toLowerCase(),
        passwordHash,
        role: 'DRIVER',
        phoneNumber: data.phoneNumber,
        fleetId: null,
      },
    });

    const accessToken = this.generateAccessToken(user, issuedAt);
    const { token: refreshToken } = this.generateRefreshToken(user, issuedAt);

    return {
      auth: {
        user: this.formatUserDto(user),
        accessToken,
      },
      refreshToken,
    };
  }

  async login(data: LoginRequest): Promise<{ auth: AuthResponse; refreshToken: string }> {
    const issuedAt = Date.now() / 1000;
    const user = await credentials.byEmail(data.email.toLowerCase());

    if (!user) {
      throw new UnauthorizedError('Invalid email or password');
    }

    const isValidPassword = await argon2.verify(user.passwordHash, data.password);
    if (!isValidPassword) {
      throw new UnauthorizedError('Invalid email or password');
    }

    const accessToken = this.generateAccessToken(user, issuedAt);
    const { token: refreshToken } = this.generateRefreshToken(user, issuedAt);

    return {
      auth: {
        user: this.formatUserDto(user),
        accessToken,
      },
      refreshToken,
    };
  }

  async refresh(refreshToken: string, activityAgeMs?: number): Promise<{ auth: AuthResponse; newRefreshToken: string; idleUntil: number }> {
    if (!refreshToken) {
      throw new UnauthorizedError('Refresh token required');
    }

    const issuedAt = Date.now() / 1000;
    let decoded: unknown;
    try {
      decoded = jwt.verify(refreshToken, config.JWT_REFRESH_SECRET, { algorithms: ['HS256'] });
    } catch {
      throw new UnauthorizedError('Invalid or expired refresh token');
    }

    const claims = refreshTokenClaimsSchema.safeParse(decoded);
    if (!claims.success) {
      throw new UnauthorizedError('Malformed refresh token');
    }
    const payload = claims.data;
    const now = Math.round(issuedAt * 1000);
    const previousDeadline = idleDeadlineMs(payload);
    // Check the old deadline first. Even a new interaction cannot revive an expired session.
    if (now >= previousDeadline) throw new UnauthorizedError('Session expired. Please sign in again.');
    // Silent rotation (including socket reconnects) must preserve the original idle deadline.
    // Only an elapsed duration is accepted, never a browser-supplied expiry date.
    const idleUntil = activityAgeMs === undefined
      ? previousDeadline
      : Math.max(previousDeadline, now + SESSION_IDLE_MS - Math.max(0, activityAgeMs));

    // Check if token was previously revoked / replayed
    const isDenylisted = await redis.exists(`denylist:token:${payload.jti}`);
    if (isDenylisted) {
      // Suspected token replay attack: revoke every session of this user. Every access and refresh token
      // issued until now is refused from here on (checked in authenticate and below).
      await revokeAllSessionsOfUser(payload.sub);
      throw new UnauthorizedError('Refresh token reuse detected. Session terminated for security.');
    }

    if (await isIssuedBeforeRevocation(payload.sub, payload.iat)) {
      throw new UnauthorizedError('Session has been revoked');
    }

    const user = await credentials.byId(payload.sub);

    if (!user || (user.credentialVersion ?? 0) !== payload.credentialVersion) {
      // The account no longer exists: the session is invalid (401), not a missing resource.
      throw new UnauthorizedError('Invalid or expired refresh token');
    }

    // Claim this rotation once across all API processes before issuing tokens.
    const remainingSeconds = Math.max(1, payload.exp - Math.floor(Date.now() / 1000));
    if (!(await redis.setIfAbsent(`denylist:token:${payload.jti}`, 'revoked', remainingSeconds))) {
      await revokeAllSessionsOfUser(payload.sub);
      throw new UnauthorizedError('Refresh token reuse detected. Session terminated for security.');
    }

    const newAccessToken = this.generateAccessToken(user, issuedAt, idleUntil);
    const { token: newRefreshToken } = this.generateRefreshToken(user, issuedAt, idleUntil);

    return {
      auth: {
        user: this.formatUserDto(user),
        accessToken: newAccessToken,
      },
      newRefreshToken,
      idleUntil,
    };
  }

  async logout(refreshToken?: string): Promise<void> {
    if (refreshToken) {
      // Logout revokes this device's refresh token only. Its access token cannot be revoked early (no
      // per-token id) and stays valid until it expires.
      let claims;
      try {
        claims = refreshTokenClaimsSchema.safeParse(
          jwt.verify(refreshToken, config.JWT_REFRESH_SECRET, { algorithms: ['HS256'] })
        );
      } catch {
        // Token already invalid or expired, ignore
        return;
      }
      if (claims.success) {
        const remainingSeconds = Math.max(1, claims.data.exp - Math.floor(Date.now() / 1000));
        await redis.set(`denylist:token:${claims.data.jti}`, 'revoked', 'EX', remainingSeconds);
      }
    }
  }

  async getMe(userId: string): Promise<UserDto> {
    const user = await prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user) {
      throw new NotFoundError('User not found');
    }

    return this.formatUserDto(user);
  }

  async updateMe(userId: string, data: UpdateProfileRequest): Promise<UserDto> {
    try {
      const user = await prisma.user.update({ where: { id: userId }, data: { name: data.name } });
      return this.formatUserDto(user);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
        throw new NotFoundError('User');
      }
      throw new ServiceUnavailableError('PROFILE_UNAVAILABLE', 'Profile data is temporarily unavailable');
    }
  }

  async getAccountPrivacy(userId: string): Promise<AccountPrivacyDto> {
    const user = await prisma.user.findUnique({ where: { id: userId }, select: { dataDeletionRequestedAt: true } })
      .catch(() => { throw new ServiceUnavailableError('PROFILE_UNAVAILABLE', 'Privacy settings are temporarily unavailable.'); });
    if (!user) throw new NotFoundError('User');
    return { deletionRequestedAt: user.dataDeletionRequestedAt?.toISOString() ?? null };
  }

  async requestDataDeletion(userId: string): Promise<AccountPrivacyDto> {
    await prisma.user.updateMany({
      where: { id: userId, dataDeletionRequestedAt: null },
      data: { dataDeletionRequestedAt: new Date() },
    }).catch(() => { throw new ServiceUnavailableError('PROFILE_UNAVAILABLE', 'The deletion request could not be saved.'); });
    return this.getAccountPrivacy(userId);
  }
}

export const authService = new AuthService();
