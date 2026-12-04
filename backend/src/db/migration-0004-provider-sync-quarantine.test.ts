import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * Static SQL and Prisma schema verification for 0004_provider_sync_quarantine (Slice 2.5.27B).
 * Reads SQL/schema files only — NEVER connects to or mutates a database.
 */
const prismaRoot = resolve(__dirname, '..', '..', 'prisma');
const sql = readFileSync(resolve(prismaRoot, 'migrations', '0004_provider_sync_quarantine', 'migration.sql'), 'utf8');
const rollback = readFileSync(resolve(prismaRoot, 'rollback', '0004_provider_sync_quarantine.down.sql'), 'utf8');
const schema = readFileSync(resolve(prismaRoot, 'schema.prisma'), 'utf8');

const statements = sql
  .split('\n')
  .filter((line) => !line.trim().startsWith('--'))
  .join('\n');

const rollbackStatements = rollback
  .split('\n')
  .filter((line) => !line.trim().startsWith('--'))
  .join('\n');

describe('migration 0004_provider_sync_quarantine (static verification)', () => {
  it('runs inside one explicit transaction without destructive DDL or row mutations', () => {
    expect(statements.trim().startsWith('BEGIN;')).toBe(true);
    expect(statements.trim().endsWith('COMMIT;')).toBe(true);
    expect(statements).not.toMatch(/\bDROP\s+(TABLE|COLUMN|INDEX|CONSTRAINT|TYPE)\b/i);
    expect(statements).not.toMatch(/\bDELETE\s+FROM\b|\bTRUNCATE\b|\bUPDATE\s+"charging_stations"\b/i);
    // Deliberately non-idempotent DDL so schema drift fails loudly.
    expect(statements).not.toMatch(/(CREATE\s+(TABLE|TYPE|INDEX)|ADD\s+(COLUMN|CONSTRAINT))\s+IF\s+NOT\s+EXISTS/i);
  });

  it('runs schema-qualified preflight checks before any DDL for asymmetric, unnormalized, or duplicate identities', () => {
    const firstDdl = statements.search(/CREATE TYPE|ALTER TABLE|CREATE TABLE/);
    const guardBlock = statements.slice(0, firstDdl);
    expect(guardBlock).toContain('("provider" IS NULL) <> ("provider_station_id" IS NULL)');
    expect(guardBlock).toContain('"provider" <> lower(btrim("provider"))');
    expect(guardBlock).toContain('"provider_station_id" <> btrim("provider_station_id")');
    expect(guardBlock).toContain('HAVING COUNT(*) > 1');
    expect(guardBlock).toContain('schemaname = current_schema()');
    expect(guardBlock).toContain('charging_stations_provider_provider_station_id_key');
    expect(guardBlock).toContain('RAISE EXCEPTION');
  });

  it('enforces scan-kind completeness, canonical identity normalization, and idempotent quarantine constraints', () => {
    expect(statements).toContain('CREATE TYPE "ProviderScanKind" AS ENUM');
    expect(statements).toContain("'FULL_SNAPSHOT'");
    expect(statements).toContain("'INCREMENTAL_DELTA'");
    expect(statements).toContain("'BOUNDED_SAMPLE'");
    expect(statements).toContain("'COUNTRY_CODE_MISMATCH'");

    expect(statements).toContain('ADD CONSTRAINT "charging_stations_provider_identity_pair"');
    expect(statements).toContain('"provider" = lower(btrim("provider"))');
    expect(statements).toContain('"provider_station_id" = btrim("provider_station_id")');
    expect(statements).toContain('ADD CONSTRAINT "charging_stations_missed_scan_nonnegative"');

    expect(statements).toContain('CREATE TABLE "provider_sync_scans"');
    expect(statements).toContain('"scan_kind" "ProviderScanKind" NOT NULL');
    expect(statements).toContain('"started_from_beginning" BOOLEAN NOT NULL DEFAULT false');
    expect(statements).toContain('"reached_end" BOOLEAN NOT NULL DEFAULT false');
    expect(statements).toContain('"pages_fetched" INTEGER NOT NULL DEFAULT 0');
    expect(statements).toContain('"pages_failed" INTEGER NOT NULL DEFAULT 0');
    expect(statements).toContain('CONSTRAINT "provider_sync_scans_completed_state"');

    expect(statements).toContain('CREATE TABLE "station_quarantine_records"');
    expect(statements).toContain('"dedup_key" VARCHAR(128) NOT NULL');
    expect(statements).toContain('"last_scan_id" UUID');
    expect(statements).toContain('"occurrence_count" INTEGER NOT NULL DEFAULT 1');
    expect(statements).toContain('"last_seen_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP');
    expect(statements).toContain('"raw_latitude" DOUBLE PRECISION');
    expect(statements).toContain('"raw_longitude" DOUBLE PRECISION');
    expect(statements).toContain('CREATE UNIQUE INDEX "station_quarantine_records_open_dedup_key_idx"');
    expect(statements).toContain('WHERE "resolution_state" = \'PENDING_REVIEW\'');
    expect(statements).toContain('CONSTRAINT "station_quarantine_records_conflicting_station_id_fkey"');
    expect(statements).toContain('CONSTRAINT "station_quarantine_records_last_scan_id_fkey"');
    expect(statements).toContain('CONSTRAINT "station_quarantine_records_occurrence_count_positive"');
    expect(statements).toContain('CONSTRAINT "station_quarantine_records_resolution_consistency"');
  });

  it('keeps Prisma schema in sync and documents raw-SQL invariants across all modified models', () => {
    for (const pattern of [
      /enum ProviderScanKind/,
      /enum ProviderScanOutcome/,
      /enum QuarantineReason/,
      /COUNTRY_CODE_MISMATCH/,
      /enum QuarantineResolutionState/,
      /enum StationReconciliationState/,
      /@@unique\(\[provider, providerStationId\]\)/,
      /reconciliationState\s+StationReconciliationState\s+@default\(ACTIVE\)/,
      /missedScanCount\s+Int\s+@default\(0\)/,
      /model ProviderSyncScan/,
      /scanKind\s+ProviderScanKind/,
      /startedFromBeginning\s+Boolean/,
      /reachedEnd\s+Boolean/,
      /pagesFetched\s+Int/,
      /pagesFailed\s+Int/,
      /provider_sync_scans_completed_state/,
      /model StationQuarantineRecord/,
      /dedupKey\s+String/,
      /occurrenceCount\s+Int/,
      /conflictingStation\s+ChargingStation\?/,
      /charging_stations_provider_identity_pair/,
      /station_quarantine_records_open_dedup_key_idx/,
    ]) {
      expect(schema).toMatch(pattern);
    }
  });
});

