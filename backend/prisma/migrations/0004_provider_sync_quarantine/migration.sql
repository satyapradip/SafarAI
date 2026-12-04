-- 0004_provider_sync_quarantine (Slice 2.5.27B): provider adapter identity, scan tracking,
-- conservative reconciliation lifecycle, and idempotent incoming record quarantine.
--
-- Strictly additive. Zero tables, columns, indexes, or station rows are dropped, overwritten, merged,
-- or deleted. Preserves manual and legacy stations where (`provider`, `provider_station_id`) are BOTH NULL.
--
-- Invariants enforced by PostgreSQL itself (keep when generating later migrations):
--   * Existing unique index `charging_stations_provider_provider_station_id_key` guarantees distinct
--     external provider records per `(provider, provider_station_id)` while allowing unlimited `(NULL, NULL)`
--     manual/legacy rows.
--   * CHECK `charging_stations_provider_identity_pair`: `(provider, provider_station_id)` must either BOTH
--     be NULL (manual/legacy station) or BOTH be non-empty trimmed identifiers matching lowercase `provider`.
--   * CHECK `charging_stations_missed_scan_nonnegative`: `"missed_scan_count" >= 0`.
--   * CHECK `provider_sync_scans_counts_nonnegative` & `provider_sync_scans_completed_state`:
--     forbids any `BOUNDED_SAMPLE`, partial, failed, or non-terminal scan from being marked complete, and
--     requires `FULL_SNAPSHOT` completeness to start from beginning (`cursor_in` empty or `'0'`) and reach end
--     with `pages_fetched > 0`, `pages_failed = 0`, and zero failure metadata.
--   * Partial unique index `station_quarantine_records_open_dedup_key_idx`: allows at most one
--     `PENDING_REVIEW` record per `dedup_key` while keeping resolved historical rows intact.
--   * CHECK `station_quarantine_records_occurrence_count_positive` & `..._resolution_consistency`.
--
-- Atomic: runs inside one explicit transaction. Not idempotent by design (no IF NOT EXISTS) so schema drift
-- fails loudly instead of being half-accepted. DO NOT RUN UNTIL EXPLICITLY APPROVED AFTER REVIEW.

BEGIN;

-- 0. Preflight integrity checks (fail safely without mutating any row).
DO $$
DECLARE
  asymmetric_rows bigint;
  unnormalized_identity_rows bigint;
  normalized_duplicate_rows bigint;
BEGIN
  SELECT COUNT(*) INTO asymmetric_rows
  FROM "charging_stations"
  WHERE ("provider" IS NULL) <> ("provider_station_id" IS NULL);

  IF asymmetric_rows > 0 THEN
    RAISE EXCEPTION '0004_provider_sync_quarantine refused: % charging_stations row(s) have half-null (provider, provider_station_id) identity; resolve before applying constraint', asymmetric_rows;
  END IF;

  SELECT COUNT(*) INTO unnormalized_identity_rows
  FROM "charging_stations"
  WHERE ("provider" IS NOT NULL AND (btrim("provider") = '' OR "provider" <> lower(btrim("provider"))))
     OR ("provider_station_id" IS NOT NULL AND (btrim("provider_station_id") = '' OR "provider_station_id" <> btrim("provider_station_id")));

  IF unnormalized_identity_rows > 0 THEN
    RAISE EXCEPTION '0004_provider_sync_quarantine refused: % charging_stations row(s) have empty, untrimmed, or non-lowercase provider identity strings', unnormalized_identity_rows;
  END IF;

  SELECT COUNT(*) INTO normalized_duplicate_rows
  FROM (
    SELECT lower(btrim("provider")) AS norm_provider, btrim("provider_station_id") AS norm_station_id
    FROM "charging_stations"
    WHERE "provider" IS NOT NULL AND "provider_station_id" IS NOT NULL
    GROUP BY 1, 2
    HAVING COUNT(*) > 1
  ) dup;

  IF normalized_duplicate_rows > 0 THEN
    RAISE EXCEPTION '0004_provider_sync_quarantine refused: % duplicate normalized (provider, provider_station_id) group(s) detected', normalized_duplicate_rows;
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_indexes
    WHERE schemaname = current_schema()
      AND tablename = 'charging_stations'
      AND indexname = 'charging_stations_provider_provider_station_id_key'
  ) THEN
    RAISE EXCEPTION '0004_provider_sync_quarantine refused: expected unique index charging_stations_provider_provider_station_id_key in current schema is missing';
  END IF;
END $$;

-- 1. CreateEnum
CREATE TYPE "ProviderScanKind" AS ENUM (
  'FULL_SNAPSHOT',
  'INCREMENTAL_DELTA',
  'BOUNDED_SAMPLE'
);

