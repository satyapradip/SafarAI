# SafarAI — Slice 2.5.28C: Integration Target Safety, Quarantine Concurrency & Scan Completion Hardening

> Historical engineering record. Findings, paths and test results reflect the snapshot below. See the [final release report](FINAL-SAFARAI-MAIN-READY-REPORT.md) for the later release candidate.

**Date / Time:** 2026-11-27 21:37–21:48 IST\
**Repository:** `E:\SafarAI`\
**Prior Audit:** `SLICE-2.5.28B-OFFLINE-MIGRATION-INTEGRITY-AND-DEFERRED-VALIDATION.md`\
**Safety Compliance:** Strictly offline execution — zero Docker/WSL/PostgreSQL/Redis starts, zero DB connections, zero Prisma migrations or SQL executed against a database, zero DB-gated integration test execution, zero `.env` reads/prints/edits, and zero Git staging/commits/branch mutations.

---

## 1. Git Baseline (Before & After)

| Item | Before Slice 2.5.28C (`VERIFIED OFFLINE`) | After Slice 2.5.28C (`VERIFIED OFFLINE`) | Notes |
| --- | --- | --- | --- |
| **Branch** | `feat/ui-foundation` | `feat/ui-foundation` | Unchanged |
| **HEAD** | `d041d1251297187616aca1a5b07af46513eab0b1` | `d041d1251297187616aca1a5b07af46513eab0b1` | Unchanged |
| **Staged Index** | Clean (`0` staged) | Clean (`0` staged) | Verified via `git diff --cached --name-status` |
| **Worktree (`git status --short -uall`)** | `243` (`67 M`, `19 D`, `157 ??`) | `248` (`71 M`, `19 D`, `158 ??`) | `+4 M` (`target-guard.ts`, `target-guard.test.ts`, `api-integration.test.ts`, `station.repository.integration.test.ts`) + `+1 ??` (`SLICE-2.5.28C` report; `provider-sync.repository.*` were already `??`) |

---

## 2. Exact Files Modified & Created

### Modified Tracked Files (`4`)
1. [`backend/src/db/target-guard.ts`](<../backend/src/db/target-guard.ts>)
2. [`backend/src/db/target-guard.test.ts`](<../backend/src/db/target-guard.test.ts>)
3. [`backend/src/api-integration.test.ts`](<../backend/src/api-integration.test.ts>)
4. [`backend/src/repositories/station.repository.integration.test.ts`](<../backend/src/repositories/station.repository.integration.test.ts>)

### Modified Untracked Slice 2.5.27/2.5.27B Files (`2`)
5. [`backend/src/repositories/provider-sync.repository.ts`](<../backend/src/repositories/provider-sync.repository.ts>)
6. [`backend/src/repositories/provider-sync.repository.test.ts`](<../backend/src/repositories/provider-sync.repository.test.ts>)

### Created File (`1`)
7. [`AUDIT/SLICE-2.5.28C-INTEGRATION-AND-QUARANTINE-HARDENING.md`](<SLICE-2.5.28C-INTEGRATION-AND-QUARANTINE-HARDENING.md>)

*(All pre-existing modified, deleted, and untracked files across `frontend/`, `backend/`, `DOCS/`, and `AUDIT/` were preserved untouched.)*

---

## 3. Audit Findings & Implemented Corrections

### Finding 1 (`HIGH`) — Integration-Test Initialization & Database Target Protection
- **What Was Broken:**
  - [`api-integration.test.ts`](<../backend/src/api-integration.test.ts>) statically imported `./app.js` and `./db/prisma.js`, which executed [`config/index.ts`](<../backend/src/config/index.ts>) (`dotenv.config()`) and instantiated `PrismaClient` **before** top-level `assertIntegrationTarget(process.env)` ran. Notice [`station.repository.integration.test.ts`](<../backend/src/repositories/station.repository.integration.test.ts>) had the exact same hidden import chain via `./station.repository.js` -> `../db/prisma.js` -> `../config/index.js`.
  - [`target-guard.ts`](<../backend/src/db/target-guard.ts>) (`assertIntegrationTarget`) validated only `DATABASE_URL` and ignored `DIRECT_URL` (`schema.prisma:4`), accepted any local URL scheme/database name blindly, and reused `SAFARAI_PHASE1_ENDPOINT` (the shared Phase 1 development Neon DB identifier).
