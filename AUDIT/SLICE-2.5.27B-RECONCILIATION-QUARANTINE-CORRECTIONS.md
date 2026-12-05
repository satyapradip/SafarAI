# SafarAI — Slice 2.5.27B: Reconciliation and Quarantine Correctness

> Historical engineering record. Findings, paths and test results reflect the snapshot below. See the [final release report](FINAL-SAFARAI-MAIN-READY-REPORT.md) for the later release candidate.

**Date / Time:** 2026-11-26 22:58–23:23 IST (`2026-11-26T17:28Z–17:53Z`)\
**Branch / HEAD:** `feat/ui-foundation` at `b9f6c7fc5e7a32b9ee503b0c745bffda092a73b1` (`fix(backend): harden charging station discovery reliability`)\
**Previous Reviews:** [SLICE-2.5.27](<SLICE-2.5.27-PROVIDER-ADAPTER-AND-QUARANTINE-FOUNDATION.md>), SLICE-2.5.27A\
**Database Migration Execution Status:** **`NOT EXECUTED`** (`0004_provider_sync_quarantine` validated statically and via `prisma validate`/`generate` only; zero DB/Neon/Docker/WSL/Postgres/Redis connections)\
**Git & Secret Boundaries:** Zero `git add`, `git commit`, `git push`, `git reset`, `git clean`, `git stash`, or branch switches; zero `.env` reads/modifications or secret output.

---

## 1. Initial Git Baseline and Worktree Preservation Evidence (`[Directly measured]`)

- **Baseline Before Edits:**
  - Branch / HEAD: `feat/ui-foundation` at `b9f6c7fc5e7a32b9ee503b0c745bffda092a73b1`
  - Staged Index (`git diff --cached --name-status`): Clean (`0` staged files)
  - Worktree: `222` `--short` entries (`71` `M`, `19` `D`, `132` `??`) / `245` `-uall` entries (`71` `M`, `19` `D`, `155` `??`), with `0` pre-existing Slice 2.5.27B target collisions.
- **Final State:**
  - Branch / HEAD: `feat/ui-foundation` at `b9f6c7fc5e7a32b9ee503b0c745bffda092a73b1` *(unchanged)*
  - Staged Index: Clean (`0` staged files)
  - Worktree: `223` `--short` entries (`71` `M`, `19` `D`, `133` `??`) / `246` `-uall` entries before adding this report, and **`224`** `--short` entries (`71` `M`, `19` `D`, `134` `??`) / **`247`** `-uall` entries (`71` `M`, `19` `D`, `157` `??`) after creating this report.
  - All `69` pre-existing `M`, `19` `D`, and `124` `??` paths (and pre-existing dirty backend files [api-integration.test.ts](<../backend/src/api-integration.test.ts>), [ev-inputs.test.ts](<../backend/src/routes/ev-inputs.test.ts>), [route.service.ts](<../backend/src/services/route.service.ts>)) remained preserved untouched. `prisma generate` updated only gitignored generated Prisma Client artifacts inside `node_modules`.

---

## 2. Files Modified and Created (and Why)

