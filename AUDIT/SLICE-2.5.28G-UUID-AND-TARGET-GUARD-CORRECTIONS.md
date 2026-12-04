# SafarAI — Slice 2.5.28G: Nullable UUID Handling & Target-Guard Bypass Corrections

> Historical engineering record. Findings, paths and test results reflect the snapshot below. See the [final release report](FINAL-SAFARAI-MAIN-READY-REPORT.md) for the later release candidate.

**Date / Time:** 2026-11-27 22:28–22:32 IST\
**Repository:** `E:\SafarAI`\
**Prior Audits Referenced:**\
- [`SLICE-2.5.28F-PROVIDER-SYNC-AND-TARGET-IDENTITY-AUDIT.md`](<SLICE-2.5.28F-PROVIDER-SYNC-AND-TARGET-IDENTITY-AUDIT.md>)
- [`SLICE-2.5.28E-MVCC-REMOVAL-AND-TARGET-CONTRACT.md`](<SLICE-2.5.28E-MVCC-REMOVAL-AND-TARGET-CONTRACT.md>)
**Safety Compliance:** Strictly offline execution — zero Docker/WSL/PostgreSQL/Redis starts, zero DB connections, zero migrations or rollback SQL executed, zero `.env` reads/prints/modifications, and zero Git staging/commits/branch mutations.

---

## 1. Fresh Git Baseline & Final Status

| Item | Before Slice 2.5.28G (`VERIFIED OFFLINE`) | After Slice 2.5.28G (`VERIFIED OFFLINE`) | Notes |
| --- | --- | --- | --- |
| **Branch** | `feat/ui-foundation` | `feat/ui-foundation` | Unchanged |
| **HEAD** | `d041d1251297187616aca1a5b07af46513eab0b1` | `d041d1251297187616aca1a5b07af46513eab0b1` | Unchanged |
| **Staged Index** | Clean (`0` staged) | Clean (`0` staged) | Verified via `git diff --cached --name-status` |
| **Worktree (`git status --short -uall`)** | `251` (`71 M`, `19 D`, `161 ??`) | `252` (`71 M`, `19 D`, `162 ??`) | `+1 ??` only: this report (changed code/test files already held `M` or `??`) |

---

## 2. Exact Files Changed

### Modified Existing Files (`4`)
1. [`backend/src/repositories/provider-sync.repository.ts`](<../backend/src/repositories/provider-sync.repository.ts>) *(pre-existing `??`)*
2. [`backend/src/repositories/provider-sync.repository.test.ts`](<../backend/src/repositories/provider-sync.repository.test.ts>) *(pre-existing `??`)*
3. [`backend/src/db/target-guard.ts`](<../backend/src/db/target-guard.ts>) *(pre-existing `M`)*
4. [`backend/src/db/target-guard.test.ts`](<../backend/src/db/target-guard.test.ts>) *(pre-existing `M`)*

### Created File (`1`)
5. [`AUDIT/SLICE-2.5.28G-UUID-AND-TARGET-GUARD-CORRECTIONS.md`](<SLICE-2.5.28G-UUID-AND-TARGET-GUARD-CORRECTIONS.md>) *(new `??`)*

---

## 3. Root Cause & Corrections Implemented

