# SafarAI — Slice 2.5.14: G3 Database Migration & Live Trip Dependency Audit

> Historical engineering record. Findings, paths and test results reflect the snapshot below. See the [final release report](FINAL-SAFARAI-MAIN-READY-REPORT.md) for the later release candidate.

**Date:** 2026-11-23\
**Status:** AUDIT COMPLETE — VERDICT: APPROVE WITH LIMITATIONS\
**Scope:** Group G3 (Prisma Schema, Migration 0003_live_trip, Rollback Script, Seed Safety)\
**Execution Mode:** READ-ONLY AUDIT & STATIC VALIDATION (Zero DDL/DML executed)\

---

## 1. Baseline & Repository Verification

- **Branch:** `feat/ui-foundation`
- **HEAD Commit:** `562abc458f1bf4ca2bd8e0813e8607407ec1732a`
- **HEAD Subject:** `fix(backend): integrate reliable trip planning orchestration`
- **Parent Commit:** `c37bb072b9d290068afd7134386b48e8fcc4c127`
- **Index State:** Clean (`git diff --cached` is empty; 0 files staged).
- **Worktree State:** 103 unstaged tracked files preserved; all untracked files preserved.
- **Git Lock Status:** No index lock or ongoing operations.

---

## 2. G3 Scope Discovery & Manifest

Discovery of all database schema, migration, rollback, and test artifacts confirmed that Group G3 consists of **exactly 5 files**:

| File Path | Git Status | Responsibility |
|---|---|---|
| `backend/prisma/schema.prisma` | Modified (Tracked) | Prisma schema definition incorporating DEC-045 / DEC-068 unified `Trip` model. Relaxes legacy NOT NULL constraints and declares live trip lifecycle fields. |
| `backend/prisma/migrations/0003_live_trip/migration.sql` | Untracked | Atomic, additive PostgreSQL migration script establishing DDL, partial unique index, and CHECK constraints. |
| `backend/prisma/rollback/0003_live_trip.down.sql` | Untracked | Guarded manual rollback script with zero-data-loss preflight refusals and transactional migration metadata cleanup. |
| `backend/src/db/migration-0003-live-trip.test.ts` | Untracked | Static SQL & schema invariant test suite (10 tests) validating safety, atomicity, and constraint contracts without a DB connection. |
| `backend/src/db/seed-safety.ts` | Modified (Tracked) | Database seed fixtures aligned with DEC-071 nationwide emergency numbers (112 and NHAI 1033 only). |

*Note on file naming:* In historical documentation (`AUDIT/SLICE-2.5.3-FINAL-COMMIT-BOUNDARY-AUDIT.md`), the rollback script was referenced as `0003_live_trip_rollback.sql`. The actual file created on disk is `backend/prisma/rollback/0003_live_trip.down.sql`. Similarly, the schema is located at `backend/prisma/schema.prisma` (there is no `packages/database` in this repository).

---

## 3. Migration Correctness Analysis (`0003_live_trip/migration.sql`)

Line-by-line inspection of `migration.sql` confirms that the migration is strictly **additive and relaxing**:

### 3.1 Existing-Data Compatibility
- **No Data Loss:** Zero `DROP TABLE`, `DROP COLUMN`, `DELETE`, or `TRUNCATE` statements exist in `migration.sql`.
- **Constraint Relaxation:** The 8 historical completed trip metrics and vehicle linkage are relaxed via `DROP NOT NULL`:
  - `vehicle_id`
  - `distance_km`
  - `duration_minutes`
  - `energy_used_kwh`
  - `avg_speed_kmh`
  - `cost_incurred`
  - `ice_cost_baseline`
  - `co2_saved_kg`
  Existing non-null values in pre-existing completed trip rows are untouched.
