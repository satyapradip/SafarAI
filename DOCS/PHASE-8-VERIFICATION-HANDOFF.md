# Phase 8 (Live Trip) — real-infrastructure verification handoff

> **Historical record.** Findings and proposed work refer to the revision reviewed below. For the current checkout use [the documentation index](README.md) and [current handoff](PHASES.md#current-handoff).


> Historical handoff. Use the [current infrastructure runbook](../AUDIT/OTHER-DEVICE-INFRASTRUCTURE-VALIDATION.md) for new verification. The commands and results below apply to this earlier phase.

Written 2026-11-02 on branch `feat/ui-foundation`, HEAD `7a7a855` (Phase 8 work is **uncommitted** in the working
tree). Phase 8 implementation is complete; its verification against real PostgreSQL, Redis, Socket.IO and a browser
has **not** run, because the development machine cannot run Docker reliably (~1 GB RAM free). This document lets
another developer or machine finish that verification without the conversation history.

Related records (read for detail, not required to follow this document): `DOCS/MEMORY.md` DEC-068,
`AUDIT/LIVE-TRIP-AUDIT.md` (§5 implementation, §6 test results, §7 historical DRAFT trips),
`AUDIT/FRONTEND-REBUILD-PROGRESS.md` (Slice 8 and the earlier QA environment).

> Rule for whoever runs this: a check is complete only when it actually ran and its output is recorded in §6.
> A skipped test (vitest prints `skipped` or `[BLOCKED]`) is **not** a pass.

---

## 1. Current implementation status

### 1.1 What Phase 8 contains

| Area | Files | Summary |
|---|---|---|
| Migration `0003_live_trip` | `backend/prisma/migrations/0003_live_trip/migration.sql`, `backend/prisma/schema.prisma` (`Trip`) | One explicit `BEGIN … COMMIT`. Preflight refuses if a user already has > 1 ACTIVE/PAUSED row. `vehicle_id` and the seven metric columns become nullable (values untouched). Adds `source_intent_id`, `vehicle_label`, `start_soc_percent`, `state_version` (default 0), `started_at`, `paused_at`, `ended_at`, `last_latitude`, `last_longitude`, `last_accuracy_m`, `last_location_at`, `last_location_received_at`, `updated_at` (set to `created_at` for existing rows). Indexes: `trips_source_intent_id_key` (unique), `trips_user_id_status_idx`, `trips_one_live_trip_per_user` (partial unique, `status IN ('ACTIVE','PAUSED')`). CHECKs: `trips_state_version_nonnegative`, `trips_start_soc_range`, `trips_last_location_pair`, `trips_last_location_range`, `trips_last_location_only_while_live`. |
| Manual rollback | `backend/prisma/rollback/0003_live_trip.down.sql` | Not run by Prisma. Refuses if any lifecycle data, unknown metric or missing vehicle exists, or if 0003 is not recorded as applied. Deletes the `_prisma_migrations` row for 0003 in the same transaction. Loses only `updated_at`. |
| Shared contract | `packages/types/src/trip/live.ts`; `packages/types/src/trip/index.ts` (`TripDto` metrics `number \| null`) | Requests, `LiveTripDto`, events, limits, helpers. |
| Lifecycle REST | `backend/src/services/live-trip.service.ts`, `backend/src/controllers/live-trip.controller.ts`, `backend/src/routes/trip.routes.ts` | `POST /api/v1/trips/live`, `GET /api/v1/trips/:id/live`, `POST /api/v1/trips/:id/transition`, `POST /api/v1/trips/:id/location`. Signed-in owner only; 404 for missing and foreign alike. Status codes in §4 step 10. |
| `/complete` | `backend/src/services/carbon-analytics.service.ts` | 409 `TRIP_NOT_COMPLETED` unless the trip is COMPLETED (or a legacy DRAFT log with no plan link). |
| Location | same service | Only while ACTIVE; 422 `LOCATION_IN_FUTURE` (> 5 s skew), 422 `STALE_LOCATION` (> 2 min old or before `started_at`); not newer → 200 `accepted:false NOT_NEWER`; < 5 s after last accepted → 200 `accepted:false THROTTLED` (enforced by the conditional UPDATE in PostgreSQL); last fix only; cleared on COMPLETED/CANCELLED. Rate limits: `liveTripLifecycle` 60/10 min, `liveTripLocation` 30/min per user. |
| Socket.IO | `backend/src/realtime/socket.ts`, `socket-auth.ts` | Access token in handshake `auth`; invalid token refused (not downgraded). `trip:<id>` rooms owner-only. New server events `trip:state`, `trip:location`, re-authorized per member at send time. `telemetry:push` still refused. |
| Frontend session/refresh | `frontend/src/lib/api-client.ts` (`refreshSession` single flight, `subscribeAccessToken`, `endSession`), `providers/AuthProvider.tsx`, `providers/SocketProvider.tsx`, `lib/realtime.ts`, `lib/realtime-session.ts`, `lib/use-trip-room.ts` | One page-wide refresh; socket reconnects on token change; refresh a minute before expiry while in a private room; rejoins only granted rooms; REST reload after each (re)join; stale `stateVersion` ignored. |
| Live Trip UI | `frontend/src/app/trips/[id]/live/page.tsx`, `frontend/src/lib/live-trip.ts` | Start / pause / resume / end / cancel, opt-in location, last fix with age, straight-line distance (labelled), entered start battery, live battery "not available", map "unavailable". |

### 1.2 Verification levels (as of this handoff)

| Item | Implemented | Unit / mock tested | DB integration tested | Socket.IO vs running backend | Browser tested |
|---|---|---|---|---|---|
| Migration 0003 SQL | Yes | Static SQL review only (`backend/src/db/migration-0003-live-trip.test.ts`, 10) | **No** — never executed | — | — |
| Rollback SQL | Yes | Static review only (same file) | **No** | — | — |
| Partial unique index / CHECKs | Yes | Simulated by an in-memory fake (`live-trip.service.test.ts`) | **No** | — | — |
| Optimistic concurrency (`state_version`) | Yes | In-memory fake (29 service tests) | **No** | — | — |
| Lifecycle REST (auth, validation, codes) | Yes | Stubbed service (`live-trip.routes.test.ts`, 30) | **No** | — | **No** |
| Location validation / throttle | Yes | Service + routes tests | **No** | — | **No** |
| Socket.IO auth and room ownership | Yes | Real Socket.IO server in-process, real signed tokens, raw clients (`socket.security.test.ts`, 35) | — | **No** (not against the running backend with real DB/Redis) | **No** |
| Token refresh / reconnect races | Yes | `realtime-session.test.ts` (14), `api-client.session.test.ts` (8) | — | **No** | **No** |
| Live Trip page | Yes | View-model helpers (`live-trip.test.ts` 9, `realtime.test.ts` 7) | — | — | **No** |
| `next build` | — | — | — | — | **Not run** (memory) |

### 1.3 Last measured automated results (2026-11-02, from `AUDIT/LIVE-TRIP-AUDIT.md` §6.2)

| Check | Result |
|---|---|
| `packages/types` `tsc` build | Pass |
| Backend `tsc --noEmit` and `tsc` build | Pass |
| Frontend `tsc --noEmit` | Pass, 0 errors |
| Backend vitest | 60 files (59 passed, 1 skipped); 1279 passed, 13 skipped (the 13 need `SAFARAI_INTEGRATION_DB=1`) |
| Types vitest | 18 files, 422 passed |
| Frontend vitest | 40 files, 722 passed |
| ESLint | types / backend / frontend 0 errors (1 pre-existing `no-img-element` warning, `CorridorPlacesCard.tsx`) |
| `next build` | Not run |

Re-run these on the verification machine before anything else (§4 step 0); Phase 9 work may have changed the counts.

---

## 2. Outstanding verification checklist

Every row is a release blocker for Live Trip. Record evidence in §6.

| # | Area | What must be shown |
|---|---|---|
| V1 | Migration 0003 on PostgreSQL | `prisma migrate deploy` applies 0003 to the approved QA database; `prisma migrate status` reports the schema up to date; every index and CHECK in §1.1 exists (`\d trips`). |
| V2 | Existing-trip preservation | Row count and every column value of pre-existing `trips` rows identical before and after (except the new columns; `updated_at = created_at`). |
| V3 | Historical DRAFT records | The read-only query in `AUDIT/LIVE-TRIP-AUDIT.md` §7 is run and recorded; `GET /trips/:id/live` and `POST /trips/:id/transition` answer 404 for a legacy DRAFT/COMPLETED row and leave it unchanged. No data migration. |
| V4 | Database concurrency | Two concurrent transactions cannot leave a user with two ACTIVE/PAUSED rows; the loser fails with a unique violation on `trips_one_live_trip_per_user` (API: 409 `ACTIVE_TRIP_EXISTS`). |
| V5 | Partial unique index | Index exists with predicate `status IN ('ACTIVE','PAUSED')`; many COMPLETED/CANCELLED rows per user are still allowed. |
| V6 | Optimistic concurrency | Two transitions with the same `expectedVersion`: exactly one 200, the other 409 `STALE_STATE_VERSION`; `state_version` incremented exactly once. Repeating an applied transition → 200 `replayed: true`. |
| V7 | Rollback rehearsal | On a **separate disposable** database only: rollback refuses while lifecycle data exists; on a clean copy it succeeds, removes the 0003 record, and re-deploy reapplies 0003. |
| V8 | Redis readiness | `GET /api/v1/health/ready` reports `redis: "ok"` (real Redis, not `in-memory fallback`). |
| V9 | Backend health | `/api/v1/health/live` 200; `/api/v1/health/ready` 200 `READY` with `database: "ok"`. |
| V10 | Lifecycle REST | Every status code listed in §4 step 10 observed against the running backend. |
| V11 | Socket.IO authentication | Valid access token connects; tampered/expired token is refused (not downgraded to anonymous); no token = anonymous (public rooms only). |
| V12 | Room ownership and isolation | Owner's `trip:join` acks `{ok:true}`; another account's join for the same trip is refused with the same code as a missing trip; account B never receives A's `trip:state`/`trip:location`. |
| V13 | Token refresh and reconnect | After access-token expiry/refresh the socket reconnects with the new token and rejoins the trip room; sign-out leaves the room; no duplicate refresh requests. |
| V14 | Location event delivery | Accepted fix → owner receives `trip:location`; throttled / not-newer fix → no event; coordinates absent from backend logs. |
| V15 | Full browser journey | Guest opens plan → sign in → back → start → share location → pause → resume → end; reload restores state from REST; second tab stays consistent; cancel path; at 375/768/1024/1280/1440. |
| V16 | Next.js production build | `pnpm --filter @safarai/frontend build` (`next build`) succeeds. |

---

## 3. Environment setup

### 3.1 What the repository actually defines (verified 2026-11-02)

**`docker-compose.yml` (repo root)** — the development stack, **not** the QA stack:

| Service | `container_name` | Image | Host port | Notes |
|---|---|---|---|---|
| `postgres` | `safarai_postgres` | `postgis/postgis:16-3.4-alpine` | `5432:5432` | Database `safarai_db`, user `safarai_user` (dev default credentials are in the compose file; do not copy them elsewhere). Named volume `safarai_pgdata`. |
| `redis` | `safarai_redis` | `redis:7-alpine` | `6379:6379` | Named volume `safarai_redisdata`. |

**QA environment used in earlier slices** (`AUDIT/FRONTEND-REBUILD-PROGRESS.md` Slice 3/5/6). These containers were
started by hand with `docker run --rm`; **no script or compose file for them exists in the repository**:

| Name | Kind | Where | Notes |
|---|---|---|---|
| `safarai_qa_postgres` | container (PostGIS) | `127.0.0.1:15432` | `--rm`, no volume: stopping it deletes all QA data. |
| `safarai_qa` | database in `safarai_qa_postgres` | — | Main QA database. Had migrations 0001–0002 plus QA fixtures (QA users, `QA-Fixture Test EV`, stations "QA Fixture Charger A/B", trip logs). |
| `safarai_it` | database in `safarai_qa_postgres` | — | Disposable database used for the DB integration tests (`SAFARAI_INTEGRATION_DB=1`). |
| `safarai_qa_redis` | container (Redis) | `127.0.0.1:56379` | `--rm`. |

The brief that requested this document referred to "`safarai_postgres`, `safarai_redis`, `safarai_qa`, `safarai_it`".
Per the repository, `safarai_postgres`/`safarai_redis` are the **compose dev containers**, while `safarai_qa`/`safarai_it`
were **databases inside `safarai_qa_postgres`**. Before running anything, identify which of these exist on the
verification machine (§4 steps 1–3) and decide with the owner which PostgreSQL instance hosts the QA databases.
If the `--rm` QA containers no longer exist, `safarai_qa` and its fixtures are gone; recreating them is a new setup,
not a continuation, and must be recorded as such.

**Environment variable names (from `backend/src/config/index.ts`, `backend/prisma/schema.prisma`, frontend source):**

| Variable | Used by | Notes |
|---|---|---|
| `DATABASE_URL`, `DIRECT_URL` | backend, Prisma (`datasource db { url, directUrl }`) | Prisma needs both. |
| `REDIS_URL` | backend | Must be `redis://` or `rediss://`; anything else fails startup with `Invalid environment variables configuration: REDIS_URL`. |
| `PORT` | backend | Default 5000; earlier QA used 5055. |
| `CORS_ORIGIN` | backend (HTTP and Socket.IO) | Default `http://localhost:3000`. |
| `NODE_ENV` | backend | Use `development` for QA (production refuses dev secrets and requires `REDIS_URL`). |
| `JWT_ACCESS_EXPIRES_IN` | backend | Default `15m`; may be shortened **for the QA process only** to exercise V13. |
| `SAFARAI_INTEGRATION_DB` | backend tests | `1` opts in to DB tests; must come from the shell (vitest reads it before dotenv). A non-local `DATABASE_URL` additionally requires `SAFARAI_PHASE1_ENDPOINT`. |
| `NEXT_PUBLIC_API_URL` | frontend | e.g. `http://localhost:5055/api/v1`. |
| `NEXT_PUBLIC_WS_URL` | frontend | Optional; defaults to the API origin. |
| `NEXT_PUBLIC_OLA_MAPS_API_KEY` | frontend | Browser key only (see `CLAUDE.md` known blocker). Not needed for Live Trip. |

Configuration rule: **every override is process-scoped** (set in the shell for one command). `backend/.env` and
`frontend/.env` are never edited. Note: `backend/.env` currently contains an invalid `REDIS_URL`
(Slice 3 finding), so the backend will not start without a process-scoped `REDIS_URL`.

### 3.2 Required software

| Tool | Version source |
|---|---|
| Node.js 24.x | root `package.json` `engines.node: ">=24 <25"` |
| pnpm 11.22.0 | root `package.json` `packageManager` |
| Docker Desktop / Engine with Compose | for PostGIS 16 + Redis 7 |
| `psql` (PostgreSQL 16 client) | optional; can be used inside the container via `docker exec` |
| A Chromium browser (Playwright or manual) | for V15 |

### 3.3 Memory recommendations

Measured on the old machine: Live Trip QA could not start with ~1 GB free of 7.34 GB. Rough budget for one run:
PostGIS ~300–500 MB, Redis ~50 MB, backend (`tsx`) ~300–400 MB, `next dev` ~1–1.5 GB, a browser ~0.5–1 GB,
`next build` ~1.5–2 GB at peak. **Recommend ≥ 4 GB free before starting the full stack**, and do not run
`next build` while `next dev` and the browser are open. Docker Desktop's VM memory limit must be at least 2 GB.

### 3.4 Safe startup sequence

1. Check free memory and that Docker is running (§4 step 1).
2. List **all** containers and ports; identify anything already on 5432, 6379, 15432, 56379, 5055, 3000 (§4 step 2).
3. Start or reuse only the SafarAI PostgreSQL/Redis containers the owner approved. Never stop, remove or restart
   containers that belong to other projects.
4. Verify database identity (§4 step 3) before any Prisma command.
5. Start the backend with process-scoped variables; wait for `/health/ready` 200.
6. Start the frontend dev server (on Windows: from PowerShell — from Git Bash its PostCSS worker fails with exit
   `0xc0000142`, Slice 1 note).

### 3.5 Recognising infrastructure failures (not product failures)

| Symptom | Meaning |
|---|---|
| `error during connect` / `Cannot connect to the Docker daemon` | Docker not running. |
| Container `Exited (137)` or the VM restarts | Out of memory (OOM). Free memory before retrying. |
| Prisma `P1001: Can't reach database server` | Wrong host/port or container down. |
| Prisma `P1000: Authentication failed` | Wrong credentials in the process-scoped URL. |
| Prisma `P3009` / migration "failed" | A migration failed mid-way; for 0003 the transaction rolled back (see §4 step 5). |
| Backend exits `Invalid environment variables configuration: <NAME>` | That variable is malformed (names only, never values). |
| `/health/ready` 503 `database: unavailable` | DB unreachable from the backend. |
| `/health/ready` `redis: "in-memory fallback"` | Redis not reached; V8 is **not** satisfied. |
| vitest `skipped` / `[BLOCKED] …` lines | DB tests did not run — not a pass. |
| `EADDRINUSE` | Port taken; find the owner before changing anything. |

---

## 4. Exact execution sequence

Commands are given for **bash** (Git Bash / Linux / macOS). PowerShell equivalent of a process-scoped variable:
`$env:NAME='value'; <command>; Remove-Item Env:NAME`. Placeholders in `<angle brackets>` are values the operator
supplies; never paste real secrets into this document or any log you attach.

Legend: **[READ]** read-only · **[WRITE]** changes state, approved target only · **[DESTRUCTIVE]** disposable target only.

### Step 0 — Baseline on the verification machine [READ]
```bash
git branch --show-current && git rev-parse HEAD && git status --porcelain | wc -l
pnpm install --frozen-lockfile        # only if node_modules is missing; WRITE to node_modules only
pnpm typecheck && pnpm lint && pnpm test
```
Record the counts. The backend run must show the 13 DB tests as skipped (no opt-in yet).

### Step 1 — Docker and resources [READ]
```bash
docker version
docker info --format '{{.MemTotal}} {{.NCPU}}'
docker system df
# Windows host memory: PowerShell  Get-CimInstance Win32_OperatingSystem | Select FreePhysicalMemory,TotalVisibleMemorySize
# Linux: free -m     macOS: vm_stat
```

### Step 2 — Existing containers and ports [READ]
```bash
docker ps -a --format 'table {{.Names}}\t{{.Image}}\t{{.Status}}\t{{.Ports}}'
docker ps -a --filter name=safarai --format '{{.Names}} {{.Status}} {{.Ports}}'
# Ports: PowerShell  Get-NetTCPConnection -State Listen | Where-Object LocalPort -in 3000,5055,5432,6379,15432,56379
# Linux/macOS: lsof -iTCP -sTCP:LISTEN -nP | grep -E ':(3000|5055|5432|6379|15432|56379)\b'
```
If the dev stack is needed and not running, `docker compose up -d postgres redis` from the repo root **[WRITE]**
starts only `safarai_postgres` and `safarai_redis`. Do not run `docker compose down -v` (deletes the volumes).

### Step 3 — Database identity [READ]
Replace `<container>` with the approved PostgreSQL container and `<db>` with the target database.
```bash
docker exec <container> psql -U <user> -d <db> -c "SELECT current_database(), current_user, inet_server_port(), version();"
docker exec <container> psql -U <user> -l
docker exec <container> psql -U <user> -d <db> -c "SELECT migration_name, finished_at, rolled_back_at FROM _prisma_migrations ORDER BY started_at;"
docker exec <container> psql -U <user> -d <db> -c "SELECT COUNT(*) FROM trips;"
```
Expected for the QA database before 0003: `0001_phase1_foundation`, `0002_trip_status` finished, no `0003_live_trip`.
Stop if `current_database()` is not the approved name, or the host is anything but local.

### Step 4 — Prisma migration status [READ]
```bash
cd backend
DATABASE_URL='<qa-url>' DIRECT_URL='<qa-url>' pnpm exec prisma migrate status
```
Prisma prints the datasource (`PostgreSQL database "<db>" … at "<host:port>"`): confirm it is the QA database.
Do **not** use `pnpm db:phase1:*` — that CLI is hard-wired to the Neon development database in `backend/.env`.

### Step 5 — Apply 0003 to the approved QA database [WRITE]
Before applying, capture the V2 baseline:
```bash
docker exec <container> psql -U <user> -d <db> -c "\copy (SELECT * FROM trips ORDER BY id) TO '/tmp/trips_before_0003.csv' CSV HEADER"
docker exec <container> psql -U <user> -d <db> -c "SELECT status, COUNT(*) FROM trips GROUP BY 1 ORDER BY 1;"
```
(The `/tmp` path is **inside the container**; for `--rm` containers copy it out with `docker cp`.) Then:
```bash
cd backend
DATABASE_URL='<qa-url>' DIRECT_URL='<qa-url>' pnpm exec prisma migrate deploy
DATABASE_URL='<qa-url>' DIRECT_URL='<qa-url>' pnpm exec prisma migrate status
docker exec <container> psql -U <user> -d <db> -c '\d trips'
```
V2 check: export the pre-existing rows' original columns again and diff against the baseline (they must match;
new columns are NULL/0, `updated_at = created_at`). V3: run the §7 query from `AUDIT/LIVE-TRIP-AUDIT.md`.
If deploy fails: the script's transaction rolled back; record the error, fix the cause, then
`pnpm exec prisma migrate resolve --rolled-back 0003_live_trip` and deploy again (only valid for a *failed* migration).
**Never** use `prisma migrate dev`, `migrate reset` or `db push` on the QA database.

