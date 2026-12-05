# SafarAI — Slice 2.5.28B: Offline Migration Integrity Audit & Deferred PostGIS Validation Preparation

**Date / Time:** 2026-11-27 20:16–20:26 IST  
**Repository:** `E:\SafarAI`  
**Audit Scope:** Strict read-only offline migration-chain audit, offline Prisma schema/DDL parity check, integration-test boundary review, engineering findings classification, and creation of a reproducible other-PC disposable PostgreSQL 16 + PostGIS 3.4 validation runbook.  
**Safety Compliance:** Zero Docker/WSL/PostgreSQL/Redis starts, zero DB connections, zero migrations executed, zero DB integration tests run, zero `.env` reads/prints/modifications, zero Git index/history/branch mutations, and zero source/SQL/schema edits.

---

## 1. Git Baseline (Before & After) & Repository Inventory

### 1.1 Baseline Drift Check vs Prompt Expectations (`[VERIFIED OFFLINE]`)

| Item | Previously Reported (Slice 2.5.28A) | Measured Before Slice 2.5.28B | Measured After Slice 2.5.28B | Notes |
| --- | --- | --- | --- | --- |
| **Branch** | `feat/ui-foundation` | `feat/ui-foundation` | `feat/ui-foundation` | Unchanged |
| **HEAD** | `b9f6c7fc5e7a32b9ee503b0c745bffda092a73b1` | `d041d1251297187616aca1a5b07af46513eab0b1` | `d041d1251297187616aca1a5b07af46513eab0b1` | Moved forward via 2 authorized commits: `29ca29c` (`chore(repo): update gitignore, npmrc and upgrade frontend to react 19`) and `d041d12` (`test(backend): align station list assertions and DEC-072 ev input tests`) |
| **Staged Index** | Clean (`0` staged) | Clean (`0` staged) | Clean (`0` staged) | Verified via `git diff --cached --name-status` |
| **Worktree (`git status --short -uall`)** | `247` (`71 M`, `19 D`, `157 ??`) | `242` (`67 M`, `19 D`, `156 ??`) | `243` (`67 M`, `19 D`, `157 ??`) | Delta is strictly this new report file (`+1 ??`) |

### 1.2 Prisma, Migration, Rollback & Database-Doc Inventory (`[VERIFIED OFFLINE]`)

