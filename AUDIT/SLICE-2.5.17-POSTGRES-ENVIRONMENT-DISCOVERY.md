# SafarAI — Slice 2.5.17: PostgreSQL Verification Environment Discovery Report

**Date:** 2026-11-24  
**Status:** DISCOVERY COMPLETE — PLANNING & ASSESSMENT ONLY  
**Execution Mode:** STRICT READ-ONLY INFRASTRUCTURE INSPECTION (Zero DB connections, zero DDL/DML, zero service modifications)  

---

## 1. Verified Baseline & Lineage

- **Branch:** `feat/ui-foundation`
- **Current HEAD:** `7d8573ce0b5fd0b55c57af33fe4a11b9e46be609` (Commit G3: `fix(db): add live trip schema migration 0003 and safety invariants`)
- **Parent:** `562abc458f1bf4ca2bd8e0813e8607407ec1732a` (Commit G6: `fix(backend): integrate reliable trip planning orchestration`)
- **Index State:** Clean (`git diff --cached` is empty; 0 files staged).
- **Working Tree State:** All existing dirty worktree files (101 modified/deleted tracked files, 127 untracked files) remain completely preserved.

---

## 2. System Resource Discovery

| Resource | Value / Status | Technical Significance |
|---|---|---|
| **Total Physical RAM** | **7.34 GB** (7,882,604,544 bytes) | Host has an 8 GB physical memory footprint. |
| **Available Free RAM** | **1.02 GB** (~1,095,000,000 bytes) | **Memory is constrained.** Less than 1.5 GB is free for new processes. |
| **CPU Cores** | 12 Logical Processors | Multi-threaded execution is well supported. |
| **Disk Space (C:)** | **31.79 GB Free** / 242.81 GB Total | Sufficient for ephemeral caches and temp files. |
| **Disk Space (E:)** | **81.51 GB Free** / 118.95 GB Total | Ample workspace storage for containers or test data. |
| **Docker Desktop / Daemon** | **Installed (v29.8.2), but STOPPED** | Named pipe `//./pipe/docker_engine` is inactive. Docker daemon is not running. |
| **WSL2 Status** | Present, access requires elevation outside sandbox. | WSL VM is currently not consuming active system memory. |
| **Active PostgreSQL Processes** | **None** (`Get-Process *postgres*` returned 0). | No native PostgreSQL instance is running on the host. |
| **Active Redis Processes** | **None** (`Get-Process *redis*` returned 0). | No native Redis instance is running on the host. |
| **Listening Port 5432 (Postgres)** | **Closed / Not Listening** | Verified via `netstat -ano`. |
| **Listening Port 6379 (Redis)** | **Closed / Not Listening** | Verified via `netstat -ano`. |

---

## 3. Database Configuration & Contract Discovery

### 3.1 Database Engine & Extension Specifications
- **Engine Version:** **PostgreSQL 16** (specified in `docker-compose.yml`: `postgis/postgis:16-3.4-alpine`).
- **Required Extensions:**
  - `postgis` (v3.4+ required by `backend/prisma/schema.prisma` lines 1–6 and `docker-compose.yml`).
  - Preview feature in Prisma: `postgresqlExtensions`.
- **Target Schema:** Prisma migration history managed under `backend/prisma/migrations/`:
  - `0001_init`
  - `0002_postgis_stations`
  - `0003_live_trip` (committed in HEAD)

### 3.2 Database Target Guarding Architecture
Inspection of `backend/src/db/target-guard.ts` reveals a strict fail-closed safety model:
1. **Integration Opt-In:** Test execution against a live database requires `SAFARAI_INTEGRATION_DB=1`. Without this explicit flag, test suites (`api-integration.test.ts`) skip database tests.
2. **Target Validation:**
   - **Local Target:** If `DATABASE_URL` points to `localhost`, `127.0.0.1`, or `[::1]`, it is accepted as a local disposable database.
   - **Remote Target (Neon):** If `DATABASE_URL` is a remote Neon URL (`*.neon.tech`), `assertIntegrationTarget` parses the URL and strictly matches the endpoint ID against `SAFARAI_PHASE1_ENDPOINT`. Any unapproved remote target is rejected with `DbTargetGuardError`.
3. **Reset Protection:** Destructive reset (`phase1-db.ts reset`) additionally requires `SAFARAI_PHASE1_RESET_CONFIRM` matching the exact endpoint ID from the shell environment.

---

## 4. Migration 0003 Real PostgreSQL Verification Matrix

To verify Migration 0003 against a live PostgreSQL instance, the following 10-step verification matrix is required:

