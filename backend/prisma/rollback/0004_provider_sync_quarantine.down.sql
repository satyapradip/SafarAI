-- Manual rollback for 0004_provider_sync_quarantine. NOT applied automatically by Prisma.
--
-- Refuses if any scan history, quarantine records, or station reconciliation/license data exists so
-- audit and reconciliation state is never silently dropped.

BEGIN;

DO $$
DECLARE
  scan_rows bigint;
  quarantine_rows bigint;
  station_sync_rows bigint;
BEGIN
  SELECT COUNT(*) INTO scan_rows FROM "provider_sync_scans";
  IF scan_rows > 0 THEN
    RAISE EXCEPTION '0004 rollback refused: % provider_sync_scans row(s) exist', scan_rows;
  END IF;

  SELECT COUNT(*) INTO quarantine_rows FROM "station_quarantine_records";
  IF quarantine_rows > 0 THEN
    RAISE EXCEPTION '0004 rollback refused: % station_quarantine_records row(s) exist', quarantine_rows;
  END IF;

  SELECT COUNT(*) INTO station_sync_rows
  FROM "charging_stations"
  WHERE "license_id" IS NOT NULL
     OR "reconciliation_state" <> 'ACTIVE'
     OR "missed_scan_count" <> 0
     OR "last_seen_in_scan_at" IS NOT NULL
     OR "missing_since" IS NOT NULL
     OR "soft_deactivated_at" IS NOT NULL;
  IF station_sync_rows > 0 THEN
    RAISE EXCEPTION '0004 rollback refused: % charging_stations row(s) hold sync/reconciliation metadata', station_sync_rows;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM "_prisma_migrations" WHERE "migration_name" = '0004_provider_sync_quarantine' AND "finished_at" IS NOT NULL) THEN
    RAISE EXCEPTION '0004 rollback refused: 0004_provider_sync_quarantine is not recorded as applied';
  END IF;
END $$;

ALTER TABLE "station_quarantine_records" DROP CONSTRAINT "station_quarantine_records_conflicting_station_id_fkey";
ALTER TABLE "station_quarantine_records" DROP CONSTRAINT "station_quarantine_records_last_scan_id_fkey";
ALTER TABLE "station_quarantine_records" DROP CONSTRAINT "station_quarantine_records_scan_id_fkey";
ALTER TABLE "station_quarantine_records" DROP CONSTRAINT "station_quarantine_records_resolution_consistency";
ALTER TABLE "station_quarantine_records" DROP CONSTRAINT "station_quarantine_records_occurrence_count_positive";
DROP INDEX "station_quarantine_records_reason_idx";
DROP INDEX "station_quarantine_records_conflicting_station_id_idx";
DROP INDEX "station_quarantine_records_last_scan_id_idx";
DROP INDEX "station_quarantine_records_scan_id_idx";
DROP INDEX "station_quarantine_records_resolution_state_detected_at_idx";
DROP INDEX "station_quarantine_records_dedup_key_resolution_state_idx";
DROP INDEX "station_quarantine_records_provider_provider_station_id_idx";
DROP INDEX "station_quarantine_records_open_dedup_key_idx";
DROP TABLE "station_quarantine_records";

ALTER TABLE "provider_sync_scans" DROP CONSTRAINT "provider_sync_scans_completed_state";
ALTER TABLE "provider_sync_scans" DROP CONSTRAINT "provider_sync_scans_counts_nonnegative";
DROP INDEX "provider_sync_scans_provider_scan_kind_is_complete_outcome_idx";
DROP INDEX "provider_sync_scans_provider_started_at_idx";
DROP TABLE "provider_sync_scans";

ALTER TABLE "charging_stations" DROP CONSTRAINT "charging_stations_missed_scan_nonnegative";
ALTER TABLE "charging_stations" DROP CONSTRAINT "charging_stations_provider_identity_pair";
DROP INDEX "charging_stations_provider_reconciliation_state_idx";
ALTER TABLE "charging_stations"
  DROP COLUMN "soft_deactivated_at",
  DROP COLUMN "missing_since",
  DROP COLUMN "last_seen_in_scan_at",
  DROP COLUMN "missed_scan_count",
  DROP COLUMN "reconciliation_state",
  DROP COLUMN "license_id";

DROP TYPE "StationReconciliationState";
DROP TYPE "QuarantineResolutionState";
DROP TYPE "QuarantineReason";
DROP TYPE "ProviderScanOutcome";
DROP TYPE "ProviderScanKind";

DELETE FROM "_prisma_migrations" WHERE "migration_name" = '0004_provider_sync_quarantine';

COMMIT;
