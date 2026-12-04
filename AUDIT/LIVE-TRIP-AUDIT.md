# Live Trip — audit and proposed design (Phase 8, 2026-11-02)

> Historical engineering record. Findings, paths and test results reflect the snapshot below. See the [final release report](FINAL-SAFARAI-MAIN-READY-REPORT.md) for the later release candidate.

Status: **design approved 2026-11-02 (decisions 1–5, DEC-068) and implemented in the working tree (not committed).
NOT production-ready:** the migration has not been applied to any database, and no database integration test,
authenticated Socket.IO session against the real backend, or browser journey has run (see §6). Sections 1–4 are
the original audit, kept unchanged as the record of what was approved.

Environment at audit time: branch `feat/ui-foundation`, HEAD `7a7a855`, 117 working-tree entries (earlier
slices). 1.28 GB RAM free of 7.34 GB; E: 82 GB free. Docker daemon not running; nothing listening on 3000, 5055,
5432, 5433 or 6379. No service was started.

## 1. What exists (verified against source)

### Socket.IO (`backend/src/realtime/socket.ts`, `socket-auth.ts`) — sound, reusable
- One server (`SocketService.init`), ping 10 s / timeout 30 s, CORS from config.
- Handshake auth (`authenticateSocket`): no token = anonymous (public rooms only); a token must be a valid,
  unexpired access token whose session is not revoked, otherwise the connection is refused (not downgraded).
- Rooms: `stations`, `station:<uuid>` public; `trip:<id>` owner only via `assertTripScopeOwnedBy` (a stored
  trip the user owns, or an intent session they created signed in); `sos:ticket:<uuid>` owner only;
  `sos:support` server-only. Unknown rooms refused. Missing and forbidden answer identically.
- Client events: `join_room`, `leave_room`, `trip:join` (ack `{ok, room}` / `{ok:false, code}`), `trip:leave`,
  `telemetry:push` (always refused, `SERVER_OWNED`).
- Server → client: `telemetry:update`, `trip:low_battery_alert` (both defined, **never emitted by any code**),
  `station:occupancy_changed`, `sos:*`. Private delivery re-authorizes every member at send time
  (`emitToAuthorizedMembers`: DELIVER / EVICT / SKIP).
- Tests: `realtime/socket.security.test.ts`.

### Trips — no lifecycle exists
- `Trip` (`prisma/schema.prisma`): `status TripStatus @default(DRAFT)` (migration 0002), but every metric
  column (`distanceKm`, `durationMinutes`, `energyUsedKwh`, `avgSpeedKmh`, `costIncurred`, `iceCostBaseline`,
  `co2SavedKg`) is **NOT NULL**, and `vehicleId` is **NOT NULL**. No start/end time, no location columns.
- `POST /trips` writes only **completed trip logs** (`status: COMPLETED`, DEC-045). DEC-045 records that this
  model *cannot* represent a planned or active trip without fabricated zeros, and defers the lifecycle to a
  Trip model redesign.
- `canTransitionTripStatus` (`packages/types/src/trip/state.ts`, ARCHITECTURE §37) exists and is tested, but
  **nothing calls it**.
- Plans are Redis intent sessions (`trip_intent:<id>`, 24 h TTL, owner recorded). The planner allows a typed
  vehicle with no saved `vehicleId` (DEC-065), which a `Trip` row cannot hold.
- `POST /trips/:id/complete` (carbon analytics) updates metrics on a stored trip without touching `status`.
- No REST endpoint for start, pause, resume, end, cancel, or location. No location persistence anywhere.

### Frontend
- `providers/SocketProvider.tsx` connects **without an access token** (`withCredentials` only; the refresh
  cookie is scoped to `/api/v1/auth`), so every socket is anonymous and every `trip:join` is refused
  `UNAUTHORIZED`. Default URL `http://localhost:5000` if `NEXT_PUBLIC_WS_URL` is unset (backend runs on 5055).
- `/trips/[id]/live/page.tsx` (486 lines, v4 styling): reads the itinerary (`GET /trips/:id`) with origin/
  destination from query params or `localStorage`; opt-in `watchPosition` shown locally only (accuracy,
  device speed); no socket use, no backend writes; telemetry labelled "not connected"; no start/end
  controls; turn-by-turn explicitly unavailable (no route matching). It does not fabricate data.

