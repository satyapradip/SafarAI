import { createHash, randomBytes } from 'node:crypto';
import argon2 from 'argon2';
import { prisma } from '../db/prisma.js';
import { revokeAllSessionsOfUser } from '../middleware/auth.middleware.js';
import { BadRequestError, logger, ServiceUnavailableError } from '../middleware/error.middleware.js';
import type { RecoveryMailer } from './recovery-mail.js';

const digestOf = (token: string) => createHash('sha256').update(token).digest('hex');
const invalidLink = () => new BadRequestError('This recovery link is invalid or has expired. Request another link.');
const unavailable = () => new ServiceUnavailableError('RECOVERY_UNAVAILABLE', 'Password recovery is temporarily unavailable.');
let deliveries = 0;

export async function requestRecovery(email: string, mailer?: RecoveryMailer): Promise<void> {
  if (!mailer || deliveries >= 8) throw unavailable();
  deliveries++;
  let queued = false;
  try {
    const token = randomBytes(32).toString('base64url');
    const digest = digestOf(token);
    // Allow at most one issuance per account per minute, even across API replicas.
    const changed = await prisma.$executeRaw`UPDATE users SET recovery_digest = ${digest},
      recovery_expires_at = clock_timestamp() + interval '15 minutes'
      WHERE email = ${email} AND (recovery_expires_at IS NULL OR recovery_expires_at <= clock_timestamp() + interval '14 minutes')`;
    if (!changed) return;
    const url = new URL('/reset-password', mailer.origin);
    url.hash = token;
    // Both existing and unknown addresses receive the same HTTP acknowledgement before SMTP completes.
    const sending = Promise.resolve().then(() => mailer.deliver(email, url));
    queued = true;
    void sending.catch(async () => {
      logger.warn('Password recovery delivery failed');
      await prisma.$executeRaw`UPDATE users SET recovery_digest = NULL, recovery_expires_at = NULL WHERE recovery_digest = ${digest}`;
    }).catch(() => logger.warn('Password recovery cleanup unavailable')).finally(() => { deliveries--; });
    return;
  } catch {
    throw unavailable();
  } finally {
    // A queued delivery releases its own slot when SMTP settles.
    if (!queued) deliveries--;
  }
}

export async function completeRecovery(token: string, password: string): Promise<void> {
  const digest = digestOf(token);
  const eligible = await prisma.$queryRaw<{ id: string }[]>`SELECT id FROM users
    WHERE recovery_digest = ${digest} AND recovery_expires_at > clock_timestamp()`;
  if (!eligible.length) throw invalidLink();
  const passwordHash = await argon2.hash(password, { type: argon2.argon2id, memoryCost: 65536, timeCost: 3, parallelism: 1 });
  await prisma.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM users WHERE recovery_digest = ${digest} FOR UPDATE`;
    if (!locked.length) throw invalidLink();
    const written = await tx.$executeRaw`UPDATE users SET password_hash = ${passwordHash}, credential_version = credential_version + 1,
      recovery_digest = NULL, recovery_expires_at = NULL, updated_at = clock_timestamp()
      WHERE id = ${locked[0].id}::uuid AND recovery_digest = ${digest} AND recovery_expires_at > clock_timestamp()`;
    if (!written) throw invalidLink();
    // Redis failure rolls the database transaction back. Concurrent credential reads wait for this row.
    await revokeAllSessionsOfUser(locked[0].id, Date.now() / 1000);
  });
}