### Step 6 — DB integration tests [WRITE to the disposable `safarai_it` only]
`safarai_it` must have 0001–0003 applied (repeat step 5 against it). Then:
```bash
cd backend
SAFARAI_INTEGRATION_DB=1 DATABASE_URL='<it-url>' DIRECT_URL='<it-url>' pnpm exec vitest run src/api-integration.test.ts src/repositories/station.repository.integration.test.ts
```
Expected: none of the 13 tests skipped; no `[BLOCKED]` line. These suites write and clean up fixtures, so never
point them at `safarai_qa`. **Gap:** no automated DB integration test exists yet for the live-trip service,
the partial index or optimistic concurrency; those are covered by the manual procedures in steps 7 and 10. Writing
such a suite is recommended follow-up work.

### Step 7 — Concurrency (V4–V6) [WRITE, disposable `safarai_it` or test rows in QA tagged by a QA account]
SQL level (two `psql` sessions on the same database, using one existing test user id `<uid>`):
```sql
-- session A                               -- session B
BEGIN;                                     BEGIN;
INSERT INTO trips (id, user_id, status, created_at)  -- adjust to the table's required columns after 0003
  VALUES (gen_random_uuid(), '<uid>', 'ACTIVE', now());
                                           INSERT … same user, status 'PAUSED';   -- blocks on A
COMMIT;                                    -- B now fails: duplicate key … "trips_one_live_trip_per_user"
                                           ROLLBACK;
```
Check `\d trips` for the real required columns first; do not guess. Clean up the rows you inserted.
API level (preferred; uses the real code path): with a signed-in QA account and a trip from `POST /trips/live`, send
two `POST /trips/:id/transition` requests with the same `expectedVersion` at the same moment (e.g. two `curl` in the
background); expect one 200 and one 409 `STALE_STATE_VERSION`, and `state_version` incremented once. Starting a
second plan while one trip is ACTIVE → 409 `ACTIVE_TRIP_EXISTS`.

