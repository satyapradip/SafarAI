import type { PrismaClient } from '@prisma/client';
import { prisma as defaultPrisma } from '../db/prisma.js';

export class SessionRepository {
  constructor(private readonly db: PrismaClient = defaultPrisma) {}

  create(input: { userId: string; refreshTokenHash: string; expiresAt: Date; userAgent?: string | null }) {
    return this.db.session.create({
      data: {
        userId: input.userId,
        refreshTokenHash: input.refreshTokenHash,
        expiresAt: input.expiresAt,
        userAgent: input.userAgent ?? null,
      },
    });
  }

  /** Active = not revoked and not expired. */
  findActiveByTokenHash(refreshTokenHash: string, now: Date = new Date()) {
    return this.db.session.findFirst({
      where: { refreshTokenHash, revokedAt: null, expiresAt: { gt: now } },
    });
  }

  revoke(id: string, now: Date = new Date()) {
    return this.db.session.update({ where: { id }, data: { revokedAt: now } });
  }

  revokeAllForUser(userId: string, now: Date = new Date()) {
    return this.db.session.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: now } });
  }
}

export const sessionRepository = new SessionRepository();