- **No Inappropriate Defaults:** No default values (e.g. `DEFAULT 0`) are introduced for nullable metric columns. A null metric represents `UNKNOWN` (DEC-068), preventing false zero-consumption or zero-cost calculations.
- **Timestamp Integrity:** The new `updated_at` column is initially populated with each row's historical `created_at` (`UPDATE "trips" SET "updated_at" = "created_at";`), preventing historical trip records from appearing recently modified.

### 3.2 Preflight Safety Guard
Before any DDL is applied, a PL/pgSQL block inspects existing data:
```sql
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM "trips" WHERE "status" IN ('ACTIVE', 'PAUSED') GROUP BY "user_id" HAVING COUNT(*) > 1
  ) THEN
    RAISE EXCEPTION '0003_live_trip refused: a user has more than one ACTIVE/PAUSED trip; resolve those rows first';
  END IF;
END $$;
```
If dirty test data exists with multiple active/paused trips for a single user, the migration refuses to run before touching the table schema.

### 3.3 Relational & Concurrency Integrity Constraints
PostgreSQL enforces the following database invariants that cannot be fully expressed in Prisma schema syntax:
1. **Single Live Trip per User (`trips_one_live_trip_per_user`):**
   `CREATE UNIQUE INDEX "trips_one_live_trip_per_user" ON "trips"("user_id") WHERE "status" IN ('ACTIVE', 'PAUSED');`
   Prevents concurrent race conditions from creating multiple active trips for a single driver.
2. **Single Live Journey per Plan (`trips_source_intent_id_key`):**
   `CREATE UNIQUE INDEX "trips_source_intent_id_key" ON "trips"("source_intent_id");`
   Ensures an intent wizard session cannot be started as multiple live trips.
3. **Optimistic Concurrency Counter (`trips_state_version_nonnegative`):**
   `CHECK ("state_version" >= 0)`
4. **Valid Battery SOC Range (`trips_start_soc_range`):**
   `CHECK ("start_soc_percent" IS NULL OR "start_soc_percent" BETWEEN 0 AND 100)`
5. **Atomic Location Coordinates (`trips_last_location_pair`):**
   Enforces that all 5 location fields (`last_latitude`, `last_longitude`, `last_accuracy_m`, `last_location_at`, `last_location_received_at`) must either be all `NULL` or all `NOT NULL`. Eliminates orphan coordinates or missing timestamps.
6. **Coordinate Geodetic Range (`trips_last_location_range`):**
   `CHECK ("last_latitude" IS NULL OR ("last_latitude" BETWEEN -90 AND 90 AND "last_longitude" BETWEEN -180 AND 180 AND "last_accuracy_m" >= 0))`
7. **Ephemeral Location Restriction (`trips_last_location_only_while_live`):**
   `CHECK ("last_latitude" IS NULL OR "status" IN ('ACTIVE', 'PAUSED'))`
   Guarantees that location coordinates are cleared when a trip transitions to `COMPLETED` or `CANCELLED`. Prevents persistent location history accumulation.

### 3.4 Prisma 5 Limitation Warning
As explicitly noted in `migration.sql` comments, Prisma 5 schema syntax cannot express partial unique indexes or CHECK constraints. Any future developer running `prisma migrate dev` could have Prisma propose dropping these raw SQL constraints. They must be manually preserved in all future migrations.

---

## 4. Rollback and Recovery Review (`0003_live_trip.down.sql`)

The rollback script was evaluated against production safety standards:

1. **Safety Guards Against Silent Data Loss (Refusal Step 1):**
   The down script queries the `trips` table before executing any DDL:
   - **Guard 1 (Lifecycle Data):** Refuses with `RAISE EXCEPTION` if any row has non-null `source_intent_id`, `vehicle_label`, `start_soc_percent`, `started_at`, `paused_at`, `ended_at`, `last_latitude`, `last_location_at`, `last_location_received_at`, or `state_version <> 0`. This guarantees that live or completed journeys created after migration 0003 will **never** have their lifecycle history silently stripped.
   - **Guard 2 (Null Metrics):** Refuses if any trip row contains a `NULL` metric, preventing failures when restoring `NOT NULL` constraints from migration 0002.
   - **Guard 3 (Migration State):** Refuses if `0003_live_trip` is not recorded as finished in `_prisma_migrations`.
