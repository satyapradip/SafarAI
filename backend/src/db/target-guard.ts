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

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);
const PROD_DB_NAME_RE = /(?:^|[._\s-])prod(?:uction)?(?:$|[._\s-])/i;
const FORBIDDEN_INTEGRATION_QUERY_PARAMS = new Set(['host', 'hostaddr', 'options']);

type ClassifiedTarget =
  | { readonly kind: 'local'; readonly host: string; readonly port: string; readonly dbName: string }
  | {
      readonly kind: 'neon';
      readonly endpointId: string;
      readonly hostSuffix: string;
      readonly port: string;
      readonly pooled: boolean;
      readonly dbName: string;
    };

function decodeUrlComponentStrict(value: string, label: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    throw new DbTargetGuardError(`${label} has malformed URL encoding.`);
  }
}

function validateIntegrationQueryParams(url: URL, label: string): void {
  if (url.search.length > 1) {
    for (const part of url.search.slice(1).split('&')) {
      if (!part) continue;
      const eqIdx = part.indexOf('=');
      const rawKey = eqIdx >= 0 ? part.slice(0, eqIdx) : part;
      const rawVal = eqIdx >= 0 ? part.slice(eqIdx + 1) : '';
      decodeUrlComponentStrict(rawKey.replace(/\+/g, ' '), label);
      decodeUrlComponentStrict(rawVal.replace(/\+/g, ' '), label);
    }
  }
  for (const key of url.searchParams.keys()) {
    const lowerKey = key.toLowerCase();
    if (FORBIDDEN_INTEGRATION_QUERY_PARAMS.has(lowerKey)) {
      throw new DbTargetGuardError(`${label} cannot specify a ${lowerKey} query parameter.`);
    }
  }
}

function parseAndClassifyIntegrationUrl(raw: string | undefined, label: string): ClassifiedTarget {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) throw new DbTargetGuardError(`${label} is missing.`);
  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    throw new DbTargetGuardError(`${label} is not a parseable URL.`);
  }
  if (url.protocol !== 'postgresql:' && url.protocol !== 'postgres:') {
    throw new DbTargetGuardError(`${label} must be a postgres/postgresql URL.`);
  }
  decodeUrlComponentStrict(url.username, label);
  decodeUrlComponentStrict(url.password, label);
  validateIntegrationQueryParams(url, label);

  const host = url.hostname.toLowerCase();
  if (!host) {
    throw new DbTargetGuardError(`${label} host is missing.`);
  }
  if (!url.pathname.startsWith('/')) {
    throw new DbTargetGuardError(`${label} must include a database name.`);
  }
  const rawDbSegment = url.pathname.slice(1);
  if (!rawDbSegment) {
    throw new DbTargetGuardError(`${label} must include a database name.`);
  }
  if (rawDbSegment.includes('/') || rawDbSegment.includes('\\')) {
    throw new DbTargetGuardError(`${label} must include a single valid database name.`);
  }
  const decodedDbSegment = decodeUrlComponentStrict(rawDbSegment, label);
  for (let i = 0; i < decodedDbSegment.length; i++) {
    const code = decodedDbSegment.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f || code === 0x2f || code === 0x5c) {
      throw new DbTargetGuardError(`${label} must include a single valid database name.`);
    }
  }
  const dbName = decodedDbSegment.trim();
  if (!dbName) {
    throw new DbTargetGuardError(`${label} must include a database name.`);
  }
  if (PROD_DB_NAME_RE.test(dbName)) {
    throw new DbTargetGuardError(`${label} database name looks like a production target.`);
  }
  if (LOCAL_HOSTS.has(host)) {
    return { kind: 'local', host, port: url.port || '5432', dbName };
  }
  const neon = parseNeonUrl(trimmed, label);
  const dotIdx = host.indexOf('.');
  const hostSuffix = dotIdx >= 0 ? host.slice(dotIdx + 1) : '';
  return {
    kind: 'neon',
    endpointId: neon.endpointId,
    hostSuffix,
    port: url.port || '5432',
    pooled: neon.pooled,
    dbName,
  };
}

/**
 * Integration-test guard (fail-closed):
 * - Requires SAFARAI_INTEGRATION_DB === '1'.
 * - Validates BOTH DATABASE_URL and DIRECT_URL (since Prisma uses directUrl for schema/migrations).
 * - Accepts matching local disposable databases or an isolated disposable Neon branch named by
 *   SAFARAI_INTEGRATION_ENDPOINT.
 * - Explicitly rejects any target matching SAFARAI_PHASE1_ENDPOINT (the shared Phase 1 development DB),
 *   any production-like host or DB name, pooled DIRECT_URL, mixed local/remote targets, or invalid inputs.
 */
