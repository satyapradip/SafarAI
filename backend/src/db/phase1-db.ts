/**
 * Guarded Phase 1 database CLI.
 *
 *   tsx src/db/phase1-db.ts check    # run the guard only; touches nothing
 *   tsx src/db/phase1-db.ts status   # guard, then `prisma migrate status`
 *   tsx src/db/phase1-db.ts reset    # DESTRUCTIVE: guard + SAFARAI_PHASE1_RESET_CONFIRM=<endpoint ID>, then
 *                                    # `prisma migrate reset --force --skip-seed --skip-generate`
 *   tsx src/db/phase1-db.ts deploy   # guard, then `prisma migrate deploy` (applies committed migrations)
 *
 * The target is the disposable development Neon database used for Phase 1. DATABASE_URL, DIRECT_URL and
 * SAFARAI_PHASE1_ENDPOINT are read from backend/.env. Only the four subcommands above exist - there is
 * deliberately no dev/push/resolve passthrough, and reset is only reachable behind the endpoint confirmation
 * (taken from the shell environment, never from .env, so it must be typed deliberately each time).
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import dotenv from 'dotenv';
import { assertPhase1Target, assertResetConfirmed, DbTargetGuardError } from './target-guard.js';

const backendRoot = resolve(__dirname, '..', '..');
const COMMANDS: Record<string, string[] | null> = {
  check: null,
  status: ['migrate', 'status'],
  reset: ['migrate', 'reset', '--force', '--skip-seed', '--skip-generate'],
  deploy: ['migrate', 'deploy'],
};

function fail(message: string): never {
  console.error(`[phase1-db] REFUSED: ${message}`);
  process.exit(1);
}

const cmd = process.argv[2] ?? '';
if (!(cmd in COMMANDS)) fail(`unknown command "${cmd}". Allowed: ${Object.keys(COMMANDS).join(', ')}.`);

const envFile = resolve(backendRoot, '.env');
if (!existsSync(envFile)) fail('backend/.env not found.');
const env = dotenv.parse(readFileSync(envFile));

let endpointId: string;
try {
  ({ endpointId } = assertPhase1Target({
    expectedEndpoint: env.SAFARAI_PHASE1_ENDPOINT,
    databaseUrl: env.DATABASE_URL,
    directUrl: env.DIRECT_URL,
  }));
  if (cmd === 'reset') assertResetConfirmed(process.env.SAFARAI_PHASE1_RESET_CONFIRM, endpointId);
} catch (err) {
  if (err instanceof DbTargetGuardError) fail(err.message);
  throw err;
}
console.log(`[phase1-db] guard OK: endpoint ${endpointId}`);

const args = COMMANDS[cmd];
if (args) {
  const prismaCli = require.resolve('prisma/build/index.js');
  // The guarded values are passed explicitly; they win over any .env that Prisma auto-loads.
  const result = spawnSync(
    process.execPath,
    [prismaCli, ...args, '--schema', resolve(backendRoot, 'prisma', 'schema.prisma')],
    {
      cwd: backendRoot,
      stdio: 'inherit',
      env: { ...process.env, DATABASE_URL: env.DATABASE_URL, DIRECT_URL: env.DIRECT_URL },
    },
  );
  process.exit(result.status ?? 1);
}
