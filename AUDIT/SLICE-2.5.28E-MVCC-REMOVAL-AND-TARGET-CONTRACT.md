# SafarAI — Slice 2.5.28E: Remove Unnecessary PostgreSQL MVCC Metadata & Final Integration Target Contract Review

> Historical engineering record. Findings, paths and test results reflect the snapshot below. See the [final release report](FINAL-SAFARAI-MAIN-READY-REPORT.md) for the later release candidate.

**Date / Time:** 2026-11-27 22:04–22:10 IST\
**Repository:** `E:\SafarAI`\
**Prior Audits Referenced:**\
- `SLICE-2.5.28D-ADVERSARIAL-INTEGRATION-AND-UPSERT-REVIEW.md`
- [`SLICE-2.5.28C-INTEGRATION-AND-QUARANTINE-HARDENING.md`](<SLICE-2.5.28C-INTEGRATION-AND-QUARANTINE-HARDENING.md>)
**Safety Compliance:** Strictly offline execution — zero Docker/WSL/PostgreSQL/Redis starts, zero DB connections, zero SQL or Prisma migrations executed against a database, zero DB-gated integration test execution, zero `.env` reads/prints/modifications, and zero Git staging/commits/branch mutations.

---

## 1. Git Baseline (Before & After)

| Item | Measured Before Slice 2.5.28E (`VERIFIED OFFLINE`) | Measured After Slice 2.5.28E (`VERIFIED OFFLINE`) | Notes |
| --- | --- | --- | --- |
| **Branch** | `feat/ui-foundation` | `feat/ui-foundation` | Unchanged |
| **HEAD** | `d041d1251297187616aca1a5b07af46513eab0b1` | `d041d1251297187616aca1a5b07af46513eab0b1` | Unchanged |
| **Staged Index** | Clean (`0` staged) | Clean (`0` staged) | Verified via `git diff --cached --name-status` |
| **Worktree (`git status --short -uall`)** | `249` (`71 M`, `19 D`, `159 ??`) | `250` (`71 M`, `19 D`, `160 ??`) | `+1 ??` only: this report (`+0` drift outside scope; edited files were already `M` or `??`) |

---

## 2. Files Modified & Created

### Modified Existing Files (`4`)
1. [`backend/src/repositories/provider-sync.repository.ts`](<../backend/src/repositories/provider-sync.repository.ts>) *(pre-existing `??`)* — Removed `RETURNING ("xmax" = 0) AS "inserted"` from `buildQuarantineUpsertSql`, simplified `QuarantineBatchResult` to `{ readonly count: number }`, and switched `recordQuarantineBatch` from `tx.$queryRaw` to `tx.$executeRaw` checking `affectedRows === 1`.
2. [`backend/src/repositories/provider-sync.repository.test.ts`](<../backend/src/repositories/provider-sync.repository.test.ts>) *(pre-existing `??`)* — Updated SQL and `[SIMULATED]` test harness from `$queryRaw` / `xmax` to `$executeRaw` affected-row count `1`, verified SQL omits `xmax` and `RETURNING`, added explicit empty-batch (`{ count: 0 }`, zero `$transaction` call) and `scanId: null` tests, and updated all assertions to `{ count }`.
3. [`backend/src/db/target-guard.ts`](<../backend/src/db/target-guard.ts>) *(pre-existing `M`)* — Extended remote Neon target classification (`ClassifiedTarget` `neon`) with `hostSuffix` (region/domain suffix after the first hostname label) and `port` so `assertIntegrationTarget` requires remote `DATABASE_URL` and `DIRECT_URL` to match on `(endpointId, hostSuffix, port, dbName)` while allowing `<ep>-pooler.<suffix>` + `<ep>.<suffix>`.
4. [`backend/src/db/target-guard.test.ts`](<../backend/src/db/target-guard.test.ts>) *(pre-existing `M`)* — Added tests proving remote URL pairs with matching `endpointId` but differing Neon region suffixes or ports fail closed (`54` -> `56` tests).

### Created File (`1`)
5. [`AUDIT/SLICE-2.5.28E-MVCC-REMOVAL-AND-TARGET-CONTRACT.md`](<SLICE-2.5.28E-MVCC-REMOVAL-AND-TARGET-CONTRACT.md>) *(new `??`)*

*(Zero edits to [`schema.prisma`](<../backend/prisma/schema.prisma>) or any SQL migration/rollback script; all pre-existing workspace files preserved.)*

---

## 3. Previous `xmax` Behavior (`[STATICALLY REVIEWED]`)