### Step 8 — Rollback rehearsal [DESTRUCTIVE — separate disposable database only]
Create a new database (e.g. `safarai_rollback_rehearsal`) in the QA container, apply 0001–0003 to it, then:
```bash
docker exec <container> psql -U <user> -c "CREATE DATABASE safarai_rollback_rehearsal;"
cd backend
DATABASE_URL='<rehearsal-url>' DIRECT_URL='<rehearsal-url>' pnpm exec prisma migrate deploy
# 8a. refusal: insert one row with lifecycle data (or start a trip through the API pointed at this DB), then
docker exec -i <container> psql -U <user> -d safarai_rollback_rehearsal -v ON_ERROR_STOP=1 < prisma/rollback/0003_live_trip.down.sql
#     expected: "0003 rollback refused: … hold live-trip lifecycle data"; schema unchanged
# 8b. success: remove only those rehearsal rows, run the same command again
#     expected: COMMIT; `_prisma_migrations` has no 0003 row; `\d trips` matches 0002
# 8c. re-apply: prisma migrate deploy applies 0003 again; migrate status up to date
docker exec <container> psql -U <user> -c "DROP DATABASE safarai_rollback_rehearsal;"   # DESTRUCTIVE, rehearsal DB only
```
**Prohibited:** running the rollback, `DROP DATABASE` or row deletes against `safarai_qa`, `safarai_db`, Neon, or any
production database.

