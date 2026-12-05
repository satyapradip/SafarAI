# SafarAI — Slice 2.5.28A: Disposable PostGIS Readiness Preflight

**Date / Time:** 2026-11-26 23:29–23:33 IST (`2026-11-26T17:59Z–18:03Z`)  
**Branch / HEAD:** `feat/ui-foundation` at `b9f6c7fc5e7a32b9ee503b0c745bffda092a73b1` (`fix(backend): harden charging station discovery reliability`)  
**Previous Gate:** [SLICE-2.5.27B](file:///e:/SafarAI/AUDIT/SLICE-2.5.27B-RECONCILIATION-QUARANTINE-CORRECTIONS.md) (`GO FOR DISPOSABLE DATABASE VALIDATION`)  
**Execution Scope:** **STRICTLY READ-ONLY ENVIRONMENT PREFLIGHT** — Zero services started (no Docker/WSL/PostgreSQL/Redis), zero containers or DBs created, zero migrations executed, zero DB connections attempted, zero `.env` inspections/prints, and zero Git index/branch mutations.

---

## 1. Git Repository Preservation Evidence (`[Directly measured]`)

- **Branch / HEAD:** `feat/ui-foundation` at `b9f6c7fc5e7a32b9ee503b0c745bffda092a73b1`
- **Staged Index (`git diff --cached --name-status`):** Empty (`0` staged files)
- **Worktree Counts Before Adding This Report:** `224` `--short` (`71` `M`, `19` `D`, `134` `??`) / `247` `-uall` (`71` `M`, `19` `D`, `157` `??`), matching Slice 2.5.27B's final state `100%`.
- **Slice 2.5.27B Artifacts Confirmed Present:** All `13` modified files ([schema.prisma](file:///e:/SafarAI/backend/prisma/schema.prisma), [0004_provider_sync_quarantine/migration.sql](file:///e:/SafarAI/backend/prisma/migrations/0004_provider_sync_quarantine/migration.sql), [0004_provider_sync_quarantine.down.sql](file:///e:/SafarAI/backend/prisma/rollback/0004_provider_sync_quarantine.down.sql), [charging-provider.ts](file:///e:/SafarAI/backend/src/providers/charging/charging-provider.ts), [station-identity.ts](file:///e:/SafarAI/backend/src/domain/charging/station-identity.ts), [reconciliation.ts](file:///e:/SafarAI/backend/src/domain/charging/reconciliation.ts), [quarantine.ts](file:///e:/SafarAI/backend/src/domain/charging/quarantine.ts), [ocm.adapter.ts](file:///e:/SafarAI/backend/src/providers/charging/ocm.adapter.ts), [provider-sync.repository.ts](file:///e:/SafarAI/backend/src/repositories/provider-sync.repository.ts), and 4 updated test files) plus [provider-sync.repository.test.ts](file:///e:/SafarAI/backend/src/repositories/provider-sync.repository.test.ts) and prior reports remain intact.

---

## 2. Live Local Hardware & Storage Capacity (`[Directly measured]`)

Measured directly via Windows CIM / PowerShell read-only queries outside sandbox (`BypassSandbox: true`, `2026-11-26 23:31 IST`):

| Metric | Measured Value | Notes |
|---|---|---|
| **Installed Physical RAM** | **`7.34 GB`** (`7,885,529,088` bytes) | `8 GB` nominal system memory |
| **Available Physical RAM** | **`1.32 GB`** (`1,421,369,344` bytes / `1.32 GB`) | **`~82%` RAM currently occupied (`6.02 GB` in use)** |
| **CPU Logical Processors** | **`12`** logical cores | Ample CPU concurrency |
| **Disk Free — `E:\` (Repo `E:\SafarAI`)** | **`81.50 GB` free** (`37.45 GB` used) | Ample workspace/repo storage |
| **Disk Free — `C:\` (OS + Docker Storage)** | **`37.81 GB` free** (`205.00 GB` used) | Default `%LOCALAPPDATA%\Docker\wsl` location |
| **Disk Free — `D:\`** | **`71.16 GB` free** (`42.35 GB` used) | Healthy |
| **Docker Storage Path & Current VHDX Size** | `C:\Users\satya\AppData\Local\Docker\wsl` (`dataFolder` unset in `settings-store.json`) | Existing `docker_data.vhdx` = `4,278 MB` (`~4.18 GB`); `main\ext4.vhdx` = `96 MB` |

---

## 3. Service Availability Status (`[Directly measured]` — Nothing Started)

| Component | Current Live State | Evidence |
|---|---|---|
| **Docker Desktop CLI / Install** | **Installed (`v29.8.2`, build `7fc2dff`)** | `C:\Users\satya\AppData\Local\Programs\DockerDesktop\resources\bin\docker.exe` (`settings-store.json` & `%LOCALAPPDATA%\Docker` present) |
| **Docker Daemon** | **STOPPED / Not Running** | `docker info` and `docker ps -a` fail with: `open //./pipe/dockerDesktopLinuxEngine: The system cannot find the file specified.` |
| **Existing Docker Containers** | **Cannot inspect while daemon stopped** | `docker ps -a` unavailable without starting Docker Desktop (`docker_data.vhdx` exists at `4,278 MB`, so cached images/volumes may exist internally, unverified while stopped) |
| **WSL (`wsl --list --verbose`)** | **Installed (`WSL 2`), Distro `Stopped`** | `WSLService` (`wslservice`) = `Running` (`13.6 MB`); `* docker-desktop` distro = **`Stopped`** (version `2`). `%USERPROFILE%\.wslconfig` = **`False`** (no custom memory limit configured) |
| **Native PostgreSQL Service / Binary** | **NOT Installed / NOT Running** | `where.exe psql` not found; `C:\Program Files\PostgreSQL` = `False`; `Get-Service *postgres*` = `0` services; `Get-Process *postgres*` = `0` processes; Port `5432` = **Not Listening** |

---

## 4. Database Versions & Migration `0004` Prerequisites

### 4.1 Repository-Specified Versions (`[Directly measured from repository]`)
- **PostgreSQL Engine & PostGIS Version:** **`PostgreSQL 16` + `PostGIS 3.4`** explicitly specified in [docker-compose.yml](file:///e:/SafarAI/docker-compose.yml#L5) (`image: postgis/postgis:16-3.4-alpine`) and [DOCS/DATA-SOURCES.md](file:///e:/SafarAI/DOCS/DATA-SOURCES.md#L201-L216) (`postgis/postgis:16-3.4`).
- **Prisma Config:** [schema.prisma](file:///e:/SafarAI/backend/prisma/schema.prisma#L1-L11) (`provider = "postgresql"`, `extensions = [postgis]`, `previewFeatures = ["postgresqlExtensions"]`); CLI/client `v5.22.0`. Compatibility with PostgreSQL versions older than `16` or newer major releases is **unspecified / untested**.

### 4.2 Predecessor Schema & Migration Artifacts Reviewed
- **Required Migration Lineage (`backend/prisma/migrations/`):**
  1. [0001_phase1_foundation/migration.sql](file:///e:/SafarAI/backend/prisma/migrations/0001_phase1_foundation/migration.sql) — PostGIS extension, core enums (`ProviderSourceType`, `StationStatus`, etc.), `charging_stations` (`provider`, `provider_station_id`, `charging_stations_provider_provider_station_id_key`), triggers, spatial GiST indexes, `users`.
  2. [0002_trip_status/migration.sql](file:///e:/SafarAI/backend/prisma/migrations/0002_trip_status/migration.sql) — `TripStatus` on `trips`.
  3. [0003_live_trip/migration.sql](file:///e:/SafarAI/backend/prisma/migrations/0003_live_trip/migration.sql) — Live-trip columns/constraints matching `Trip` in `schema.prisma`.
  4. [0004_provider_sync_quarantine/migration.sql](file:///e:/SafarAI/backend/prisma/migrations/0004_provider_sync_quarantine/migration.sql) — Target migration under disposable validation (`NOT EXECUTED`), paired with [0004_provider_sync_quarantine.down.sql](file:///e:/SafarAI/backend/prisma/rollback/0004_provider_sync_quarantine.down.sql).
- **Target Guard Requirement ([target-guard.ts](file:///e:/SafarAI/backend/src/db/target-guard.ts)):** DB integration tests require `SAFARAI_INTEGRATION_DB=1` and fail closed unless `DATABASE_URL` is `localhost`/`127.0.0.1`/`[::1]` OR a remote Neon endpoint matching `SAFARAI_PHASE1_ENDPOINT`. Neither production nor any shared development DB may ever be used.

---

## 5. Proposed Isolated Disposable Validation Plan *(NOT EXECUTED)*

1. **Create Isolated Disposable PostgreSQL 16 + PostGIS 3.4 Instance:** Start either an isolated local `postgis/postgis:16-3.4-alpine` container on a dedicated port (e.g. `127.0.0.1:5433`, ephemeral `--rm`, unique name e.g. `safarai-disposable-0004`) OR a newly created, empty ephemeral Neon PostgreSQL 16 branch.
2. **Create Fresh Empty Test Database:** Create a clean database (e.g. `safarai_validate_0004`) with shell-scoped `DATABASE_URL` and `DIRECT_URL` only (never modifying `backend/.env`).
3. **Establish Predecessor Schema Then Apply `0004`:** Apply migrations `0001_phase1_foundation`, `0002_trip_status`, and `0003_live_trip`; insert representative manual `(NULL, NULL)` and canonical provider test fixtures; verify `0004` preflight rejects bad/asymmetric/unnormalized test inputs cleanly, then apply `0004_provider_sync_quarantine/migration.sql`.
4. **Verify Prisma Schema / Database Parity:** Run `prisma migrate diff` / schema parity inspection between `schema.prisma` and live disposable PostgreSQL (`charging_stations`, `provider_sync_scans`, `station_quarantine_records`, partial unique index `station_quarantine_records_open_dedup_key_idx`, CHECK constraints, and FKs `ON DELETE SET NULL`).
5. **Run DB-Gated Repository & API Integration Tests:** With `SAFARAI_INTEGRATION_DB=1` against the disposable URL only, run [station.repository.integration.test.ts](file:///e:/SafarAI/backend/src/repositories/station.repository.integration.test.ts), [api-integration.test.ts](file:///e:/SafarAI/backend/src/api-integration.test.ts), and `0004` SQL/constraint/idempotency verification queries (verifying constraint violations, partial unique index consolidation, resolved-row immutability, and pre-existing manual `(NULL, NULL)` stations).
6. **Validate Rollback on Independent Disposable Database / Copy:** On a second fresh database / clone (both empty-of-0004-data and populated-with-0004-data cases), verify `0004_provider_sync_quarantine.down.sql` refuses before DDL when `0004` rows exist, and cleanly drops all `0004` objects + removes its `_prisma_migrations` row when empty, followed by re-applying `0004` cleanly.
7. **Safety Verification & Teardown:** Assert before and during every step that no connection string references production or any shared DB, then destroy the disposable container/branch cleanly.

---

## 6. Resource Risks & Exact Actions Requiring User Authorization

### Identified Resource & Environment Risks
1. **Constrained Available RAM for Local Docker/WSL2 (`CRITICAL RESOURCE RISK`):** Only **`1.32 GB`** physical RAM is currently free (`7.34 GB` total), and **`%USERPROFILE%\.wslconfig` does not exist**. Starting Docker Desktop (`desktop-linux` WSL2 VM) without first freeing RAM and capping WSL2 memory (`[wsl2] memory=1536MB`) risks default ~50% (`~3.67 GB`) WSL2 reservation, heavy Windows paging, system slowdown, or OOM crashes.
2. **No Running PostgreSQL / Docker Daemon:** Neither a local Docker daemon nor a native PostgreSQL service is currently running (`port 5432` closed).
3. **Uninspected Existing `docker_data.vhdx` (`4,278 MB`):** Whether `postgis/postgis:16-3.4-alpine` is already cached locally inside `docker_data.vhdx` cannot be confirmed until Docker Desktop is started; if absent, image pull requires network access (~150–250 MB compressed).

### Exact Actions Requiring User Preparation / Explicit Authorization
1. **Choose Validation Path:**
   - **Path A (Local Disposable Docker `postgis:16-3.4-alpine`):** Close memory-heavy desktop apps to free `>= 2.5–3.0 GB` physical RAM, optionally add `[wsl2] memory=1536MB` in `%USERPROFILE%\.wslconfig`, start Docker Desktop, and explicitly authorize running the isolated disposable container validation (`Slice 2.5.28B`).
   - **Path B (Zero-Local-RAM Ephemeral Remote Neon Branch):** Provision a brand-new empty disposable Neon PostgreSQL 16 + PostGIS branch (distinct from production and distinct from any persistent development DB), supply its isolated endpoint ID / connection instructions cleanly, and explicitly authorize running validation against it.
2. **Explicit Authorization:** No service startup, container creation, or SQL execution will occur without explicit user approval of Path A or Path B.

---

## Final Readiness Decision

**`NOT READY — RESOURCE OR ENVIRONMENT BLOCKER`**

*(Reason: Neither PostgreSQL nor Docker Desktop is running, and currently available host RAM [`1.32 GB` free / `7.34 GB` total with no `.wslconfig` cap] is insufficient to safely cold-start Docker Desktop + WSL2 + PostGIS + Node test runners without user RAM preparation or choosing an ephemeral remote disposable Neon branch.)*
