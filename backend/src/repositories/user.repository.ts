import type { PrismaClient, Prisma } from '@prisma/client';
import { prisma as defaultPrisma } from '../db/prisma.js';

export class UserRepository {
  constructor(private readonly db: PrismaClient = defaultPrisma) {}

  findById(id: string) {
    return this.db.user.findUnique({ where: { id } });
  }

  findByEmail(email: string) {
    return this.db.user.findUnique({ where: { email: email.toLowerCase() } });
  }

  create(data: Prisma.UserUncheckedCreateInput) {
    return this.db.user.create({ data: { ...data, email: data.email.toLowerCase() } });
  }
}

export const userRepository = new UserRepository();