- **Previous Implementation:** [`buildQuarantineUpsertSql`](<../backend/src/repositories/provider-sync.repository.ts>) appended `RETURNING ("xmax" = 0) AS "inserted"`, and `recordQuarantineBatch` ran `tx.$queryRaw` to tally `createdCount` vs `updatedCount` inside `QuarantineBatchResult`.
- **Why Unnecessary & Fragile:**
  - Repository-wide search (`backend/` and `packages/`) verified **zero production callers** read `recordQuarantineBatch`, `createdCount`, or `updatedCount`, and `provider_sync_scans` only stores a single integer `records_quarantined`.
  - PostgreSQL's `xmax` system column is internal MVCC storage metadata (transaction ID for tuple deletion/updates/locks/multi-xacts), not an application-level insert-vs-update contract, and had not been verified against PostgreSQL 16 + Prisma 5.22.0.

---

## 4. Final Quarantine Repository Return Contract (`[UNIT TESTED]` + `[SIMULATED]`)

```ts
export interface QuarantineBatchResult {
  readonly count: number;
}
```

- `ProviderSyncRepository.recordQuarantineBatch(scanId, items)` returns **`Promise<QuarantineBatchResult>`** (`{ count }`):
  - **Empty batch (`items.length === 0`):** Returns `{ count: 0 }` immediately without opening `this.db.$transaction`.
  - **Non-empty batch:** Executes one parameterized `tx.$executeRaw(sql)` per consolidated `dedupKey` inside `this.db.$transaction`. Verifies `Number.isInteger(affectedRows) && affectedRows === 1` (fail-closed) and accumulates `processedCount += affectedRows`, returning `{ count: processedCount }` (the number of distinct consolidated quarantine keys upserted).
  - **Zero system-column replacements:** Replaced with standard PostgreSQL `$executeRaw` command-tag affected-row count — no `xmax`, `ctid`, or internal MVCC column tricks.
  - **Error Propagation:** Database/constraint errors and unexpected affected-row counts throw directly out of `$transaction` without catching or partial commits.

---

## 5. Preserved Upsert Semantics (`[STATICALLY REVIEWED]` + `[UNIT TESTED]` + `[SIMULATED]`)

Verified [`buildQuarantineUpsertSql`](<../backend/src/repositories/provider-sync.repository.ts>) and [`recordQuarantineBatch`](<../backend/src/repositories/provider-sync.repository.ts>) still enforce:

1. **Exact Partial Unique Index Target:** `ON CONFLICT ("dedup_key") WHERE "resolution_state" = 'PENDING_REVIEW' DO UPDATE SET ...` matches [`station_quarantine_records_open_dedup_key_idx`](<../backend/prisma/migrations/0004_provider_sync_quarantine/migration.sql>) verbatim.
2. **Parameter Safety:** 100% `Prisma.sql` tagged parameters (no raw string concatenation; tested with `'...; DROP TABLE ...'` payload).
3. **Resolved-Record Preservation:** `INSERT` always starts in `'PENDING_REVIEW'::"QuarantineResolutionState"`, and `DO UPDATE` only matches the partial index (`resolution_state = 'PENDING_REVIEW'`); `RESOLVED_MERGED`, `RESOLVED_NEW_STATION`, `REJECTED_DISCARDED`, and `SUPERSEDED` rows are never reopened or modified.
4. **Pending-Record Evidence Preservation:** Preserves initial `scan_id`, `detected_at`, `conflicting_station_id`, and prior snapshot keys via PostgreSQL `CASE WHEN "raw_snapshot" IS NOT NULL AND jsonb_typeof("raw_snapshot") = 'object' THEN "raw_snapshot" || ${params.mergePatchJson}::jsonb ELSE ... END`.
5. **Null / Optional UUID Handling:** `scanId` (`null` -> `NULL::uuid`), `conflictingStationId` (`conflictingStationId?.trim() || null` -> `NULL::uuid` or UUID), and `Number.isFinite` checks on `rawLatitude`/`rawLongitude` (`null` on non-finite values).
6. **Deterministic Locking Order:** Intra-batch duplicate keys consolidate chronologically (`minDetectedAt` / `maxDetectedAt` / summed `batchCount`) and execute inside `this.db.$transaction` sorted in ascending locale-independent ASCII codepoint order (`a < b ? -1 : a > b ? 1 : 0`). *(As always, simulated tests confirm JS batching/SQL shape only, not real PG concurrency.)*

---

## 6. Integration-Target Identity Rules (`[VERIFIED OFFLINE]` + `[UNIT TESTED]`)

Reviewed [`target-guard.ts`](<../backend/src/db/target-guard.ts>), [`vitest.config.ts`](<../backend/vitest.config.ts>), [`api-integration.test.ts`](<../backend/src/api-integration.test.ts>), [`station.repository.integration.test.ts`](<../backend/src/repositories/station.repository.integration.test.ts>), and [`schema.prisma`](<../backend/prisma/schema.prisma>):