## 2. Gaps against the Phase 8 definition of done
1. No persisted trip that can be PLANNED → ACTIVE → PAUSED/COMPLETED/CANCELLED.
2. No authoritative live state endpoint; no location ingestion; no server events for state or location.
3. Sockets from the browser are never authenticated.
4. No route matching, so remaining *route* distance, progress and ETA cannot be computed truthfully
   (straight-line distance to the destination can, labelled as such).
5. No vehicle telemetry: live battery is unknown; only the plan's estimate and the user-entered start level exist.

## 3. Proposed design (for approval)

### 3.1 Database (migration `0003_live_trip`, additive + relaxing)
- `trips`: metric columns and `vehicle_id` become **nullable** (null = unknown). Existing rows unchanged.
- Add `source_intent_id` (text, nullable), `vehicle_label` (text, nullable, for a typed vehicle),
  `started_at`, `paused_at`, `ended_at` (timestamptz, nullable), `state_version` (int, default 0),
  `last_latitude`, `last_longitude` (decimal 9,6), `last_accuracy_m` (int), `last_location_at`,
  `last_location_received_at` (timestamptz) — all nullable.
- Partial unique index: one `ACTIVE`/`PAUSED` trip per user; unique `(user_id, source_intent_id)` so a
  repeated start from the same plan cannot create a second trip.

### 3.2 REST (authoritative; signed-in owner only; 404 for missing and foreign alike)
| Endpoint | Behaviour |
|---|---|
| `POST /trips/live` `{intentSessionId, vehicleId?}` | Owned intent session → `PLANNED` trip (idempotent per intent: returns the existing one). Guest sessions refused (no account to own the row). |
| `POST /trips/:id/transition` `{to, expectedVersion}` | `canTransitionTripStatus` + conditional update `WHERE status = from AND state_version = n`; 409 on a stale version or illegal transition; second ACTIVE trip → 409. Sets started/paused/ended times. Emits `trip:state`. |
| `POST /trips/:id/location` `{latitude, longitude, accuracyM, recordedAt}` | Only while `ACTIVE`. Zod-validated ranges; `recordedAt` not older than 2 min and not more than 30 s in the future (else 422 `STALE_LOCATION`); older-or-equal than the stored fix → 200 ignored (dedupe/replay); server throttle 1 accepted fix / 5 s per trip (Redis, fail closed like other limiters). Stores **last known fix only**. Emits `trip:location`. |
| `GET /trips/:id/live` | Status, version, times, names, endpoints, planned route summary (from the intent if still cached, labelled), last fix with age, straight-line distance to destination. Used on load and after every reconnect. |

### 3.3 Socket.IO contract (existing server; no new server)
| Direction | Event | Payload | Rule |
|---|---|---|---|
| C→S | `trip:join` (existing) | `tripId` + ack | Owner only (`assertTripScopeOwnedBy`, already covers stored trips). |
| C→S | `trip:leave` (existing) | `tripId` | Own socket only. |
| C→S | `telemetry:push` (existing) | — | Still refused. Location goes through REST so it is persisted and validated once. |
| S→C | `trip:state` (new) | `{tripId, status, stateVersion, startedAt, pausedAt, endedAt, updatedAt}` | Re-authorized per member (`emitToAuthorizedMembers`). |
| S→C | `trip:location` (new) | `{tripId, latitude, longitude, accuracyM, recordedAt, receivedAt}` | Trip room only, owner only; never global. |
- Clients drop events whose `stateVersion` / `recordedAt` is not newer than what they hold (duplicates, replay).
- On `connect` after a drop: re-`trip:join`, then `GET /trips/:id/live` (REST wins over socket).
- `telemetry:update` / `trip:low_battery_alert` stay unused (no telemetry source).

### 3.4 Frontend
- `SocketProvider`: send the access token in the handshake (`auth` callback reading `getAccessToken()`),
  reconnect after token refresh / sign-out; connection state = connected / reconnecting / disconnected.