### Step 9 — Backend with process-scoped QA configuration [WRITE: starts a process]
```bash
cd backend
NODE_ENV=development PORT=5055 DATABASE_URL='<qa-url>' DIRECT_URL='<qa-url>' REDIS_URL='redis://127.0.0.1:<redis-port>' \
CORS_ORIGIN='http://localhost:3000' pnpm dev
```
Optional for V13 only: add `JWT_ACCESS_EXPIRES_IN=2m` to this process.

### Step 10 — Readiness and REST [READ, then WRITE with QA accounts]
```bash
curl -s http://localhost:5055/api/v1/health/live
curl -s -w ' %{http_code}\n' http://localhost:5055/api/v1/health/ready   # expect 200 READY, database ok, redis ok
curl -s http://localhost:5055/api/v1/health
```
Lifecycle (QA account, access token from `POST /api/v1/auth/login`; keep tokens out of saved logs):

| Call | Expected |
|---|---|
| `POST /trips/live {intentSessionId}` (owned plan) | 201; again → 200 same trip |
| same, plan started by another account | 409 `PLAN_ALREADY_STARTED` |
| no token | 401 |
| `GET /trips/:id/live` as owner / as other account / unknown id / legacy log | 200 / 404 / 404 / 404 |
| `POST /trips/:id/transition {to:"ACTIVE", expectedVersion:0}` | 200, version 1 |
| repeat the same | 200 `replayed: true` |
| stale `expectedVersion` | 409 `STALE_STATE_VERSION` |
| illegal (e.g. ACTIVE → CANCELLED) | 409 `INVALID_TRIP_TRANSITION` |
| `POST /trips/:id/location` valid, ACTIVE | 200 `accepted: true` |
| again within 5 s / not newer | 200 `accepted: false` `THROTTLED` / `NOT_NEWER` |
| `recordedAt` > 5 s in future / > 2 min old | 422 `LOCATION_IN_FUTURE` / `STALE_LOCATION` |
| location while PAUSED / PLANNED | 409 `TRIP_NOT_ACTIVE` |
| COMPLETED or CANCELLED | `last_*` columns cleared in DB |
| `POST /trips/:id/complete` on an unfinished trip | 409 `TRIP_NOT_COMPLETED` |