### Modified (`13` existing files from Slice 2.5.27)
1. [schema.prisma](<../backend/prisma/schema.prisma>) — Added `ProviderScanKind` enum (`FULL_SNAPSHOT`, `INCREMENTAL_DELTA`, `BOUNDED_SAMPLE`), `COUNTRY_CODE_MISMATCH` to `QuarantineReason`, `startedFromBeginning`/`reachedEnd`/`pagesFetched`/`pagesFailed` to `ProviderSyncScan`, `lastScanId`/`dedupKey`/`occurrenceCount`/`lastSeenAt`/`conflictingStation` FK relation to `StationQuarantineRecord`, and raw-SQL invariant comments.
2. [0004_provider_sync_quarantine/migration.sql](<../backend/prisma/migrations/0004_provider_sync_quarantine/migration.sql>) — Added `ProviderScanKind`, `COUNTRY_CODE_MISMATCH`, canonical lowercase/trimmed identity preflight & `CHECK` constraint, `schemaname = current_schema()` `pg_indexes` qualification, scan completeness `CHECK` constraint (`provider_sync_scans_completed_state`), partial unique index `station_quarantine_records_open_dedup_key_idx`, `last_scan_id` / `conflicting_station_id` indexes & FKs (`ON DELETE SET NULL`), and occurrence/resolution checks.
3. [0004_provider_sync_quarantine.down.sql](<../backend/prisma/rollback/0004_provider_sync_quarantine.down.sql>) — Reversed every added constraint, index (including partial unique index), FK, column, table, and enum (`ProviderScanKind`) inside an atomic guarded transaction.
4. [charging-provider.ts](<../backend/src/providers/charging/charging-provider.ts>) — Added `COUNTRY_CODE_MISMATCH` to `QuarantineReasonEnum` and recursive JSON-safe `QuarantineSnapshot` typing for collision/dedup snapshots.
5. [station-identity.ts](<../backend/src/domain/charging/station-identity.ts>) — Aligned `PREFLIGHT_ASYMMETRIC_IDENTITY_SQL` with canonical `provider = lower(btrim(provider))` and `provider_station_id = btrim(provider_station_id)` checks.
6. [reconciliation.ts](<../backend/src/domain/charging/reconciliation.ts>) — Added `ProviderScanKindEnum`, strict fail-closed `isScanEligibleForMissingReconciliation`, `evaluateReconciliationProtection` covering all 5 ownership/trust/manual-offline branches, and protection enforcement in `evaluateStationReconciliation`.
7. [quarantine.ts](<../backend/src/domain/charging/quarantine.ts>) — Added `normalizeIsoCountryCode`, `getCountryGeoBounds`, shared `SOURCE_TRUST_RANK` + `getReconcilableSourceTypes`, `computeQuarantineDedupKey`, `mergeQuarantineSnapshot`, scan-wide two-stage grid-bucketed `ScanCollisionEvaluator`, removed `cluster.length >= 3` false positives, and added `approvedDistinctKeys` support to `evaluateIncomingStationPlacement`.
8. [ocm.adapter.ts](<../backend/src/providers/charging/ocm.adapter.ts>) — Made `AddressInfo.Country.ISOCode` field-level normalized via `normalizeIsoCountryCode`, quarantined mismatching/malformed country codes as `COUNTRY_CODE_MISMATCH`, kept missing country codes `null`, failed closed when non-`'IN'` country bounds are absent, and validated requested country code in `fetchPage`.
9. [provider-sync.repository.ts](<../backend/src/repositories/provider-sync.repository.ts>) — Enforced `ProviderScanKind` + page completeness in `createScan`/`finishScan`/`toScanCompletenessEvidence`, implemented idempotent open-issue consolidation in `recordQuarantineBatch`, and added non-protected query & conditional `updateMany` guards to `findStationsForProviderReconciliation`/`applyReconciliationUpdate`.
10. [migration-0004-provider-sync-quarantine.test.ts](<../backend/src/db/migration-0004-provider-sync-quarantine.test.ts>) — Expanded static SQL/schema/rollback verification.
11. [ocm.adapter.test.ts](<../backend/src/providers/charging/ocm.adapter.test.ts>) — Added country-code normalization, neighbour-mismatch, missing, malformed, and fail-closed tests.
12. [station-identity-quarantine.test.ts](<../backend/src/domain/charging/station-identity-quarantine.test.ts>) — Added 3-charger mall/hub, cross-page clone, 2-city clone, provider separation, `5 m`/`75 m` boundary, 6,000-item scale, isolated protection, and dedup key tests.
13. [reconciliation.test.ts](<../backend/src/domain/charging/reconciliation.test.ts>) — Added scan-kind, incomplete-run, fail-closed, and all 5 protected/manual-`OFFLINE` branch tests.

### Newly Created (`2` files)
1. [provider-sync.repository.test.ts](<../backend/src/repositories/provider-sync.repository.test.ts>) — Stubbed Prisma tests covering scan completeness persistence, protected station filtering, and idempotent quarantine batch handling.
2. [SLICE-2.5.27B-RECONCILIATION-QUARANTINE-CORRECTIONS.md](<SLICE-2.5.27B-RECONCILIATION-QUARANTINE-CORRECTIONS.md>) — This report.

---

