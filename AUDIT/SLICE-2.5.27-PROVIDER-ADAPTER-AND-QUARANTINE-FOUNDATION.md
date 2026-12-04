# SafarAI — Slice 2.5.27: Provider Adapter Port, Station Identity & Quarantine Foundation

> Historical engineering record. Findings, paths and test results reflect the snapshot below. See the [final release report](FINAL-SAFARAI-MAIN-READY-REPORT.md) for the later release candidate.

**Date / Time:** 2026-11-26 22:26–22:41 IST (`2026-11-26T16:56Z–17:11Z`)\
**Branch / HEAD:** `feat/ui-foundation` at `b9f6c7fc5e7a32b9ee503b0c745bffda092a73b1` (`fix(backend): harden charging station discovery reliability`)\
**Previous Audits:** [SLICE-2.5.23](<SLICE-2.5.23-OCM-INDIA-DATASET-VIABILITY.md>), SLICE-2.5.24B, [SLICE-2.5.26](<SLICE-2.5.26-INDIA-EV-DATA-SOURCE-STRATEGY.md>)\
**Database Migration Execution Status:** **NOT EXECUTED** (schema validation & client generation only, zero DB/Neon/Docker/WSL/Redis connections)\
**Live External Requests During Slice 2.5.27:** **Zero (`0`)** — all provider/adapter tests run against deterministic mocked HTTP boundaries (`ocm.adapter.test.ts`).

---

## 1. Original Git Baseline and Final Git Baseline (`Directly measured`)

- **Original Baseline (Before Edits):**
  - Branch: `feat/ui-foundation`
  - HEAD: `b9f6c7fc5e7a32b9ee503b0c745bffda092a73b1`
  - Staged Index (`git diff --cached --name-status`): Clean (`0` staged files)
  - Worktree Count: **`212` pre-existing entries** (`69` modified `M`, `19` deleted `D`, `124` untracked `??`), with only `3` backend files dirty (`M backend/src/api-integration.test.ts`, `M backend/src/routes/ev-inputs.test.ts`, `M backend/src/services/route.service.ts`) — zero conflicts with Slice 2.5.27 targets.
- **Final Baseline (After Report Creation):**
  - Branch: `feat/ui-foundation` *(unchanged)*
  - HEAD: `b9f6c7fc5e7a32b9ee503b0c745bffda092a73b1` *(unchanged)*
  - Staged Index: Clean (`0` staged files; zero `git add`, `git commit`, `git push`, `git reset`, `git clean`, `git stash`, or branch switches run).
  - Pre-existing dirty/deleted/untracked paths: **`100%` preserved** alongside Slice 2.5.27's `2` modified and `16` newly created files (including this report).

---

## 2. Exact Changed Files

### Modified Files (`2`)
1. [backend/prisma/schema.prisma](<../backend/prisma/schema.prisma>) — Added enums `ProviderScanOutcome`, `QuarantineReason`, `QuarantineResolutionState`, `StationReconciliationState`; extended `ChargingStation` additively with `licenseId`, `reconciliationState`, `missedScanCount`, `lastSeenInScanAt`, `missingSince`, `softDeactivatedAt`, `@@index([provider, reconciliationState])`, and raw-SQL invariant documentation; added `ProviderSyncScan` and `StationQuarantineRecord`.
2. [backend/src/repositories/index.ts](<../backend/src/repositories/index.ts>) — Re-exported `provider-sync.repository.js`.

