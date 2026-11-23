-- 0003_live_trip (Phase 8, DEC-068): one Trip model for completed trip logs and planned/active journeys.
--
-- Additive and relaxing only. No existing row is rewritten except that the new `updated_at` column is set
-- to the row's own `created_at`. Every historical metric value is kept exactly as stored; a column that
-- becomes nullable keeps its value. Nothing is dropped.
--
-- Invariants enforced by PostgreSQL itself (not only by application checks):
--   * one ACTIVE or PAUSED trip per user        -> partial unique index trips_one_live_trip_per_user
--   * one live trip per plan (intent session)   -> unique index trips_source_intent_id_key
--   * state_version never negative              -> CHECK trips_state_version_nonnegative
--   * last location is a complete, valid fix    -> CHECK trips_last_location_pair / _range
--   * last location exists only while live      -> CHECK trips_last_location_only_while_live
--   * start battery level is a percentage       -> CHECK trips_start_soc_range
--
-- Prisma 5 cannot express the partial index or the CHECK constraints in schema.prisma. A later
-- `prisma migrate dev` may propose dropping them: review generated SQL and keep them.
--
-- Atomic: the whole script runs in one explicit transaction, so a failure leaves the table exactly as before.
-- Prisma then records the migration as failed; after fixing the cause, run
-- `prisma migrate resolve --rolled-back 0003_live_trip` and deploy again. The script is not idempotent by
-- design (no IF NOT EXISTS): a partially different schema fails loudly instead of being half-accepted.

BEGIN;

-- 0. Preflight. Before 0003 nothing wrote ACTIVE/PAUSED, so this only fails on hand-edited data. The message
--    names no user or trip.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM "trips" WHERE "status" IN ('ACTIVE', 'PAUSED') GROUP BY "user_id" HAVING COUNT(*) > 1
  ) THEN
    RAISE EXCEPTION '0003_live_trip refused: a user has more than one ACTIVE/PAUSED trip; resolve those rows first';
  END IF;
END $$;

-- 1. Unknown stays unknown: metrics and the vehicle link become nullable (existing values are untouched).
ALTER TABLE "trips" ALTER COLUMN "vehicle_id" DROP NOT NULL;
ALTER TABLE "trips" ALTER COLUMN "distance_km" DROP NOT NULL;
ALTER TABLE "trips" ALTER COLUMN "duration_minutes" DROP NOT NULL;
ALTER TABLE "trips" ALTER COLUMN "energy_used_kwh" DROP NOT NULL;
ALTER TABLE "trips" ALTER COLUMN "avg_speed_kmh" DROP NOT NULL;
ALTER TABLE "trips" ALTER COLUMN "cost_incurred" DROP NOT NULL;
ALTER TABLE "trips" ALTER COLUMN "ice_cost_baseline" DROP NOT NULL;
ALTER TABLE "trips" ALTER COLUMN "co2_saved_kg" DROP NOT NULL;

-- 2. Lifecycle, plan link and last known location (all nullable except the version and update time).
ALTER TABLE "trips"
  ADD COLUMN "source_intent_id" VARCHAR(64),
  ADD COLUMN "vehicle_label" VARCHAR(120),
  ADD COLUMN "start_soc_percent" SMALLINT,
  ADD COLUMN "state_version" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "started_at" TIMESTAMPTZ,
  ADD COLUMN "paused_at" TIMESTAMPTZ,
  ADD COLUMN "ended_at" TIMESTAMPTZ,
  ADD COLUMN "last_latitude" DECIMAL(9,6),
  ADD COLUMN "last_longitude" DECIMAL(9,6),
  ADD COLUMN "last_accuracy_m" INTEGER,
  ADD COLUMN "last_location_at" TIMESTAMPTZ,
  ADD COLUMN "last_location_received_at" TIMESTAMPTZ,
  ADD COLUMN "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- Existing rows were last changed when they were created, as far as this table records.
UPDATE "trips" SET "updated_at" = "created_at";

-- 3. Indexes.
CREATE UNIQUE INDEX "trips_source_intent_id_key" ON "trips"("source_intent_id");
CREATE INDEX "trips_user_id_status_idx" ON "trips"("user_id", "status");
CREATE UNIQUE INDEX "trips_one_live_trip_per_user" ON "trips"("user_id") WHERE "status" IN ('ACTIVE', 'PAUSED');

-- 4. Constraints.
ALTER TABLE "trips" ADD CONSTRAINT "trips_state_version_nonnegative" CHECK ("state_version" >= 0);
ALTER TABLE "trips" ADD CONSTRAINT "trips_start_soc_range"
  CHECK ("start_soc_percent" IS NULL OR "start_soc_percent" BETWEEN 0 AND 100);
ALTER TABLE "trips" ADD CONSTRAINT "trips_last_location_pair" CHECK (
  ("last_latitude" IS NULL AND "last_longitude" IS NULL AND "last_accuracy_m" IS NULL
     AND "last_location_at" IS NULL AND "last_location_received_at" IS NULL)
  OR
  ("last_latitude" IS NOT NULL AND "last_longitude" IS NOT NULL AND "last_accuracy_m" IS NOT NULL
     AND "last_location_at" IS NOT NULL AND "last_location_received_at" IS NOT NULL)
);
ALTER TABLE "trips" ADD CONSTRAINT "trips_last_location_range" CHECK (
  "last_latitude" IS NULL
  OR ("last_latitude" BETWEEN -90 AND 90 AND "last_longitude" BETWEEN -180 AND 180 AND "last_accuracy_m" >= 0)
);
ALTER TABLE "trips" ADD CONSTRAINT "trips_last_location_only_while_live"
  CHECK ("last_latitude" IS NULL OR "status" IN ('ACTIVE', 'PAUSED'));

COMMIT;