## 3. Scan-Kind and Pagination Completeness Design

- Added typed `ProviderScanKind` (`FULL_SNAPSHOT`, `INCREMENTAL_DELTA`, `BOUNDED_SAMPLE`) across Prisma, SQL, repository, and domain logic.
- `ProviderSyncScan` persists `scan_kind`, `started_from_beginning`, `reached_end`, `cursor_in`, `cursor_out`, `pages_fetched`, `pages_failed`, `outcome`, `is_complete`, `completed_at`, `failure_category`, and `failure_detail`.
- `ProviderSyncRepository.finishScan` downgrades `outcome` (`PARTIAL` on page/processing error, `INCOMPLETE_PAGINATION` on non-terminal or mid-cursor `FULL_SNAPSHOT`) and forces `isComplete = false` unless all invariants hold (`BOUNDED_SAMPLE` can **never** save `isComplete = true`).

---

## 4. Reconciliation Eligibility Rules

`isScanEligibleForMissingReconciliation` fails closed unless **every** condition is true:
1. `scan.scanKind === 'FULL_SNAPSHOT'` (`INCREMENTAL_DELTA` & `BOUNDED_SAMPLE` always return `false`).
2. `scan.outcome === 'COMPLETED'` and `scan.isComplete === true`.
3. `scan.startedFromBeginning === true` AND `cursorIn` is absent, empty, or `'0'`.
4. `scan.reachedEnd === true`.
5. `scan.allPagesSucceeded === true`, `pagesFetched` is an integer `> 0`, `pagesFailed === 0`, and `processingFailed === false`.
6. `scan.scanCompletedAt` is a valid finite `Date`.

Single empty-page envelopes or incomplete/missing evidence objects default safely to `false`.

---

## 5. Collision Algorithm and Actual Complexity

- Implemented **`ScanCollisionEvaluator`** (`addPage(records, pageIndex)` + `evaluate(now)`) accumulating candidates across multiple pages of a scan without database dependencies:
  - **Stage 1 ($O(n)$):** Groups exact 6-decimal coordinate points per `provider`, collapsing arbitrary pinned clones onto one `CoordPointGroup` in constant time per record.
  - **Stage 2 ($O(G)$ for bounded local density over $|lat| \le 75^\circ$):** Hashes unique `CoordPointGroup`s onto a uniform `0.0001° lat x 0.0002° lng` spatial grid (`3x3` neighbor check + geodesic `<= 5 m` Union-Find). Measured `6,000` scattered + pinned records ran cleanly well under `1 s` (`154 ms` total across all 14 file tests).
- **Provider Differentiation Semantics:** Within `ScanCollisionEvaluator`, comparisons run strictly **within each `provider`** so multi-provider overlap at a physical plaza never triggers single-provider `SUSPECTED_COORDINATE_COLLISION`; cross-provider proximity (`<= 75 m`) routes via `evaluateIncomingStationPlacement` to `SPATIAL_PROXIMITY_REVIEW` without auto-merging.

---

## 6. Co-Located Station False-Positive Protections

- Removed the `cluster.length >= 3` (`bulkPinClone`) rule from `quarantine.ts`.
- `SUSPECTED_COORDINATE_COLLISION` fires **only** when same-provider stations within `<= 5 m` conflict across multiple normalized `town`s or `stateOrProvince`s (`distinctStates.size > 1 || distinctTowns.size > 1`).
- Three+ legitimate chargers sharing mall/hub coordinates in the same city/state stay **`clean`**.
- `SPATIAL_PROXIMITY_REVIEW` (`<= 75 m`) remains strictly a human-review quarantine signal preserving original records untouched, and `approvedDistinctKeys` cleanly supports `RESOLVED_NEW_STATION` approvals.

---

## 7. Protected Station Behavior