- **Implemented Correction (`[VERIFIED OFFLINE]` + `[UNIT TESTED]`):**
  - Updated `assertIntegrationTarget` in [`target-guard.ts`](<../backend/src/db/target-guard.ts>) via shared `parseAndClassifyIntegrationUrl`:
    - Fails closed unless `SAFARAI_INTEGRATION_DB.trim() === '1'`.
    - Validates **both** `DATABASE_URL` and `DIRECT_URL` (missing, empty, whitespace-only, malformed, non-`postgres:`/`postgresql:`, missing host/DB name rejected without logging secrets/URLs).
    - Requires both URLs to classify identically (`local` with `local`, or `neon` with `neon`).
    - For local targets: rejects production-like DB names (`/(?:^|[_-])prod(?:uction)?(?:$|[_-])/i`), requires matching host/port/DB name across `DATABASE_URL` and `DIRECT_URL`, and rejects stray `SAFARAI_INTEGRATION_ENDPOINT`.
    - For remote targets: accepts ONLY Neon hosts explicitly authorized via a dedicated `SAFARAI_INTEGRATION_ENDPOINT` (`!direct.pooled`, matching `dbName`), **explicitly rejects** any match with `SAFARAI_PHASE1_ENDPOINT` (cannot use `SAFARAI_PHASE1_ENDPOINT` instead of or alongside `SAFARAI_INTEGRATION_ENDPOINT`), and rejects arbitrary/production hostnames.
  - Added `loadAfterIntegrationGuard(env, loader)` in [`target-guard.ts`](<../backend/src/db/target-guard.ts>).
  - Updated [`api-integration.test.ts`](<../backend/src/api-integration.test.ts>) to use `loadAfterIntegrationGuard` with dynamic `await import(...)` for `./app.js`, `./db/prisma.js`, `./services/routing.service.js`, `./domain/routing/elevation-client.js`, and `./providers/routing/__fixtures__/routing.js` (plus `afterAll(() => prisma.$disconnect())` when opted in).
  - Updated [`station.repository.integration.test.ts`](<../backend/src/repositories/station.repository.integration.test.ts>) to convert static value imports to `import type` and run `assertIntegrationTarget(process.env)` BEFORE dynamically importing `@prisma/client` and `./station.repository.js` inside `beforeAll`.

### Finding 2 (`MEDIUM`) — Atomic Quarantine Deduplication Under Concurrent Syncs
- **What Was Broken:**
  - `ProviderSyncRepository.recordQuarantineBatch` performed a non-atomic `findMany` -> sequential `update` -> `createMany`, risking `P2002` crashes against partial unique index `station_quarantine_records_open_dedup_key_idx` under concurrent workers, and updated rows via `where: { id: open.id }` without conditioning on `resolutionState: 'PENDING_REVIEW'`.
- **Implemented Correction (`[STATICALLY REVIEWED]` + `[UNIT TESTED]` + `[SIMULATED]`):**
  - Consolidates intra-batch duplicates chronologically in `recordQuarantineBatch` (preserving earliest `minDetectedAt` as `detected_at`, tracking `maxDetectedAt` and `latestItem`, consolidating `batchCount` and `mergeQuarantineSnapshot` cleanly) and sorts entries deterministically by `dedupKey` ascending for deadlock-free lock order across concurrent workers.
  - Replaced check-then-insert inside an explicit `this.db.$transaction(async (tx) => ...)` with parameterized `buildQuarantineUpsertSql(...)` using `Prisma.sql`:
    - Generates client UUID `randomUUID()::uuid` (`0004` defines `"id" UUID NOT NULL` without SQL `DEFAULT`).
    - Targets the exact partial unique index from [`0004/migration.sql`](<../backend/prisma/migrations/0004_provider_sync_quarantine/migration.sql>): `ON CONFLICT ("dedup_key") WHERE "resolution_state" = 'PENDING_REVIEW'`.
    - On conflict (`PENDING_REVIEW` row exists): atomically updates `last_scan_id`, `last_seen_at = GREATEST(...)`, increments `occurrence_count`, updates nullable raw attributes via `COALESCE`, preserves initial `scan_id`, `detected_at`, `conflicting_station_id`, and merges `mergePatchJson::jsonb` onto existing `raw_snapshot` JSONB object without discarding initial baseline keys.
    - Never matches or reopens `RESOLVED_MERGED`, `RESOLVED_NEW_STATION`, `REJECTED_DISCARDED`, or `SUPERSEDED` rows.
    - Distinguishes inserts from merges via `RETURNING ("xmax" = 0) AS "inserted"`, fails closed on malformed query returns, and lets all DB errors propagate untouched.

