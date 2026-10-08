/**
 * Database target guard (fail-closed).
 *
 * Phase 1 migrations (including the destructive reset) may only run against the disposable development
 * Neon database used for Phase 1, named explicitly by SAFARAI_PHASE1_ENDPOINT. Production uses a separate
 * Neon database with a different endpoint. These helpers compare Neon endpoint IDs only and never include
 * a URL, user or password in an error message.
 */

export class DbTargetGuardError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DbTargetGuardError';
  }
}

export interface ParsedNeonUrl {
  endpointId: string;
  pooled: boolean;
}

const ENDPOINT_RE = /^ep-[a-z0-9]+(?:-[a-z0-9]+)*$/;
const PLACEHOLDER_RE = /x{4,}|replace-?me|changeme|example/i;

/** Validate an endpoint ID value (not a URL). Rejects missing, malformed and placeholder values. */
export function assertRealEndpointId(value: string | undefined, label: string): string {
  const v = (value ?? '').trim();
  if (!v) throw new DbTargetGuardError(`${label} is missing.`);
  if (PLACEHOLDER_RE.test(v)) throw new DbTargetGuardError(`${label} is still a placeholder.`);
  if (!ENDPOINT_RE.test(v)) throw new DbTargetGuardError(`${label} is not a valid Neon endpoint ID.`);
  return v;
}

/** Extract the Neon endpoint ID from a connection string without exposing any part of it. */
export function parseNeonUrl(raw: string | undefined, label: string): ParsedNeonUrl {
  if (!raw || !raw.trim()) throw new DbTargetGuardError(`${label} is missing.`);
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    throw new DbTargetGuardError(`${label} is not a parseable URL.`);
  }
  if (url.protocol !== 'postgresql:' && url.protocol !== 'postgres:') {
    throw new DbTargetGuardError(`${label} must be a postgres/postgresql URL.`);
  }
  const host = url.hostname.toLowerCase();
  if (!host.endsWith('.neon.tech')) {
    throw new DbTargetGuardError(`${label} host is not a Neon host.`);
  }
  const first = host.split('.')[0] ?? '';
  const pooled = first.endsWith('-pooler');
  const endpointId = pooled ? first.slice(0, -'-pooler'.length) : first;
  if (!ENDPOINT_RE.test(endpointId)) {
    throw new DbTargetGuardError(`${label} host has no Neon endpoint ID.`);
  }
  return { endpointId, pooled };
}

export interface Phase1TargetInput {
  /** SAFARAI_PHASE1_ENDPOINT: the approved development endpoint ID (ep-...). */
  expectedEndpoint: string | undefined;
  databaseUrl: string | undefined;
  directUrl: string | undefined;
}

/** Throws DbTargetGuardError unless both URLs point at the approved Phase 1 development endpoint. */
export function assertPhase1Target(input: Phase1TargetInput): { endpointId: string } {
  const expected = assertRealEndpointId(input.expectedEndpoint, 'SAFARAI_PHASE1_ENDPOINT');
  const db = parseNeonUrl(input.databaseUrl, 'DATABASE_URL');
  const direct = parseNeonUrl(input.directUrl, 'DIRECT_URL');

  if (db.endpointId !== expected) {
    throw new DbTargetGuardError(
      `DATABASE_URL endpoint (${db.endpointId}) does not match SAFARAI_PHASE1_ENDPOINT (${expected}).`,
    );
  }
  if (direct.endpointId !== expected) {
    throw new DbTargetGuardError(
      `DIRECT_URL endpoint (${direct.endpointId}) does not match SAFARAI_PHASE1_ENDPOINT (${expected}).`,
    );
  }
  if (direct.pooled) {
    throw new DbTargetGuardError('DIRECT_URL must be the direct (non-pooler) host for migrations.');
  }
  return { endpointId: expected };
}

/**
 * The destructive reset additionally requires SAFARAI_PHASE1_RESET_CONFIRM to equal the exact endpoint ID.
 * Call after assertPhase1Target; `endpointId` is the already-validated target.
 */
export function assertResetConfirmed(confirm: string | undefined, endpointId: string): void {
  if (!confirm || !confirm.trim()) {
    throw new DbTargetGuardError('SAFARAI_PHASE1_RESET_CONFIRM is missing; reset refused.');
  }
  if (confirm.trim() !== endpointId) {
    throw new DbTargetGuardError('SAFARAI_PHASE1_RESET_CONFIRM does not equal the target endpoint ID; reset refused.');
  }
}

function isLocalUrl(raw: string | undefined): boolean {
  try {
    const host = new URL((raw ?? '').trim()).hostname.toLowerCase();
    return host === 'localhost' || host === '127.0.0.1' || host === '[::1]';
  } catch {
    return false;
  }
}

/**
 * Integration-test guard: a local disposable DB is allowed; any remote (Neon) DB must be named
 * explicitly by endpoint ID, so a stray DATABASE_URL (e.g. from backend/.env via dotenv) can
 * never be exercised by the suite.
 */
export function assertIntegrationTarget(env: Record<string, string | undefined>): { endpointId: string } {
  if (env.SAFARAI_INTEGRATION_DB !== '1') {
    throw new DbTargetGuardError('SAFARAI_INTEGRATION_DB=1 is required.');
  }
  if (isLocalUrl(env.DATABASE_URL)) return { endpointId: 'local' };
  const expected = assertRealEndpointId(env.SAFARAI_PHASE1_ENDPOINT, 'SAFARAI_PHASE1_ENDPOINT');
  const db = parseNeonUrl(env.DATABASE_URL, 'DATABASE_URL');
  if (db.endpointId !== expected) {
    throw new DbTargetGuardError(
      `DATABASE_URL endpoint (${db.endpointId}) does not match SAFARAI_PHASE1_ENDPOINT (${expected}).`,
    );
  }
  return { endpointId: expected };
}
