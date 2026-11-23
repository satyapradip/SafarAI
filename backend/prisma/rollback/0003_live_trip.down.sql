-- Manual rollback for 0003_live_trip. NOT applied by Prisma (it lives outside prisma/migrations).
--
-- Use only on a database where 0003 is applied and NO live-trip data exists. Run it as one script with errors
-- stopping execution, e.g.
--     psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f prisma/rollback/0003_live_trip.down.sql
-- (never against production without a backup). Afterwards remove `prisma/migrations/0003_live_trip/` from the
-- deployed code, or the next `prisma migrate deploy` applies it again.
--
-- Prisma bookkeeping: `prisma migrate resolve --rolled-back` only accepts FAILED migrations, so it cannot undo an
-- applied one. Step 5 deletes the 0003 record from `_prisma_migrations` inside the same transaction, so the
-- schema and Prisma's history change together or not at all.
--
-- Refusals (step 1). The rollback is all-or-nothing and refuses whenever it would lose information:
--   * any row created or touched by the lifecycle (plan link, typed vehicle label, start battery, a version above
--     0, start/pause/end time or a stored location). This includes finished live trips whose metrics were later
--     all reported: dropping their lifecycle columns would silently erase which plan and when.
--   * any row with an unknown metric or no vehicle (0002's NOT NULL columns cannot hold it; zeros are never
--     backfilled).
-- Decide what to do with such rows explicitly (export, then delete, or keep 0003). Nothing here deletes them.
--
-- Data that IS lost when the rollback runs: only `updated_at`. For rows created before 0003 it equals
-- `created_at` unless `/complete` later changed the row; the values themselves are kept.

BEGIN;

-- 1. Refuse while any information would be lost or any row cannot satisfy the 0002 shape.
DO $$
DECLARE
  lifecycle_rows bigint;
  unknown_rows bigint;
BEGIN
  SELECT COUNT(*) INTO lifecycle_rows FROM "trips"
  WHERE "source_intent_id" IS NOT NULL OR "vehicle_label" IS NOT NULL OR "start_soc_percent" IS NOT NULL
     OR "state_version" <> 0 OR "started_at" IS NOT NULL OR "paused_at" IS NOT NULL OR "ended_at" IS NOT NULL
     OR "last_latitude" IS NOT NULL OR "last_location_at" IS NOT NULL OR "last_location_received_at" IS NOT NULL;
  IF lifecycle_rows > 0 THEN
    RAISE EXCEPTION '0003 rollback refused: % trip row(s) hold live-trip lifecycle data', lifecycle_rows;
  END IF;

  SELECT COUNT(*) INTO unknown_rows FROM "trips"
  WHERE "vehicle_id" IS NULL OR "distance_km" IS NULL OR "duration_minutes" IS NULL
     OR "energy_used_kwh" IS NULL OR "avg_speed_kmh" IS NULL OR "cost_incurred" IS NULL
     OR "ice_cost_baseline" IS NULL OR "co2_saved_kg" IS NULL;
  IF unknown_rows > 0 THEN
    RAISE EXCEPTION '0003 rollback refused: % trip row(s) have unknown metrics or no vehicle', unknown_rows;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM "_prisma_migrations" WHERE "migration_name" = '0003_live_trip' AND "finished_at" IS NOT NULL) THEN
    RAISE EXCEPTION '0003 rollback refused: 0003_live_trip is not recorded as applied';
  END IF;
END $$;

-- 2. Constraints and indexes added by 0003.
ALTER TABLE "trips" DROP CONSTRAINT "trips_last_location_only_while_live";
ALTER TABLE "trips" DROP CONSTRAINT "trips_last_location_range";
ALTER TABLE "trips" DROP CONSTRAINT "trips_last_location_pair";
ALTER TABLE "trips" DROP CONSTRAINT "trips_start_soc_range";
ALTER TABLE "trips" DROP CONSTRAINT "trips_state_version_nonnegative";
DROP INDEX "trips_one_live_trip_per_user";
DROP INDEX "trips_user_id_status_idx";
DROP INDEX "trips_source_intent_id_key";

-- 3. Columns added by 0003 (step 1 proved they hold only defaults / NULL, except updated_at).
ALTER TABLE "trips"
  DROP COLUMN "updated_at",
  DROP COLUMN "last_location_received_at",
  DROP COLUMN "last_location_at",
  DROP COLUMN "last_accuracy_m",
  DROP COLUMN "last_longitude",
  DROP COLUMN "last_latitude",
  DROP COLUMN "ended_at",
  DROP COLUMN "paused_at",
  DROP COLUMN "started_at",
  DROP COLUMN "state_version",
  DROP COLUMN "start_soc_percent",
  DROP COLUMN "vehicle_label",
  DROP COLUMN "source_intent_id";

-- 4. Restore NOT NULL (step 1 guarantees no NULLs).
ALTER TABLE "trips" ALTER COLUMN "co2_saved_kg" SET NOT NULL;
ALTER TABLE "trips" ALTER COLUMN "ice_cost_baseline" SET NOT NULL;
ALTER TABLE "trips" ALTER COLUMN "cost_incurred" SET NOT NULL;
ALTER TABLE "trips" ALTER COLUMN "avg_speed_kmh" SET NOT NULL;
ALTER TABLE "trips" ALTER COLUMN "energy_used_kwh" SET NOT NULL;
ALTER TABLE "trips" ALTER COLUMN "duration_minutes" SET NOT NULL;
ALTER TABLE "trips" ALTER COLUMN "distance_km" SET NOT NULL;
ALTER TABLE "trips" ALTER COLUMN "vehicle_id" SET NOT NULL;

-- 5. Prisma history, in the same transaction as the schema change.
DELETE FROM "_prisma_migrations" WHERE "migration_name" = '0003_live_trip';

COMMIT;
