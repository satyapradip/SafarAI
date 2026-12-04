# SafarAI — Slice 2.5.28F: Final Provider-Sync Write Contract and Integration Target Identity Audit

> Historical engineering record. Findings, paths and test results reflect the snapshot below. See the [final release report](FINAL-SAFARAI-MAIN-READY-REPORT.md) for the later release candidate.

**Date / Time:** 2026-11-27 22:21–22:26 IST\
**Repository:** `E:\SafarAI`\
**Prior Audit Referenced:** [`SLICE-2.5.28E-MVCC-REMOVAL-AND-TARGET-CONTRACT.md`](<SLICE-2.5.28E-MVCC-REMOVAL-AND-TARGET-CONTRACT.md>)\
**Audit Nature:** Strictly read-only, database-independent adversarial audit — zero source/test/schema/migration edits, zero Docker/WSL/PostgreSQL/Redis starts, zero DB connections, zero `.env` reads/prints/modifications, and zero Git staging/commits/branch mutations.

---

## 1. Fresh Git Baseline & Final Status (`VERIFIED OFFLINE`)

| Item | Measured Before Audit (`VERIFIED OFFLINE`) | Measured After Report (`VERIFIED OFFLINE`) | Notes |
| --- | --- | --- | --- |
| **Branch** | `feat/ui-foundation` | `feat/ui-foundation` | Unchanged |
| **HEAD** | `d041d1251297187616aca1a5b07af46513eab0b1` | `d041d1251297187616aca1a5b07af46513eab0b1` | Unchanged |
| **Staged Index** | Clean (`0` staged) | Clean (`0` staged) | Verified via `git diff --cached --name-status` |
| **Worktree (`git status --short -uall`)** | `250` (`71 M`, `19 D`, `160 ??`) | `251` (`71 M`, `19 D`, `161 ??`) | `+1 ??` only: this audit report (`0` source/test/config edits) |

---

## 2. Exact Files Inspected (`STATICALLY REVIEWED`)

- Provider-sync repository & tests: [`backend/src/repositories/provider-sync.repository.ts`](<../backend/src/repositories/provider-sync.repository.ts>), [`backend/src/repositories/provider-sync.repository.test.ts`](<../backend/src/repositories/provider-sync.repository.test.ts>)
- Migrations, schema & rollbacks: [`backend/prisma/migrations/0004_provider_sync_quarantine/migration.sql`](<../backend/prisma/migrations/0004_provider_sync_quarantine/migration.sql>), [`backend/prisma/rollback/0004_provider_sync_quarantine.down.sql`](<../backend/prisma/rollback/0004_provider_sync_quarantine.down.sql>), [`backend/prisma/schema.prisma`](<../backend/prisma/schema.prisma>), [`backend/src/db/migration-0003-live-trip.test.ts`](<../backend/src/db/migration-0003-live-trip.test.ts>), [`backend/src/db/migration-0004-provider-sync-quarantine.test.ts`](<../backend/src/db/migration-0004-provider-sync-quarantine.test.ts>)
- Integration target guard, Vitest & callers: [`backend/src/db/target-guard.ts`](<../backend/src/db/target-guard.ts>), [`backend/src/db/target-guard.test.ts`](<../backend/src/db/target-guard.test.ts>), [`backend/vitest.config.ts`](<../backend/vitest.config.ts>), [`backend/src/api-integration.test.ts`](<../backend/src/api-integration.test.ts>), [`backend/src/repositories/station.repository.integration.test.ts`](<../backend/src/repositories/station.repository.integration.test.ts>)
- Quarantine, reconciliation & OCM adapter suites (plus workspace caller search across `backend/src`, `packages/types/src`, `frontend/src`): [`backend/src/domain/charging/quarantine.ts`](<../backend/src/domain/charging/quarantine.ts>), [`backend/src/domain/charging/reconciliation.ts`](<../backend/src/domain/charging/reconciliation.ts>), [`backend/src/domain/charging/reconciliation.test.ts`](<../backend/src/domain/charging/reconciliation.test.ts>), [`backend/src/domain/charging/station-identity-quarantine.test.ts`](<../backend/src/domain/charging/station-identity-quarantine.test.ts>), [`backend/src/providers/charging/licensing.test.ts`](<../backend/src/providers/charging/licensing.test.ts>), [`backend/src/providers/charging/ocm.adapter.test.ts`](<../backend/src/providers/charging/ocm.adapter.test.ts>)