### Step 11 — Socket.IO (V11–V14)
No standalone socket test script exists in the repository. Use the browser app (step 12) with DevTools → Network →
WS, which shows the handshake, `trip:join` acks and `trip:state` / `trip:location` frames. Check: anonymous socket
joins only public rooms; a tampered token is refused; account B (second browser profile) gets a refusal joining A's
trip and receives none of A's events; after an access-token refresh the socket reconnects and rejoins; backend logs
contain no token and no coordinates. The in-process suite `backend/src/realtime/socket.security.test.ts` remains the
regression guard; it is not a substitute for this step.

### Step 12 — Browser journey (V15) [WRITE with QA accounts]
```bash
cd frontend
NEXT_PUBLIC_API_URL='http://localhost:5055/api/v1' pnpm dev      # Windows: run from PowerShell
```
Journey: plan a trip signed out → open live page → sign in → returned → Start → allow location → see last fix with
age → Pause → Resume → End (confirm). Reload at each state (REST must restore it). Open the trip in a second tab and
transition in one: the other updates. Cancel path from PAUSED. Deny location permission: page explains, no fake fix.
Repeat layout checks at 375 / 768 / 1024 / 1280 / 1440 (no horizontal overflow, one `h1`, keyboard focus visible).

### Step 13 — Production build (V16)
Stop `next dev` and close the browser first (memory).
```bash
pnpm --filter @safarai/frontend build
```