### Newly Created Files (`16` — `15` code/SQL/test artifacts + `1` audit report)
1. [backend/prisma/migrations/0004_provider_sync_quarantine/migration.sql](<../backend/prisma/migrations/0004_provider_sync_quarantine/migration.sql>)
2. [backend/prisma/rollback/0004_provider_sync_quarantine.down.sql](<../backend/prisma/rollback/0004_provider_sync_quarantine.down.sql>)
3. [backend/src/db/migration-0004-provider-sync-quarantine.test.ts](<../backend/src/db/migration-0004-provider-sync-quarantine.test.ts>)
4. [backend/src/providers/charging/charging-provider.ts](<../backend/src/providers/charging/charging-provider.ts>)
5. [backend/src/providers/charging/licensing.ts](<../backend/src/providers/charging/licensing.ts>)
6. [backend/src/providers/charging/licensing.test.ts](<../backend/src/providers/charging/licensing.test.ts>)
7. [backend/src/providers/charging/ocm.adapter.ts](<../backend/src/providers/charging/ocm.adapter.ts>)
8. [backend/src/providers/charging/ocm.adapter.test.ts](<../backend/src/providers/charging/ocm.adapter.test.ts>)
9. [backend/src/providers/charging/index.ts](<../backend/src/providers/charging/index.ts>)
10. [backend/src/domain/charging/station-identity.ts](<../backend/src/domain/charging/station-identity.ts>)
11. [backend/src/domain/charging/quarantine.ts](<../backend/src/domain/charging/quarantine.ts>)
12. [backend/src/domain/charging/reconciliation.ts](<../backend/src/domain/charging/reconciliation.ts>)
13. [backend/src/domain/charging/station-identity-quarantine.test.ts](<../backend/src/domain/charging/station-identity-quarantine.test.ts>)
14. [backend/src/domain/charging/reconciliation.test.ts](<../backend/src/domain/charging/reconciliation.test.ts>)
15. [backend/src/repositories/provider-sync.repository.ts](<../backend/src/repositories/provider-sync.repository.ts>)
16. [AUDIT/SLICE-2.5.27-PROVIDER-ADAPTER-AND-QUARANTINE-FOUNDATION.md](<SLICE-2.5.27-PROVIDER-ADAPTER-AND-QUARANTINE-FOUNDATION.md>)

---

## 3. Architecture Decisions

- **Extended Existing Domain Models Instead of Creating Parallel Tables:** Reused `ChargingStation`, `StationConnector`, `StationAvailability`, `ProviderSourceType`, `ConnectorType`, `AvailabilityState`, and `BookingCapability`, leaving `@safarai/types`, `StationService`, `StationRepository` runtime search paths, and `PRODUCTION_CONNECTOR_TRUST.trustedSources` (`[]`) untouched (`no user-facing station search changes`).
- **Clear Separation of Concerns:**
  - Provider transport & response validation (`backend/src/providers/charging/`): translates external provider JSON/HTTP into canonical `NormalizedStationRecord` or `IncomingQuarantineItem` objects without leaking provider response keys.
  - Domain policies (`backend/src/domain/charging/`): pure, deterministic identity normalization, cross-station quarantine/collision detection, and conservative reconciliation rules with zero DB/network coupling.
  - Repository persistence boundary (`backend/src/repositories/provider-sync.repository.ts`): thin `PrismaClient` boundary mirroring `StationRepository` conventions for scan tracking, quarantine persistence, and non-destructive station status updates.
- **Reused Repository Spatial Utilities:** Reused `geodesicDistanceMeters` from [providers/routing/geo.ts](<../backend/src/providers/routing/geo.ts>) rather than duplicating haversine math.
- **Ola Maps Unchanged:** Remains strictly scoped to routing, autocomplete, and geocoding (`Slice 2.5.25`), never used as EV station inventory.

---

## 4. Adapter Contract and Normalization Boundaries

Implemented in [charging-provider.ts](<../backend/src/providers/charging/charging-provider.ts>) and [ocm.adapter.ts](<../backend/src/providers/charging/ocm.adapter.ts>):
- **`ChargingStationProviderAdapter` Interface:** Exposes `provider`, `sourceType`, explicit `capabilities` (`supportsKeysetPagination`, `supportsIncrementalSince`, `supportsDeletionTombstones`, `providesLiveAvailability`, `providesVerifiedConnectors`, `providesTariffs`, `providesReservations`), `isConfigured()`, `fetchPage(request, signal?)`, and optional `fetchReferenceProviders(signal?)`.
- **Distinct Identity & Timestamp Separation:**
  - `provider` (`'open_charge_map'`) + `providerStationId` (`String(poi.ID)`) + metadata `providerRecordUuid` (`poi.UUID`), kept strictly separate from SafarAI UUID `id`.
  - `sourceUpdatedAt` (`DateLastStatusUpdate`), `fetchedAt` (local sync timestamp), and `lastVerifiedAt` (typed `null` on `NormalizedStationRecord`, unaffected by OCM `DateLastVerified` or `IsRecentlyVerified`).
