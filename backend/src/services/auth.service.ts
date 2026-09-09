import argon2 from 'argon2';
import jwt, { SignOptions } from 'jsonwebtoken';
import { randomUUID } from 'crypto';
import {
  RegisterRequest,
  LoginRequest,
  AuthResponse,
  TokenPayload,
  UserDto,
  UserRole,
} from '@safarai/types';
import { prisma } from '../db/prisma.js';
import { redis } from '../db/redis.js';
import { config } from '../config/index.js';
import {
  ConflictError,
  UnauthorizedError,
  NotFoundError,
} from '../middleware/error.middleware.js';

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

  private generateAccessToken(user: { id: string; email: string; role: string; fleetId?: string | null }): string {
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
    return jwt.sign(payload, config.JWT_SECRET, options);
  }

  private generateRefreshToken(user: { id: string; email: string; role: string; fleetId?: string | null }): {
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
    const token = jwt.sign(payload, config.JWT_REFRESH_SECRET, options);
    return { token, jti };
  }

  async register(data: RegisterRequest): Promise<{ auth: AuthResponse; refreshToken: string }> {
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

    // Map TRAVELER to DRIVER for Prisma client and PostgreSQL enum compatibility
    const dbRole = (data.role === 'TRAVELER' ? 'DRIVER' : data.role) as any;

    const user = await prisma.user.create({
      data: {
        name: data.name,
        email: data.email.toLowerCase(),
        passwordHash,
        role: dbRole,
        phoneNumber: data.phoneNumber,
        fleetId: data.fleetId,
      },
    });

    const accessToken = this.generateAccessToken(user);
    const { token: refreshToken } = this.generateRefreshToken(user);

    return {
      auth: {
        user: this.formatUserDto(user),
        accessToken,
      },
      refreshToken,
    };
  }

  async login(data: LoginRequest): Promise<{ auth: AuthResponse; refreshToken: string }> {
    const user = await prisma.user.findUnique({
      where: { email: data.email.toLowerCase() },
    });

    if (!user) {
      throw new UnauthorizedError('Invalid email or password');
    }

    const isValidPassword = await argon2.verify(user.passwordHash, data.password);
    if (!isValidPassword) {
      throw new UnauthorizedError('Invalid email or password');
    }

    const accessToken = this.generateAccessToken(user);
    const { token: refreshToken } = this.generateRefreshToken(user);

    return {
      auth: {
        user: this.formatUserDto(user),
        accessToken,
      },
      refreshToken,
    };
  }

  async refresh(refreshToken: string): Promise<{ auth: AuthResponse; newRefreshToken: string }> {
    if (!refreshToken) {
      throw new UnauthorizedError('Refresh token required');
    }

    let payload: TokenPayload;
    try {
      payload = jwt.verify(refreshToken, config.JWT_REFRESH_SECRET) as TokenPayload;
    } catch {
      throw new UnauthorizedError('Invalid or expired refresh token');
    }

    if (!payload.jti) {
      throw new UnauthorizedError('Malformed refresh token');
    }

    // Check if token was previously revoked / replayed
    const isDenylisted = await redis.exists(`denylist:token:${payload.jti}`);
    if (isDenylisted) {
      // Suspected token replay attack: Revoke all active sessions for this user
      await redis.set(`denylist:user_family:${payload.sub}`, 'revoked', 'EX', 86400 * 7);
      throw new UnauthorizedError('Refresh token reuse detected. Session terminated for security.');
    }

    const user = await prisma.user.findUnique({
      where: { id: payload.sub },
    });

    if (!user) {
      throw new NotFoundError('User not found');
    }

    // Invalidate the old refresh token JTI immediately (rotation) after confirming user
    const remainingSeconds = payload.exp ? Math.max(1, payload.exp - Math.floor(Date.now() / 1000)) : 86400 * 7;
    await redis.set(`denylist:token:${payload.jti}`, 'revoked', 'EX', remainingSeconds);

    const newAccessToken = this.generateAccessToken(user);
    const { token: newRefreshToken } = this.generateRefreshToken(user);

    return {
      auth: {
        user: this.formatUserDto(user),
        accessToken: newAccessToken,
      },
      newRefreshToken,
    };
  }

  async logout(refreshToken?: string): Promise<void> {
    if (refreshToken) {
      try {
        const payload = jwt.verify(refreshToken, config.JWT_REFRESH_SECRET) as TokenPayload;
        if (payload.jti) {
          const remainingSeconds = payload.exp
            ? Math.max(1, payload.exp - Math.floor(Date.now() / 1000))
            : 86400 * 7;
          await redis.set(`denylist:token:${payload.jti}`, 'revoked', 'EX', remainingSeconds);
        }
      } catch {
        // Token already invalid or expired, ignore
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
}

export const authService = new AuthService();