---

## 5. Safety requirements

- Never run the 0003 rollback, `DROP DATABASE`, `prisma migrate reset`, `prisma db push` or `prisma migrate dev`
  against the main QA database (`safarai_qa`), the dev compose database (`safarai_db`), the Neon development
  database, or production. Rollback only on a database created for the rehearsal.
- Never run anything against production.
- Never modify `backend/.env` or `frontend/.env`; use process-scoped variables.
- Never print, paste, commit or attach credentials, tokens, cookies or connection strings with passwords.
- Never stop, remove or prune containers, volumes or networks that are not SafarAI's (`docker system prune`,
  `docker volume prune`, `docker compose down -v` are prohibited).
- Never delete existing QA data. Rows you insert for a test are tagged/identifiable and removed by you.
- Never claim a test passed unless it ran; skipped is not passed. Record exact output.
- Preserve every `_prisma_migrations` record. The only permitted removal is the 0003 row in the rehearsal database,
  done by the rollback script itself.
- The `--rm` QA containers lose all data when stopped: do not stop them while their data is still needed.

---

## 6. Completion checklist

Nothing below is complete as of this handoff. Fill the evidence column with the command, date, machine and the
actual output or test reference.

| Done | ID | Task | Evidence |
|---|---|---|---|
| [ ] | S0 | Baseline typecheck / lint / unit tests on the verification machine | |
| [ ] | S1 | Docker running; free memory recorded | |
| [ ] | S2 | Containers and ports inventoried; approved QA target named by the owner | |
| [ ] | S3 | Database identity verified (`current_database()`, local host, migration history) | |
| [ ] | V1 | 0003 applied to QA DB; `migrate status` up to date; `\d trips` shows all indexes and CHECKs | |
| [ ] | V2 | Pre-existing trip rows unchanged (before/after diff) | |
| [ ] | V3 | DRAFT audit query recorded; legacy rows 404 on live endpoints and unchanged | |
| [ ] | IT | DB integration suites ran with 0 skipped on `safarai_it` | |
| [ ] | V4 | Concurrent second live trip refused by the partial index / 409 `ACTIVE_TRIP_EXISTS` | |
| [ ] | V5 | Partial index predicate verified; multiple finished trips per user allowed | |
| [ ] | V6 | Same-version concurrent transitions: one 200, one 409 `STALE_STATE_VERSION` | |
| [ ] | V7 | Rollback rehearsal: refusal, success, re-deploy, rehearsal DB dropped | |
| [ ] | V8 | `/health/ready` reports real Redis `ok` | |
| [ ] | V9 | `/health/live` and `/health/ready` 200 | |
| [ ] | V10 | All lifecycle REST codes in step 10 observed | |
| [ ] | V11 | Socket handshake: valid accepted, tampered refused, none anonymous | |
| [ ] | V12 | Room ownership and cross-account isolation | |
| [ ] | V13 | Refresh-driven reconnect and rejoin; sign-out leaves room | |
| [ ] | V14 | `trip:location` delivered only for accepted fixes; no coordinates in logs | |
| [ ] | V15 | Full browser journey incl. reload, second tab, cancel, permission denied, 5 widths | |
| [ ] | V16 | `next build` succeeds | |
| [ ] | DOC | `AUDIT/LIVE-TRIP-AUDIT.md` §6 and `DOCS/MEMORY.md` DEC-068 updated with the results | |