- **Strict Boundary Normalization Rules:**
  - `OcmStationProviderAdapter` sends `OPEN_CHARGE_MAP_API_KEY` solely via `X-API-Key` header (never URL query strings), strips keys from error details, and validates payloads via Zod `.safeParse`.
  - Pagination stops cleanly (`reachedEnd: true`) **only** when OCM returns `[]`, never when `items.length < maxResults`.
  - Unmapped connectors (`ConnectionTypeID` outside `[1, 2, 25, 33, 1036, 1040]`) are logged into `rejectedConnectors` and dropped rather than coerced into `CCS2` or `TYPE2`; zero mappable connectors triggers quarantine.
  - `PowerKW` `<= 0` / `null` stays `null` (or quarantines on negative / non-finite / `> 2000 kW` invalid power); `UsageCost` prose never populates `tariffPerKwh` (`null`); `availabilityState` stays `'UNKNOWN'` (`availableSlots: null`); `bookingCapability` stays `'UNKNOWN'`.

---

## 5. Provider Identity Strategy

Implemented in [station-identity.ts](<../backend/src/domain/charging/station-identity.ts>) and database constraints:
- **Existing Composite Uniqueness Verified:** [schema.prisma](<../backend/prisma/schema.prisma>) and [migration 0001](<../backend/prisma/migrations/0001_phase1_foundation/migration.sql>) already define `@@unique([provider, providerStationId])` (`charging_stations_provider_provider_station_id_key`). Because standard PostgreSQL B-tree unique indexes treat `NULL != NULL`, unlimited `(NULL, NULL)` manual/legacy stations created by `StationService.createStation` coexist safely while preventing duplicate non-null external `(provider, providerStationId)` inserts.
- **Closed Half-Null / Whitespace Gap:** Standard PostgreSQL `UNIQUE (provider, provider_station_id)` allows multiple `(provider, NULL)` or `(NULL, id)` rows and case/whitespace variants (`'open_charge_map'` vs `' OPEN_CHARGE_MAP '`). Migration `0004` adds `CHECK` constraint `charging_stations_provider_identity_pair` forcing `(provider, provider_station_id)` to be **both NULL** (manual/legacy) or **both non-empty trimmed identifiers**, backed by `normalizeProviderIdentity` & `runIdentityPreflightChecks`.

---

## 6. Prisma Schema Changes

Added cleanly to [backend/prisma/schema.prisma](<../backend/prisma/schema.prisma>):
- **Enums:** `ProviderScanOutcome`, `QuarantineReason`, `QuarantineResolutionState`, `StationReconciliationState`.
- **Additive `ChargingStation` Fields:** `licenseId`, `reconciliationState` (`@default(ACTIVE)`), `missedScanCount` (`@default(0)`), `lastSeenInScanAt`, `missingSince`, `softDeactivatedAt`, index `@@index([provider, reconciliationState])`, and triple-slash documentation of PostgreSQL-enforced `CHECK` constraints (`charging_stations_provider_identity_pair`, `charging_stations_missed_scan_nonnegative`).
- **New Tables:** `ProviderSyncScan` (`provider_sync_scans`) and `StationQuarantineRecord` (`station_quarantine_records`).

---

## 7. Migration SQL Review and Preflight Strategy

Inspected [0004_provider_sync_quarantine/migration.sql](<../backend/prisma/migrations/0004_provider_sync_quarantine/migration.sql>), [0004_provider_sync_quarantine.down.sql](<../backend/prisma/rollback/0004_provider_sync_quarantine.down.sql>), and [migration-0004-provider-sync-quarantine.test.ts](<../backend/src/db/migration-0004-provider-sync-quarantine.test.ts>):
- **Non-Destructive & Transactional (`BEGIN; ... COMMIT;`):** Zero `DROP TABLE`, `DROP COLUMN`, `DELETE FROM`, `TRUNCATE`, or `UPDATE` mutations on existing rows; intentionally omits DDL `IF NOT EXISTS` so schema drift fails loudly.
- **Preflight Safety Checks Before Any DDL:** Refuses safely (`RAISE EXCEPTION`) if existing `charging_stations` rows hold asymmetric half-null `(provider, provider_station_id)` identities, blank whitespace strings, duplicate normalized `(lower(btrim(provider)), btrim(provider_station_id))` groups, or lack `charging_stations_provider_provider_station_id_key`.
- **Manual Rollback Included:** `0004_provider_sync_quarantine.down.sql` refuses cleanly before any `DROP` if any scan logs, quarantine rows, or station reconciliation/license values exist.

---

## 8. Quarantine Model and Collision Policy