Enforced in **both** `evaluateReconciliationProtection` ([reconciliation.ts](<../backend/src/domain/charging/reconciliation.ts>)) and repository query + conditional `updateMany` predicates ([provider-sync.repository.ts](<../backend/src/repositories/provider-sync.repository.ts>)):
- `ADMIN_OWNED`: `adminUserId !== null`
- `MANUAL_IDENTITY`: `provider === null || providerStationId === null || sourceType === 'MANUAL_VERIFIED'`
- `TRUSTED_VERIFICATION`: `lastVerifiedAt !== null`
- `HIGHER_TRUST_SOURCE`: `SOURCE_TRUST_RANK[existing] > SOURCE_TRUST_RANK[reconcilingSourceType]` (using shared `isStationProtectedFromSource` / `getReconcilableSourceTypes`)
- `MANUALLY_OFFLINE`: `status === 'OFFLINE' && reconciliationState !== 'SOFT_DEACTIVATED'` (never transitions to `MISSING_GRACE` on absence and never flips back to `ACTIVE` if seen upstream).

---

## 8. Quarantine Idempotency Design

- Added deterministic SHA-256 `dedupKey` (`computeQuarantineDedupKey`) over `[provider, reason, station:id || anon:payloadFingerprint, conflictingStationId || __none__]`.
- PostgreSQL enforces at most one unresolved `PENDING_REVIEW` record per issue via partial unique index `station_quarantine_records_open_dedup_key_idx ON ("dedup_key") WHERE "resolution_state" = 'PENDING_REVIEW'`.
- `ProviderSyncRepository.recordQuarantineBatch`:
  - Consolidates intra-batch duplicates and merges repeated detections against existing `PENDING_REVIEW` rows (`occurrenceCount` incremented, `lastScanId` / `lastSeenAt` updated, initial `scanId` / `detectedAt` kept immutable, latest detection preserved inside `rawSnapshot.latestObservation`).
  - Never queries, reopens, or modifies `RESOLVED_*`, `REJECTED_DISCARDED`, or `SUPERSEDED` records, while distinct reasons/conflicts/providers maintain distinct `dedupKey`s.

---

## 9. Country-Code Validation Behavior

- `normalizeIsoCountryCode` parses `AddressInfo.Country.ISOCode` into `'VALID'` (trimmed uppercase ISO alpha-2), `'MISSING'` (`null`, `undefined`, whitespace -> stored honestly as `countryCode: null`, never assumed India), or `'MALFORMED'` (e.g. `'IND'`, `'India'`, `91` -> quarantined as `COUNTRY_CODE_MISMATCH`).
- Explicit conflicting codes (`NP`, `PK`, `BD`, `LK`) quarantine immediately as `COUNTRY_CODE_MISMATCH` even inside the `[6..38, 68..98]` coarse India box.
- `INDIA_COUNTRY_BOUNDS` stays strictly a coarse rectangular pre-filter (`no polygon invented`); non-`'IN'` expected country codes fail closed (`OUT_OF_COUNTRY_BOUNDS` with no configured bounds) rather than skipping geographic checks.

---

## 10. Prisma / SQL / Rollback Parity Review

- Verified 1:1 parity across `schema.prisma`, `0004/migration.sql`, and `0004.down.sql` for all `5` enums, `charging_stations` identity/reconciliation constraints (`provider = lower(btrim(provider))`, `provider_station_id = btrim(provider_station_id)`), `provider_sync_scans_completed_state`, `station_quarantine_records_open_dedup_key_idx`, FKs (`scan_id`, `last_scan_id`, `conflicting_station_id` all `ON DELETE SET NULL ON UPDATE CASCADE`), `schemaname = current_schema()` preflight, and atomic rollback cleanly dropping every object added in `0004`.

---

## 11. Verification Commands and Exact Results (`[Directly measured]`)

All checks ran offline inside Standard Sandbox Mode (`BypassSandbox: false`) after the final code edit:

1. **Prisma Schema Validate & TypeScript Typecheck & ESLint:**
   - `pnpm --filter @safarai/backend exec prisma validate --schema e:\SafarAI\backend\prisma\schema.prisma` -> **`EXIT 0`**
   - `pnpm --filter @safarai/backend exec prisma generate` *(ran prior to test-only fix; validated after final edit)* -> **`EXIT 0`** (`v5.22.0`)
   - `pnpm --filter @safarai/backend typecheck` (`tsc --noEmit`) -> **`EXIT 0`** (`0` errors)
   - `pnpm --filter @safarai/backend exec eslint` across all `15` changed/new backend TS files -> **`EXIT 0`** (`0` errors/warnings)