---

## 3. Quarantine Write-Contract Findings (`recordQuarantineBatch` / `buildQuarantineUpsertSql`)

| # | Contract Criterion | Finding & Evidence | Classification |
| --- | --- | --- | --- |
| 1 | `$executeRaw` matches SQL statement shape | `buildQuarantineUpsertSql` (`provider-sync.repository.ts:108-173`) emits `INSERT ... ON CONFLICT ... DO UPDATE SET ...` with **no `RETURNING`** clause and no `xmax` reference; `recordQuarantineBatch` executes `tx.$executeRaw(sql)` (`line 412`) expecting scalar affected-row count `1`. *(PG16 execution remains unverified.)* | **STATICALLY REVIEWED** / PG16 **DEFERRED TO OTHER PC** |
| 2 | Clear affected-row return meaning | `QuarantineBatchResult = { readonly count: number }` (`lines 66-68`) sums `affectedRows` (`=== 1` per distinct consolidated `dedupKey`), returning distinct pending quarantine keys upserted (`0` when empty). | **UNIT TESTED** + **SIMULATED** |
| 3 | Empty batch avoids unnecessary SQL | `if (items.length === 0) return { count: 0 };` (`line 321`) short-circuits before `this.db.$transaction`; unit test confirms zero `$transaction` calls. | **UNIT TESTED** |
| 4 | Deterministic intra-batch dedup handling | Items group by `computeQuarantineDedupKey(rawItem)` tracking `minDetectedAt`, `maxDetectedAt`, `batchCount`, `firstItem`, and `latestItem` (`lines 323-358`). | **UNIT TESTED** + **SIMULATED** |
| 5 | Partial-index `ON CONFLICT` predicate match | `ON CONFLICT ("dedup_key") WHERE "resolution_state" = 'PENDING_REVIEW'` (`line 156`) matches [`0004/migration.sql`](<../backend/prisma/migrations/0004_provider_sync_quarantine/migration.sql>) `station_quarantine_records_open_dedup_key_idx` character-for-character. | **STATICALLY REVIEWED** |
| 6 | Resolved quarantine records never reopened | `INSERT` forces `'PENDING_REVIEW'::"QuarantineResolutionState"` and `NULL::timestamptz`; `DO UPDATE` targets the `PENDING_REVIEW` partial index and never updates `resolution_state` or `resolved_at`. Zero other writers exist in `backend/src`, `packages/`, or `frontend/`. Simulated test covers all 4 terminal states (`RESOLVED_MERGED`, `RESOLVED_NEW_STATION`, `REJECTED_DISCARDED`, `SUPERSEDED`). | **VERIFIED OFFLINE** + **SIMULATED** |
| 7 | Evidence merged without accidental loss | Initial `scan_id`, `detected_at`, `conflicting_station_id`, and base `raw_snapshot` keys stay intact (`COALESCE` on nullable raw fields, `GREATEST` on `last_seen_at`, additive `occurrence_count`, `jsonb_typeof(...) = 'object'` safe `||` merge). | **STATICALLY REVIEWED** + **SIMULATED** |
| 8 | Nullable UUIDs cannot become `''::uuid` | **FAILS ON `scanId` (Confirmed Defect #1):** `conflictingStationId` is trimmed (`?.trim() || null` at `line 403`), whereas `scanId` at `line 386` passes raw `''`/`'   '` into `${params.scanId}::uuid` (`lines 135-136`), and `buildQuarantineUpsertSql` (`lines 135-147`) accepts empty strings directly. Read-only `tsx` probe confirmed `SCAN_ID_PARAM_FROM_WHITESPACE: "   " "   "` and `DIRECT_EMPTY_UUID_PARAMS: "" ""`. | **CONFIRMED DEFECT (`VERIFIED OFFLINE`)** |
| 9 | All values parameterized | Exclusive `Prisma.sql` tagged template usage; SQL-injection fixture passes via `values` array. | **UNIT TESTED** |
| 10 | Locale-independent deterministic order | `sortedEntries` sorts via ASCII codepoint comparison `(a < b ? -1 : a > b ? 1 : 0)` (`line 358`), not `localeCompare`. | **STATICALLY REVIEWED** + **SIMULATED** |
| 11 | Transaction rollback & error propagation | Wrapped in `this.db.$transaction(...)`; rejects on DB errors and unexpected affected-row counts (`!== 1`). | **UNIT TESTED** |
| 12 | No dependency on `createdCount`/`updatedCount` | Full search across `backend/src`, `packages/types/src`, and `frontend/src` confirms zero callers use `createdCount`, `updatedCount`, or `xmax`. | **VERIFIED OFFLINE** |

---

## 4. Adversarial Integration-Target Identity Matrix (`assertIntegrationTarget`)

Verified by source inspection (`target-guard.ts:101-258`) and empirical read-only execution via `pnpm --filter @safarai/backend exec tsx -` (`EXIT 0`):

| # | Scenario | Result | Guard Output / Exact Verdict | Classification |
| --- | --- | --- | --- | --- |
| 1 | Same Neon endpoint, pooled `DATABASE_URL` vs direct `DIRECT_URL`, same DB | **ALLOW** (`ep-quiet-sky-123456`) | Accepts paired `<ep>-pooler.<suffix>` + `<ep>.<suffix>` matching `SAFARAI_INTEGRATION_ENDPOINT`, `!direct.pooled`, identical `hostSuffix`, `port`, and `dbName` | **VERIFIED OFFLINE** |
| 2 | Same Neon endpoint, different DB names (`db_a` vs `db_b`) | **DENY** | `Remote DATABASE_URL and DIRECT_URL must point to the same database name.` | **VERIFIED OFFLINE** |
| 3 | Same endpoint ID, different Neon region/host suffix (`ap-south-1` vs `us-east-2`) | **DENY** | `Remote DATABASE_URL and DIRECT_URL must point to the same Neon region host and port.` | **VERIFIED OFFLINE** |
| 4 | Same endpoint ID, different port (`5432` vs `6543`) | **DENY** | `Remote DATABASE_URL and DIRECT_URL must point to the same Neon region host and port.` | **VERIFIED OFFLINE** |
| 5 | Different Neon endpoints, same DB name | **DENY** | `DIRECT_URL endpoint (ep-other-main-999999) does not match SAFARAI_INTEGRATION_ENDPOINT (ep-quiet-sky-123456).` | **VERIFIED OFFLINE** |
| 6 | Different provider with similar host (`.neon.tech.attacker.com`) | **DENY** | `DATABASE_URL host is not a Neon host.` | **VERIFIED OFFLINE** |
| 7a | URL-encoded valid disposable DB name (`safarai%5ftest` vs `safarai_test`) | **ALLOW** (`local`) | Decodes `safarai%5ftest` -> `safarai_test`, matches `DIRECT_URL` | **VERIFIED OFFLINE** |
| 7b | URL-encoded prod DB name (`safarai%5fprod`) | **DENY** | `DATABASE_URL database name looks like a production target.` | **VERIFIED OFFLINE** |
| 7c | **URL-encoded slash (`safarai%2fprod` or `db%2fextra`)** | **ALLOW** (`local`) **(BYPASS!)** | **CONFIRMED DEFECT #2a:** `rawDbPath.includes('/')` checks BEFORE `decodeURIComponent`, so `%2f` bypasses multi-segment rejection AND `safarai%2fprod` bypasses `PROD_DB_NAME_RE` | **CONFIRMED DEFECT (`VERIFIED OFFLINE`)** |
| 8 | Malformed percent encoding (`user%ZZ`, `safarai%ZZ`) | **DENY** | `DATABASE_URL has malformed URL encoding.` | **VERIFIED OFFLINE** |
| 9a | Query-parameter host override (`?host=...`, `?%68ost=...`, `?hostaddr=...`) | **DENY** | `DATABASE_URL cannot specify a host query parameter override.` | **VERIFIED OFFLINE** |
| 9b | **Neon `?options=endpoint%3Dep-...` query-parameter routing** | **ALLOW** (`ep-quiet-sky-123456`) **(GAP!)** | **CONFIRMED DEFECT #2b:** `options=endpoint%3D<other-ep>` in query string is NOT rejected; libpq/Neon can route to a different endpoint via Postgres `options` | **CONFIRMED DEFECT (`VERIFIED OFFLINE`)** |
| 10 | IPv4 (`127.0.0.1`) & IPv6 (`[::1]` vs `[0:...:1]`) loopback vs mismatch (`localhost` vs `127.0.0.1`) | **ALLOW** on match / **DENY** on mismatch | Accepts exact loopback host+port+DB; rejects `localhost` paired with `127.0.0.1` or `[::1]` | **VERIFIED OFFLINE** |
| 11 | Missing or whitespace `DATABASE_URL` / `DIRECT_URL` / opt-in | **DENY** | `DATABASE_URL is missing.` / `SAFARAI_INTEGRATION_DB=1 is required.` | **VERIFIED OFFLINE** |
| 12 | Production-like DB names (`safarai_production`, Neon `/prod`) | **DENY** | `DATABASE_URL database name looks like a production target.` | **VERIFIED OFFLINE** |
| 13 | Phase 1 endpoint reuse (`SAFARAI_PHASE1_ENDPOINT` in URL or `SAFARAI_INTEGRATION_ENDPOINT`) | **DENY** | `Integration tests cannot target the shared Phase 1 development Neon endpoint (SAFARAI_PHASE1_ENDPOINT).` | **VERIFIED OFFLINE** |

*(Secret safety confirmed across all error paths: thrown `DbTargetGuardError` messages emit variable labels and endpoint IDs only — never URLs, passwords, usernames, or query tokens.)*

---

## 5. Confirmed Defects (`Exact File & Line References`)

### Defect #1 (`MEDIUM`) — Unnormalized Nullable `scanId` UUID in Quarantine Upsert
- **Files / Lines:**
  - [`backend/src/repositories/provider-sync.repository.ts#L386`](<../backend/src/repositories/provider-sync.repository.ts>) (`recordQuarantineBatch`)
  - [`backend/src/repositories/provider-sync.repository.ts#L135-L147`](<../backend/src/repositories/provider-sync.repository.ts>) (`buildQuarantineUpsertSql`)
- **Evidence (`VERIFIED OFFLINE`):** While `conflictingStationId` is normalized at `line 403` (`entry.latestItem.conflictingStationId?.trim() || null`), `scanId` at `line 386` is forwarded un-normalized into `${params.scanId}::uuid` for both `"scan_id"` and `"last_scan_id"`. Direct calls to `recordQuarantineBatch('   ', items)` or `buildQuarantineUpsertSql({ scanId: '', conflictingStationId: '', ... })` bind `"   "` / `""` to `::uuid` casts, which PostgreSQL rejects with `22P02`.
- **Smallest Safe Correction (for next focused slice):** Normalize `const normalizedScanId = scanId?.trim() || null;` in `recordQuarantineBatch` and also normalize `params.scanId?.trim() || null` and `params.conflictingStationId?.trim() || null` inside `buildQuarantineUpsertSql` before interpolating `Prisma.sql`, plus add unit regression coverage.

### Defect #2 (`MEDIUM`) — Encoded Path Slash (`%2f`) & Neon `options=endpoint=...` Bypass in Target Guard
- **File / Lines:** [`backend/src/db/target-guard.ts#L131-L152`](<../backend/src/db/target-guard.ts>) (`parseAndClassifyIntegrationUrl`)
- **Evidence (`VERIFIED OFFLINE`):**
  1. **Lines `142–151`:** `rawDbPath.includes('/')` executes before `decodeUrlComponentStrict(rawDbPath, label)`. Consequently, `postgresql://127.0.0.1:5433/db%2fextra` and `postgresql://127.0.0.1:5433/safarai%2fprod` decode `'safarai/prod'`, evade both single-segment pathname rejection and `PROD_DB_NAME_RE` (`/` is not in `[_-]`), and evaluate as `{ endpointId: 'local' }`.
  2. **Lines `131–136`:** Query-parameter guard checks only `host` and `hostaddr`, leaving `options` (e.g., `?options=endpoint%3Dep-shared-dev-777777` used by libpq/Neon SNI-less routing) unblocked even when `options` references another endpoint.
- **Smallest Safe Correction (for next focused slice):** Move/repeat the `'/'` and backslash/control-char check on `dbName` **after** `decodeUrlComponentStrict` (and include `'/'` inside production-name segment delimiters), and reject query key `'options'` when its decoded value contains `endpoint=` (or forbid `options` altogether in disposable integration URLs), with regression tests in `target-guard.test.ts`.

---

## 6. Commands Executed & Actual Results (`After Zero Source Changes`)

| Command | Scope | Exit Code | Result |
| --- | --- | --- | --- |
| `git branch --show-current`, `git rev-parse HEAD`, `git diff --cached --name-status`, `git status --short -uall` | Fresh baseline & caller search | **`0`** | `feat/ui-foundation`, `d041d1251297187616aca1a5b07af46513eab0b1`, `0` staged, `250` -> `251` (`71 M`, `19 D`, `161 ??`); `0` callers of `createdCount`/`updatedCount` |
| `pnpm --filter @safarai/backend exec tsx -` *(initial matrix call with `./backend/...` path typo)* | Matrix script (failed resolve from `backend/`) | **`1`** | Fixed relative path `./src/db/target-guard.ts` and re-ran immediately below |
| `pnpm --filter @safarai/backend exec tsx -` *(20-case target-guard identity matrix probe)* | `assertIntegrationTarget` adversarial evaluation | **`0`** | Confirmed 18 expected ALLOW/DENY outcomes + exposed Defect #2a (`%2f`) & #2b (`?options=endpoint=...`) |
| `pnpm --filter @safarai/backend exec tsx -` *(nullable UUID & `%2f`/`options` verification probe)* | `recordQuarantineBatch` / `buildQuarantineUpsertSql` / `target-guard` | **`0`** | Confirmed Defect #1 (`"   "` / `""` passed to `::uuid`), Defect #2a (`ALLOW safarai%2fprod`), and Defect #2b (`ALLOW ?options=endpoint%3Dep-other`) |
| `pnpm --filter @safarai/backend typecheck` (`tsc --noEmit`) | Backend TypeScript compile check | **`0`** | `0` errors (`VERIFIED OFFLINE`) |
| `pnpm --filter @safarai/backend lint` (`eslint src --ext .ts`) | Backend ESLint check | **`0`** | `0` errors, `0` warnings (`VERIFIED OFFLINE`) |
| `pnpm --filter @safarai/backend exec vitest run --minWorkers=1 --maxWorkers=2 src/db/target-guard.test.ts src/db/migration-0003-live-trip.test.ts src/db/migration-0004-provider-sync-quarantine.test.ts src/repositories/provider-sync.repository.test.ts src/repositories/station.repository.test.ts src/domain/charging/station-identity-quarantine.test.ts src/domain/charging/reconciliation.test.ts src/providers/charging/licensing.test.ts src/providers/charging/ocm.adapter.test.ts src/api-integration.test.ts` | Bounded 10-file offline Vitest sweep | **`0`** | **10 passed (10)** files \| **187 passed \| 4 skipped (191)** tests (`0` failed) |

---

## 7. Test Totals, Skipped Tests & Reasons

- **Executed & Passed (`187` tests across `10` files):**
  - `target-guard.test.ts`: `56 passed` (`UNIT TESTED`)
  - `ocm.adapter.test.ts`: `26 passed` (`UNIT TESTED`)
  - `api-integration.test.ts`: `22 passed | 4 skipped` (`VERIFIED OFFLINE`, DB-disabled loopback `127.0.0.1:1`)
  - `reconciliation.test.ts`: `22 passed` (`UNIT TESTED`)
  - `provider-sync.repository.test.ts`: `16 passed` (`UNIT TESTED` + `SIMULATED`)
  - `station-identity-quarantine.test.ts`: `14 passed` (`UNIT TESTED`)
  - `licensing.test.ts`: `13 passed` (`UNIT TESTED`)
  - `migration-0003-live-trip.test.ts`: `10 passed` (`STATICALLY REVIEWED`)
  - `migration-0004-provider-sync-quarantine.test.ts`: `5 passed` (`STATICALLY REVIEWED`)
  - `station.repository.test.ts`: `3 passed` (`UNIT TESTED`)
- **Intentionally Skipped / Not Run (`DEFERRED TO OTHER PC`):**
  - `4` DB-gated tests inside `api-integration.test.ts` (`3` `/api/v1/stations` Phase 1 tests + `1` `/api/v1/auth/login` bad-credentials test) — require `SAFARAI_INTEGRATION_DB=1` and live PostgreSQL/PostGIS (`[BLOCKED]`).
  - [`backend/src/repositories/station.repository.integration.test.ts`](<../backend/src/repositories/station.repository.integration.test.ts>) (`9` DB tests) — not executed to respect offline DB-disabled restriction and 1.5 GB free RAM constraint.

---

## 8. Offline Verification vs Unverified PostgreSQL Behavior

- **Verified Offline (`VERIFIED OFFLINE` / `UNIT TESTED` / `STATICALLY REVIEWED` / `SIMULATED`):** TypeScript types, ESLint rules, zero callers of deprecated `createdCount`/`updatedCount`/`xmax`, `Prisma.sql` parameterization, ASCII key sorting, simulated partial-index & terminal-state semantics, DB-disabled `127.0.0.1:1` isolation in Vitest, and empirical input-validation defects (`#1` and `#2`).
- **Strictly Unverified (`NOT VERIFIED` / `DEFERRED TO OTHER PC`):** Live PostgreSQL 16 + PostGIS 3.4 execution of migrations `0001`–`0004` and `.down.sql` rollbacks, Prisma `$executeRaw` `ON CONFLICT ("dedup_key") WHERE "resolution_state" = 'PENDING_REVIEW'` execution and `affectedRows === 1` behavior, multi-connection MVCC concurrency/locking, and `SAFARAI_INTEGRATION_DB=1` live runs. *(Simulated tests do not prove PostgreSQL concurrency.)*

---

## 9. Correction Slice Necessity

**Yes — a small, focused correction slice (`Slice 2.5.28G`) is recommended** to patch the two confirmed medium input-validation defects before launching the next database-independent feature slice:
1. Normalize nullable `scanId` (`?.trim() || null`) inside `recordQuarantineBatch` and `buildQuarantineUpsertSql` (`provider-sync.repository.ts:135-147,386`).
2. Reject `%2f` decoded slashes in database paths after `decodeURIComponent` and block Neon `options` endpoint routing overrides (`target-guard.ts:131-152`).

---

## Final Decision

**`CONDITIONAL GO — SPECIFIC CORRECTION REQUIRED`**

*(Address the two documented defects — `scanId` nullable UUID normalization in `provider-sync.repository.ts` and post-decode `%2f` + `?options=` validation in `target-guard.ts` — in a small focused offline correction slice. No PostgreSQL migration readiness, database integration readiness, or production readiness is claimed here.)*
