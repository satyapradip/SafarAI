# SafarAI — Slice 2.5.28D: Adversarial Review of Integration Safety and Quarantine Upsert

**Date / Time:** 2026-11-27 21:52–22:01 IST  
**Repository:** `E:\SafarAI`  
**Primary Report Reviewed:** [`SLICE-2.5.28C-INTEGRATION-AND-QUARANTINE-HARDENING.md`](file:///e:/SafarAI/AUDIT/SLICE-2.5.28C-INTEGRATION-AND-QUARANTINE-HARDENING.md)  
**Prior Audit Referenced:** [`SLICE-2.5.28B-OFFLINE-MIGRATION-INTEGRITY-AND-DEFERRED-VALIDATION.md`](file:///e:/SafarAI/AUDIT/SLICE-2.5.28B-OFFLINE-MIGRATION-INTEGRITY-AND-DEFERRED-VALIDATION.md)  
**Safety Compliance:** Strictly offline execution — zero Docker/WSL/PostgreSQL/Redis starts, zero DB connections, zero SQL or Prisma migrations executed against a database, zero DB-gated integration test execution, zero `.env` reads/prints/modifications, and zero Git staging/commits/branch mutations.

---

## 1. Git Baseline (Before & After)

| Item | Measured Before Slice 2.5.28D (`VERIFIED OFFLINE`) | Measured After Slice 2.5.28D (`VERIFIED OFFLINE`) | Notes |
| --- | --- | --- | --- |
| **Branch** | `feat/ui-foundation` | `feat/ui-foundation` | Unchanged |
| **HEAD** | `d041d1251297187616aca1a5b07af46513eab0b1` | `d041d1251297187616aca1a5b07af46513eab0b1` | Unchanged |
| **Staged Index** | Clean (`0` staged) | Clean (`0` staged) | Verified via `git diff --cached --name-status` |
| **Worktree (`git status --short -uall`)** | `248` (`71 M`, `19 D`, `158 ??`) | `249` (`71 M`, `19 D`, `159 ??`) | `+1 ??` only: this report (`+0` untracked/modified drift outside scope; all edited files already held `M` or `??`) |

---

## 2. Files Inspected (`STATICALLY REVIEWED`)

- Audit baselines: [`SLICE-2.5.28C`](file:///e:/SafarAI/AUDIT/SLICE-2.5.28C-INTEGRATION-AND-QUARANTINE-HARDENING.md), [`SLICE-2.5.28B`](file:///e:/SafarAI/AUDIT/SLICE-2.5.28B-OFFLINE-MIGRATION-INTEGRITY-AND-DEFERRED-VALIDATION.md)
- Integration guard, Vitest & runtime initialization:
  - [`backend/src/db/target-guard.ts`](file:///e:/SafarAI/backend/src/db/target-guard.ts)
  - [`backend/src/db/target-guard.test.ts`](file:///e:/SafarAI/backend/src/db/target-guard.test.ts)
  - [`backend/src/api-integration.test.ts`](file:///e:/SafarAI/backend/src/api-integration.test.ts)
  - [`backend/src/repositories/station.repository.integration.test.ts`](file:///e:/SafarAI/backend/src/repositories/station.repository.integration.test.ts)
  - [`backend/src/db/phase1-db.ts`](file:///e:/SafarAI/backend/src/db/phase1-db.ts), [`backend/src/db/prisma.ts`](file:///e:/SafarAI/backend/src/db/prisma.ts), [`backend/src/db/db-logging.ts`](file:///e:/SafarAI/backend/src/db/db-logging.ts), [`backend/src/db/redis.ts`](file:///e:/SafarAI/backend/src/db/redis.ts)
  - [`backend/vitest.config.ts`](file:///e:/SafarAI/backend/vitest.config.ts), [`backend/src/config/index.ts`](file:///e:/SafarAI/backend/src/config/index.ts), [`backend/src/config/index.test.ts`](file:///e:/SafarAI/backend/src/config/index.test.ts)
  - [`backend/src/app.ts`](file:///e:/SafarAI/backend/src/app.ts), [`backend/src/routes/index.ts`](file:///e:/SafarAI/backend/src/routes/index.ts), [`backend/src/routes/health.routes.ts`](file:///e:/SafarAI/backend/src/routes/health.routes.ts), [`backend/src/controllers/health.controller.ts`](file:///e:/SafarAI/backend/src/controllers/health.controller.ts)
- Quarantine upsert, scan completeness, schema & migrations:
  - [`backend/src/repositories/provider-sync.repository.ts`](file:///e:/SafarAI/backend/src/repositories/provider-sync.repository.ts)
  - [`backend/src/repositories/provider-sync.repository.test.ts`](file:///e:/SafarAI/backend/src/repositories/provider-sync.repository.test.ts)
  - [`backend/src/repositories/station.repository.ts`](file:///e:/SafarAI/backend/src/repositories/station.repository.ts), [`backend/src/repositories/station.repository.test.ts`](file:///e:/SafarAI/backend/src/repositories/station.repository.test.ts), [`backend/src/repositories/index.ts`](file:///e:/SafarAI/backend/src/repositories/index.ts)
  - [`backend/prisma/schema.prisma`](file:///e:/SafarAI/backend/prisma/schema.prisma)
  - [`backend/prisma/migrations/0004_provider_sync_quarantine/migration.sql`](file:///e:/SafarAI/backend/prisma/migrations/0004_provider_sync_quarantine/migration.sql)
  - [`backend/src/db/migration-0003-live-trip.test.ts`](file:///e:/SafarAI/backend/src/db/migration-0003-live-trip.test.ts), [`backend/src/db/migration-0004-provider-sync-quarantine.test.ts`](file:///e:/SafarAI/backend/src/db/migration-0004-provider-sync-quarantine.test.ts)
  - [`backend/src/domain/charging/reconciliation.ts`](file:///e:/SafarAI/backend/src/domain/charging/reconciliation.ts), [`backend/src/domain/charging/reconciliation.test.ts`](file:///e:/SafarAI/backend/src/domain/charging/reconciliation.test.ts)
  - [`backend/src/domain/charging/quarantine.ts`](file:///e:/SafarAI/backend/src/domain/charging/quarantine.ts), [`backend/src/domain/charging/station-identity.ts`](file:///e:/SafarAI/backend/src/domain/charging/station-identity.ts), [`backend/src/domain/charging/station-identity-quarantine.test.ts`](file:///e:/SafarAI/backend/src/domain/charging/station-identity-quarantine.test.ts)
  - [`backend/src/providers/charging/charging-provider.ts`](file:///e:/SafarAI/backend/src/providers/charging/charging-provider.ts), [`backend/src/providers/charging/ocm.adapter.ts`](file:///e:/SafarAI/backend/src/providers/charging/ocm.adapter.ts), [`backend/src/providers/charging/ocm.adapter.test.ts`](file:///e:/SafarAI/backend/src/providers/charging/ocm.adapter.test.ts)

---

## 3. Files Modified & Created (Phase F Narrow Corrections)

### Modified Existing Files (`5`)
1. [`backend/src/db/target-guard.ts`](file:///e:/SafarAI/backend/src/db/target-guard.ts) *(already `M`)* — Added strict percent-encoding decoding (`decodeUrlComponentStrict`), rejected PostgreSQL `host` / `hostaddr` query-parameter overrides, rejected multi-segment pathnames, enforced `PROD_DB_NAME_RE` on both local and remote Neon DB names, and case-normalized `SAFARAI_PHASE1_ENDPOINT`.
2. [`backend/src/db/target-guard.test.ts`](file:///e:/SafarAI/backend/src/db/target-guard.test.ts) *(already `M`)* — Added `14` adversarial test cases (`40` -> `54` tests) covering IPv6 loopback parsing (`[::1]`, canonicalized `[0:0:0:0:0:0:0:1]`), non-loopback IPv6 rejection, local same-host/different-db and different-host/same-db pairs, `?host=` / `?hostaddr=` override rejection, `%ZZ` malformed encoding, `%5fprod` encoded prod DB bypass, case-variant `SAFARAI_PHASE1_ENDPOINT`, remote prod DB name, and pre-populated dotenv config rejection.
3. [`backend/src/repositories/provider-sync.repository.ts`](file:///e:/SafarAI/backend/src/repositories/provider-sync.repository.ts) *(already `??`)* — Clamped/validated integer page/record counts (`cleanNonNegativeInt` + `Number.isInteger` checks on `pagesFetched` / `pagesFailed` inside `finishScan`), switched `recordQuarantineBatch` key sort from `localeCompare` to locale-independent ASCII codepoint order, and normalized `conflictingStationId?.trim() || null` so whitespace cannot reach `${...}::uuid`.
4. [`backend/src/repositories/provider-sync.repository.test.ts`](file:///e:/SafarAI/backend/src/repositories/provider-sync.repository.test.ts) *(already `??`)* — Expanded terminal-state immutability test across all 4 resolved states (`RESOLVED_MERGED`, `RESOLVED_NEW_STATION`, `REJECTED_DISCARDED`, `SUPERSEDED`) and added `3` adversarial checks (`conflictingStationId: '   '` -> `null`, `INCREMENTAL_DELTA` ineligibility, fractional/invalid page counts & timestamp -> `isComplete = false`) (`14` -> `15` tests).
5. [`backend/src/domain/charging/reconciliation.test.ts`](file:///e:/SafarAI/backend/src/domain/charging/reconciliation.test.ts) *(already `??`)* — Added adversarial cases for fractional `pagesFetched`, whitespace `cursorIn`, and `scanCompletedAt: null` (`20` -> `22` tests).

### Created File (`1`)
6. [`AUDIT/SLICE-2.5.28D-ADVERSARIAL-INTEGRATION-AND-UPSERT-REVIEW.md`](file:///e:/SafarAI/AUDIT/SLICE-2.5.28D-ADVERSARIAL-INTEGRATION-AND-UPSERT-REVIEW.md) *(new `??`)*

---

## 4. Integration-Target Safety Findings (Phase B)

### 4.1 Initialization Ordering & Vitest Offline Defense-in-Depth (`[VERIFIED OFFLINE]` + `[STATICALLY REVIEWED]`)
- **Pre-Guard Import Chain:** Both [`api-integration.test.ts`](file:///e:/SafarAI/backend/src/api-integration.test.ts#L1-L28) (`loadAfterIntegrationGuard`) and [`station.repository.integration.test.ts`](file:///e:/SafarAI/backend/src/repositories/station.repository.integration.test.ts#L1-L65) (`beforeAll` dynamic `import`) hold zero static value imports of `app.js`, `config/index.js`, `prisma.js`, `@prisma/client`, or `station.repository.js` (`target-guard.test.ts` static assertion verified). `backend/vitest.config.ts` declares zero `setupFiles`.
- **When `SAFARAI_INTEGRATION_DB=1`:** [`vitest.config.ts`](file:///e:/SafarAI/backend/vitest.config.ts#L6-L14) leaves `DATABASE_URL` / `DIRECT_URL` unpinned; [`loadAfterIntegrationGuard`](file:///e:/SafarAI/backend/src/db/target-guard.ts#L244-L258) / `assertIntegrationTarget(process.env)` executes **before** dynamic `import(...)` loads [`config/index.ts`](file:///e:/SafarAI/backend/src/config/index.ts#L4) (`dotenv.config()`) or instantiates `PrismaClient`. Guard rejection leaves zero initialized `PrismaClient`, `Express`, or `dotenv` side effects.
- **When Integration Mode Is Disabled (`SAFARAI_INTEGRATION_DB` unset / empty — `[VERIFIED OFFLINE]`):**
  - `api-integration.test.ts` **does** invoke `loader()` when `optedIn === false` so the `22` Express route tests have `createApp()`, which triggers `config/index.ts` (`dotenv.config()`). Note observed stdout during test execution confirmed `dotenv.config()` still reads non-overridden keys from `backend/.env` (emitting the `"OSRM_API_URL is configured..."` warning).
  - Database and Redis isolation when `optedIn === false` holds strictly because [`vitest.config.ts`](file:///e:/SafarAI/backend/vitest.config.ts#L11-L37) pins `DATABASE_URL` and `DIRECT_URL` to `'postgresql://db-disabled@127.0.0.1:1/safarai_tests_db_disabled'`, `SAFARAI_INTEGRATION_DB` to `''`, and `REDIS_URL` to `'redis://127.0.0.1:1'` **before workers start** (so `dotenv.config()` cannot overwrite them), **and** [`api-integration.test.ts`](file:///e:/SafarAI/backend/src/api-integration.test.ts#L58-L83) short-circuits `phase1SchemaReady = integrationDbOptIn && ...` and `usersTableReady = integrationDbOptIn && ...` before `$queryRaw` can run. [`healthController.check`](file:///e:/SafarAI/backend/src/controllers/health.controller.ts#L16-L31) attempts `prisma.$queryRaw\`SELECT 1\`` against dead loopback port `127.0.0.1:1`, immediately receives connection-refused, and degrades cleanly without ever touching `backend/.env`'s database. *(Caveat: running `api-integration.test.ts` outside `vitest.config.ts` via `--no-config` would not have the `:1` pin.)*

### 4.2 Confirmed Target-Guard Defects Found & Fixed in Phase F (`[UNIT TESTED]`)
Testing [`target-guard.ts`](file:///e:/SafarAI/backend/src/db/target-guard.ts) against Node 24's WHATWG `URL` parser revealed four bypass/edge gaps, all fixed in this slice:
1. **`?host=` / `?hostaddr=` Query-Parameter Host Override (`CONFIRMED DEFECT` — Fixed):** `new URL('postgresql://u:p@localhost:5432/db?host=prod.internal')` returned `hostname = 'localhost'`, allowing libpq-style query overrides to redirect connections away from `localhost`. Added explicit case-insensitive rejection of `host` and `hostaddr` query keys without echoing query values.
2. **Malformed Percent-Encoding & Encoded Prod DB Names (`CONFIRMED DEFECT` — Fixed):** Node 24's `new URL` accepted `postgresql://user%ZZ:pw@localhost:5432/db` and left `/%70rod` / `/safarai%5fprod` encoded so `PROD_DB_NAME_RE` missed it; multi-segment paths (`/db_a/extra`) also passed. Added strict `decodeURIComponent` checks on `username`, `password`, and `rawDbPath`, rejected `'/'` inside `rawDbPath`, and moved `PROD_DB_NAME_RE` to cover both `local` and `neon` targets.
3. **Case-Variant `SAFARAI_PHASE1_ENDPOINT` (`CONFIRMED DEFECT` — Fixed):** `phase1DevEndpoint` was trimmed without `.toLowerCase()`, whereas `db.endpointId` / `direct.endpointId` were lowercased. Normalized `.toLowerCase()` on all comparisons against `phase1DevEndpoint`.
4. **IPv6 Verification (`[VERIFIED OFFLINE]`):** Node 24 canonicalizes `postgresql://u:p@[0:0:0:0:0:0:0:1]:5433/db` to `hostname = '[::1]'` (in `LOCAL_HOSTS`) while rejecting `postgresql://localhost` paired with `[::1]` (`host` mismatch) and `[2001:db8::1]` (non-loopback); added unit coverage in `target-guard.test.ts`.

---

## 5. Exact Partial-Index SQL Analysis (Phase C)

Inspected [`buildQuarantineUpsertSql`](file:///e:/SafarAI/backend/src/repositories/provider-sync.repository.ts#L110-L176) and [`recordQuarantineBatch`](file:///e:/SafarAI/backend/src/repositories/provider-sync.repository.ts#L308-L415) against [`0004/migration.sql`](file:///e:/SafarAI/backend/prisma/migrations/0004_provider_sync_quarantine/migration.sql#L220-L296) and [`schema.prisma`](file:///e:/SafarAI/backend/prisma/schema.prisma#L547-L581):

- **Conflict Target Inference (`[STATICALLY REVIEWED]` / Runtime `[DEFERRED TO OTHER PC]`):**
  - Partial unique index in `0004`: `CREATE UNIQUE INDEX "station_quarantine_records_open_dedup_key_idx" ON "station_quarantine_records"("dedup_key") WHERE "resolution_state" = 'PENDING_REVIEW';`
  - SQL clause: `ON CONFLICT ("dedup_key") WHERE "resolution_state" = 'PENDING_REVIEW' DO UPDATE SET ...` — table name (`"station_quarantine_records"`), column (`"dedup_key"`), and partial index predicate (`WHERE "resolution_state" = 'PENDING_REVIEW'`) match character-for-character.
- **Types, Casts & Null Safety (`[STATICALLY REVIEWED]` / Prisma Casts `[DEFERRED TO OTHER PC]`):**
  - Explicit casts: `::uuid` (`id`, `scan_id`, `last_scan_id`, `conflicting_station_id`), `::"ProviderSourceType"`, `::"QuarantineReason"`, `'PENDING_REVIEW'::"QuarantineResolutionState"`, `::double precision`, `::integer`, `::timestamptz`, `NULL::timestamptz`, and `::jsonb`.
  - **Defect Fixed in Phase F (`conflictingStationId`):** `recordQuarantineBatch` previously passed `conflictingStationId ?? null`, whereas `computeQuarantineDedupKey` treated whitespace/empty strings as `'__none__'`; empty string `''` would raise SQLSTATE `22P02` on `${...}::uuid`. Changed to `entry.latestItem.conflictingStationId?.trim() || null` and added SQL parameter unit test.
  - **Parameterization (`[UNIT TESTED]`):** Uses Prisma tagged template `Prisma.sql` exclusively with zero string interpolation. `rawLatitude`/`rawLongitude` guard `Number.isFinite(...)` to `null`. JSONB merge checks `WHEN "raw_snapshot" IS NOT NULL AND jsonb_typeof("raw_snapshot") = 'object' THEN ... || ${params.mergePatchJson}::jsonb ELSE ...` so SQL `NULL`, JSON `null`, or non-object JSONB values never corrupt objects into arrays.
- **No Alternate Mutation Paths (`[VERIFIED OFFLINE]`):** Workspace search across `backend/src` confirms zero other writers exist on `stationQuarantineRecord` / `station_quarantine_records`. Resolved rows (`RESOLVED_MERGED`, `RESOLVED_NEW_STATION`, `REJECTED_DISCARDED`, `SUPERSEDED`) cannot match `'PENDING_REVIEW'::"QuarantineResolutionState"` or the partial index predicate and remain immutable.

---

## 6. `xmax = 0` Analysis & Recommendation (Phase C.D)

`buildQuarantineUpsertSql` returns `RETURNING ("xmax" = 0) AS "inserted"`:
- **What `xmax` Is:** PostgreSQL internal MVCC tuple-header system column (`xid`) storing the transaction ID of the deleting/updating transaction or row-lock/multi-xact holder (`0` = `InvalidTransactionId` when untouched).
- **Why Commonly Used:** `INSERT ... ON CONFLICT DO UPDATE RETURNING` provides no standard SQL branch indicator (unlike PostgreSQL 17 `MERGE ... RETURNING merge_action()`). Developers heuristically test `xmax = 0` to guess whether the row came from `INSERT` vs `DO UPDATE`.
- **Limitations as Application Indicator:**
  1. **Overloaded MVCC metadata, not a SQL contract:** Same-transaction row locks (`FOR KEY SHARE` from FK children, `FOR UPDATE`), `AFTER` triggers modifying the row, `MultiXactId` assignment, or internal savepoint/subtransaction interactions can change `xmax` to non-zero even on newly inserted rows.
  2. **Unverified Runtime Behavior:** Exact `("xmax" = 0)` boolean return values across both `INSERT` and `ON CONFLICT DO UPDATE` paths via Prisma 5.22.0 `$queryRaw` against PostgreSQL 16 remain **`[DEFERRED TO OTHER PC]`**.
- **Does This Codebase Require the Split?** **No.** Repository search confirms **zero production callers** read `createdCount` or `updatedCount` (`recordQuarantineBatch` currently has test callers only), and `provider_sync_scans` only stores aggregate `records_quarantined`.
- **Recommendation (Simplest Reliable Schema-Free Solution — left unreplaced per review scope):**
  1. **Simplest overall (recommended when split metrics are unused):** Drop the `createdCount`/`updatedCount` split from `QuarantineBatchResult` (return `{ count }` only via `$executeRaw`), eliminating any dependence on MVCC `xmax`.
  2. **If `createdCount` vs `updatedCount` IS required without schema changes:** Replace `("xmax" = 0) AS "inserted"` with a standard SQL predicate on existing column `"occurrence_count"`: **`RETURNING ("occurrence_count" = ${params.batchCount}::integer) AS "inserted"`**. Because `CHECK "station_quarantine_records_occurrence_count_positive"` (`0004:274`) guarantees any pre-existing row has `"occurrence_count" >= 1`, `DO UPDATE` strictly adds `EXCLUDED."occurrence_count"` so post-update `"occurrence_count" >= 1 + batchCount > batchCount`, whereas a fresh `INSERT` always sets `"occurrence_count" = batchCount`.

---

## 7. Concurrency Risks That Remain (`[STATICALLY REVIEWED]` / `[DEFERRED TO OTHER PC]`)

1. **Simulated vs Real PG Concurrency:** In-memory JS tests (`[SIMULATED]`) verify batch consolidation, deterministic key order, and Promise interleaving only; real PostgreSQL 16 MVCC lock acquisition, partial-index contention, and concurrent admin resolution races remain **`[DEFERRED TO OTHER PC]`**.
2. **Partial Ordering Guarantee Under `dedupKey` Sorting:** Sorting consolidated keys in ascending codepoint order (`a < b ? -1 : a > b ? 1 : 0`) establishes consistent pairwise lock ordering between two concurrent `recordQuarantineBatch` transactions locking `(k1, k2)`. However, **deadlocks are still possible** if another transaction locks rows in a different order (e.g., an admin bulk-resolving multiple quarantine rows in UI/UUID order, or a delete/key-update transaction acquiring locks across `charging_stations` / `provider_sync_scans` FK parent rows in opposing order while `recordQuarantineBatch` holds `FOR KEY SHARE`).
3. **Out-of-Order Timestamp Metadata Overwrite:** `DO UPDATE` protects `last_seen_at` via `GREATEST(...)`, but unconditionally sets `last_scan_id`, `reason_detail`, `raw_name`/`raw_latitude`/`raw_longitude`, `raw_payload_hash`, and `mergePatchJson`. If an older delayed worker commits after a newer scan for the same `dedupKey`, `last_seen_at` stays newer while `last_scan_id`/`reason_detail` reflect the older scan.
4. **Mid-Batch Rollback on Row Overflow:** Each call runs in `this.db.$transaction(...)`, so an upstream string exceeding `VARCHAR(50)`/`VARCHAR(100)`/`VARCHAR(200)` or an invalid FK `scan_id`/`conflicting_station_id` rolls back the entire batch atomically (no partial writes), failing the whole batch cleanly rather than dropping items.

---

## 8. Scan-Completion Analysis (Phase D — `[UNIT TESTED]` + `[STATICALLY REVIEWED]`)

- **Failure Text Parity (`normalizeScanFailureText`):** `undefined`, `null`, `''`, and whitespace-only strings (`'   \t\n  '`) normalize identically to `null` in **both** `finishScan` (with length caps `<= 64` for `failureCategory` and `<= 500` for `failureDetail`, preserving `'PROCESSING_ERROR'` when `hasProcessingError === true`) and `toScanCompletenessEvidence`, guaranteeing alignment with [`0004` `CHECK "provider_sync_scans_completed_state"`](file:///e:/SafarAI/backend/prisma/migrations/0004_provider_sync_quarantine/migration.sql#L198-L218) (`"failure_category" IS NULL AND "failure_detail" IS NULL`).
- **Invalid Page Counts Guarded (Fixed in Phase F):** `finishScan` now enforces `Number.isInteger` and `>= 0` on `pagesFetched` / `pagesFailed` (`cleanNonNegativeInt` + `hasInvalidPageCounts`), preventing fractional or `NaN` counts from bypassing `hasFailure` or emitting `NaN` via `Math.max(0, NaN)`.
- **Strict Eligibility Gating (`isScanEligibleForMissingReconciliation`):** Only `FULL_SNAPSHOT` + `outcome === 'COMPLETED'` + `isComplete === true` + `startedFromBeginning === true` + `cursorIn` in `(undefined | null | '' | '0')` + `reachedEnd === true` + `allPagesSucceeded === true` + integer `pagesFetched > 0` + `pagesFailed === 0` + `processingFailed === false` + finite `Date` `scanCompletedAt` returns `true`. Verified that `INCREMENTAL_DELTA` (even with `isComplete: true`), `BOUNDED_SAMPLE`, partial/failed outcomes, non-start cursors, whitespace `cursorIn`, fractional `pagesFetched`, and invalid `completedAt` are rejected.
- **Schema Limitation Noted (`finishScan` vs `createScan`):** `FinishScanInput` accepts `cursorIn` independently of the DB row created in `createScan` (it does not re-read `"cursor_in"` from `provider_sync_scans`). If a caller passed a non-zero cursor to `createScan` and omitted `cursorIn` while forcing `startedFromBeginning: true` in `finishScan`, `finishScan` would send `isComplete: true` and PostgreSQL CHECK `provider_sync_scans_completed_state` would rightly reject the update (`23514`).

---

## 9. Exact Tests & Command Results (Executed After Final Edit)

| Command | Scope | Result | Classification |
| --- | --- | --- | --- |
| `git branch --show-current`, `git rev-parse HEAD`, `git diff --cached --name-status`, `git status --short -uall` | Pre/post safety baseline & diffs | `feat/ui-foundation`, `d041d1251297187616aca1a5b07af46513eab0b1`, `0` staged, `248` -> `249` (`71 M`, `19 D`, `159 ??`) | **VERIFIED OFFLINE** |
| Node 24 URL parser probe (`node`) | Edge-case URL parsing (`%ZZ`, `%70rod`, `[::1]`, `[0:...:1]`, `?host=`) | Reproduced `?host=` & `%ZZ` WHATWG `URL` behaviors before fixing `target-guard.ts` | **VERIFIED OFFLINE** |
| `pnpm --filter @safarai/backend typecheck` (`tsc --noEmit`) | All backend `.ts` files after final edit | **`EXIT 0`** (`0` errors) | **VERIFIED OFFLINE** |
| `pnpm --filter @safarai/backend lint` (`eslint src --ext .ts`) | All backend `.ts` files after final edit | **`EXIT 0`** (`0` errors, `0` warnings) | **VERIFIED OFFLINE** |
| `pnpm --filter @safarai/backend exec vitest run --minWorkers=1 --maxWorkers=2` on 10 files (below) | Full Slice 2.5.28D offline regression sweep + DB-disabled `api-integration.test.ts` | **`EXIT 0`**: **10 passed (10)** files, **184 passed \| 4 skipped (188)** tests (`0` failed) | **UNIT TESTED** + **SIMULATED** + **VERIFIED OFFLINE** |

**Per-File Vitest Breakdown (After Final Edit):**
- [`src/db/target-guard.test.ts`](file:///e:/SafarAI/backend/src/db/target-guard.test.ts): **54 passed (54)** (`UNIT TESTED`)
- [`src/api-integration.test.ts`](file:///e:/SafarAI/backend/src/api-integration.test.ts): **26 total — 22 passed \| 4 skipped** (`VERIFIED OFFLINE`, DB-disabled loopback `:1` mode; skipped `3` Phase 1 station tests + `1` `users`-table login test with `[BLOCKED]` warnings)
- [`src/providers/charging/ocm.adapter.test.ts`](file:///e:/SafarAI/backend/src/providers/charging/ocm.adapter.test.ts): **26 passed (26)** (`UNIT TESTED`)
- [`src/domain/charging/reconciliation.test.ts`](file:///e:/SafarAI/backend/src/domain/charging/reconciliation.test.ts): **22 passed (22)** (`UNIT TESTED`)
- [`src/repositories/provider-sync.repository.test.ts`](file:///e:/SafarAI/backend/src/repositories/provider-sync.repository.test.ts): **15 passed (15)** (`UNIT TESTED` + `SIMULATED`)
- [`src/domain/charging/station-identity-quarantine.test.ts`](file:///e:/SafarAI/backend/src/domain/charging/station-identity-quarantine.test.ts): **14 passed (14)** (`UNIT TESTED`)
- [`src/providers/charging/licensing.test.ts`](file:///e:/SafarAI/backend/src/providers/charging/licensing.test.ts): **13 passed (13)** (`UNIT TESTED`)
- [`src/db/migration-0003-live-trip.test.ts`](file:///e:/SafarAI/backend/src/db/migration-0003-live-trip.test.ts): **10 passed (10)** (`STATICALLY REVIEWED` / `VERIFIED OFFLINE`)
- [`src/db/migration-0004-provider-sync-quarantine.test.ts`](file:///e:/SafarAI/backend/src/db/migration-0004-provider-sync-quarantine.test.ts): **5 passed (5)** (`STATICALLY REVIEWED` / `VERIFIED OFFLINE`)
- [`src/repositories/station.repository.test.ts`](file:///e:/SafarAI/backend/src/repositories/station.repository.test.ts): **3 passed (3)** (`UNIT TESTED`)

---

## 10. Tests Intentionally Not Run (`[DEFERRED TO OTHER PC]`)

- [`backend/src/repositories/station.repository.integration.test.ts`](file:///e:/SafarAI/backend/src/repositories/station.repository.integration.test.ts) (`9` PostGIS/constraint DB integration tests — requires `SAFARAI_INTEGRATION_DB=1` and live PostgreSQL 16 + PostGIS 3.4).
- The `4` DB-gated test cases inside [`backend/src/api-integration.test.ts`](file:///e:/SafarAI/backend/src/api-integration.test.ts) (`3` `/api/v1/stations` cases + `1` `/api/v1/auth/login` bad-credentials case — explicitly skipped).
- Unrelated full-monorepo / frontend suites.

---

## 11. Database-Dependent Behavior Still Unverified (`[NOT VERIFIED]` / `[DEFERRED TO OTHER PC]`)

1. Forward execution of `0001`–`0004` and `.down.sql` rollbacks (`0003`, `0004`) against PostgreSQL 16 + PostGIS 3.4 (incl. `prisma migrate diff --from-migrations ... --shadow-database-url`).
2. Live PostgreSQL 16 runtime execution of `buildQuarantineUpsertSql` via Prisma 5.22.0 `$queryRaw`: enum/UUID/`JSONB` casts, `ON CONFLICT ("dedup_key") WHERE "resolution_state" = 'PENDING_REVIEW'`, `RETURNING ("xmax" = 0) AS "inserted"` accuracy on both insert & update paths, and real multi-connection row locking / deadlock immunity.
3. Live PostgreSQL `provider_sync_scans_completed_state` CHECK enforcement alongside `ProviderSyncRepository.finishScan`.
4. Live `SAFARAI_INTEGRATION_DB=1` dynamic-import runs of `api-integration.test.ts` and `station.repository.integration.test.ts` against a disposable PostgreSQL/PostGIS database.

---

## 12. Remaining Blockers

- **Local Machine RAM Constraint (~1.5 GB free RAM):** Docker Desktop / WSL2 / local PostgreSQL 16 + PostGIS 3.4 container execution remains deferred to an environment with `>= 4 GB` free RAM using [`SLICE-2.5.28B` Section 5 Runbook](file:///e:/SafarAI/AUDIT/SLICE-2.5.28B-OFFLINE-MIGRATION-INTEGRITY-AND-DEFERRED-VALIDATION.md#L132-L352).
- **Zero Code Blockers for Offline Development:** All confirmed offline defects surfaced during this adversarial audit were corrected and verified cleanly.

---

## 13. Recommended Next Slice

1. **When another PC (`>= 4 GB` free RAM + PostgreSQL 16 / PostGIS 3.4) is available:** Execute the [`SLICE-2.5.28B`](file:///e:/SafarAI/AUDIT/SLICE-2.5.28B-OFFLINE-MIGRATION-INTEGRITY-AND-DEFERRED-VALIDATION.md#L132-L352) disposable validation runbook (`0001`–`0004` + rollback rehearsal + `SAFARAI_INTEGRATION_DB=1` integration tests + add real PostgreSQL concurrency/upsert test for `recordQuarantineBatch`, verifying `(xmax = 0)` vs switching to `{ count }` or `occurrence_count = batchCount`).
2. **Next Database-Independent Slice (if continuing offline on this machine):** Implement the pure/unit-tested provider sync orchestration & bounded dry-run service cleanly on top of `ChargingStationProviderAdapter` and `ProviderSyncRepository` (with zero live DB calls or claims of PostGIS runtime readiness).

---

## Final Decision

**`GO FOR NEXT DATABASE-INDEPENDENT ENGINEERING SLICE`**

*(PostgreSQL 16 / PostGIS 3.4 runtime behavior, real multi-connection concurrency, and `xmax = 0` live behavior remain `[NOT VERIFIED]` / `[DEFERRED TO OTHER PC]`; no PostgreSQL concurrency or PostGIS readiness is claimed here.)*