2. **Atomic Execution:**
   The entire down script is enclosed in an explicit `BEGIN; ... COMMIT;` block.
3. **Migration Metadata Synchronization:**
   Step 5 deletes the migration record inside the same transaction:
   `DELETE FROM "_prisma_migrations" WHERE "migration_name" = '0003_live_trip';`
   This guarantees that the schema state and Prisma's internal history table remain 100% consistent.
4. **Operational Procedure:**
   Rollback cannot be run via standard `prisma migrate resolve --rolled-back` (which only handles failed migrations). Operators must run `psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f backend/prisma/rollback/0003_live_trip.down.sql` directly.

---

## 5. Live Trip Application Compatibility

The dependency graph between Migration 0003 and the application layer was audited across 5 components:

### 5.1 `backend/src/services/live-trip.service.ts`
- **Field Matching:** Directly consumes all added fields (`sourceIntentId`, `vehicleLabel`, `startSocPercent`, `stateVersion`, `startedAt`, `pausedAt`, `endedAt`, `lastLatitude`, `lastLongitude`, `lastAccuracyM`, `lastLocationAt`, `lastLocationReceivedAt`, `updatedAt`).
- **State Transition Concurrency:** Transitions utilize optimistic locking via Prisma `updateMany`:
  ```ts
  where: { id: current.id, userId, status: current.status, stateVersion: input.expectedVersion },
  data: { ...transitionData(current.status, input.to, now), status: input.to, stateVersion: { increment: 1 } }
  ```
  A stale version or mismatched status updates 0 rows and returns `409 STALE_STATE_VERSION`.
- **Location Clearance on Completion:** `transitionData()` explicitly sets all 5 location fields to `null` on `COMPLETED` and `CANCELLED`, satisfying database constraint `trips_last_location_only_while_live`.
- **Location Rate-Limiting & Idempotency:** `recordLocation()` evaluates `lastLocationReceivedAt <= now - 5000ms` and `lastLocationAt < recordedAt` inside the SQL WHERE clause, preventing duplicate or replayed fixes from triggering writes or socket events.
- **Privacy & Coordinate Logging:** GPS coordinates are never passed to Pino loggers (`logger.info` logs only `tripId`, `status`, `stateVersion`).

### 5.2 `backend/src/controllers/live-trip.controller.ts`
- Enforces user isolation by extracting `userId` from verified JWT claims (`req.user.sub`), preventing client-supplied identity spoofing.
- In `location()` handler, validation failures sanitize error output to return only invalid field names (`{ fields: ['latitude'] }`), never echoing client-submitted coordinates in HTTP error responses.

### 5.3 `backend/src/routes/trip.routes.ts`
- Registers Live Trip routes:
  - `POST /live` (`rateLimiters.liveTripLifecycle`) -> `start`
  - `GET /:tripId/live` -> `get`
  - `POST /:tripId/transition` (`rateLimiters.liveTripLifecycle`) -> `transition`
  - `POST /:tripId/location` (`rateLimiters.liveTripLocation`) -> `location`
- Registered strictly before `GET /:tripId` to avoid `:tripId` route parameter shadowing.

### 5.4 `backend/src/services/trip.service.ts`
- `toTripDto()` safely handles nullable metric values (`metric(trip.distanceKm)`) returning `null` instead of `0`.
- Vehicle model display falls back cleanly to `trip.vehicleLabel` when `trip.vehicle` foreign key is null.

### 5.5 `backend/src/realtime/socket.ts`
- Real-time room broadcasts (`trip:<tripId>`) are guarded by `emitToAuthorizedMembers` which re-validates JWT claims and room membership at broadcast time.

---

## 6. Safe Validation Evidence

All checks executed without starting Docker or connecting to external databases:

| Command | Exit Code | Evidence / Result |
|---|---|---|
| `pnpm --filter @safarai/backend exec prisma validate` | **0** | `The schema at prisma\schema.prisma is valid 🚀` |
| `vitest run src/db/migration-0003-live-trip.test.ts` | **0** | **10 passed (10 total)** |
| `vitest run src/repositories/trip.status.contract.test.ts` | **0** | **1 passed (1 total)** |
| `vitest run src/services/live-trip.service.test.ts` | **0** | **29 passed (29 total)** |
| `vitest run src/routes/live-trip.routes.test.ts` | **0** | **30 passed (30 total)** |
| `vitest run src/realtime/socket.security.test.ts` | **0** | **35 passed (35 total)** |
| `pnpm --filter @safarai/backend exec tsc --noEmit` | **0** | 0 TypeScript compilation errors |
| `pnpm --filter @safarai/backend run lint` | **0** | 0 ESLint warnings / errors |

### Mocked vs Real Verification Distinctions
- **Mocked:** `live-trip.service.test.ts` uses an in-memory Prisma mock that mimics the PostgreSQL partial index and CHECK constraints. It validates business logic, error propagation, and state machine transitions.
- **Static:** `migration-0003-live-trip.test.ts` reads SQL files directly to verify syntax, transaction boundaries, index definitions, and constraint rules.
- **Unverified on Real PostgreSQL:** Physical application of `migration.sql` and `0003_live_trip.down.sql` against a live PostgreSQL 16 engine has **not** been run in this environment.

---

## 7. Security & Privacy Review

- **Classification:**
  - **Critical:** 0 issues found.
  - **High:** 0 issues found.
  - **Medium (Operational Invariant):** Future `prisma migrate dev` could drop partial indexes and CHECK constraints if developer overlooks migration diffs. Documented clearly in migration header.
  - **Low (Minor):** Schema contains `Vehicle?` with `onDelete: Cascade`. If a user deletes a garage vehicle that was once linked to a live trip, `vehicle_id` becomes null, but `vehicle_label` preserves the vehicle's model name.
- **No Secret Leakage:** Migration files contain zero connection strings, passwords, or credentials.
- **No Dynamic SQL Injection:** All migration and rollback statements use static DDL without variable interpolation.
- **Location Privacy:** No location breadcrumbs table exists. Coordinates are constrained to live states only and cleared upon trip completion/cancellation.

---

## 8. Commit Readiness Verdict & Recommendations

### Verdict: APPROVE WITH LIMITATIONS

**Justification:**
1. The migration SQL is completely additive and relaxing. It preserves 100% of existing trip records and historical metrics.
2. The rollback script contains ironclad refusal guards preventing data loss if live trip records exist.
3. The Prisma schema compiles cleanly and is verified by `prisma validate`.
4. All 105 static and unit tests pass with zero errors.
5. **Limitation:** Physical DDL execution on a real PostgreSQL database was not performed due to sandbox network/service boundaries.

### Recommended Commit Boundaries

To maintain clean Git history and modular separation:
1. **Group G3 (Schema & Migration Foundation — 5 files):**
   - `backend/prisma/schema.prisma`
   - `backend/prisma/migrations/0003_live_trip/migration.sql`
   - `backend/prisma/rollback/0003_live_trip.down.sql`
   - `backend/src/db/migration-0003-live-trip.test.ts`
   - `backend/src/db/seed-safety.ts`
   *Proposed commit message:* `fix(db): add live trip schema migration 0003 and safety invariants`

2. **Subsequent Group (Phase 8 Live Trip Application & Routes):**
   - Staging `live-trip.service.ts`, `live-trip.controller.ts`, `live-trip.service.test.ts`, `live-trip.routes.test.ts`, `trip.routes.ts`, `socket.ts`, and `socket.security.test.ts` in the slice immediately following G3.

---

## 9. Next Recommended Operation

Request explicit user authorization to stage and commit Group G3 (5 files) using the exact approved manifest.