### Finding 3 (`MEDIUM`) — Empty-String `failureCategory` Normalization in `finishScan`
- **What Was Broken:**
  - `ProviderSyncRepository.finishScan` evaluated `Boolean('') === false`, allowing `failureCategory: ''` or `'   '` to leave `isComplete = true` alongside a non-null empty string in `failure_category`, violating [`0004/migration.sql`](<../backend/prisma/migrations/0004_provider_sync_quarantine/migration.sql>) (`AND "failure_category" IS NULL`).
- **Implemented Correction (`[UNIT TESTED]`):**
  - Added single shared helper [`normalizeScanFailureText`](<../backend/src/repositories/provider-sync.repository.ts>) mapping `undefined`, `null`, `''`, and whitespace-only strings to `null`, trimming meaningful text, and bounding length cleanly.
  - Applied `normalizeScanFailureText` consistently across **both** `finishScan` (for `failureCategory` `<= 64` and `failureDetail` `<= 500`, preserving `'PROCESSING_ERROR'` fallback whenever `hasProcessingError === true`) and `toScanCompletenessEvidence`, guaranteeing persisted DB columns, `isComplete`, `outcome`, and domain reconciliation eligibility agree 100%.

---

## 4. Concurrency Strategy & Limitations

- **Chosen Strategy:** Single-statement PostgreSQL `INSERT ... ON CONFLICT ("dedup_key") WHERE "resolution_state" = 'PENDING_REVIEW' DO UPDATE ... RETURNING ("xmax" = 0) AS "inserted"` executed per consolidated `dedupKey` in ascending lexicographical `dedupKey` order inside `this.db.$transaction`.
- **Why Not Prisma `upsert`:** Prisma 5's `.upsert()` accepts only full `UNIQUE` constraints/indexes and cannot target a PostgreSQL partial unique index predicate (`WHERE "resolution_state" = 'PENDING_REVIEW'`).
- **Known Database-Specific Uncertainties (`[DEFERRED TO OTHER PC]` / `[NOT VERIFIED]`):**
  1. Simulated concurrency tests prove single-row semantics and JS Promise interleaving in memory only (`[SIMULATED]`), **not** real PostgreSQL MVCC locking, row contention, or multi-connection transactions.
  2. `RETURNING ("xmax" = 0) AS "inserted"` relies on PostgreSQL heap tuple transaction visibility behavior and remains unverified against live PostgreSQL 16 + Prisma 5.22.0 `$queryRaw`.
  3. Prisma 5.22.0 parameter casts inside `Prisma.sql` (`${id}::uuid`, `${sourceType}::"ProviderSourceType"`, `${reason}::"QuarantineReason"`, `${detectedAtIso}::timestamptz`, `${initialSnapshotJson}::jsonb`) and JSONB `||` shallow merge behavior are verified by static SQL review (`[STATICALLY REVIEWED]`) and require disposable PostgreSQL 16 verification on the other PC.

---

## 5. Tests Added & Updated

