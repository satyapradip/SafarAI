import type { Logger } from 'pino';

/** The parts of `process` the fatal-error handlers use (tests pass a stand-in). */
export interface FatalErrorProcess {
  on(event: 'uncaughtException' | 'unhandledRejection', listener: (error: unknown) => void): unknown;
  exit(code: number): void;
}

/**
 * Logs an uncaught exception or an unhandled promise rejection through the app logger, then exits with
 * code 1 (Phase 2). Without these handlers Node prints the error with `util.inspect` to stderr, bypassing
 * log redaction (a Redis error's command arguments, a Prisma error's query values).
 *
 * The process never continues: after an uncaught exception its state is undefined, and an unhandled
 * rejection already terminates the process by default (Node ≥ 15). There is no graceful drain here; the
 * SIGTERM handler (index.ts) remains the graceful path. A rejection reason that is not an Error is logged
 * by type only, because its value is unknown data.
 */
export function installFatalErrorHandlers(proc: FatalErrorProcess, log: Pick<Logger, 'fatal'>): void {
  const fatal = (kind: 'uncaughtException' | 'unhandledRejection', error: unknown): void => {
    try {
      if (error instanceof Error) {
        log.fatal({ err: error, kind }, 'Fatal error; exiting');
      } else {
        log.fatal({ kind, reasonType: error === null ? 'null' : typeof error }, 'Fatal error; exiting');
      }
    } finally {
      proc.exit(1);
    }
  };
  proc.on('uncaughtException', (error) => fatal('uncaughtException', error));
  proc.on('unhandledRejection', (reason) => fatal('unhandledRejection', reason));
}

interface ShutdownProcess {
  on(signal: 'SIGTERM' | 'SIGINT', listener: () => void): unknown;
  exit(code: number): void;
}

export function installShutdownHandlers(
  proc: ShutdownProcess,
  log: Pick<Logger, 'info' | 'error'>,
  drain: () => Promise<void>,
  timeoutMs = 10_000,
): void {
  let shuttingDown = false;
  const shutdown = () => {
    if (shuttingDown) return;
    shuttingDown = true;
    log.info('Draining HTTP and realtime connections');

    let finished = false;
    const finish = (code: number) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      proc.exit(code);
    };
    const timer = setTimeout(() => {
      log.error('Graceful shutdown timed out');
      finish(1);
    }, timeoutMs);
    timer.unref();

    void Promise.resolve().then(drain).then(() => finish(0), (error: unknown) => {
      log.error({ err: error }, 'Graceful shutdown failed');
      finish(1);
    });
  };
  proc.on('SIGINT', shutdown);
  proc.on('SIGTERM', shutdown);
}
