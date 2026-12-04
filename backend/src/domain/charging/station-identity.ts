/**
 * Stable external provider identity normalization & conflict preflight (Slice 2.5.27).
 *
 * Manual/legacy stations retain `(provider: null, providerStationId: null)` so unlimited manual
 * entries coexist cleanly in PostgreSQL while external provider rows must provide a symmetric,
 * non-empty `(provider, providerStationId)` pair matching unique index
 * `charging_stations_provider_provider_station_id_key`.
 */

export const MAX_PROVIDER_SLUG_LENGTH = 50;
export const MAX_PROVIDER_STATION_ID_LENGTH = 100;

const PROVIDER_SLUG_PATTERN = /^[a-z0-9][a-z0-9_-]{0,49}$/;

export interface ProviderIdentityKey {
  readonly provider: string | null;
  readonly providerStationId: string | null;
}

export type IdentityNormalizationResult =
  | {
      readonly ok: true;
      readonly isManual: true;
      readonly provider: null;
      readonly providerStationId: null;
    }
  | {
      readonly ok: true;
      readonly isManual: false;
      readonly provider: string;
      readonly providerStationId: string;
    }
  | {
      readonly ok: false;
      readonly reason: string;
    };

/**
 * Validates and normalizes `(provider, providerStationId)`. Refuses half-null identities,
 * whitespace-only strings, oversized identifiers, and non-slug provider keys.
 */
export function normalizeProviderIdentity(
  rawProvider: string | null | undefined,
  rawProviderStationId: string | null | undefined,
): IdentityNormalizationResult {
  const hasProviderInput = rawProvider !== null && rawProvider !== undefined;
  const hasStationIdInput = rawProviderStationId !== null && rawProviderStationId !== undefined;

  if (!hasProviderInput && !hasStationIdInput) {
    return { ok: true, isManual: true, provider: null, providerStationId: null };
  }

  if (!hasProviderInput || !hasStationIdInput) {
    return {
      ok: false,
      reason: 'Asymmetric provider identity: provider and providerStationId must both be null or both be populated',
    };
  }

  const provider = rawProvider.trim().toLowerCase();
  const providerStationId = rawProviderStationId.trim();

  if (provider.length === 0 || providerStationId.length === 0) {
    return {
      ok: false,
      reason: 'Provider and providerStationId must be non-empty after trimming',
    };
  }

  if (provider.length > MAX_PROVIDER_SLUG_LENGTH || !PROVIDER_SLUG_PATTERN.test(provider)) {
    return {
      ok: false,
      reason: `Provider key "${provider.slice(0, 24)}" violates canonical lowercase slug rules`,
    };
  }

  if (providerStationId.length > MAX_PROVIDER_STATION_ID_LENGTH) {
    return {
      ok: false,
      reason: `providerStationId exceeds ${MAX_PROVIDER_STATION_ID_LENGTH} characters`,
    };
  }

  return { ok: true, isManual: false, provider, providerStationId };
}

/** Returns true only when two records carry the same non-null provider and station ID. */
export function areSameProviderIdentity(a: ProviderIdentityKey, b: ProviderIdentityKey): boolean {
  if (a.provider === null || a.providerStationId === null || b.provider === null || b.providerStationId === null) {
    return false;
  }
  return a.provider.trim().toLowerCase() === b.provider.trim().toLowerCase() &&
    a.providerStationId.trim() === b.providerStationId.trim();
}

export interface DuplicateIdentityPreflightEntry {
  readonly normalizedKey: string;
  readonly indices: readonly number[];
}

export interface MalformedIdentityPreflightEntry {
  readonly index: number;
  readonly reason: string;
}

export interface IdentityPreflightReport {
  readonly clean: boolean;
  readonly totalChecked: number;
  readonly manualCount: number;
  readonly providerCount: number;
  readonly malformed: readonly MalformedIdentityPreflightEntry[];
  readonly duplicates: readonly DuplicateIdentityPreflightEntry[];
}

/**
 * Pure preflight validator identifying malformed or conflicting `(provider, providerStationId)`
 * identities prior to DB persistence or migration execution. Manual `(null, null)` records are valid.
 */
export function runIdentityPreflightChecks(records: readonly ProviderIdentityKey[]): IdentityPreflightReport {
  const seen = new Map<string, number[]>();
  const malformed: MalformedIdentityPreflightEntry[] = [];
  let manualCount = 0;
  let providerCount = 0;

  for (let i = 0; i < records.length; i++) {
    const res = normalizeProviderIdentity(records[i].provider, records[i].providerStationId);
    if (!res.ok) {
      malformed.push({ index: i, reason: res.reason });
      continue;
    }
    if (res.isManual) {
      manualCount++;
      continue;
    }
    providerCount++;
    const key = `${res.provider}::${res.providerStationId}`;
    const list = seen.get(key) ?? [];
    list.push(i);
    seen.set(key, list);
  }

  const duplicates: DuplicateIdentityPreflightEntry[] = [];
  for (const [normalizedKey, indices] of seen.entries()) {
    if (indices.length > 1) {
      duplicates.push({ normalizedKey, indices });
    }
  }

  return {
    clean: malformed.length === 0 && duplicates.length === 0,
    totalChecked: records.length,
    manualCount,
    providerCount,
    malformed,
    duplicates,
  };
}

/** Static SQL preflight queries matching migration `0004_provider_sync_quarantine`. */
export const PREFLIGHT_ASYMMETRIC_IDENTITY_SQL =
  'SELECT id, provider, provider_station_id FROM "charging_stations" WHERE ("provider" IS NULL) <> ("provider_station_id" IS NULL) OR ("provider" IS NOT NULL AND (btrim("provider") = \'\' OR "provider" <> lower(btrim("provider")))) OR ("provider_station_id" IS NOT NULL AND (btrim("provider_station_id") = \'\' OR "provider_station_id" <> btrim("provider_station_id")));';

export const PREFLIGHT_DUPLICATE_IDENTITY_SQL =
  'SELECT lower(btrim("provider")) AS provider, btrim("provider_station_id") AS provider_station_id, COUNT(*) AS count FROM "charging_stations" WHERE "provider" IS NOT NULL AND "provider_station_id" IS NOT NULL GROUP BY 1, 2 HAVING COUNT(*) > 1;';