- **Prisma Schema:** [`backend/prisma/schema.prisma`](file:///e:/SafarAI/backend/prisma/schema.prisma) (`581` lines, `15` enums, `14` models)
- **Migration Lock:** [`backend/prisma/migrations/migration_lock.toml`](file:///e:/SafarAI/backend/prisma/migrations/migration_lock.toml) (`provider = "postgresql"`)
- **Ordered Migration Directories:**
  1. [`0001_phase1_foundation/migration.sql`](file:///e:/SafarAI/backend/prisma/migrations/0001_phase1_foundation/migration.sql) (`489` lines)
  2. [`0002_trip_status/migration.sql`](file:///e:/SafarAI/backend/prisma/migrations/0002_trip_status/migration.sql) (`6` lines)
  3. [`0003_live_trip/migration.sql`](file:///e:/SafarAI/backend/prisma/migrations/0003_live_trip/migration.sql) (`88` lines, committed in `7d8573c`)
  4. [`0004_provider_sync_quarantine/migration.sql`](file:///e:/SafarAI/backend/prisma/migrations/0004_provider_sync_quarantine/migration.sql) (`298` lines, currently untracked `??` pending validation)
- **Manual Rollbacks (`backend/prisma/rollback/`):**
  - [`0003_live_trip.down.sql`](file:///e:/SafarAI/backend/prisma/rollback/0003_live_trip.down.sql) (`92` lines, committed in `7d8573c`)
  - [`0004_provider_sync_quarantine.down.sql`](file:///e:/SafarAI/backend/prisma/rollback/0004_provider_sync_quarantine.down.sql) (`81` lines, untracked `??`)
  - *(No `.down.sql` rollback scripts exist for `0001_phase1_foundation` or `0002_trip_status`.)*
- **Static Migration & Guard Tests + DB Tooling:**
  - [`migration-0003-live-trip.test.ts`](file:///e:/SafarAI/backend/src/db/migration-0003-live-trip.test.ts), [`migration-0004-provider-sync-quarantine.test.ts`](file:///e:/SafarAI/backend/src/db/migration-0004-provider-sync-quarantine.test.ts)
  - [`target-guard.ts`](file:///e:/SafarAI/backend/src/db/target-guard.ts), [`target-guard.test.ts`](file:///e:/SafarAI/backend/src/db/target-guard.test.ts), [`phase1-db.ts`](file:///e:/SafarAI/backend/src/db/phase1-db.ts), [`prisma.ts`](file:///e:/SafarAI/backend/src/db/prisma.ts), [`db-logging.ts`](file:///e:/SafarAI/backend/src/db/db-logging.ts), [`seed.demo.ts`](file:///e:/SafarAI/backend/src/db/seed.demo.ts)
  - [`vitest.config.ts`](file:///e:/SafarAI/backend/vitest.config.ts), [`station.repository.integration.test.ts`](file:///e:/SafarAI/backend/src/repositories/station.repository.integration.test.ts), [`api-integration.test.ts`](file:///e:/SafarAI/backend/src/api-integration.test.ts)
- **Database Setup Documentation Reviewed:** [`docker-compose.yml`](file:///e:/SafarAI/docker-compose.yml), [`README.md`](file:///e:/SafarAI/README.md#L175-L240), [`.env.example`](file:///e:/SafarAI/.env.example), [`backend/.env.example`](file:///e:/SafarAI/backend/.env.example), [`DOCS/DATA-SOURCES.md`](file:///e:/SafarAI/DOCS/DATA-SOURCES.md#L180-L246), [`DOCS/MEMORY.md`](file:///e:/SafarAI/DOCS/MEMORY.md#L36-L65), [`DOCS/ARCHITECTURE.md`](file:///e:/SafarAI/DOCS/ARCHITECTURE.md#L540-L1080), [`AUDIT/LIVE-TRIP-AUDIT.md`](file:///e:/SafarAI/AUDIT/LIVE-TRIP-AUDIT.md), [`AUDIT/SLICE-2.5.28A-DISPOSABLE-POSTGIS-READINESS.md`](file:///e:/SafarAI/AUDIT/SLICE-2.5.28A-DISPOSABLE-POSTGIS-READINESS.md).

---

## 2. Phase B — Offline Migration-Chain Audit (`0001` → `0002` → `0003` → `0004`)

### 2.1 Dependency Order & Sequential Integrity (`[STATICALLY REVIEWED]`)

| Step | Migration | Depends On Before Execution | Creates / Alters | Ordering & Atomicity Assessment |
| --- | --- | --- | --- | --- |
| 1 | `0001_phase1_foundation` | Empty PostgreSQL 16 DB with `postgis` binary extension available | `CREATE EXTENSION IF NOT EXISTS "postgis"`; 9 enums (`UserRole`..`SosStatus`); 14 tables (`fleets`, `users`, `sessions`, `vehicles`, `charging_stations`, `station_connectors`, `station_availabilities`, `routes`, `places`, `charging_sessions`, `trips`, `battery_health_logs`, `station_reviews`, `sos_requests`); 31 indexes (incl. 3 GiST); 20 FKs; function `safarai_sync_point_location()`; 2 triggers; 6 `CHECK`s | Extension precedes `geography(Point,4326)` / `geography(LineString,4326)` columns (`charging_stations`:L102, `routes`:L170, `places`:L194) and `USING GIST` indexes (L320, L344, L347). All enums precede table creation. All parent tables/PKs precede `ALTER TABLE ... ADD CONSTRAINT ... FOREIGN KEY` (L389–L446). Function `safarai_sync_point_location()` (L454–L459) precedes trigger bindings (L461–L467). Note: `0001` omits outer `BEGIN; ... COMMIT;` (relying on Prisma's single-script execution / default behavior). |
| 2 | `0002_trip_status` | `0001` (`trips` table) | `CREATE TYPE "TripStatus"` (L2); `ALTER TABLE "trips" ADD COLUMN "status" "TripStatus" NOT NULL DEFAULT 'DRAFT'` (L5) | Enum created before `ALTER TABLE "trips"`. Safe additive backfill via `DEFAULT 'DRAFT'`. |
| 3 | `0003_live_trip` | `0001` + `0002` (`trips`, `trips.status`, `trips.created_at`) | Explicit `BEGIN; ... COMMIT;`; `DO $$` preflight refusing `> 1` `ACTIVE`/`PAUSED` trip per `user_id`; drops `NOT NULL` on `vehicle_id` and 7 metrics; adds 13 lifecycle/location/`updated_at` columns; `UPDATE "trips" SET "updated_at" = "created_at"`; unique `trips_source_intent_id_key`, `trips_user_id_status_idx`, partial unique `trips_one_live_trip_per_user`; 5 `CHECK`s | `status` referenced at L30, L67–L68, L86 is guaranteed by `0002`. `created_at` referenced at L63 is guaranteed by `0001`:L243. New columns are added BEFORE indexes/constraints reference them. Non-idempotent DDL (`no IF NOT EXISTS`) so drift fails loudly. |
| 4 | `0004_provider_sync_quarantine` | `0001` (`charging_stations`, `ProviderSourceType`, `StationStatus`, index `charging_stations_provider_provider_station_id_key`, schema table check) | Explicit `BEGIN; ... COMMIT;`; 4-step `DO $$` preflight; 5 new enums; 6 columns + 1 index + 2 `CHECK`s on `charging_stations`; table `provider_sync_scans` + 2 indexes + 2 `CHECK`s; table `station_quarantine_records` + 8 indexes (1 partial unique) + 2 `CHECK`s + 3 FKs (`11` total `0004` indexes) | All 5 enums (L76–L119) precede `charging_stations` (L124) and the 2 new tables (L156, L233, L236). Preflight validates index `charging_stations_provider_provider_station_id_key` (`0001`:L329) in `current_schema()` and ensures zero asymmetric/unnormalized/duplicate rows before `ALTER TABLE "charging_stations" ADD CONSTRAINT ...`. Both `charging_stations` and `provider_sync_scans` exist with PKs before `station_quarantine_records` adds its 3 nullable FKs (`ON DELETE SET NULL ON UPDATE CASCADE`). |

### 2.2 Specific Invariant & Semantic Checks (`[STATICALLY REVIEWED]`)

1. **Provider Identity Uniqueness (`charging_stations`):**
   - `0001`:L329 creates `CREATE UNIQUE INDEX "charging_stations_provider_provider_station_id_key" ON "charging_stations"("provider", "provider_station_id");` (matching `@@unique([provider, providerStationId])` in [`schema.prisma`](file:///e:/SafarAI/backend/prisma/schema.prisma#L263)).
   - Because PostgreSQL default B-tree unique indexes treat `NULL` values as distinct (`NULLS DISTINCT`), arbitrary numbers of manual/admin/legacy `(NULL, NULL)` rows coexist without conflict, while any duplicate non-null `(provider, provider_station_id)` is rejected at the database layer.
2. **Null & Blank Provider Identity Handling (`0004` + TS boundary):**
   - `0004` preflight (L34–L62) refuses if `("provider" IS NULL) <> ("provider_station_id" IS NULL)`, if either trimmed string is `''`, if `"provider" <> lower(btrim("provider"))`, if `"provider_station_id" <> btrim("provider_station_id")`, or if normalized pairs duplicate.
   - `0004`:L133–L145 adds `CHECK "charging_stations_provider_identity_pair"` enforcing that exact pair/trim/lowercase/non-empty invariant for all future inserts/updates. (Matches [`station-identity.ts`](file:///e:/SafarAI/backend/src/domain/charging/station-identity.ts#L42-L85), which adds a stricter slug regex `/^[a-z0-9][a-z0-9_-]{0,49}$/` in TS.)
   - Neither [`station.service.ts`](file:///e:/SafarAI/backend/src/services/station.service.ts#L478-L501) (`createStation`) nor [`seed.demo.ts`](file:///e:/SafarAI/backend/src/db/seed.demo.ts#L244-L269) sets `provider` or `providerStationId`, so existing admin/demo rows default cleanly to `(NULL, NULL)`.
3. **Scan-Kind Restrictions & Completeness Invariant (`provider_sync_scans`):**
   - `0004`:L197–L218 (`CHECK "provider_sync_scans_completed_state"`) guarantees `"is_complete" = true` can NEVER be persisted unless `"outcome" = 'COMPLETED'`, `"completed_at" IS NOT NULL`, `"reached_end" = true`, `"pages_fetched" > 0`, `"pages_failed" = 0`, `"failure_category" IS NULL`, `"failure_detail" IS NULL`, AND either `"scan_kind" = 'INCREMENTAL_DELTA'` OR (`"scan_kind" = 'FULL_SNAPSHOT'`, `"started_from_beginning" = true`, `"cursor_in" IS NULL OR "cursor_in" IN ('', '0')`).
   - Thus `BOUNDED_SAMPLE` is permanently prevented by PostgreSQL from ever being marked `is_complete = true`, while `BOUNDED_SAMPLE` finishing cleanly with `outcome = 'COMPLETED', is_complete = false` remains valid. *(See MEDIUM Finding #4 regarding `''` in `failureCategory` inside `ProviderSyncRepository.finishScan`.)*
4. **Full-Snapshot Reconciliation Eligibility:**
   - Enforced at the domain/repository boundary ([`reconciliation.ts`](file:///e:/SafarAI/backend/src/domain/charging/reconciliation.ts#L81-L103), [`provider-sync.repository.ts`](file:///e:/SafarAI/backend/src/repositories/provider-sync.repository.ts#L69-L178)): `INCREMENTAL_DELTA` (even with `isComplete: true`), `BOUNDED_SAMPLE`, partial, failed, or non-start scans never trigger missing-station increments. Soft deactivation requires BOTH `>= 3` consecutive complete `FULL_SNAPSHOT` misses AND `>= 14` elapsed days (`reconciliation.ts`:L56-L59, L246-L266).
5. **Quarantine Deduplication & Resolution Immutability (`station_quarantine_records`):**
   - `0004`:L247–L249 creates partial unique index `station_quarantine_records_open_dedup_key_idx` on `("dedup_key") WHERE "resolution_state" = 'PENDING_REVIEW'`.
   - `0004`:L272–L281 creates `CHECK "station_quarantine_records_occurrence_count_positive"` (`>= 1`) and `CHECK "station_quarantine_records_resolution_consistency"` (`PENDING_REVIEW` <-> `resolved_at IS NULL`; all terminal states <-> `resolved_at IS NOT NULL`).
   - Raw coordinates are stored as plain nullable `DOUBLE PRECISION` (`0004`:L231–L232), avoiding `geography(Point,4326)` / `charging_stations_lat_lng_range` rejections when capturing corrupted upstream lat/lng payloads. *(See MEDIUM Finding #3 regarding concurrency in `ProviderSyncRepository.recordQuarantineBatch`.)*
6. **Foreign-Key Delete/Update Behavior:**
   - `station_quarantine_records` has 3 nullable UUID FK columns (`scan_id`, `last_scan_id` -> `provider_sync_scans.id`; `conflicting_station_id` -> `charging_stations.id`), all configured `ON DELETE SET NULL ON UPDATE CASCADE` (`0004`:L283–L296), preserving quarantine audit rows if a scan or conflicting station is ever removed. All 19 `0001` FKs have consistent column nullability (`ON DELETE SET NULL` targets nullable FK columns; `ON DELETE CASCADE` targets child ownership links).
7. **Protected Manual/Admin-Owned Stations & Soft Deactivation:**
   - `0004` executes **zero** `UPDATE` or `DELETE` statements on `charging_stations`; all 6 new columns take conservative defaults (`reconciliation_state = 'ACTIVE'`, `missed_scan_count = 0`, timestamps `NULL`).
   - Protection of `adminUserId !== null`, `(null, null)` / `MANUAL_VERIFIED`, `lastVerifiedAt !== null`, higher `SOURCE_TRUST_RANK` records, and manually `OFFLINE` stations is enforced in [`reconciliation.ts`](file:///e:/SafarAI/backend/src/domain/charging/reconciliation.ts#L130-L167) and [`provider-sync.repository.ts`](file:///e:/SafarAI/backend/src/repositories/provider-sync.repository.ts#L308-L372) query `WHERE` predicates (never physical `DELETE`; soft deactivation sets `status = 'OFFLINE'`, `reconciliation_state = 'SOFT_DEACTIVATED'`, `soft_deactivated_at`). *(See LOW Finding #6.)*
8. **PostgreSQL & PostGIS Syntax / `search_path`:**
   - DDL uses standard PostgreSQL 16 syntax (`UUID`, `TIMESTAMPTZ`, `JSONB`, `DOUBLE PRECISION`, `CREATE TYPE ... AS ENUM`, `DO $$ ... END $$;`, `btrim`, `lower`, `current_schema()`, `pg_indexes`, partial `UNIQUE INDEX`, `USING GIST`).
   - PostGIS trigger `safarai_sync_point_location()` (`0001`:L454–L459) calls `ST_SetSRID(ST_MakePoint(...), 4326)::geography`, assuming PostGIS is installed in a schema on the connection's `search_path`.

### 2.3 Prisma Schema vs SQL Migration Chain Parity (`[VERIFIED OFFLINE]` via `prisma migrate diff`)

Comparing Prisma 5.22.0's offline DDL output (`prisma migrate diff --from-empty --to-schema-datamodel backend/prisma/schema.prisma --script`, exit `0`) against cumulative SQL (`0001 + 0002 + 0003 + 0004`):

- **100% Exact Parity (Prisma-expressible objects):**
  - Extension `"postgis"`, all `15` enum types & values, all `16` tables (`14` from `0001`–`0003` + `provider_sync_scans` + `station_quarantine_records`), all columns/types/nullability/defaults, all standard/unique/GIST indexes (matching names & `DESC` sort orders), and all `23` foreign keys (`20` in `0001` + `3` in `0004`).
- **Expected Raw-SQL Omissions from Prisma AST (intentionally documented in migrations & `schema.prisma`):**
  - `0001`: `safarai_sync_point_location()` PL/pgSQL function, `charging_stations_sync_location` & `places_sync_location` triggers, and `6` `CHECK` constraints (`charging_stations_lat_lng_range`, `places_lat_lng_range`, `charging_stations_reliability_range`, `station_connectors_values_positive`, `station_availabilities_counts_valid`, `routes_values_valid`).
  - `0003`: partial unique index `trips_one_live_trip_per_user` and `5` `CHECK` constraints on `trips`.
  - `0004`: partial unique index `station_quarantine_records_open_dedup_key_idx` and `6` `CHECK` constraints (`charging_stations_provider_identity_pair`, `charging_stations_missed_scan_nonnegative`, `provider_sync_scans_counts_nonnegative`, `provider_sync_scans_completed_state`, `station_quarantine_records_occurrence_count_positive`, `station_quarantine_records_resolution_consistency`).

### 2.4 Rollback Script Integrity (`[STATICALLY REVIEWED]`)

- [`0003_live_trip.down.sql`](file:///e:/SafarAI/backend/prisma/rollback/0003_live_trip.down.sql): Runs inside one `BEGIN; ... COMMIT;`. Preflight before any DDL refuses if any trip holds live-trip lifecycle columns, holds NULL metrics/`vehicle_id` (cannot fit `0002` `NOT NULL`), or lacks a finished `_prisma_migrations` record for `0003_live_trip`. Drops only `0003` constraints/indexes/columns, restores `0002` `NOT NULL`, deletes `0003_live_trip` from `_prisma_migrations`.
- [`0004_provider_sync_quarantine.down.sql`](file:///e:/SafarAI/backend/prisma/rollback/0004_provider_sync_quarantine.down.sql): Runs inside one `BEGIN; ... COMMIT;`. Preflight before any DDL refuses if `provider_sync_scans` > 0, `station_quarantine_records` > 0, any `charging_stations` row holds non-default `0004` metadata, or `_prisma_migrations` has no finished `0004_provider_sync_quarantine` record. Drops `station_quarantine_records` FKs/CHECKs/indexes/table -> `provider_sync_scans` CHECKs/indexes/table -> `charging_stations` `0004` CHECKs/index/6 columns -> 5 `0004` enum types -> `_prisma_migrations` record.
- **Confirmed:** Neither rollback touches any `0001`/`0002` table, column, trigger, CHECK, or index (`charging_stations_provider_provider_station_id_key` stays untouched). Notice both rollbacks **require** Prisma's `_prisma_migrations` table to exist (i.e., migrations applied via `prisma migrate deploy`, not raw standalone `psql -f` on an uninitialized DB).

---

## 3. Phase C — Offline Prisma CLI Audit (`[VERIFIED OFFLINE]` / `[DEFERRED TO OTHER PC]`)

Inspected installed Prisma (`5.22.0`, `@prisma/client 5.22.0`, schema engine `605197351a3c8bdd595af2d2a9bc3025bca48ea2`) via `--version` and `--help` before executing any subcommand:

| Prisma CLI Command | `--help` DB Requirement | Action Taken in Slice 2.5.28B | Classification |
| --- | --- | --- | --- |
| `prisma --version`, `--help` | None | Executed | **VERIFIED OFFLINE** |
| `prisma validate --schema ...` | Offline schema syntax/relation validation (run with loopback `:1` dummy URLs in `BypassSandbox: false`) | Executed (`EXIT 0`: valid) | **VERIFIED OFFLINE** |
| `prisma migrate diff --from-empty --to-schema-datamodel ... --script` | `--from-empty` + `--to-schema-datamodel` operate strictly on empty model + `.prisma` file; `--help` notes shadow DB is ONLY for `--from-migrations`/`--to-migrations` (run with `:1` dummy URLs in no-network sandbox) | Executed (`EXIT 0`, verified full SQL parity) | **VERIFIED OFFLINE** |
| `prisma generate` | Offline client generation from `schema.prisma` (already current per `tsc --noEmit`) | Inspected `--help`; skipped unnecessary write | **STATICALLY REVIEWED** |
| `prisma format` | Help shows no `--check` flag (`format` rewrites `schema.prisma` in-place) | Inspected `--help`; NOT run | **STATICALLY REVIEWED** |
| `prisma migrate diff --from-migrations ... --shadow-database-url ...` | `--help` explicitly requires `--shadow-database-url` (PostgreSQL connection) | NOT executed | **DEFERRED TO OTHER PC** |
| `prisma migrate dev / deploy / reset / status / db push / pull` | Require live PostgreSQL target | NOT executed | **DEFERRED TO OTHER PC** |

---

## 4. Phase D — Integration-Test Boundary Audit (`[VERIFIED OFFLINE]` + `[STATICALLY REVIEWED]`)

### 4.1 Guard Mechanism Behavior
1. **Default Unit-Run Quarantine ([`backend/vitest.config.ts`](file:///e:/SafarAI/backend/vitest.config.ts#L6-L38)):** When `SAFARAI_INTEGRATION_DB` is not `'1'`, `vitest.config.ts` overrides `DATABASE_URL` and `DIRECT_URL` with `'postgresql://db-disabled@127.0.0.1:1/safarai_tests_db_disabled'` and sets `SAFARAI_INTEGRATION_DB: ''` BEFORE `dotenv` runs, preventing accidental DB probes or `backend/.env` fallback during `pnpm test`.
2. **Opt-In DB Gating:**
   - [`station.repository.integration.test.ts`](file:///e:/SafarAI/backend/src/repositories/station.repository.integration.test.ts#L16-L64): Skips entire suite when `SAFARAI_INTEGRATION_DB !== '1'`. When opted in, `beforeAll` calls `assertIntegrationTarget(process.env)` before instantiating `PrismaClient` and flips `guarded = true`; `afterAll` deletes only `sourceName = 'integration-test'` rows and only when `guarded === true`. Does **not** load `dotenv`, so unset `DATABASE_URL` fails closed.
   - [`api-integration.test.ts`](file:///e:/SafarAI/backend/src/api-integration.test.ts#L39-L72): Checks `SAFARAI_INTEGRATION_DB === '1'` before running `assertIntegrationTarget(process.env)` and probing `to_regclass('public.station_connectors')` / `to_regclass('public.users')`. *(See HIGH Finding #1 for `dotenv` import-ordering flaw.)*
3. **Phase 1 CLI Guard ([`phase1-db.ts`](file:///e:/SafarAI/backend/src/db/phase1-db.ts)):** Explicitly refuses non-Neon hosts or mismatched `SAFARAI_PHASE1_ENDPOINT` (requires both `DATABASE_URL` and direct non-pooler `DIRECT_URL`, plus shell `SAFARAI_PHASE1_RESET_CONFIRM` for `reset`).
4. **Target-Guard Logic ([`target-guard.ts`](file:///e:/SafarAI/backend/src/db/target-guard.ts#L101-L128)):** `23` unit tests pass, confirming `assertPhase1Target`, `assertResetConfirmed`, and credential redaction in errors.

### 4.2 Identified Weaknesses & Coverage Gaps
- **Weakness 1 (`api-integration.test.ts` + `target-guard.ts`):** `dotenv.config()` runs during ESM import of `./app.js` before `assertIntegrationTarget`; `assertIntegrationTarget` ignores `DIRECT_URL`; and `SAFARAI_PHASE1_ENDPOINT` in `backend/.env` authorizes the shared Phase 1 dev Neon DB inside `assertIntegrationTarget` despite docs forbidding integration tests on that DB *(Detailed in Finding #1 [HIGH])*.
- **Weakness 2 (Zero Live DB Integration Tests for `0003` & `0004`):** `station.repository.integration.test.ts` tests `0001` only (`location` trigger, GiST indexes, `lat_lng_range`, `station_connectors_values_positive`, `station_availabilities_counts_valid`). Neither `0003` nor `0004` (`ProviderSyncRepository`, partial unique indexes, `CHECK` constraints, nor `0003`/`0004` `.down.sql` execution) has a single PostgreSQL integration test yet *(Detailed in Finding #2 [HIGH])*.
- **Weakness 3 (Static-Only Rollback Tests):** `migration-0003-live-trip.test.ts` (`10` tests) and `migration-0004-provider-sync-quarantine.test.ts` (`5` tests) inspect SQL strings via `readFileSync` and regexes; they do not validate runtime PostgreSQL execution, dependency order, or empty/populated refusal checks.

---

## 5. Phase E — Reproducible Other-PC Disposable Database Validation Runbook *(NOT EXECUTED HERE — DEFERRED TO OTHER PC)*

> **CRITICAL SAFETY RULE:** Do **NOT** edit `backend/.env`. Pass `DATABASE_URL`, `DIRECT_URL`, and `SAFARAI_INTEGRATION_DB` **strictly in the temporary shell session** targeting the brand-new local disposable database only. Never run `phase1-db.ts` for this validation (it reads `backend/.env` and targets Neon).

### A. Environment Requirements

| Component | Exact Requirement / Target |
| --- | --- |
| **OS** | Linux (Ubuntu 22.04+/Debian with Docker Engine or native PostgreSQL 16 + PostGIS 3.4) OR Windows 10/11 64-bit with Docker Desktop (WSL2 backend) |
| **Database Engine** | **PostgreSQL `16` + PostGIS `3.4`** (`postgis/postgis:16-3.4-alpine` from [`docker-compose.yml`](file:///e:/SafarAI/docker-compose.yml#L5)) |
| **Runtime & Toolchain** | **Node.js `24.22.1`** (`.nvmrc`, `engines >=24 <25`), **pnpm `11.22.0`**, **Prisma CLI & `@prisma/client` `5.22.0`** (installed via `pnpm install --frozen-lockfile`) |
| **Recommended Free RAM** | **>= 4 GB available RAM** recommended (8–16 GB host machine); if using Windows + Docker Desktop WSL2, cap VM safely via `%USERPROFILE%\.wslconfig` (`[wsl2] memory=2048MB` minimum, `4096MB` comfortable) |
| **Free Disk Space** | **>= 8 GB free** (`~1–1.5 GB` for `postgis/postgis:16-3.4-alpine` layers + temp DB volume + monorepo `node_modules` / build output) |
| **Network Ports** | Isolated local loopback binding **`127.0.0.1:5433`** (avoids any conflict with default `5432`); Vitest itself pins `REDIS_URL` to `redis://127.0.0.1:1` (`vitest.config.ts:36`) so no Redis instance is required for DB integration tests |
| **Required Shell Environment Variables (names only — no real/prod secrets)** | `DATABASE_URL` (pointing to `127.0.0.1:5433/safarai_validate_disposable`), `DIRECT_URL` (identical local disposable URL — **mandatory** so Prisma CLI never falls back to `backend/.env`!), `SAFARAI_INTEGRATION_DB` (`1` only during integration test runs) |

---

### B. Isolated Disposable Database Setup & Identity Verification

Start a **brand-new ephemeral** container bound strictly to loopback `127.0.0.1:5433` (disposable `--rm`, isolated container name & database name):

**Bash (Linux / macOS / Git Bash):**
```bash
# 1. Start isolated disposable PostgreSQL 16 + PostGIS 3.4 container (local-only temp password)
docker run --rm -d \
  --name safarai-disposable-pg16 \
  -e POSTGRES_USER=safarai_val \
  -e POSTGRES_PASSWORD=local_disposable_pw \
  -e POSTGRES_DB=safarai_validate_disposable \
  -p 127.0.0.1:5433:5432 \
  postgis/postgis:16-3.4-alpine

# Wait until ready
until docker exec safarai-disposable-pg16 pg_isready -U safarai_val -d safarai_validate_disposable; do sleep 1; done

# 2. Scope shell env vars strictly to this terminal (NEVER edit backend/.env)
export DATABASE_URL="postgresql://safarai_val:local_disposable_pw@127.0.0.1:5433/safarai_validate_disposable?schema=public"
export DIRECT_URL="postgresql://safarai_val:local_disposable_pw@127.0.0.1:5433/safarai_validate_disposable?schema=public"
```

**PowerShell (Windows):**
```powershell
docker run --rm -d `
  --name safarai-disposable-pg16 `
  -e POSTGRES_USER=safarai_val `
  -e POSTGRES_PASSWORD=local_disposable_pw `
  -e POSTGRES_DB=safarai_validate_disposable `
  -p 127.0.0.1:5433:5432 `
  postgis/postgis:16-3.4-alpine

docker exec safarai-disposable-pg16 pg_isready -U safarai_val -d safarai_validate_disposable

$env:DATABASE_URL = "postgresql://safarai_val:local_disposable_pw@127.0.0.1:5433/safarai_validate_disposable?schema=public"
$env:DIRECT_URL   = "postgresql://safarai_val:local_disposable_pw@127.0.0.1:5433/safarai_validate_disposable?schema=public"
```

**Mandatory Pre-Flight Database Identity & Emptiness Proof (MUST run before any Prisma command):**
```bash
docker exec -i safarai-disposable-pg16 psql -v ON_ERROR_STOP=1 -U safarai_val -d safarai_validate_disposable <<'SQL'
SELECT
  current_database() AS db_name,
  current_user       AS db_user,
  inet_server_port() AS server_port,
  version()          AS pg_version;

SELECT COUNT(*) AS public_table_count
FROM pg_tables
WHERE schemaname = 'public'
  AND tablename <> 'spatial_ref_sys';
SQL
```
Confirm: `db_name = safarai_validate_disposable`, `server_port` inside container = `5432` (host `127.0.0.1:5433`), PostgreSQL `16.x`, and `public_table_count = 0` (`spatial_ref_sys` is PostGIS's built-in table if PostGIS pre-enabled in template).

*(Create a **second independent empty database** for rollback testing so forward & rollback validation never pollute each other, or spin a fresh container:)*
```bash
docker exec -i safarai-disposable-pg16 createdb -U safarai_val safarai_validate_rollback
```

---

### C. Step-by-Step Migration, PostGIS, Parity & Rollback Validation

Run from repository root (`SafarAI/`) with `DATABASE_URL` and `DIRECT_URL` exported:

#### Step C1 — Install Dependencies & Apply Full Chain (`0001` → `0004`) via Prisma
```bash
pnpm install --frozen-lockfile
pnpm --filter @safarai/backend db:generate
pnpm --filter @safarai/backend exec prisma migrate status
pnpm --filter @safarai/backend exec prisma migrate deploy
pnpm --filter @safarai/backend exec prisma migrate status
```
*Expected:* Before deploy, Prisma reports 4 pending migrations (`0001_phase1_foundation`, `0002_trip_status`, `0003_live_trip`, `0004_provider_sync_quarantine`). `prisma migrate deploy` applies all 4 sequentially cleanly. Final `prisma migrate status` reports `Database schema is up to date!`.

#### Step C2 — Verify Shadow-DB Parity (`prisma migrate diff --from-migrations --to-schema-datamodel`)
Using a 3rd empty scratch DB (`safarai_shadow_diff`) as shadow DB:
```bash
docker exec -i safarai-disposable-pg16 createdb -U safarai_val safarai_shadow_diff
pnpm --filter @safarai/backend exec prisma migrate diff \
  --from-migrations backend/prisma/migrations \
  --to-schema-datamodel backend/prisma/schema.prisma \
  --shadow-database-url "postgresql://safarai_val:local_disposable_pw@127.0.0.1:5433/safarai_shadow_diff?schema=public" \
  --exit-code
```
*Expected:* Exit code `0` (empty diff: Prisma-expressible schema matches migrations `0001`–`0004` identically).

#### Step C3 — Inspect PostgreSQL Catalog, PostGIS, Tables, Indexes, CHECKs & FKs
```bash
docker exec -i safarai-disposable-pg16 psql -v ON_ERROR_STOP=1 -U safarai_val -d safarai_validate_disposable <<'SQL'
-- 1. PostGIS extension & version (expected: postgis 3.4.x)
SELECT extname, extversion FROM pg_extension WHERE extname = 'postgis';

-- 2. Prisma migration records (expected: 4 rows, all finished_at NOT NULL, rolled_back_at IS NULL)
SELECT migration_name, finished_at IS NOT NULL AS applied, rolled_back_at
FROM "_prisma_migrations"
ORDER BY started_at;

-- 3. Expected 16 tables + spatial_ref_sys
SELECT tablename
FROM pg_tables
WHERE schemaname = 'public'
ORDER BY tablename;

-- 4. Verify raw-SQL partial unique indexes, GiST indexes, and triggers (0001, 0003, 0004)
SELECT indexname, indexdef
FROM pg_indexes
WHERE schemaname = 'public'
  AND indexname IN (
    'charging_stations_location_idx',
    'routes_geometry_idx',
    'places_location_idx',
    'charging_stations_provider_provider_station_id_key',
    'charging_stations_provider_reconciliation_state_idx',
    'trips_one_live_trip_per_user',
    'station_quarantine_records_open_dedup_key_idx'
  )
ORDER BY indexname;

SELECT tgname, relname
FROM pg_trigger t
JOIN pg_class c ON c.oid = t.tgrelid
WHERE NOT t.tgisinternal
ORDER BY relname, tgname;

-- 5. Verify CHECK constraints across charging_stations, trips, provider_sync_scans, station_quarantine_records
SELECT conrelid::regclass AS table_name, conname, pg_get_constraintdef(oid)
FROM pg_constraint
WHERE contype = 'c'
  AND connamespace = 'public'::regnamespace
ORDER BY 1, 2;

-- 6. Verify 0004 Foreign Keys (ON DELETE SET NULL = 'n', ON UPDATE CASCADE = 'c')
SELECT conname, confrelid::regclass AS ref_table, confdeltype, confupdtype
FROM pg_constraint
WHERE contype = 'f'
  AND conrelid = 'station_quarantine_records'::regclass
ORDER BY conname;
SQL
```

#### Step C4 — Behavioral SQL Checks for `0003` & `0004` Constraints (Run inside Rollback Transactions!)
Run negative & positive runtime tests wrapped in `BEGIN; ... ROLLBACK;` (inside `safarai_validate_disposable` or a copy) so every PostgreSQL invariant is proven at runtime without leaving dirt:
1. **`0003` partial unique & location/metric checks:** Verify two `(ACTIVE)` trips for the same user fail with SQLSTATE `23505` (`trips_one_live_trip_per_user`), while completed/planned trips coexist; verify setting `last_latitude` while `status = 'COMPLETED'` fails `trips_last_location_only_while_live` (`23514`); verify nullable metrics accept `NULL`.
2. **`0004` manual station preservation & identity checks:** Insert two `(NULL, NULL)` manual `charging_stations` rows (`MANUAL_VERIFIED`, `admin_user_id` populated) -> succeeds; verify `('open_charge_map', NULL)` half-null, `('OCM', '1')` uppercase, and `('ocm', '')` empty fail `charging_stations_provider_identity_pair` (`23514`); verify duplicate `('open_charge_map', '487809')` fails `charging_stations_provider_provider_station_id_key` (`23505`).
3. **`0004` scan-kind CHECKs:** Verify inserting `'BOUNDED_SAMPLE'` with `is_complete = true` fails `provider_sync_scans_completed_state` (`23514`), whereas `BOUNDED_SAMPLE` + `outcome = 'COMPLETED'` + `is_complete = false` succeeds; verify `FULL_SNAPSHOT` with `cursor_in = '103604'` and `is_complete = true` fails; verify valid complete `FULL_SNAPSHOT` (`cursor_in = '0'`, `started_from_beginning = true`, `reached_end = true`, `pages_fetched > 0`, `pages_failed = 0`) succeeds.
4. **`0004` quarantine partial unique index & resolution consistency:** Insert two `PENDING_REVIEW` rows with identical `dedup_key` -> second fails `station_quarantine_records_open_dedup_key_idx` (`23505`); transition first row to `RESOLVED_NEW_STATION` (`resolved_at = NOW()`) -> verify inserting a new `PENDING_REVIEW` row with the same `dedup_key` succeeds without disturbing the resolved row; verify `PENDING_REVIEW` with non-null `resolved_at` fails `station_quarantine_records_resolution_consistency` (`23514`).

#### Step C5 — Reproducible Rollback Verification (On Independent Second DB `safarai_validate_rollback`)
1. Deploy `0001`–`0004` cleanly onto `safarai_validate_rollback`.
2. **Populated refusal check:** Insert a temporary `provider_sync_scans` row (`BEGIN` rollback check or insert + run `.down.sql` expecting failure): run `psql -v ON_ERROR_STOP=1 -f backend/prisma/rollback/0004_provider_sync_quarantine.down.sql` and confirm it **aborts** (`0004 rollback refused: 1 provider_sync_scans row(s) exist`) leaving all `0004` tables intact. Delete the temporary row; test refusal again when a `charging_stations` row has `reconciliation_state <> 'ACTIVE'`; clean that test row.
3. **Clean rollback & re-deploy check:** On empty-of-`0004`-data `safarai_validate_rollback`, insert a pre-existing manual `(NULL, NULL)` `charging_stations` row first, then execute:
   ```bash
   psql "postgresql://safarai_val:local_disposable_pw@127.0.0.1:5433/safarai_validate_rollback" \
     -v ON_ERROR_STOP=1 \
     -f backend/prisma/rollback/0004_provider_sync_quarantine.down.sql
   ```
   Verify:
   - `provider_sync_scans` and `station_quarantine_records` are gone, all 5 `0004` enums are gone, `charging_stations` retains all `0001` columns/triggers/CHECKs/`charging_stations_provider_provider_station_id_key` AND the pre-existing manual `(NULL, NULL)` row intact!
   - `prisma migrate status` (against `safarai_validate_rollback`) reports `0001`–`0003` applied and `0004_provider_sync_quarantine` **not yet applied** (proving `_prisma_migrations` cleanup succeeded atomically).
   - Re-run `prisma migrate deploy` against `safarai_validate_rollback` -> `0004` re-applies cleanly and preserves the pre-existing manual `(NULL, NULL)` row!

---

### D. Integration Testing Against the Disposable Database

1. **Pre-Test Verification:** Confirm `DATABASE_URL` and `DIRECT_URL` still point ONLY to `127.0.0.1:5433/safarai_validate_disposable`. Run only against `safarai_validate_disposable` (never `backend/.env` DB):
   ```bash
   # Bash
   SAFARAI_INTEGRATION_DB=1 \
   DATABASE_URL="postgresql://safarai_val:local_disposable_pw@127.0.0.1:5433/safarai_validate_disposable?schema=public" \
   DIRECT_URL="postgresql://safarai_val:local_disposable_pw@127.0.0.1:5433/safarai_validate_disposable?schema=public" \
   pnpm --filter @safarai/backend exec vitest run \
     src/repositories/station.repository.integration.test.ts \
     src/api-integration.test.ts
   ```
   *(PowerShell: keep `$env:SAFARAI_INTEGRATION_DB = "1"`, `$env:DATABASE_URL`, `$env:DIRECT_URL` set in the current terminal and run `pnpm --filter @safarai/backend exec vitest run src/repositories/station.repository.integration.test.ts src/api-integration.test.ts`.)*
2. **Expected Results:**
   - `station.repository.integration.test.ts`: **9 passed (9)** (`0` skipped).
   - `api-integration.test.ts`: **26 passed (26)** (`0` skipped — all 4 previously DB-gated tests execute and pass).
3. **Disposable Evidence & Cleanup Procedure:**
   - Record final query on `safarai_validate_disposable` showing `station_repository.integration` left `0` `sourceName = 'integration-test'` rows, plus `current_database()`, `inet_server_port()`, and `git status` confirming `backend/.env` is untouched.
   - Destroy the ephemeral container cleanly (also removes ephemeral DBs & `safarai_shadow_diff`):
     ```bash
     docker stop safarai-disposable-pg16
     ```
   - Unset shell env vars (`unset SAFARAI_INTEGRATION_DB DATABASE_URL DIRECT_URL` / `Remove-Item Env:SAFARAI_INTEGRATION_DB,Env:DATABASE_URL,Env:DIRECT_URL`).

---

### E. Mandatory Stop Conditions

**STOP IMMEDIATELY** and do not execute further SQL, Prisma, or test commands if ANY of the following occur:
1. The target DB identity query (`current_database()`, port, user) cannot positively prove `127.0.0.1:5433` and `safarai_validate_disposable`.
2. Any URL contains a remote hostname (`.neon.tech`, cloud RDS, production host) or matches anything from `backend/.env`.
3. `public_table_count > 0` before running `0001_phase1_foundation` when an empty fresh database was expected.
4. `_prisma_migrations` checksums or migration order differ from expected `0001`–`0004`.
5. Any migration fails mid-chain (inspect SQL error without running ad-hoc `prisma db push` or `--force` resets blindly).
6. Any rollback touches, modifies, or drops any object created by `0001`, `0002`, or `0003`, or leaves orphaned enums/constraints.
7. `SELECT extname, extversion FROM pg_extension WHERE extname = 'postgis';` does not confirm PostGIS `3.4`.

---

## 6. Phase F — Engineering Findings

| # | Severity | Location | Technical Explanation | Verification / Repro | Impact | Recommended Correction & Offline Fixability |
| --- | --- | --- | --- | --- | --- | --- |
| **1** | **HIGH** | [`api-integration.test.ts`](file:///e:/SafarAI/backend/src/api-integration.test.ts#L3-L42), [`target-guard.ts`](file:///e:/SafarAI/backend/src/db/target-guard.ts#L101-L128), [`config/index.ts`](file:///e:/SafarAI/backend/src/config/index.ts#L4) | `api-integration.test.ts` statically imports `./app.js` -> `config/index.ts`, which executes `dotenv.config()` **before** line 41 checks `assertIntegrationTarget(process.env)`. When `SAFARAI_INTEGRATION_DB=1`, `vitest.config.ts` does not override `DATABASE_URL`, so forgetting shell `DATABASE_URL` silently loads `backend/.env`! Moreover, `assertIntegrationTarget` ignores `DIRECT_URL` (`schema.prisma:4` uses `DIRECT_URL` for Prisma migrations), shares `SAFARAI_PHASE1_ENDPOINT` with the Phase 1 dev DB (contradicting `DOCS/DATA-SOURCES.md:209`), and `isLocalUrl` accepts any scheme/DB name on `localhost`. | Inspect ESM import graph (`api-integration.test.ts:3` -> `config/index.ts:4`) + compare `target-guard.ts:115-128` vs `67-86`. | Setting `SAFARAI_INTEGRATION_DB=1` without **both** `DATABASE_URL` and `DIRECT_URL` overridden in shell risks targeting `backend/.env`'s database. | Snapshot pre-dotenv `process.env.DATABASE_URL` inside `vitest.config.ts` (or guard BEFORE dynamic `import('./app.js')`), validate `DIRECT_URL` + `postgresql:`/`postgres:` scheme in `assertIntegrationTarget`, and separate disposable integration endpoint var from Phase 1 dev endpoint. **Fixable offline without DB.** |
| **2** | **HIGH** | [`0003/migration.sql`](file:///e:/SafarAI/backend/prisma/migrations/0003_live_trip/migration.sql), [`0004/migration.sql`](file:///e:/SafarAI/backend/prisma/migrations/0004_provider_sync_quarantine/migration.sql), [`0003.down.sql`](file:///e:/SafarAI/backend/prisma/rollback/0003_live_trip.down.sql), [`0004.down.sql`](file:///e:/SafarAI/backend/prisma/rollback/0004_provider_sync_quarantine.down.sql), [`station.repository.integration.test.ts`](file:///e:/SafarAI/backend/src/repositories/station.repository.integration.test.ts) | Migrations `0003` and `0004`, both `.down.sql` rollbacks, `ProviderSyncRepository` SQL queries, and partial unique/`CHECK` runtime behavior have **never** executed against PostgreSQL 16 + PostGIS 3.4; `migration-0003/0004.test.ts` use string regexes only, and `station.repository.integration.test.ts` / `api-integration.test.ts` only check `0001` objects. Also unverified: Prisma Migrate `5.22.0` running scripts with top-level `BEGIN; ... COMMIT;`. | `SAFARAI_INTEGRATION_DB` checks + offline test review. | Runtime SQL syntax/tx issues or constraint mismatches remain unconfirmed until PostgreSQL execution. | Run Section 5 Runbook on other PC, then add DB-gated integration tests covering `0003`, `0004`, and `ProviderSyncRepository` under `SAFARAI_INTEGRATION_DB=1`. **Requires PostgreSQL 16 + PostGIS 3.4 (cannot verify offline).** |
| **3** | **MEDIUM** | [`provider-sync.repository.ts`](file:///e:/SafarAI/backend/src/repositories/provider-sync.repository.ts#L221-L298), [`0004/migration.sql`](file:///e:/SafarAI/backend/prisma/migrations/0004_provider_sync_quarantine/migration.sql#L247-L249) | `recordQuarantineBatch` does a non-atomic `findMany` -> `update` / `createMany`. (a) Concurrent sync runs observing the same new `dedupKey` can collide on partial unique index `station_quarantine_records_open_dedup_key_idx` (`P2002` / SQLSTATE `23505`) inside `createMany`. (b) `update` filters by `{ id: open.id }` without `resolutionState: 'PENDING_REVIEW'`, so an operator resolution occurring between `findMany` and `update` still allows stale batch updates to mutate `occurrenceCount`, `lastScanId`, `lastSeenAt`, and `rawSnapshot` on a resolved record. | Code inspection of `provider-sync.repository.ts:221-298`. | Future parallel/retrying sync jobs can fail batches on `P2002` or touch resolved quarantine rows. | Replace check-then-write with parameterized atomic `INSERT ... ON CONFLICT ("dedup_key") WHERE "resolution_state" = 'PENDING_REVIEW' DO UPDATE SET ...` (or serializable conditional `updateMany` + conflict retry). **Refactor is offline-authorable; `ON CONFLICT` must be verified in PG integration test later.** |
| **4** | **MEDIUM** | [`provider-sync.repository.ts`](file:///e:/SafarAI/backend/src/repositories/provider-sync.repository.ts#L129-L174), [`0004/migration.sql`](file:///e:/SafarAI/backend/prisma/migrations/0004_provider_sync_quarantine/migration.sql#L207) | In `finishScan`, `validFailureCategory = input.failureCategory ?? ...` leaves empty string `''` intact. At line 130 `Boolean('')` is `false`, allowing `isComplete: true` alongside `failureCategory: ''`, which violates PostgreSQL CHECK `provider_sync_scans_completed_state` (`AND "failure_category" IS NULL`) at runtime. | Compare `provider-sync.repository.ts:129-130,174` vs `0004:207`. | Caller passing `failureCategory: ''` passes unit tests/TS types but crashes PostgreSQL write with `23514` check violation. | Normalize `input.failureCategory?.trim() || null` and `input.failureDetail?.trim() || null`, and add regression test in `provider-sync.repository.test.ts`. **Fixable offline without DB.** |
| **5** | **LOW** | [`station.service.ts`](file:///e:/SafarAI/backend/src/services/station.service.ts#L47-L156), [`station.repository.ts`](file:///e:/SafarAI/backend/src/repositories/station.repository.ts#L149-L168) | `findIdsAlongCorridor` (`corridor-finder`) filters `WHERE status = 'ACTIVE'`, whereas `findWithinRadius` and `stationService.listStations` include `OFFLINE` (including `SOFT_DEACTIVATED`) stations unless `?status=ACTIVE` is explicitly requested. | Compare `station.repository.ts:149-158` vs `161-168` and `station.service.ts:47-53`. | Soft-deactivated (`OFFLINE`) stations disappear from route charging suggestions automatically, while station list searches without `status` filter will show them labelled `OFFLINE`. | Confirm desired product policy before live sync ingestion; filter or badge cleanly if needed. **Configurable offline.** |
| **6** | **LOW** | [`0004/migration.sql`](file:///e:/SafarAI/backend/prisma/migrations/0004_provider_sync_quarantine/migration.sql#L133-L149), [`station-identity.ts`](file:///e:/SafarAI/backend/src/domain/charging/station-identity.ts#L13) | Protection of `adminUserId IS NOT NULL`, `sourceType = 'MANUAL_VERIFIED'`, `lastVerifiedAt IS NOT NULL`, and manually `OFFLINE` stations, plus strict `PROVIDER_SLUG_PATTERN` character validation, lives in TS domain/repository code rather than PostgreSQL `CHECK` constraints (`0004` only checks lowercase/trimmed non-empty identity pairs). | Compare `station-identity.ts:13` + `reconciliation.ts:130-167` vs `0004:133-149`. | Ad-hoc SQL outside `ProviderSyncRepository` could mutate protected rows or write non-slug characters in `provider` (e.g., spaces). | Keep all sync mutations inside `ProviderSyncRepository` or add stricter SQL `CHECK` regex/guards in a future migration if direct SQL writers are introduced. **Optional offline decision.** |
| **7** | **LOW** | [`schema.prisma`](file:///e:/SafarAI/backend/prisma/schema.prisma#L221-L224), [`0001/migration.sql`](file:///e:/SafarAI/backend/prisma/migrations/0001_phase1_foundation/migration.sql#L454-L489) | Prisma 5 `migrate diff` confirms full schema parity for Prisma-expressible objects, while intentionally omitting raw-SQL objects (2 triggers, 17 `CHECK`s, 2 partial unique indexes across `0001`/`0003`/`0004`). Running `prisma migrate dev` without `--create-only` + manual editing would propose dropping them. Trigger `safarai_sync_point_location()` assumes PostGIS resides on `search_path`. | Offline `prisma migrate diff --from-empty --to-schema-datamodel` comparison. | Future schema-only migrations could drop triggers/constraints if generated blindly. | Always create future migrations with `--create-only` and diff against [`schema.prisma`](file:///e:/SafarAI/backend/prisma/schema.prisma) raw-SQL comments + `0001`–`0004`. **Process discipline / offline.** |
| **8** | **INFORMATIONAL** | [`backend/package.json`](file:///e:/SafarAI/backend/package.json#L52), [`api-integration.test.ts`](file:///e:/SafarAI/backend/src/api-integration.test.ts) | `package.json` specifies `^5.16.1`, resolved to `5.22.0` in lockfile; other PC must install via `pnpm install --frozen-lockfile`. Also `api-integration.test.ts` uses `prisma` singleton without an `afterAll(() => prisma.$disconnect())` cleanup hook. | `prisma --version` & `api-integration.test.ts` inspection. | Minimal (engine parity note + clean Vitest handle shutdown when DB enabled). | Use `pnpm install --frozen-lockfile` on other PC; optionally add `afterAll` disconnect hook in `api-integration.test.ts`. |

---

## 7. Verification Ledger & Commands Executed (`[VERIFIED OFFLINE]`)

| Check / Command | Sandbox / Scope | Exact Observed Result | Classification |
| --- | --- | --- | --- |
| `git branch --show-current`, `git rev-parse HEAD`, `git diff --cached --name-status`, `git status --short -uall` | Read-only offline | `feat/ui-foundation` at `d041d1251297187616aca1a5b07af46513eab0b1`; `0` staged; `242` worktree entries before creating this file (`243` after) | **VERIFIED OFFLINE** |
| `pnpm --filter @safarai/backend exec prisma --version` / `--help` (`format`, `generate`, `migrate`, `migrate diff`, `validate`) | Read-only offline CLI inspection | `prisma 5.22.0`, `@prisma/client 5.22.0`, Node `v24.14.1`; `--from-migrations` shadow DB dependency confirmed | **VERIFIED OFFLINE** |
| `pnpm --filter @safarai/backend exec prisma validate --schema e:\SafarAI\backend\prisma\schema.prisma` (with `:1` dummy URLs) | Offline, no network | `EXIT 0` (`The schema at prisma\schema.prisma is valid`) | **VERIFIED OFFLINE** |
| `pnpm --filter @safarai/backend exec prisma migrate diff --from-empty --to-schema-datamodel e:\SafarAI\backend\prisma\schema.prisma --script` (with `:1` dummy URLs) | Offline, no network | `EXIT 0` (`599`-line generated DDL; 100% parity verified for Prisma-expressible enums/tables/columns/indexes/FKs) | **VERIFIED OFFLINE** |
| `pnpm --filter @safarai/backend typecheck` (`tsc --noEmit`) | Offline | `EXIT 0` (`0` errors) | **VERIFIED OFFLINE** |
| `pnpm --filter @safarai/backend lint` (`eslint src --ext .ts`) | Offline | `EXIT 0` (`0` errors) | **VERIFIED OFFLINE** |
| `pnpm --filter @safarai/backend exec vitest run` on 8 offline suites (`migration-0003-live-trip.test.ts`, `migration-0004-provider-sync-quarantine.test.ts`, `target-guard.test.ts`, `reconciliation.test.ts`, `station-identity-quarantine.test.ts`, `provider-sync.repository.test.ts`, `licensing.test.ts`, `ocm.adapter.test.ts`) | Offline, DB tests excluded (`vitest.config.ts` dead `:1` URL) | `EXIT 0`: **8 passed (8)** files, **116 passed (116)** tests (`0` failed, `0` skipped) | **VERIFIED OFFLINE** |
| `prisma migrate deploy` / `status` / `diff --from-migrations`, `0003.down.sql` / `0004.down.sql` live execution, `station.repository.integration.test.ts` (`9` tests), `api-integration.test.ts` DB cases (`4` tests) | Live PostgreSQL 16 + PostGIS 3.4 required | Not run (host ~1.5 GB RAM constraint & no PostgreSQL/Docker daemon running) | **DEFERRED TO OTHER PC** |
| PostgreSQL 16 + PostGIS 3.4 runtime compatibility, `0003`/`0004` CHECKs & partial unique indexes under real transactions | Live DB required | Not tested runtime yet | **NOT VERIFIED** |
| Production readiness & live DB migration approval | Live DB validation + full test/runbook evidence required | **NOT READY** until other-PC runbook passes & findings #1–#4 are addressed | **BLOCKING ISSUE** (for DB deployment/ingestion only; **not** blocking DB-independent code slices) |

---

## 8. Recommended Next Engineering Slice

1. **Before running the Section 5 Runbook on the other PC (small offline hardening slice):** Fix **Findings #1, #3, and #4** offline (harden `api-integration.test.ts` guard-before-dotenv ordering + `target-guard.ts` `DIRECT_URL` validation + `ProviderSyncRepository.finishScan` empty `failureCategory` check + `recordQuarantineBatch` conditional `PENDING_REVIEW` update / `ON CONFLICT` plan) with unit tests.
2. **Database-independent product/domain engineering** can proceed immediately in parallel without starting Docker/PostgreSQL (for example, OCM dry-run sync orchestration design cleanly separated behind `ChargingStationProviderAdapter` & `ProviderSyncRepository`, or remaining frontend/test work).
3. **Once another machine with >= 4 GB free RAM is available:** Execute Section 5 (`0001`–`0004` forward deployment, shadow parity, constraint transactions, independent rollback rehearsal, and `SAFARAI_INTEGRATION_DB=1` test run) and add real PostgreSQL integration coverage for `0003` and `0004`.

---

## Final Decision

**`GO FOR NEXT DATABASE-INDEPENDENT ENGINEERING SLICE`**

*(SQL migrations `0001`–`0004`, rollbacks `0003`–`0004`, and `schema.prisma` parity pass full offline static verification with zero blocking SQL defects. However, PostgreSQL 16 + PostGIS 3.4 readiness and production ingestion remain **NOT VERIFIED / DEFERRED TO OTHER PC** until the Section 5 disposable validation runbook executes cleanly and Findings #1–#4 are resolved.)*