Implemented in [quarantine.ts](<../backend/src/domain/charging/quarantine.ts>) and persisted via `StationQuarantineRecord`:
- **Coordinate Validation & Country Bounds:** Rejects `NaN`, non-finite, null-island `(0, 0)`, out-of-WGS84 coordinates (`INVALID_COORDINATES`), and coordinates outside validated India bounds `[6..38, 68..98]` when `expectedCountryCode = 'IN'` (`OUT_OF_COUNTRY_BOUNDS`). `raw_latitude` and `raw_longitude` use `DOUBLE PRECISION` so even extreme invalid numeric coordinates preserve in quarantine.
- **Cloned-Coordinate Batch Protection:** `detectBatchCoordinateCollisions` flags clusters within `<= 5 m` across multiple distinct `town`/`stateOrProvince` values or `>= 3` distinct IDs at the same point as `SUSPECTED_COORDINATE_COLLISION` (preventing the `MobiLane` multi-state pin clone bug observed in `SLICE-2.5.24B`).
- **Conservative Spatial Proximity (`<= 75 m`) Rule:** `evaluateIncomingStationPlacement` flags incoming stations `<= 75 m` from an existing record as `SPATIAL_PROXIMITY_REVIEW` (`conflictingStationId` recorded for human review) **without auto-merging**. Nearby legitimate stations beyond that guard or explicitly reviewed remain independent records.
- **Trusted Record Protection:** `isStationProtectedFromSource` blocks lower-trust directory feeds (`OPEN_CHARGE_MAP`) from overwriting admin-owned (`adminUserId != null`), independently verified (`lastVerifiedAt != null`), or higher-ranked (`MANUAL_VERIFIED`, `OPERATOR_API`, `OCPI`) records, routing collisions into quarantine (`CONFLICTING_PROVIDER_IDENTITY`).

---

## 9. Scan / Reconciliation Lifecycle

Implemented in [reconciliation.ts](<../backend/src/domain/charging/reconciliation.ts>) and [provider-sync.repository.ts](<../backend/src/repositories/provider-sync.repository.ts>):
- **Explicit Scan Completeness Gate:** Missing-record reconciliation counts advance **strictly** when `outcome === 'COMPLETED' && isComplete === true && reachedEnd === true && scanCompletedAt !== null`. `PARTIAL`, `TIMED_OUT`, `RATE_LIMITED`, `FAILED`, `MALFORMED`, `INCOMPLETE_PAGINATION`, and `INTERRUPTED` scans **never** increment miss counts or deactivate stations (`ProviderSyncRepository.finishScan` forces `isComplete = false` if `outcome !== 'COMPLETED'`).
- **Conservative Soft-Deactivation Policy:** Default `DEFAULT_RECONCILIATION_POLICY` requires **`>= 3` consecutive complete missing scans AND `>= 14` days elapsed** since `missingSince` before transitioning `reconciliationState -> SOFT_DEACTIVATED` and listing `status -> OFFLINE` (`softDeactivatedAt` recorded).
- **Zero Physical Deletes & Clean Recovery:** Never executes SQL `DELETE`; preserves last known source provenance/connectors; and recovers cleanly to `ACTIVE` (`missedScanCount = 0`, `missingSince = null`, `softDeactivatedAt = null`) upon reappearance in a valid scan without fabricating `lastVerifiedAt`.

---

## 10. Licensing Allowlist Implementation

Implemented in [licensing.ts](<../backend/src/providers/charging/licensing.ts>):
- **`APPROVED_OCM_DATA_PROVIDERS` contains `DataProviderID = 1` ONLY** (*Open Charge Map Contributors*, `CC BY 4.0`, attribution `'Open Charge Map Contributors (CC BY 4.0)'`).
- Explicitly rejects `ID 26` (`CC BY-NC-SA 3.0`), deferred automated-import agreements `ID 66`, `67`, `115`, `148` (`"Licensed under CC0 by data sharing agreement"`), unknown IDs, missing/invalid IDs, revoked open/approved boolean flags, and NC/SA/ODbL strings—guaranteeing `IsOpenDataLicensed = true && IsApprovedImport = true` cannot bypass allowlist checks.

---

## 11. Test Commands and Exact Results (`Directly measured`)

Executed strictly offline inside Standard Sandbox Mode (`BypassSandbox: false`):

1. **Prisma Schema Validation & Client Type Generation:**
   - `pnpm --filter @safarai/backend exec prisma validate --schema e:\SafarAI\backend\prisma\schema.prisma` -> **`EXIT 0`** (`The schema at prisma\schema.prisma is valid`).
   - `pnpm --filter @safarai/backend exec prisma generate --schema e:\SafarAI\backend\prisma\schema.prisma` -> **`EXIT 0`** (`Generated Prisma Client v5.22.0`).