### A. Nullable Scan & Conflict UUID Normalization
- **Root Cause (`SLICE-2.5.28F` Defect #1):** `recordQuarantineBatch` normalized `conflictingStationId` (`?.trim() || null`) while passing `scanId` raw (`''` or `'   '`) into `buildQuarantineUpsertSql` (`"scan_id"` and `"last_scan_id"`), and `buildQuarantineUpsertSql` applied no normalization on either nullable UUID parameter, risking `SQLSTATE 22P02` (`"" ::uuid`) at PostgreSQL runtime.
- **Correction ([`provider-sync.repository.ts`](<../backend/src/repositories/provider-sync.repository.ts>)):**
  - Added single shared helper [`normalizeNullableUuidParam`](<../backend/src/repositories/provider-sync.repository.ts>) converting `undefined`, `null`, `''`, and whitespace-only strings to `null` while preserving trimmed non-empty strings (both valid UUIDs and malformed non-empty UUIDs so DB/validation errors stay loud).
  - Applied `normalizeNullableUuidParam` identically in both [`recordQuarantineBatch`](<../backend/src/repositories/provider-sync.repository.ts>) (`scanId: normalizedScanId`, `conflictingStationId`) and [`buildQuarantineUpsertSql`](<../backend/src/repositories/provider-sync.repository.ts>) (`scan_id`, `last_scan_id`, `conflicting_station_id`).
  - Preserved transaction wrapping, `Prisma.sql` parameterization, ASCII codepoint key sorting, partial unique index predicate `ON CONFLICT ("dedup_key") WHERE "resolution_state" = 'PENDING_REVIEW'`, resolved-row immutability, evidence merging, and error propagation.

### B. Encoded Database Path Validation
- **Root Cause (`SLICE-2.5.28F` Defect #2a):** `rawDbPath.includes('/')` ran on the undecoded URL pathname before `decodeURIComponent`, letting `/db%2fextra` and `/safarai%2fprod` decode slashes post-check and evade both single-segment validation and `PROD_DB_NAME_RE`.
- **Correction ([`target-guard.ts`](<../backend/src/db/target-guard.ts>)):**
  - Enforces `url.pathname.startsWith('/')` and non-empty single-segment raw path (`//db`, `/` and `''` rejected).
  - Strictly percent-decodes credentials (`username`, `password`) and pathname segment via `decodeUrlComponentStrict`.
  - Rejects any decoded forward slash (`0x2f`), backslash (`0x5c`), `DEL` (`0x7f`), or ASCII control character (`<= 0x1f`) in the decoded database name before trimming and checking non-empty identity.
  - Evaluates expanded `PROD_DB_NAME_RE` (`/(?:^|[._\s-])prod(?:uction)?(?:$|[._\s-])/i`) on the decoded `dbName` for both local and remote Neon targets without logging URLs, credentials, or query tokens.

### C. PostgreSQL `options` Query-Parameter Endpoint Override Rejection
- **Root Cause (`SLICE-2.5.28F` Defect #2b):** Query inspection only checked `host` and `hostaddr`, allowing `?options=endpoint%3Dep-...` (or repeated/malformed `options`) to pass alongside a benign URL hostname.
- **Correction ([`target-guard.ts`](<../backend/src/db/target-guard.ts>)):**
  - Added [`validateIntegrationQueryParams`](<../backend/src/db/target-guard.ts>): strictly percent-decodes every raw query key and value (`%ZZ` fails closed) and rejects **all** `host`, `hostaddr`, and `options` query parameters (`FORBIDDEN_INTEGRATION_QUERY_PARAMS`, case-insensitive after percent-decoding, never echoing parameter values).
- **Compatibility Consequence Documented:**
  - Rejecting **all** `?options=` parameters means disposable integration URLs (`DATABASE_URL` / `DIRECT_URL`) cannot pass libpq `options=...` flags (including legacy non-SNI Neon `options=endpoint=...` or ad-hoc `-c ...` GUC flags) until an explicit allowlisted requirement is documented. Ordinary Prisma/PostGIS/Neon query parameters (`?schema=public`, `?sslmode=require`, `?pgbouncer=true`) remain unaffected.

---

## 4. Regression Tests Added

- **[`provider-sync.repository.test.ts`](<../backend/src/repositories/provider-sync.repository.test.ts>) (`16` -> `21` passing tests):**
  - Parameterized `it.each([undefined, null, '', '   ', '\t\n'])` verifying `normalizeNullableUuidParam`, `recordQuarantineBatch`, and `buildQuarantineUpsertSql` bind `null` to `scan_id` (`values[1]`), `last_scan_id` (`values[2]`), and `conflicting_station_id` (`values[13]`).
  - Added explicit test proving valid UUIDs and malformed non-empty UUID strings (`'not-a-valid-scan-uuid'`, `'not-a-valid-conflict-uuid'`) are preserved unchanged rather than coerced to `null`.
- **[`target-guard.test.ts`](<../backend/src/db/target-guard.test.ts>) (`56` -> `72` passing tests):**
  - Added path-bypass cases: `/db%2fextra`, `/safarai%2fprod`, `/db%2Fextra`, `/db%5cextra`, `/safarai%2eprod`, empty paths (`postgresql://localhost:5432`, `//db`, `/%20%20`), alongside valid encoded ordinary DB names (`safarai%5ftest`).
  - Added `options` cases: raw `?options=endpoint=...`, encoded `?options=endpoint%3D...`, encoded key `?%6Fptions=...`, conflicting `options=endpoint=...` on matching host, repeated `?sslmode=require&options=...&options=...`, malformed `%ZZ` inside `options`, valueless `?options`, local `?options=-c ...`, and error secret-redaction checks.

---

## 5. Typecheck, Lint & Offline Test Results (`After Final Code Edit`)

| Check | Command | Exit Code | Totals / Notes | Classification |
| --- | --- | --- | --- | --- |
| **Typecheck** | `pnpm --filter @safarai/backend typecheck` (`tsc --noEmit`) | **`0`** | `0` errors | **VERIFIED OFFLINE** |
| **ESLint** | `pnpm --filter @safarai/backend lint` (`eslint src --ext .ts`) | **`0`** | `0` errors, `0` warnings | **VERIFIED OFFLINE** |
| **Vitest Bounded Offline** | `pnpm --filter @safarai/backend exec vitest run --minWorkers=1 --maxWorkers=2 src/db/target-guard.test.ts src/db/migration-0003-live-trip.test.ts src/db/migration-0004-provider-sync-quarantine.test.ts src/repositories/provider-sync.repository.test.ts src/repositories/station.repository.test.ts src/domain/charging/station-identity-quarantine.test.ts src/domain/charging/reconciliation.test.ts src/providers/charging/licensing.test.ts src/providers/charging/ocm.adapter.test.ts src/api-integration.test.ts` | **`0`** | **10 passed (10)** files \| **208 passed \| 4 skipped (212)** tests (`0` failed) | **UNIT TESTED** + **SIMULATED** + **VERIFIED OFFLINE** |

**Per-File Vitest Breakdown:**
- `src/db/target-guard.test.ts`: **72 passed**
- `src/providers/charging/ocm.adapter.test.ts`: **26 passed**
- `src/api-integration.test.ts` *(DB-disabled loopback `127.0.0.1:1` mode)*: **22 passed | 4 skipped** (`3` `/api/v1/stations` Phase 1 tests + `1` `/api/v1/auth/login` test skipped with `[BLOCKED]`)
- `src/domain/charging/reconciliation.test.ts`: **22 passed**
- `src/repositories/provider-sync.repository.test.ts`: **21 passed** *(simulated SQL state machine; does not verify PG runtime)*
- `src/domain/charging/station-identity-quarantine.test.ts`: **14 passed**
- `src/providers/charging/licensing.test.ts`: **13 passed**
- `src/db/migration-0003-live-trip.test.ts`: **10 passed** *(static SQL review)*
- `src/db/migration-0004-provider-sync-quarantine.test.ts`: **5 passed** *(static SQL review)*
- `src/repositories/station.repository.test.ts`: **3 passed**

**Intentionally Excluded (`DEFERRED TO OTHER PC`):** `src/repositories/station.repository.integration.test.ts` (`9` DB integration tests).

---

## 6. Remaining Database-Specific Validation Requirements (`[NOT VERIFIED]` / `[DEFERRED TO OTHER PC]`)

1. Forward execution of `0001`–`0004` and `.down.sql` rollbacks (`0003`, `0004`) against live PostgreSQL 16 + PostGIS 3.4 (with `>= 4 GB` free RAM per `SLICE-2.5.28B` Section 5).
2. Live PostgreSQL verification that Prisma 5.22.0 `$executeRaw` handles `${null}::uuid`, `ON CONFLICT ("dedup_key") WHERE "resolution_state" = 'PENDING_REVIEW'`, real multi-connection MVCC concurrency, and rejects malformed non-empty UUIDs (`SQLSTATE 22P02`) cleanly.
3. Live PostgreSQL `SAFARAI_INTEGRATION_DB=1` execution of `api-integration.test.ts` (`26/26`) and `station.repository.integration.test.ts` (`9/9`).

---

## Final Decision

**`GO`** *(cleared for broader **database-independent** feature verification and offline engineering slices; database runtime behavior, PostgreSQL concurrency, and PostGIS readiness remain unverified and deferred to an environment with disposable PostgreSQL 16 + PostGIS 3.4).*