| Step | Verification Objective | Mechanism | Automation Feasibility |
|---|---|---|---|
| **1** | Apply migrations 0001 & 0002 to empty DB | `prisma migrate deploy` | Fully Automated |
| **2** | Seed representative completed trip records | Insert rows with all 8 metrics `NOT NULL`, status `DRAFT`/`COMPLETED` | Fully Automated |
| **3** | Apply `0003_live_trip/migration.sql` | `prisma migrate deploy` or `psql -f migration.sql` | Fully Automated |
| **4** | Verify legacy data retention & metric integrity | `SELECT` seeded rows: confirm all metric values match exactly; `updated_at == created_at` | Fully Automated |
| **5** | Verify active-trip uniqueness | Attempt inserting two `ACTIVE` trips for user A; verify PostgreSQL error code `23505` (`trips_one_live_trip_per_user`) | Fully Automated |
| **6** | Verify source intent uniqueness | Attempt inserting two trips with same `source_intent_id`; verify error `23505` (`trips_source_intent_id_key`) | Fully Automated |
| **7** | Verify coordinate completeness constraint | Attempt inserting fix with `last_latitude` set but `last_longitude` null; verify error `23514` (`trips_last_location_pair`) | Fully Automated |
| **8** | Verify location geodetic range constraint | Attempt inserting latitude > 90 or accuracy < 0; verify error `23514` (`trips_last_location_range`) | Fully Automated |
| **9** | Verify location cleared on completed/cancelled | Attempt inserting location on status `COMPLETED`; verify error `23514` (`trips_last_location_only_while_live`) | Fully Automated |
| **10**| Verify rollback safety & metadata cleanup | 1) Run `0003_live_trip.down.sql` with active trip -> verify refusal exception.<br>2) Clear live trips, run down script -> verify success, `0003_live_trip` removed from `_prisma_migrations`, NOT NULL restored. | Fully Automated |

*Manual Inspection:* Reviewing PostgreSQL server query logs for transaction serialization anomalies or lock contention.

---

## 5. Risk & Resource Constraint Analysis

1. **Host Memory Constraint:**
   - Host has **7.34 GB Total RAM**, with only **~1.02 GB Free**.
   - Starting Docker Desktop launches WSL2 (`vmmem`), which typically reserves **1.5 GB to 2.5 GB** by default. Attempting to start Docker Desktop without closing memory-heavy applications risks Windows memory paging, extreme system lag, or OOM crashes.
2. **Disposable Isolation Mandate:**
   - Testing Migration 0003 involves testing edge cases, constraint violations, and table rollbacks.
   - It must **never** be run against a persistent development database with unbacked-up data.
   - It requires a completely isolated, disposable database environment that can be dropped or recreated with zero consequence.

---

## 6. Proposed Verification Strategies

### Strategy A: Ephemeral Remote Neon Branch (Recommended — Zero Local RAM Overhead)
- **Concept:** Create a temporary disposable branch via Neon Console or Neon CLI (e.g. `ep-ephemeral-g3-qa`).
- **Why It's Safest:**
  - Consumes **0 MB** of host RAM. No Docker Desktop or WSL startup required.
  - Runs native PostgreSQL 16 + PostGIS 3.4.
  - Fully compatible with `target-guard.ts` via `SAFARAI_INTEGRATION_DB=1` and `SAFARAI_PHASE1_ENDPOINT`.
  - Can be deleted in one click or command immediately after verification.

### Strategy B: Disposable Local Docker Container (Alternative — Requires Host Preparation)
- **Concept:** Start a single isolated PostGIS 16 Docker container on a non-standard port (e.g. 5433).
- **Prerequisites Before Starting:**
  - User must configure `.wslconfig` (`[wsl2] memory=1.5GB`) and close external browser tabs to ensure at least 2.5 GB of free RAM.
  - User starts Docker Desktop.
- **Execution Command (NOT EXECUTED):**
  ```powershell
  docker run --rm -d --name safarai-disposable-pg -p 5433:5432 -e POSTGRES_DB=safarai_test -e POSTGRES_USER=safarai_user -e POSTGRES_PASSWORD=safarai_password postgis/postgis:16-3.4-alpine
  ```
- **Tear-Down:**
  ```powershell
  docker stop safarai-disposable-pg
  ```

---

## 7. Concrete Next Steps & Authorization Boundary

No database commands or network connections were executed in this slice.

Before any physical database verification is performed:
1. Determine whether **Strategy A (Disposable Neon Branch)** or **Strategy B (Local Docker on Port 5433)** is preferred.
2. Wait for explicit user instruction authorizing the selected environment.
