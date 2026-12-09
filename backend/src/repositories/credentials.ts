import { Prisma, type User } from '@prisma/client';
import { prisma } from '../db/prisma.js';

type Credentials = Pick<User, 'id' | 'email' | 'role' | 'name' | 'phoneNumber' | 'fleetId' |
  'passwordHash' | 'credentialVersion' | 'createdAt' | 'updatedAt'>;

async function findCredentials(predicate: Prisma.Sql) {
  // A read started during a password reset waits for its committed hash and version.
  const [user] = await prisma.$queryRaw<Credentials[]>(Prisma.sql`SELECT id, email, role, name,
    phone_number AS "phoneNumber", fleet_id AS "fleetId", password_hash AS "passwordHash",
    credential_version AS "credentialVersion", created_at AS "createdAt", updated_at AS "updatedAt"
    FROM users WHERE ${predicate} FOR SHARE`);
  return user ?? null;
}

export const credentials = {
  byEmail: (email: string) => findCredentials(Prisma.sql`email = ${email}`),
  byId: (id: string) => findCredentials(Prisma.sql`id = ${id}::uuid`),
};