export function assertIntegrationTarget(
  env: Record<string, string | undefined>,
): { endpointId: string } {
  if ((env.SAFARAI_INTEGRATION_DB ?? '').trim() !== '1') {
    throw new DbTargetGuardError('SAFARAI_INTEGRATION_DB=1 is required.');
  }

  const db = parseAndClassifyIntegrationUrl(env.DATABASE_URL, 'DATABASE_URL');
  const direct = parseAndClassifyIntegrationUrl(env.DIRECT_URL, 'DIRECT_URL');

  if (db.kind !== direct.kind) {
    throw new DbTargetGuardError(
      'DATABASE_URL and DIRECT_URL must target the same disposable local or remote endpoint.',
    );
  }

  const phase1DevEndpoint = (env.SAFARAI_PHASE1_ENDPOINT ?? '').trim().toLowerCase();
  const integrationEndpointRaw = (env.SAFARAI_INTEGRATION_ENDPOINT ?? '').trim();

  if (db.kind === 'local' && direct.kind === 'local') {
    if (integrationEndpointRaw.length > 0) {
      throw new DbTargetGuardError(
        'SAFARAI_INTEGRATION_ENDPOINT cannot be set when DATABASE_URL and DIRECT_URL are local.',
      );
    }
    if (db.host !== direct.host || db.port !== direct.port || db.dbName !== direct.dbName) {
      throw new DbTargetGuardError(
        'Local DATABASE_URL and DIRECT_URL must point to the same host, port, and database name.',
      );
    }
    return { endpointId: 'local' };
  }

  // Both targets are Neon endpoints.
  if (db.kind !== 'neon' || direct.kind !== 'neon') {
    throw new DbTargetGuardError('Integration target classification failed.');
  }

  if (
    phase1DevEndpoint.length > 0 &&
    (db.endpointId === phase1DevEndpoint ||
      direct.endpointId === phase1DevEndpoint ||
      integrationEndpointRaw.toLowerCase() === phase1DevEndpoint)
  ) {
    throw new DbTargetGuardError(
      'Integration tests cannot target the shared Phase 1 development Neon endpoint (SAFARAI_PHASE1_ENDPOINT).',
    );
  }

  const expected = assertRealEndpointId(integrationEndpointRaw, 'SAFARAI_INTEGRATION_ENDPOINT');

  if (db.endpointId !== expected) {
    throw new DbTargetGuardError(
      `DATABASE_URL endpoint (${db.endpointId}) does not match SAFARAI_INTEGRATION_ENDPOINT (${expected}).`,
    );
  }
  if (direct.endpointId !== expected) {
    throw new DbTargetGuardError(
      `DIRECT_URL endpoint (${direct.endpointId}) does not match SAFARAI_INTEGRATION_ENDPOINT (${expected}).`,
    );
  }
  if (direct.pooled) {
    throw new DbTargetGuardError('DIRECT_URL must be the direct (non-pooler) host for migrations.');
  }
  if (db.dbName !== direct.dbName) {
    throw new DbTargetGuardError('Remote DATABASE_URL and DIRECT_URL must point to the same database name.');
  }
  if (db.hostSuffix !== direct.hostSuffix || db.port !== direct.port) {
    throw new DbTargetGuardError('Remote DATABASE_URL and DIRECT_URL must point to the same Neon region host and port.');
  }

  return { endpointId: expected };
}

/**
 * Validates the integration DB target BEFORE invoking `loader()`, ensuring app/config/Prisma modules
 * (which execute `dotenv.config()` and instantiate clients on import) never initialize on an unsafe target.
 */
export async function loadAfterIntegrationGuard<T>(
  env: Record<string, string | undefined>,
  loader: () => Promise<T>,
): Promise<
  | { readonly optedIn: true; readonly target: { readonly endpointId: string }; readonly modules: T }
  | { readonly optedIn: false; readonly target: null; readonly modules: T }
> {
  if ((env.SAFARAI_INTEGRATION_DB ?? '').trim() === '1') {
    const target = assertIntegrationTarget(env);
    const modules = await loader();
    return { optedIn: true, target, modules };
  }
  const modules = await loader();
  return { optedIn: false, target: null, modules };
}