2. **Targeted New Suites + Station/Migration Regression Suites (`12` files / `116` tests):**
   - `pnpm --filter @safarai/backend exec vitest run src/db/migration-0004-provider-sync-quarantine.test.ts src/db/migration-0003-live-trip.test.ts src/providers/charging/licensing.test.ts src/providers/charging/ocm.adapter.test.ts src/domain/charging/station-identity-quarantine.test.ts src/domain/charging/reconciliation.test.ts src/domain/routing/connector-compatibility.test.ts src/repositories/station.mapper.test.ts src/repositories/station.repository.test.ts src/routes/station.search.test.ts src/routes/station.available-filter.test.ts src/routes/station.slot-hold.test.ts`
   - Result: **`Test Files 12 passed (12) | Tests 116 passed (116)`** (`0` failed, `0` skipped).
3. **TypeScript Typecheck & ESLint:**
   - `pnpm --filter @safarai/backend typecheck` (`tsc --noEmit`) -> **`EXIT 0`** (`0` errors).
   - `pnpm --filter @safarai/backend exec eslint <all 14 new/modified backend TS files>` -> **`EXIT 0`** (`0` errors/warnings).
4. **Full Backend Suite (`pnpm --filter @safarai/backend test`):**
   - Result: **`Test Files 67 passed | 1 skipped (68) | Tests 1540 passed | 13 skipped (1553)`**.

---

## 12. Tests Skipped and Why

1. **`src/repositories/station.repository.integration.test.ts` (`9 tests | 9 skipped`):** Explicitly skipped/blocked because `SAFARAI_INTEGRATION_DB=1` and a disposable PostGIS database are prohibited in this slice (`[BLOCKED] station.repository.integration`).
2. **`src/api-integration.test.ts` (`4 of 26 tests skipped`, `22 passed`):** Only the `4` DB-gated station API / bad-credentials login tests were skipped (`[BLOCKED] SAFARAI_INTEGRATION_DB=1 not set`); all non-DB integration tests ran and passed.

---

## 13. Known Limitations

1. Because migration `0004_provider_sync_quarantine` has **NOT** been executed against PostgreSQL/PostGIS yet, SQL execution, constraint enforcement (`charging_stations_provider_identity_pair`, `provider_sync_scans_completed_timestamp`), and `ProviderSyncRepository` DB round-trips remain unverified against live PostgreSQL.
2. Live scheduled sync worker/cron execution, rate-limit backoff loop across full country scans, and actual OCM ingestion persistence are intentionally out of scope for Slice 2.5.27.
3. Exact polygonal India border refinement (beyond the `lat 6..38, lng 68..98` bounding box) is deferred cleanly inside `isCoordinateInBounds` for when geospatial boundaries are imported.

---

## 14. Database Migration Execution Status

- **DATABASE MIGRATION EXECUTION STATUS: `NOT EXECUTED`** (`prisma migrate dev`, `prisma migrate deploy`, `prisma db push`, database seeds, Docker, WSL, PostgreSQL, and Redis were never invoked).

---

## 15. Remaining Blockers

1. **Migration Review & Controlled Execution:** `0004_provider_sync_quarantine/migration.sql` requires user review and explicit authorization to run preflight queries and deploy against a guarded PostGIS target.
2. **PostGIS Integration Test Execution:** Full SQL + repository DB tests require a disposable PostgreSQL/PostGIS instance running with `SAFARAI_INTEGRATION_DB=1`.
3. **Commercial Live Availability / OCPI:** Verified connector trust (`PRODUCTION_CONNECTOR_TRUST`), real numeric tariffs, reservations, and live occupancy remain blocked on external B2B OCPI `2.2.1` onboarding (`Pulse Energy`, `Ionage`, `Kazam`).

---

## 16. Recommended Next Slice

- **Slice 2.5.28 *(Pending Explicit Review & Approval)*:**
  1. Review and run the preflight queries from `0004_provider_sync_quarantine/migration.sql` against the Phase 1/staging database, apply migration `0004` via guarded `phase1-db.ts` or approved CI deploy, and add disposable-PostGIS integration tests verifying `ProviderSyncScan`, `StationQuarantineRecord`, `charging_stations_provider_identity_pair`, and `ProviderSyncRepository` upsert/reconciliation safety.
  2. Followed cleanly by **bounded OCM `DataProviderID = 1` ingestion service & sync worker** built directly onto `ChargingStationProviderAdapter` + `ProviderSyncRepository` + `detectBatchCoordinateCollisions` + `evaluateIncomingStationPlacement`.