### [`backend/src/db/target-guard.test.ts`](<../backend/src/db/target-guard.test.ts>) (`40` passing unit tests — `[UNIT TESTED]`)
- Added coverage for:
  - Missing, empty, whitespace-only, `'0'`, `'true'` `SAFARAI_INTEGRATION_DB` opt-in rejection.
  - Disposable local `DATABASE_URL` + `DIRECT_URL` acceptance (with/without `SAFARAI_PHASE1_ENDPOINT` in env).
  - Disposable isolated Neon branch acceptance strictly via `SAFARAI_INTEGRATION_ENDPOINT`.
  - Rejection of known Phase 1 development Neon endpoint (`SAFARAI_PHASE1_ENDPOINT` used alone, copied into `SAFARAI_INTEGRATION_ENDPOINT`, or targeted by either URL).
  - Symmetric cross-checks: `DATABASE_URL` safe + `DIRECT_URL` unsafe, and `DATABASE_URL` unsafe + `DIRECT_URL` safe (including pooled `DIRECT_URL`, mismatched DB names, prod DB names, missing/whitespace values).
  - Production-like hostnames (`prod-db.safarai.internal`, IP `10.0.0.5`), malformed URLs, non-`postgres:` schemes, empty DB path, and error credential redaction.
  - Guard-before-module-initialization tests proving via `loadAfterIntegrationGuard` and `vi.doMock` that `../config/index.js`, `./prisma.js`, and `../app.js` are never loaded when the guard throws, plus static check ensuring `api-integration.test.ts` and `station.repository.integration.test.ts` hold zero pre-guard non-type imports of app/config/Prisma modules.

### [`backend/src/repositories/provider-sync.repository.test.ts`](<../backend/src/repositories/provider-sync.repository.test.ts>) (`14` passing unit/simulated tests — `[UNIT TESTED]` / `[SIMULATED]`)
- **Phase D (`failureCategory`):** Tested `normalizeScanFailureText` and `finishScan` + `toScanCompletenessEvidence` + `isScanEligibleForMissingReconciliation` across `undefined`, `null`, `''`, `'   '`, whitespace-padded `'  RATE_LIMITED  '`, blank category + `hasProcessingError: true`, failed scans, and partial scans.
- **Phase C (`recordQuarantineBatch`):**
  - Parameterized SQL verification (`Prisma.sql` `ON CONFLICT ("dedup_key") WHERE "resolution_state" = 'PENDING_REVIEW'`, `RETURNING ("xmax" = 0) AS "inserted"`, zero SQL string interpolation).
  - `[SIMULATED]` single-event creation, repeated-event merge keeping initial `scanId`/`detectedAt`/baseline `rawSnapshot`, non-reopening / immutability of resolved records (`RESOLVED_NEW_STATION`), conflict separation (`conflictingStationId`), concurrent `Promise.all` worker consolidation + deterministic ascending `dedupKey` sort order, and strict error propagation (DB error + unexpected return shape).

---

## 6. Commands Executed & Results

| Command | Scope | Result | Classification |
| --- | --- | --- | --- |
| `git branch --show-current`, `git rev-parse HEAD`, `git diff --cached --name-status`, `git status --short -uall` | Pre/post safety baseline | `feat/ui-foundation`, `d041d1251297187616aca1a5b07af46513eab0b1`, `0` staged, `243` -> `248` (`71 M`, `19 D`, `158 ??`) entries | **VERIFIED OFFLINE** |
| `pnpm --filter @safarai/backend typecheck` (`tsc --noEmit`) | All backend `.ts` files after final edit | **`EXIT 0`** (`0` errors) | **VERIFIED OFFLINE** |
| `pnpm --filter @safarai/backend lint` (`eslint src --ext .ts`) | All backend `.ts` files after final edit | **`EXIT 0`** (`0` errors, `0` warnings) | **VERIFIED OFFLINE** |
| `pnpm --filter @safarai/backend exec vitest run --minWorkers=1 --maxWorkers=2` on 9 non-DB files (`target-guard.test.ts`, `migration-0003-live-trip.test.ts`, `migration-0004-provider-sync-quarantine.test.ts`, `provider-sync.repository.test.ts`, `station.repository.test.ts`, `station-identity-quarantine.test.ts`, `reconciliation.test.ts`, `licensing.test.ts`, `ocm.adapter.test.ts`) | Bounded offline suites after final edit | **`EXIT 0`**: **9 passed (9)** files, **145 passed (145)** tests (`0` failed, `0` skipped) | **UNIT TESTED** |
| `git diff -- backend/src/db/target-guard.ts backend/src/db/target-guard.test.ts backend/src/api-integration.test.ts backend/src/repositories/station.repository.integration.test.ts` + inspect `provider-sync.repository.*` | Complete diff quality review | Clean, minimal, no unintended changes | **STATICALLY REVIEWED** |