1. **Both URLs Required & Parsed:** Validates both `DATABASE_URL` and `DIRECT_URL` (`postgresql:` / `postgres:` scheme only; strict percent-decoding via `decodeURIComponent` on credentials and path; single-segment path required).
2. **Opt-In Required:** Fails closed unless `SAFARAI_INTEGRATION_DB.trim() === '1'`.
3. **Production Name & Override Bans:** Rejects `/(?:^|[_-])prod(?:uction)?(?:$|[_-])/i` on decoded database names (both local and remote), and rejects `?host=` / `?hostaddr=` query-parameter host overrides (case-insensitive).
4. **Target-Identity Matching (No Raw String Equality):**
   - **Local Loopback (`localhost`, `127.0.0.1`, `[::1]`, `::1`):** Requires both `DATABASE_URL` and `DIRECT_URL` to classify as `local`, have empty `SAFARAI_INTEGRATION_ENDPOINT`, and match identically on normalized `(host, port, dbName)` (rejecting `localhost` vs `127.0.0.1`, differing ports, or differing DB names).
   - **Remote Disposable Neon Branch (`.neon.tech`):** Allows pooled `DATABASE_URL` (`<ep>-pooler.<suffix>`) paired with non-pooled `DIRECT_URL` (`<ep>.<suffix>`) strictly when **all** hold:
     - `SAFARAI_INTEGRATION_ENDPOINT` is a valid endpoint ID (`ep-...`, non-placeholder).
     - Neither URL nor `SAFARAI_INTEGRATION_ENDPOINT` equals `SAFARAI_PHASE1_ENDPOINT` (case-insensitive check).
     - Both URLs match `SAFARAI_INTEGRATION_ENDPOINT`, `DIRECT_URL` is non-pooler (`!direct.pooled`), AND both URLs share identical `hostSuffix` (region/domain suffix), `port`, and `dbName`.
   - **Any Non-Loopback, Non-Neon Host (or IP literal outside loopback):** Fails closed.
5. **Zero Secret Leakage & Guard-Before-Init Ordering:** Error messages name variable labels/endpoint IDs only (never URLs, passwords, usernames, or query tokens). Both integration test files defer importing app/config/Prisma modules until after guard evaluation, and in Vitest's DB-disabled mode `vitest.config.ts` pins `DATABASE_URL`, `DIRECT_URL`, and `REDIS_URL` to dead loopback `:1` with `SAFARAI_INTEGRATION_DB=''` while `api-integration.test.ts` short-circuits `$queryRaw` probes before `it.skipIf`.

---

## 7. Tests Added & Executed (`After Final Code Edit`)

- **Command:** `pnpm --filter @safarai/backend exec vitest run --minWorkers=1 --maxWorkers=2 src/db/target-guard.test.ts src/db/migration-0003-live-trip.test.ts src/db/migration-0004-provider-sync-quarantine.test.ts src/repositories/provider-sync.repository.test.ts src/repositories/station.repository.test.ts src/domain/charging/station-identity-quarantine.test.ts src/domain/charging/reconciliation.test.ts src/providers/charging/licensing.test.ts src/providers/charging/ocm.adapter.test.ts src/api-integration.test.ts`
- **Outcome (`EXIT 0`):** **10 passed (10)** files | **187 passed \| 4 skipped (191)** tests (`0` failed)

| Test File | Result | New / Updated Coverage | Classification |
| --- | --- | --- | --- |
| [`src/db/target-guard.test.ts`](<../backend/src/db/target-guard.test.ts>) | **56 passed** | Added mismatched Neon region suffix & mismatched Neon port rejection tests | **UNIT TESTED** |
| [`src/repositories/provider-sync.repository.test.ts`](<../backend/src/repositories/provider-sync.repository.test.ts>) | **16 passed** | Verified zero `xmax`/`RETURNING`, `$executeRaw` `{ count }`, empty batch (`{ count: 0 }`, zero tx), `scanId: null`, all 4 resolved states untouched, deterministic key sort, error/`affectedRows !== 1` rejection | **UNIT TESTED** + **SIMULATED** |
| [`src/api-integration.test.ts`](<../backend/src/api-integration.test.ts>) | **22 passed \| 4 skipped** | DB-disabled mode against `127.0.0.1:1`; skipped `3` station API tests + `1` login test (`[BLOCKED]`) | **VERIFIED OFFLINE** |
| [`src/providers/charging/ocm.adapter.test.ts`](<../backend/src/providers/charging/ocm.adapter.test.ts>) | **26 passed** | Regression check | **UNIT TESTED** |
| [`src/domain/charging/reconciliation.test.ts`](<../backend/src/domain/charging/reconciliation.test.ts>) | **22 passed** | Regression check | **UNIT TESTED** |
| [`src/domain/charging/station-identity-quarantine.test.ts`](<../backend/src/domain/charging/station-identity-quarantine.test.ts>) | **14 passed** | Regression check | **UNIT TESTED** |
| [`src/providers/charging/licensing.test.ts`](<../backend/src/providers/charging/licensing.test.ts>) | **13 passed** | Regression check | **UNIT TESTED** |
| [`src/db/migration-0003-live-trip.test.ts`](<../backend/src/db/migration-0003-live-trip.test.ts>) | **10 passed** | Static SQL/rollback check | **STATICALLY REVIEWED** |
| [`src/db/migration-0004-provider-sync-quarantine.test.ts`](<../backend/src/db/migration-0004-provider-sync-quarantine.test.ts>) | **5 passed** | Static SQL/rollback check | **STATICALLY REVIEWED** |
| [`src/repositories/station.repository.test.ts`](<../backend/src/repositories/station.repository.test.ts>) | **3 passed** | Regression check | **UNIT TESTED** |