CREATE TYPE "ProviderScanOutcome" AS ENUM (
  'COMPLETED',
  'PARTIAL',
  'TIMED_OUT',
  'RATE_LIMITED',
  'FAILED',
  'MALFORMED',
  'INCOMPLETE_PAGINATION',
  'INTERRUPTED'
);

CREATE TYPE "QuarantineReason" AS ENUM (
  'INVALID_COORDINATES',
  'OUT_OF_COUNTRY_BOUNDS',
  'COUNTRY_CODE_MISMATCH',
  'SUSPECTED_COORDINATE_COLLISION',
  'SPATIAL_PROXIMITY_REVIEW',
  'CONFLICTING_PROVIDER_IDENTITY',
  'MISSING_PROVIDER_IDENTITY',
  'INVALID_CONNECTOR_DATA',
  'INVALID_POWER_VALUE',
  'MALFORMED_PAYLOAD',
  'UNAPPROVED_PROVIDER_LICENSE'
);

CREATE TYPE "QuarantineResolutionState" AS ENUM (
  'PENDING_REVIEW',
  'RESOLVED_MERGED',
  'RESOLVED_NEW_STATION',
  'REJECTED_DISCARDED',
  'SUPERSEDED'
);

CREATE TYPE "StationReconciliationState" AS ENUM (
  'ACTIVE',
  'MISSING_GRACE',
  'SOFT_DEACTIVATED'
);

-- 2. AlterTable: conservative reconciliation + license provenance + canonical identity pair on `charging_stations`
ALTER TABLE "charging_stations"
  ADD COLUMN "license_id" VARCHAR(64),
  ADD COLUMN "reconciliation_state" "StationReconciliationState" NOT NULL DEFAULT 'ACTIVE',
  ADD COLUMN "missed_scan_count" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "last_seen_in_scan_at" TIMESTAMPTZ,
  ADD COLUMN "missing_since" TIMESTAMPTZ,
  ADD COLUMN "soft_deactivated_at" TIMESTAMPTZ;

CREATE INDEX "charging_stations_provider_reconciliation_state_idx"
  ON "charging_stations"("provider", "reconciliation_state");

ALTER TABLE "charging_stations"
  ADD CONSTRAINT "charging_stations_provider_identity_pair"
  CHECK (
    ("provider" IS NULL AND "provider_station_id" IS NULL)
    OR (
      "provider" IS NOT NULL
      AND "provider_station_id" IS NOT NULL
      AND "provider" = lower(btrim("provider"))
      AND "provider_station_id" = btrim("provider_station_id")
      AND btrim("provider") <> ''
      AND btrim("provider_station_id") <> ''
    )
  );

ALTER TABLE "charging_stations"
  ADD CONSTRAINT "charging_stations_missed_scan_nonnegative"
  CHECK ("missed_scan_count" >= 0);