---

## 7. Tests Intentionally Not Run (`[DEFERRED TO OTHER PC]`)
- `backend/src/repositories/station.repository.integration.test.ts` (`9` DB integration tests — requires `SAFARAI_INTEGRATION_DB=1` and live PostgreSQL 16 + PostGIS 3.4).
- DB-gated cases inside `backend/src/api-integration.test.ts` (`4` cases — requires live PostgreSQL 16 + PostGIS 3.4; `api-integration.test.ts` did pass `22` offline Express cases with `4` DB cases skipped in a pre-final-cleanup Vitest run, and passes `tsc` + `eslint` after the final edit).
- Full backend test sweep / frontend tests (untouched outside `backend/`; host ~1.5 GB RAM constraint).

---

## 8. Database-Dependent Behavior Still Unverified (`[NOT VERIFIED]` / `[DEFERRED TO OTHER PC]`)
1. Migration `0003_live_trip` & `0004_provider_sync_quarantine` forward/rollback SQL execution against live PostgreSQL 16 + PostGIS 3.4 (covered in `SLICE-2.5.28B`).
2. Runtime execution of `ProviderSyncRepository.recordQuarantineBatch` raw SQL (`ON CONFLICT ("dedup_key") WHERE "resolution_state" = 'PENDING_REVIEW'`, enum/JSONB casts, `(xmax = 0) AS "inserted"`, real multi-connection row locking).
3. Runtime execution of `ProviderSyncRepository.finishScan` normalized `null` vs `provider_sync_scans_completed_state` CHECK against PostgreSQL 16.
4. Runtime `SAFARAI_INTEGRATION_DB=1` execution of `api-integration.test.ts` and `station.repository.integration.test.ts` dynamic loader paths against a real disposable DB.

---

## 9. Remaining Risks
- **Prisma `5.22.0` `$queryRaw` SQL cast compatibility:** Low syntactic risk but strictly **unproven** until executed against PostgreSQL 16 on the other PC.
- **No live DB regression suite yet for `0003` or `0004`:** Will need dedicated `SAFARAI_INTEGRATION_DB=1` integration specs once disposable PostGIS is running.
- **`README.md` / legacy runbook snippets (`README.md:231`)** show `SAFARAI_INTEGRATION_DB=1 DATABASE_URL=...` without `DIRECT_URL`: after this hardening, integration test runs **require** both `DATABASE_URL` and `DIRECT_URL` (matching our `SLICE-2.5.28B` runbook Section 5B/5D). *(Left docs untouched to preserve unrelated scope.)*

---

## 10. Recommended Next Slice
1. **Option A (when other PC with `>= 4 GB` free RAM + PostgreSQL 16 / PostGIS 3.4 is available):** Run the `SLICE-2.5.28B` disposable PostGIS validation runbook (`0001`–`0004` + rollback rehearsal + `SAFARAI_INTEGRATION_DB=1` integration tests + add real PostgreSQL test for `recordQuarantineBatch` & `finishScan`).
2. **Option B (continue database-independent engineering on this machine):** Implement pure unit-tested provider-sync orchestration & bounded OCM batch dry-run pipeline strictly behind `ChargingStationProviderAdapter` and `ProviderSyncRepository` (without running DB sync or claiming PostGIS readiness).

---

## Final Decision

**`GO FOR NEXT DATABASE-INDEPENDENT ENGINEERING SLICE`**

*(PostgreSQL 16 / PostGIS 3.4 runtime behavior and raw-SQL partial-index concurrency remain `NOT VERIFIED` and deferred to the other-PC disposable validation run; no PostgreSQL or production readiness is claimed here.)*