**Intentionally Not Run (`[DEFERRED TO OTHER PC]`):** [`station.repository.integration.test.ts`](<../backend/src/repositories/station.repository.integration.test.ts>) (`9` DB integration tests) and the `4` skipped DB tests in `api-integration.test.ts`.

---

## 8. Typecheck & Lint Results (`[VERIFIED OFFLINE]`)

- `pnpm --filter @safarai/backend typecheck` (`tsc --noEmit`): **`EXIT 0`** (`0` errors)
- `pnpm --filter @safarai/backend lint` (`eslint src --ext .ts`): **`EXIT 0`** (`0` errors, `0` warnings)

---

## 9. Deferred PostgreSQL Validation (`[NOT VERIFIED]` / `[DEFERRED TO OTHER PC]`)

1. PostgreSQL 16 + PostGIS 3.4 execution of migrations `0001`–`0004` and `.down.sql` rollbacks (`0003`, `0004`), plus shadow-DB `prisma migrate diff`.
2. Live PostgreSQL 16 execution of `ProviderSyncRepository.recordQuarantineBatch` via Prisma 5.22.0 `$executeRaw` (enum/`UUID`/`JSONB` casts, partial unique index `ON CONFLICT`, affected-row count `= 1`, and concurrent multi-connection lock/contention behavior).
3. Live PostgreSQL `CHECK` verification for `provider_sync_scans_completed_state` and `SAFARAI_INTEGRATION_DB=1` test runs against a disposable PostGIS container.

---

## 10. Remaining Risks

1. **Out-of-Order Concurrent Scan Metadata Overwrite (`[STATICALLY REVIEWED]`):** `DO UPDATE` protects `last_seen_at` via `GREATEST(...)`, whereas `last_scan_id`, `reason_detail`, and `raw_snapshot` reflect the last transaction to execute if two async workers race with out-of-order timestamps.
2. **Deadlocks Across Non-Uniform Transactions (`[STATICALLY REVIEWED]`):** Codepoint `dedupKey` sorting prevents lock inversion between concurrent `recordQuarantineBatch` batches, but deadlocks can still occur against external multi-row transactions updating quarantine/station records in a different order.
3. **Vitest Disabled-Mode Reliance on `vitest.config.ts`:** Running `api-integration.test.ts` outside `vitest.config.ts` without setting `:1` pins would allow `config/index.ts`'s `dotenv.config()` to populate `DATABASE_URL` when `SAFARAI_INTEGRATION_DB` is off.
4. **Host RAM Limit (~1.5 GB free):** Containerized PostgreSQL/PostGIS testing remains blocked on this workstation.

---

## 11. Recommended Next Slice

1. **Other PC with `>= 4 GB` free RAM + PostgreSQL 16 / PostGIS 3.4:** Run `SLICE-2.5.28B` Section 5 Runbook + add real PostgreSQL integration test exercising `recordQuarantineBatch` under `SAFARAI_INTEGRATION_DB=1`.
2. **If continuing database-independent engineering here:** Build pure/unit-tested OCM sync orchestration & bounded dry-run service cleanly on top of `ChargingStationProviderAdapter` and `ProviderSyncRepository` without claiming PostGIS/DB runtime readiness.

---

## Final Decision

**`GO FOR NEXT DATABASE-INDEPENDENT ENGINEERING SLICE`**

*(PostgreSQL 16 / PostGIS 3.4 runtime behavior and live database concurrency remain `[NOT VERIFIED]` / `[DEFERRED TO OTHER PC]`; no PostgreSQL or production readiness is claimed.)*