-- 3. CreateTable: `provider_sync_scans`
CREATE TABLE "provider_sync_scans" (
  "id" UUID NOT NULL,
  "provider" VARCHAR(50) NOT NULL,
  "source_type" "ProviderSourceType" NOT NULL,
  "scan_kind" "ProviderScanKind" NOT NULL,
  "started_from_beginning" BOOLEAN NOT NULL DEFAULT false,
  "reached_end" BOOLEAN NOT NULL DEFAULT false,
  "started_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "completed_at" TIMESTAMPTZ,
  "outcome" "ProviderScanOutcome" NOT NULL DEFAULT 'INTERRUPTED',
  "is_complete" BOOLEAN NOT NULL DEFAULT false,
  "cursor_in" VARCHAR(128),
  "cursor_out" VARCHAR(128),
  "source_watermark" TIMESTAMPTZ,
  "pages_fetched" INTEGER NOT NULL DEFAULT 0,
  "pages_failed" INTEGER NOT NULL DEFAULT 0,
  "records_observed" INTEGER NOT NULL DEFAULT 0,
  "records_created" INTEGER NOT NULL DEFAULT 0,
  "records_updated" INTEGER NOT NULL DEFAULT 0,
  "records_quarantined" INTEGER NOT NULL DEFAULT 0,
  "records_rejected" INTEGER NOT NULL DEFAULT 0,
  "failure_category" VARCHAR(64),
  "failure_detail" VARCHAR(500),

  CONSTRAINT "provider_sync_scans_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "provider_sync_scans_provider_started_at_idx"
  ON "provider_sync_scans"("provider", "started_at" DESC);

CREATE INDEX "provider_sync_scans_provider_scan_kind_is_complete_outcome_idx"
  ON "provider_sync_scans"("provider", "scan_kind", "is_complete", "outcome");

ALTER TABLE "provider_sync_scans"
  ADD CONSTRAINT "provider_sync_scans_counts_nonnegative"
  CHECK (
    "pages_fetched" >= 0
    AND "pages_failed" >= 0
    AND "records_observed" >= 0
    AND "records_created" >= 0
    AND "records_updated" >= 0
    AND "records_quarantined" >= 0
    AND "records_rejected" >= 0
  );

ALTER TABLE "provider_sync_scans"
  ADD CONSTRAINT "provider_sync_scans_completed_state"
  CHECK (
    "is_complete" = false
    OR (
      "outcome" = 'COMPLETED'
      AND "completed_at" IS NOT NULL
      AND "reached_end" = true
      AND "pages_fetched" > 0
      AND "pages_failed" = 0
      AND "failure_category" IS NULL
      AND "failure_detail" IS NULL
      AND (
        "scan_kind" = 'INCREMENTAL_DELTA'
        OR (
          "scan_kind" = 'FULL_SNAPSHOT'
          AND "started_from_beginning" = true
          AND ("cursor_in" IS NULL OR "cursor_in" IN ('', '0'))
        )
      )
    )
  );

-- 4. CreateTable: `station_quarantine_records`
CREATE TABLE "station_quarantine_records" (
  "id" UUID NOT NULL,
  "scan_id" UUID,
  "last_scan_id" UUID,
  "dedup_key" VARCHAR(128) NOT NULL,
  "provider" VARCHAR(50) NOT NULL,
  "source_type" "ProviderSourceType" NOT NULL,
  "source_provider_id" VARCHAR(50),
  "provider_station_id" VARCHAR(100),
  "raw_name" VARCHAR(200),
  "raw_latitude" DOUBLE PRECISION,
  "raw_longitude" DOUBLE PRECISION,
  "reason" "QuarantineReason" NOT NULL,
  "reason_detail" TEXT NOT NULL,
  "conflicting_station_id" UUID,
  "resolution_state" "QuarantineResolutionState" NOT NULL DEFAULT 'PENDING_REVIEW',
  "occurrence_count" INTEGER NOT NULL DEFAULT 1,
  "detected_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "last_seen_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "resolved_at" TIMESTAMPTZ,
  "raw_payload_hash" VARCHAR(128),
  "raw_snapshot" JSONB,

  CONSTRAINT "station_quarantine_records_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "station_quarantine_records_open_dedup_key_idx"
  ON "station_quarantine_records"("dedup_key")
  WHERE "resolution_state" = 'PENDING_REVIEW';

CREATE INDEX "station_quarantine_records_provider_provider_station_id_idx"
  ON "station_quarantine_records"("provider", "provider_station_id");

CREATE INDEX "station_quarantine_records_dedup_key_resolution_state_idx"
  ON "station_quarantine_records"("dedup_key", "resolution_state");

CREATE INDEX "station_quarantine_records_resolution_state_detected_at_idx"
  ON "station_quarantine_records"("resolution_state", "detected_at" DESC);

CREATE INDEX "station_quarantine_records_scan_id_idx"
  ON "station_quarantine_records"("scan_id");

CREATE INDEX "station_quarantine_records_last_scan_id_idx"
  ON "station_quarantine_records"("last_scan_id");

CREATE INDEX "station_quarantine_records_conflicting_station_id_idx"
  ON "station_quarantine_records"("conflicting_station_id");

CREATE INDEX "station_quarantine_records_reason_idx"
  ON "station_quarantine_records"("reason");

ALTER TABLE "station_quarantine_records"
  ADD CONSTRAINT "station_quarantine_records_occurrence_count_positive"
  CHECK ("occurrence_count" >= 1);

ALTER TABLE "station_quarantine_records"
  ADD CONSTRAINT "station_quarantine_records_resolution_consistency"
  CHECK (
    ("resolution_state" = 'PENDING_REVIEW' AND "resolved_at" IS NULL)
    OR ("resolution_state" <> 'PENDING_REVIEW' AND "resolved_at" IS NOT NULL)
  );

ALTER TABLE "station_quarantine_records"
  ADD CONSTRAINT "station_quarantine_records_scan_id_fkey"
  FOREIGN KEY ("scan_id") REFERENCES "provider_sync_scans"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "station_quarantine_records"
  ADD CONSTRAINT "station_quarantine_records_last_scan_id_fkey"
  FOREIGN KEY ("last_scan_id") REFERENCES "provider_sync_scans"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "station_quarantine_records"
  ADD CONSTRAINT "station_quarantine_records_conflicting_station_id_fkey"
  FOREIGN KEY ("conflicting_station_id") REFERENCES "charging_stations"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

COMMIT;
