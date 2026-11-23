import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * Static validation of migration 0003_live_trip (DEC-068). This reads the SQL; it does NOT run it. Proof that
 * the migration applies, and that existing completed trips survive it, requires the QA PostgreSQL run listed in
 * AUDIT/LIVE-TRIP-AUDIT.md (not yet executed).
 */
const root = resolve(__dirname, '..', '..', 'prisma');
const sql = readFileSync(resolve(root, 'migrations', '0003_live_trip', 'migration.sql'), 'utf8');
const rollback = readFileSync(resolve(root, 'rollback', '0003_live_trip.down.sql'), 'utf8');
const schema = readFileSync(resolve(root, 'schema.prisma'), 'utf8');
const statements = sql
  .split('\n')
  .filter((l) => !l.trim().startsWith('--'))
  .join('\n');

describe('migration 0003_live_trip', () => {
  it('is additive and relaxing: drops nothing and never rewrites historical metrics', () => {
    expect(statements).not.toMatch(/\bDROP\s+(TABLE|COLUMN|INDEX|CONSTRAINT)\b/i);
    expect(statements).not.toMatch(/\bDELETE\b|\bTRUNCATE\b/i);
    // The only UPDATE sets the new updated_at column from created_at.
    const updates = statements.match(/UPDATE\s+"trips"[^;]*;/gi) ?? [];
    expect(updates).toEqual(['UPDATE "trips" SET "updated_at" = "created_at";']);
    expect(statements).not.toMatch(/SET\s+"(distance_km|duration_minutes|energy_used_kwh|avg_speed_kmh|cost_incurred|ice_cost_baseline|co2_saved_kg|status)"/i);
  });

  it('makes the metrics and the vehicle link nullable (unknown, never zero)', () => {
    for (const col of ['vehicle_id', 'distance_km', 'duration_minutes', 'energy_used_kwh', 'avg_speed_kmh', 'cost_incurred', 'ice_cost_baseline', 'co2_saved_kg']) {
      expect(statements).toContain(`ALTER COLUMN "${col}" DROP NOT NULL`);
    }
    // No metric gets a default (a default would turn unknown into a number).
    expect(statements).not.toMatch(/"(distance_km|duration_minutes|energy_used_kwh|avg_speed_kmh|cost_incurred|ice_cost_baseline|co2_saved_kg)"[^,;\n]*DEFAULT/i);
  });

  it('enforces one ACTIVE/PAUSED trip per user and one trip per plan in PostgreSQL', () => {
    expect(statements).toMatch(
      /CREATE UNIQUE INDEX "trips_one_live_trip_per_user" ON "trips"\("user_id"\) WHERE "status" IN \('ACTIVE', 'PAUSED'\);/
    );
    expect(statements).toContain('CREATE UNIQUE INDEX "trips_source_intent_id_key" ON "trips"("source_intent_id");');
  });

  it('constrains the version, the start battery level and the single stored location', () => {
    expect(statements).toContain('CHECK ("state_version" >= 0)');
    expect(statements).toMatch(/"trips_start_soc_range"\s+CHECK \("start_soc_percent" IS NULL OR "start_soc_percent" BETWEEN 0 AND 100\)/);
    expect(statements).toMatch(/"trips_last_location_only_while_live"\s+CHECK \("last_latitude" IS NULL OR "status" IN \('ACTIVE', 'PAUSED'\)\)/);
    expect(statements).toContain('"trips_last_location_pair"');
    expect(statements).toContain('"trips_last_location_range"');
    // Latest fix only: no location history table.
    expect(statements).not.toMatch(/CREATE TABLE/i);
  });

  it('matches the Prisma schema for every column Prisma can express', () => {
    for (const field of [
      /vehicleId\s+String\?/,
      /distanceKm\s+Decimal\?/,
      /durationMinutes\s+Int\?/,
      /co2SavedKg\s+Decimal\?/,
      /sourceIntentId\s+String\?\s+@unique/,
      /stateVersion\s+Int\s+@default\(0\)/,
      /lastLocationReceivedAt\s+DateTime\?/,
      /updatedAt\s+DateTime\s+@default\(now\(\)\) @updatedAt/,
    ]) {
      expect(schema).toMatch(field);
    }
    // The raw-SQL invariants are documented on the model so a later generated migration keeps them.
    expect(schema).toContain('trips_one_live_trip_per_user');
  });

  it('runs in one explicit transaction with a preflight that names no user or trip', () => {
    expect(statements.trim().startsWith('BEGIN;')).toBe(true);
    expect(statements.trim().endsWith('COMMIT;')).toBe(true);
    expect(statements).toContain("RAISE EXCEPTION '0003_live_trip refused: a user has more than one ACTIVE/PAUSED trip");
    // Not idempotent on purpose: a partially different schema fails instead of being half-accepted.
    expect(statements).not.toMatch(/IF NOT EXISTS/i);
  });
});

describe('rollback 0003_live_trip.down.sql', () => {
  const body = rollback
    .split('\n')
    .filter((l) => !l.trim().startsWith('--'))
    .join('\n');

  it('is one transaction and refuses before any DDL', () => {
    expect(body).toMatch(/^\s*BEGIN;[\s\S]*COMMIT;\s*$/);
    const guard = body.indexOf('RAISE EXCEPTION');
    const firstDdl = body.search(/ALTER TABLE|DROP INDEX/);
    expect(guard).toBeGreaterThan(-1);
    expect(guard).toBeLessThan(firstDdl);
  });

  it('refuses whenever any lifecycle data exists, so finished live trips are never silently stripped', () => {
    for (const col of [
      'source_intent_id',
      'vehicle_label',
      'start_soc_percent',
      'state_version',
      'started_at',
      'paused_at',
      'ended_at',
      'last_latitude',
      'last_location_at',
      'last_location_received_at',
    ]) {
      expect(body).toMatch(new RegExp(`"${col}" (IS NOT NULL|<> 0)`));
    }
    expect(body).toContain("'0003 rollback refused: % trip row(s) hold live-trip lifecycle data'");
  });

  it('refuses rows that cannot satisfy 0002 (unknown metrics or no vehicle) and never backfills', () => {
    expect(body).toContain("'0003 rollback refused: % trip row(s) have unknown metrics or no vehicle'");
    expect(body).not.toMatch(/\bUPDATE\b|COALESCE|SET DEFAULT/i);
    expect(body).not.toMatch(/DELETE FROM "trips"/i);
  });

  it('fails loudly on a partial schema (no IF EXISTS) and updates Prisma history in the same transaction', () => {
    expect(body).not.toMatch(/IF EXISTS/i);
    expect(body).toContain(`DELETE FROM "_prisma_migrations" WHERE "migration_name" = '0003_live_trip';`);
    expect(body.indexOf('_prisma_migrations" WHERE "migration_name" = \'0003_live_trip\';')).toBeLessThan(body.lastIndexOf('COMMIT;'));
  });
});