describe('rollback 0004_provider_sync_quarantine.down.sql', () => {
  it('wraps rollback in one transaction, refuses before DDL if data exists, and drops all 0004 objects in reverse order', () => {
    expect(rollbackStatements).toMatch(/^\s*BEGIN;[\s\S]*COMMIT;\s*$/);
    const guard = rollbackStatements.indexOf('RAISE EXCEPTION');
    const firstDrop = rollbackStatements.search(/ALTER TABLE|DROP INDEX|DROP TABLE|DROP TYPE/);
    expect(guard).toBeGreaterThan(-1);
    expect(guard).toBeLessThan(firstDrop);
    expect(rollbackStatements).toContain('FROM "provider_sync_scans"');
    expect(rollbackStatements).toContain('FROM "station_quarantine_records"');
    expect(rollbackStatements).not.toMatch(/\bIF EXISTS\b/i);
    expect(rollbackStatements).toContain('DROP INDEX "station_quarantine_records_open_dedup_key_idx"');
    expect(rollbackStatements).toContain('DROP CONSTRAINT "station_quarantine_records_conflicting_station_id_fkey"');
    expect(rollbackStatements).toContain('DROP TYPE "ProviderScanKind"');
    expect(rollbackStatements).toContain(
      `DELETE FROM "_prisma_migrations" WHERE "migration_name" = '0004_provider_sync_quarantine';`,
    );
  });
});