---

## Addendum A — additional checks (Phase 11, 2026-11-02)

Added by the release-readiness review (`DOCS/PHASE-11-RELEASE-READINESS.md`). Same safety rules as §5. In addition:
never run these against the Neon development database (`pnpm db:phase1:*` targets it); confirm the target with
§4 step 3 before every write; mocked tests never count as evidence for any row below.

### A.1 Migration prechecks (before §4 step 5)
| # | Check | Expected |
|---|---|---|
| A1 | `_prisma_migrations` lists `0001_phase1_foundation`, `0002_trip_status` finished, no `0003_live_trip`, no row with `rolled_back_at` or unfinished | Exactly that; otherwise stop |
| A2 | `SELECT user_id, COUNT(*) FROM trips WHERE status IN ('ACTIVE','PAUSED') GROUP BY 1 HAVING COUNT(*) > 1;` | 0 rows (else the migration preflight refuses) |
| A3 | Row count and the §7 status/legacy query from `AUDIT/LIVE-TRIP-AUDIT.md` recorded | Recorded as the V2/V3 baseline |
| A4 | Backup of the QA database taken (`pg_dump -Fc` inside the container, copied out) | File exists; size recorded |

### A.2 Location validation and rate limits (extends V10/V14)
| # | Check | Expected |
|---|---|---|
| A5 | 31 location posts within one minute for one user | 31st → 429 `RATE_LIMITED` (`liveTripLocation` 30/min) |
| A6 | 61 lifecycle calls within 10 minutes | 61st → 429 (`liveTripLifecycle` 60/10 min) |
| A7 | Two fixes 2 s apart | second → 200 `accepted:false` `THROTTLED`; DB row unchanged (`state_version`, `updated_at`) |
| A8 | `accuracyM` 0, 1001, missing; extra body field | 400 validation (strict schema); no coordinates in the error or logs |
| A9 | Restart the backend, repeat A5 immediately | Limit counter reset (in-memory store, known production blocker) — record it |