- `/trips/[id]/live` rebuilt on v5 primitives: start (from the results page's "Start trip"), pause/resume,
  end, cancel (confirm dialogs), status, live / last-known (with age) / unavailable location, straight-line
  distance to destination (labelled), planned distance and duration (labelled planned), battery as "start
  level you entered" + "planned arrival estimate", live battery "not available", charging candidates kept
  unconfirmed, map with honest fallback, permission and connection states, `watchPosition` cleared on end/
  unmount, client throttle, reduced motion respected.

## 4. Decisions needed
1. **Trip model migration + `TripDto` change.** Metrics and `vehicleId` become nullable, so `TripDto` fields
   become `number | null` (consumers: dashboard, carbon analytics). Alternative: a separate live-trip table
   (no TripDto change, but a second trip-management model, which the brief forbids). Recommended: migrate `Trip`.
2. **Location retention.** Recommended: last known fix only, on the trip row, cleared when the trip is
   completed or cancelled; no breadcrumb history. Alternative: history table with a retention period.
3. **Signed-in only.** Live trips need an account (a guest intent session cannot own a persisted trip). Guest
   planning stays public.
4. **Untestable migration.** With the database down, the migration and DB integration tests cannot run; the
   work would ship with unit/mocked tests only until QA is available.
5. **`POST /trips/:id/complete`** (carbon analytics) — proposed: leave it as the post-trip metrics writer, allowed
   only for a `COMPLETED` trip; ending a trip goes through the transition endpoint.

## 5. Implementation (2026-11-02, DEC-068)

Approved conditions added by the owner: PostgreSQL transactions; DB-enforced invariants; `stateVersion` optimistic
concurrency (stale = 409); authenticated sockets with reconnect after refresh; location validation (future and
> 2 min old rejected, older/duplicate ignored, ≤ 1 accepted fix / 5 s); no invented battery telemetry; honest map
state; mock tests do not count as migration proof.

| Area | Where |
|---|---|
| Migration | `backend/prisma/migrations/0003_live_trip/migration.sql`; schema `backend/prisma/schema.prisma` (`Trip`); manual rollback `backend/prisma/rollback/0003_live_trip.down.sql` |
| Shared contract | `packages/types/src/trip/live.ts` (requests, `LiveTripDto`, events, limits, helpers); `TripDto`/`tripSchema` nullable metrics in `trip/index.ts` |
| Service | `backend/src/services/live-trip.service.ts` (start, transition, location, live read) |
| REST | `backend/src/controllers/live-trip.controller.ts`, `routes/trip.routes.ts` (registered before `/:tripId`) |
| `/complete` | `services/carbon-analytics.service.ts` → 409 `TRIP_NOT_COMPLETED` for unfinished trips |
| Realtime | `realtime/socket.ts` `emitTripState` / `emitTripLocation` (owner-only, re-authorized per member) |
| Frontend auth | `lib/api-client.ts` (`refreshSession` single flight, `subscribeAccessToken`), `providers/AuthProvider.tsx`, `providers/SocketProvider.tsx`, `lib/realtime.ts`, `lib/use-trip-room.ts` |
| UI | `app/trips/[id]/live/page.tsx`, `lib/live-trip.ts`; dashboard rows show lifecycle status and link live trips |

Deviations from the proposal in §3, all within the approved decisions:
- Added `start_soc_percent` (user-entered start level, needed by requirement 5 after the 24 h plan session expires)
  and `updated_at` (for `trip:state`). Existing rows get `updated_at = created_at`; no other data is rewritten.
- The 5 s acceptance interval is enforced by the conditional UPDATE in PostgreSQL (`last_location_received_at`),
  not Redis, so it cannot fail open and needs no extra key; an express limiter (30/min/user) caps volume.
- Future-timestamp tolerance is 5 s of clock skew (proposal said 30 s).
- A guest plan can be started by the user who signs in from it (decision 3); a plan already started by another
  account is 409 `PLAN_ALREADY_STARTED` without revealing that trip.
- The map shows an honest "map unavailable" state (Ola Maps tiles are not integrated; requirement 7) instead of
  the OSM tiles the results page uses. This makes the two pages differ; see §7.
- Planned distance/time/arrival battery come from `POST /routes/plan` (backend energy engine) while the plan
  session and the device-stored conditions exist, labelled estimates; otherwise "unavailable", never guessed.

## 6. Verification status (stabilization pass, 2026-11-02)

Environment: `feat/ui-foundation`, HEAD `7a7a855`; about 1.1 GB RAM free of 7.34 GB; Docker daemon not running; no
local PostgreSQL binaries; nothing listening on 3000, 5055, 5432, 5433 or 6379. No service was started.

### 6.1 By verification level

| Level | What it covers |
|---|---|
| **Implemented** | Everything in §5 plus the stabilization fixes in §6.3. |
| **Unit / mock tested** | Service logic against an in-memory fake that enforces the migration's invariants (`live-trip.service.test.ts`, 29); REST auth/validation/status codes with a stubbed service (`live-trip.routes.test.ts`, 30); static SQL review of the migration and rollback (`migration-0003-live-trip.test.ts`, 10); real Socket.IO server with real signed tokens and raw websocket clients (`socket.security.test.ts`, 35 incl. 4 for live trips and log exposure); client realtime controller with a fake socket (`realtime-session.test.ts`, 14); token refresh races with a scripted `fetch` (`api-client.session.test.ts`, 8); view-model helpers (`live-trip.test.ts` 9, `realtime.test.ts` 7, types `trip-live.test.ts` 5). Two race tests were mutation-checked: removing the sign-out guard or the late-grant guard makes them fail. |
| **Database integration tested** | **None.** `0003_live_trip` has not been applied to any database; its SQL has not been executed. |
| **Browser tested** | **None.** |
| **Not verified** | Migration on QA PostgreSQL and `migrate status`; partial unique index and CHECKs under real concurrent transactions; regression that pre-existing completed trips keep every value; rollback rehearsal; signed-in Socket.IO against the running backend (handshake, refresh-driven reconnect, eviction); the browser journey (guest → sign in → start → share location → pause/resume → end; reload; second tab); `next build`. |

### 6.2 Commands and results (all measured 2026-11-02)

| Check | Result |
|---|---|
| Types `tsc` (build) | Pass |
| Backend `tsc --noEmit` and `tsc` build | Pass |
| Frontend `tsc --noEmit` | Pass, 0 errors (the 5 `station-display.test.ts` errors are fixed, §6.3) |
| Backend vitest (single fork) | 60 files: 59 passed, 1 skipped; 1279 passed, 13 skipped (the skipped tests need `SAFARAI_INTEGRATION_DB`) |
| Types vitest | 18 files, 422 passed |
| Frontend vitest | 40 files, 722 passed |
| ESLint | types 0, backend 0, frontend 0 errors (1 pre-existing `no-img-element` warning in `CorridorPlacesCard.tsx`) |
| `next build` | Not run: about 1 GB RAM free |

### 6.3 Findings and fixes in the stabilization pass

1. **Frontend TypeScript (5 errors, `lib/station-display.test.ts`).** Cause: a legitimate `as const` fixture made
   `connectors` a `readonly []`, while `StationSearchInput.connectors` was a mutable `ConnectorType[]` although
   `buildStationSearchQuery` only reads it. Fix: the input type is `readonly ConnectorType[]` (accepts every
   existing caller; no behaviour change; the test is unchanged).
2. **Legacy logs reachable by the lifecycle (safety bug, fixed).** §37 allows `DRAFT -> CANCELLED`, so a pre-0002
   trip log (column default `DRAFT`) could have been cancelled through `POST /trips/:id/transition`, and `GET /live`
   offered "Cancel trip" for it. The live endpoints now only see rows created by `POST /trips/live`
   (`source_intent_id IS NOT NULL`); legacy logs answer 404 and are never changed (tests for DRAFT and COMPLETED).
3. **Fix recorded before the trip started (fixed).** A device time inside the 2-minute window but before
   `started_at` was accepted. It is now 422 `STALE_LOCATION`. Offsets are compared as instants (test).
4. **Ignored fixes change nothing (confirmed).** A throttled or not-newer fix leaves every column, `updated_at` and
   `state_version` untouched (the conditional UPDATE matches no row; test). Location writes never change
   `state_version`.
5. **Migration atomicity (fixed).** The script now runs in one explicit `BEGIN … COMMIT` with a preflight that
   refuses (without naming any user) if a user already has more than one ACTIVE/PAUSED row. A failure leaves the
   table unchanged; recovery is `prisma migrate resolve --rolled-back 0003_live_trip` and redeploy. It is not
   idempotent on purpose.
6. **Rollback lost lifecycle data (bug, fixed).** The guard refused only rows with NULL metrics, so a finished live
   trip whose metrics were all reported later would have lost its plan link, times and version silently. It now
   refuses whenever any lifecycle column holds data, refuses rows that cannot satisfy 0002, refuses if 0003 is not
   recorded as applied, has no `IF EXISTS` (a partial schema fails loudly), never updates or deletes trips, and
   only `updated_at` is lost when it does run.
7. **Rollback bookkeeping (wrong instruction, fixed).** `prisma migrate resolve --rolled-back` only accepts failed
   migrations. The rollback now deletes the `_prisma_migrations` record in the same transaction, and documents
   `psql -v ON_ERROR_STOP=1` and removing the migration folder from the deployed code.
8. **Socket and refresh races (fixed, unit tested):**
   - Sign-out during an in-flight refresh re-signed the page in when the refresh landed. `endSession()` now ends
     the page session first; a refresh that started earlier discards its token, and a failed refresh never clears
     a newer sign-in. Sign-out requests never trigger a refresh.
   - A 401 for a token that another caller had already rotated triggered a second rotation; it now retries with
     the current token.
   - Rooms were rejoined after a token change even for a different user; sign-out or a new identity now forgets
     every room first, and a late rejoin grant cannot re-add a forgotten room.
   - A socket refused as UNAUTHORIZED while refresh kept succeeding could refresh in a loop; at most 2 refreshes
     until a connection succeeds, then a 30 s retry.
   - A reload that started before a transition could overwrite the newer cached state; responses with a lower
     `stateVersion` than the cache are ignored (`preferNewerLiveTrip`).
   - The connection logic moved to `lib/realtime-session.ts` (no React), so these are tested in node.
9. **No token or coordinate in logs or URLs (tested).** Socket handshake, refused stale token, join and location
   delivery log neither; the API client sends the token only in `Authorization`; location validation errors name
   fields only.

## 7. Historical DRAFT trips (audit, no data changed)

Evidence (code and history, not the database):
- `0001_phase1_foundation` created `trips` with every metric and `vehicle_id` NOT NULL and no status.
- `0002_trip_status` (commit `a2d5302`, 2026-10-08) added `status ... NOT NULL DEFAULT 'DRAFT'`, so every row that
  existed when 0002 was applied became `DRAFT`. In the same commit `TripService.createTrip` and `seed.demo.ts`
  started writing `COMPLETED` explicitly (DEC-045). The development database had 0002 applied by 2026-10-13
  (DEC-051).
- Writers of `trips` today: `POST /trips` (COMPLETED), `seed.demo.ts` (COMPLETED, demo only), `POST /trips/live`
  (PLANNED). `TripRepository.create` has no callers. Nothing writes DRAFT.

Conclusions:
- A DRAFT row can only be a trip log created before 0002 was applied (or a hand-written row). Such a row was a
  completed-trip log by construction: the only writers were the log endpoint and the seed, and the NOT NULL
  columns forced every metric to be present (as client-submitted claims, which the dashboard already does not
  show for cost, savings or CO2).
- No abandoned or incomplete journeys can exist from before 0003: no lifecycle existed, nothing wrote PLANNED,
  ACTIVE or PAUSED, and no row could be stored without its metrics.
- Handling after this pass: dashboard lists DRAFT logs like any log (no status label, no live link); `/complete`
  accepts a DRAFT row only without a plan link; every live endpoint answers 404 for it (finding 2).
- **A data migration is not necessary** for correctness or safety. Relabelling DRAFT logs as COMPLETED would be
  cosmetic and is a data change, so it is **not** proposed for this phase. If wanted later, first measure on the
  target database (read only):

  ```sql
  SELECT status, (source_intent_id IS NULL) AS legacy, COUNT(*),
         MIN(created_at), MAX(created_at),
         COUNT(*) FILTER (WHERE distance_km IS NULL OR duration_minutes IS NULL OR vehicle_id IS NULL) AS missing_core
  FROM trips GROUP BY 1, 2 ORDER BY 1, 2;
  ```

  A relabel would then need the owner's approval and be limited to `status = 'DRAFT' AND source_intent_id IS NULL
  AND created_at < <0002 applied time>` with every metric present. Not counted: the row counts were not read, because
  no QA database was available and the development database is not to be touched.

## 8. Open items

- Every item in §6.1 "Not verified" is a release blocker for this feature.
- DESIGN §21 driving HUD (dark OLED canvas, next maneuver, SOC, ETA) is not built: those values have no data source.
  The page is a light v5 status/control page with 56 px driving controls.
- Map policy differs across pages: results page shows OSM tiles (labelled, DEC-066); Live Trip shows "map
  unavailable". Needs one decision once Ola tiles are integrated or ruled out.
- Planned figures depend on driving conditions stored on the device where the plan was made.
- Prisma 5 cannot express the partial unique index or the CHECKs: review every later generated migration.
