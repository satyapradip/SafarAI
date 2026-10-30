import type { Logger } from 'pino';

/**
 * Database logging (Phase 2). Prisma's own `stdout` logging bypassed the app logger and its redaction, and
 * a Prisma error message can render the failed call's argument values (emails, coordinates, ids). Prisma
 * now emits `warn` and `error` as events (db/prisma.ts), and they are logged here through the app logger
 * with their target only. The error itself, with its code, target and client version, reaches the log
 * through the request's error handler (middleware/log-safety.ts reduces Prisma errors).
 */

/** The part of a Prisma `LogEvent` that is logged. `message` is withheld: it can carry query values. */
export interface PrismaLogEventLike {
  target?: unknown;
  message?: unknown;
}

/** Anything that can subscribe to Prisma `warn` and `error` log events. */
export interface PrismaLogEventSource {
  $on(eventType: 'warn' | 'error', callback: (event: PrismaLogEventLike) => void): void;
}

export function prismaLogEventFields(event: PrismaLogEventLike): { prismaTarget?: string } {
  return { prismaTarget: typeof event.target === 'string' ? event.target : undefined };
}

export function attachPrismaLogging(client: PrismaLogEventSource, log: Pick<Logger, 'warn' | 'error'>): void {
  client.$on('error', (event) => log.error(prismaLogEventFields(event), 'Prisma reported an error (details withheld from logs)'));
  client.$on('warn', (event) => log.warn(prismaLogEventFields(event), 'Prisma reported a warning (details withheld from logs)'));
}

/**
 * What the boot log says about the database target: the protocol and whether the host is local. Never the
 * user, password, host name, database name or parameters. Never throws.
 */
export function describeDatabaseTarget(databaseUrl: string): { databaseProtocol: string; databaseHost: 'local' | 'remote' | 'unparseable' } {
  try {
    const url = new URL(databaseUrl);
    const local = ['localhost', '127.0.0.1', '[::1]', '::1'].includes(url.hostname);
    return { databaseProtocol: url.protocol.replace(/:$/, ''), databaseHost: local ? 'local' : 'remote' };
  } catch {
    return { databaseProtocol: 'unknown', databaseHost: 'unparseable' };
  }
}