### A.3 Redis health and failure (extends V8)
| # | Check | Expected |
|---|---|---|
| A10 | Development mode (`NODE_ENV=development`): stop the QA Redis container while the backend runs | `/health/ready` reports `redis: "in-memory fallback"` after retries; sign-in still works (memory fallback). Record that revocations are now process-local |
| A11 | Production mode on QA only (`NODE_ENV=production` set for the process, with non-default process-scoped `JWT_SECRET`/`JWT_REFRESH_SECRET`, QA `DATABASE_URL`/`DIRECT_URL`, `REDIS_URL`): stop Redis | `/health/ready` 503 `NOT_READY`, `redis: "unavailable"`; refresh/logout/intent endpoints 503 (`STATE_STORE_UNAVAILABLE` / `AUTH_UNAVAILABLE`), never "not revoked"; `/health/live` stays 200 |
| A12 | Start Redis again | `/health/ready` returns to 200 without a backend restart |

### A.4 Recovery after interrupted operations
| # | Check | Expected |
|---|---|---|
| A13 | Stop the backend process while a transition request is in flight (or between request and response) | After restart: the trip is in exactly one state with one `state_version` increment or none; the client's next action gets 200 or 409 `STALE_STATE_VERSION` and the page reloads `GET /trips/:id/live` |
| A14 | Kill the browser tab while location sharing is ACTIVE; reopen | Page reloads REST state; sharing is off until the traveler opts in again; no duplicate fix stored |
| A15 | Disconnect the network for 30 s during an ACTIVE trip, then reconnect | Socket reconnects, re-joins only the owner's room, REST reload wins over any stale event |
| A16 | Migration failure drill on the disposable rehearsal DB: create a second ACTIVE row for one user, run `prisma migrate deploy` | Deploy fails at the preflight; table unchanged; `_prisma_migrations` shows 0003 failed; `prisma migrate resolve --rolled-back 0003_live_trip` clears it; after deleting the test row, deploy succeeds |
| A17 | Rollback refusal on the rehearsal DB after A16 with one PLANNED live trip present | Rollback script refuses; schema unchanged |

### A.5 Socket.IO (extends V11–V13)
| # | Check | Expected |
|---|---|---|
| A18 | Shorten `JWT_ACCESS_EXPIRES_IN` for the QA process (e.g. `2m`) and keep the live page open past expiry | One `/auth/refresh` per expiry (single flight), socket reconnects with the new token, `trip:join` acked, no refresh loop |
| A19 | Sign out in tab A while tab B is on the live page | Tab B keeps its in-memory access token until it expires (≤ 15 min, documented); its next refresh then fails (cookie cleared and revoked) → "session ended", socket reconnects anonymously and the trip room is gone. Record the actual time window |
| A20 | Backend logs during V11–V15 | No access token, refresh token or coordinates appear |

Add each row to the §6 evidence table when run.