2. **Targeted Suites (`13` files / `151` tests):**
   - `migration-0004-provider-sync-quarantine.test.ts` (`5`), `migration-0003-live-trip.test.ts` (`10`), `licensing.test.ts` (`13`), `ocm.adapter.test.ts` (`26`), `station-identity-quarantine.test.ts` (`14`), `reconciliation.test.ts` (`20`), `provider-sync.repository.test.ts` (`5`), `connector-compatibility.test.ts` (`7`), `station.mapper.test.ts` (`6`), `station.repository.test.ts` (`3`), `station.search.test.ts` (`31`), `station.available-filter.test.ts` (`4`), `station.slot-hold.test.ts` (`7`)
   - Result: **`Test Files 13 passed (13) | Tests 151 passed (151)`** (`0` failed, `0` skipped, `4.54s`).
3. **Full Backend Suite Runs:**
   - **Initial unconstrained-worker run (`pnpm --filter @safarai/backend test`):** Hit CPU worker contention on Windows (`collect 2001.43s` across 69 concurrent Vite processes), causing 2 timeout flakes (`auth.security.test.ts` `hook timed out in 10000ms` and `resilient-routing-provider.test.ts` `test timed out in 5000ms`): `2 failed | 66 passed | 1 skipped (69)`, `1573 passed | 13 skipped (1588)`.
   - **Targeted re-verification of those 2 files alone:** **`Test Files 2 passed (2) | Tests 66 passed (66)`** (`6.16s`).
   - **Final bounded-worker full suite (`pnpm --filter @safarai/backend exec vitest run --minWorkers=1 --maxWorkers=2`):** **`Test Files 68 passed | 1 skipped (69) | Tests 1575 passed | 13 skipped (1588)`** (`0` failed, `52.12s`).
4. **Tests Skipped (`13`) and Exact Reasons:**
   - [station.repository.integration.test.ts](<../backend/src/repositories/station.repository.integration.test.ts>) (`9 tests | 9 skipped`): `[BLOCKED] SAFARAI_INTEGRATION_DB=1` not set (PostgreSQL/PostGIS prohibited in this slice).
   - [api-integration.test.ts](<../backend/src/api-integration.test.ts>) (`4 of 26 tests skipped`, `22 passed`): `[BLOCKED] SAFARAI_INTEGRATION_DB=1` absent / DB unreachable (`station API` and `bad-credentials` DB tests skipped).

---

## 12. Remaining Limitations and Risks

1. **No Live PostgreSQL / `prisma migrate diff` Execution Yet:** Passing unit and static regex tests do NOT prove live PostgreSQL execution of `0004_provider_sync_quarantine/migration.sql`, partial unique index conflict handling, or rollback SQL; disposable PostGIS verification is mandatory next.
2. **Coarse India Bounding Box Remains Rectangular:** Foreign land and open ocean inside `[6..38, 68..98]` still require explicit `Country.ISOCode` mismatch or a future vetted India land/border polygon (not invented here).
3. **Cross-Scan Collision Correlation:** `ScanCollisionEvaluator` detects collisions spanning multiple pages of the same scan, while cross-scan clones (Scan 1 imported earlier vs Scan 2 delta) rely on `<= 75 m` proximity quarantine (`SPATIAL_PROXIMITY_REVIEW`) and will still require DB-assisted PostGIS `ST_DWithin <= 5 m` + locality correlation in future ingestion.
4. **Pending Quarantine Resolution Workflow:** Admin endpoints/UI to transition `PENDING_REVIEW` rows into `RESOLVED_NEW_STATION` / `RESOLVED_MERGED` / `REJECTED_DISCARDED` remain outside this foundational slice.

---

## 13. Non-Execution & Safety Attestations

- **Migration `0004_provider_sync_quarantine` was NOT executed.**
- **Zero Git staging (`git add`), commits, pushes, resets, cleanups, stashes, database connections, or heavy service startups (Docker/WSL/PostgreSQL/Redis) occurred.**

---

## Final Decision

**`GO FOR DISPOSABLE DATABASE VALIDATION`**

*(Applies strictly to disposable PostGIS schema/rollback/integration verification; do NOT run against production or any shared database.)*
