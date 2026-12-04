# Phase A — Slice 3: Booking Concurrency — Read-Only P0 Audit

> Historical engineering record. Findings, paths and test results reflect the snapshot below. See the [final release report](FINAL-SAFARAI-MAIN-READY-REPORT.md) for the later release candidate.

**Date:** 2026-11-28\
**Branch:** `feat/ui-foundation`\
**HEAD:** `d041d1251297187616aca1a5b07af46513eab0b1`\
**Scope:** Strictly read-only concurrency & isolation audit of `bookSlot()` and related booking flows\

---

## 1. Safety Baseline

| Metric | Before | After (only this report added) |
|--------|--------|-------------------------------|
| Branch | `feat/ui-foundation` | `feat/ui-foundation` |
| HEAD | `d041d12` | `d041d12` |
| Staged | `0` | `0` |
| Modified | `72` | `72` |
| Deleted | `20` | `20` |
| Untracked | `169` | `170` |
| Total | `261` | `262` |

No source code, tests, Prisma schema, or migrations were modified. No `.env` files were accessed. No Docker, WSL, PostgreSQL, PostGIS, or Redis instances were started.

---

## 2. Current Booking Flow (End-to-End Trace)

1. **HTTP Routing ([`station.routes.ts:13,16-17`](<../backend/src/routes/station.routes.ts>)):**
   - `GET /api/v1/stations/:id/slots` (`optionalAuthenticate`) → `stationController.getStationSlots`
   - `POST /api/v1/stations/:id/book` (`authenticate`) → `stationController.bookStationSlot`
   - `DELETE /api/v1/stations/bookings/:id` (`authenticate`) → `stationController.cancelBooking`
   - `GET /api/v1/stations/bookings/my` (`authenticate`) → `stationController.getUserBookings`
2. **Controller Validation ([`station.controller.ts:68-95`](<../backend/src/controllers/station.controller.ts>)):**
   - `bookStationSlot` verifies `req.user`, validates `:id` as UUID (`routeId`), parses `req.body` via `bookSlotRequestSchema` ([`packages/types/src/station/index.ts:161-165`](<../packages/types/src/station/index.ts>): `vehicleId` UUID, `slotStartTime` ISO datetime, `durationMinutes` `'30' | '60'` defaulting to `'30'`), and calls `stationService.bookSlot(userId, id, body)`.
3. **Service Booking Transaction ([`station.service.ts:271-382`](<../backend/src/services/station.service.ts>)):**
   - Computes `startDateTime` and `endDateTime = startDateTime + durationMinutes`; rejects times older than `now - 5 min` (`BadRequestError`).
   - Starts `await prisma.$transaction(async (tx) => { ... })` with **default isolation (`READ COMMITTED`)**.
   - **Defect 1 — Out-of-transaction unlocked station read (`station.service.ts:292`):** Calls `stationRepository.findById(stationId)`, which queries `this.db` (`defaultPrisma`, **not `tx`**) without `FOR SHARE` / `FOR UPDATE`. Station existence, `status`, and `totalSlots` (derived via `toStationDto` from the freshest `StationAvailability` where `connectorId: null`) are read outside the transaction.
   - Checks `station.status !== 'ACTIVE'` (`ConflictError`) and `station.totalSlots === null` (`ConflictError`).
   - Checks vehicle ownership inside `tx`: `tx.vehicle.findFirst({ where: { id: vehicleId, userId } })` (`NotFoundError` if missing/unowned).
   - **Defect 2 — Unserialized count-then-insert (`station.service.ts:321-334`):** Runs `tx.chargingSession.count({ where: { stationId, status: { in: ['BOOKED', 'ACTIVE'] }, slotStartTime: { lt: endDateTime }, slotEndTime: { gt: startDateTime } } })` and rejects if `overlappingBookingsCount >= station.totalSlots`. Under `READ COMMITTED`, concurrent transactions read the same committed count and can all insert.
   - Inserts `tx.chargingSession.create({ data: { ..., status: 'BOOKED', energyDeliveredKwh: null, totalCost: null } })` (`station.service.ts:340-356`).
   - After commit, emits `socketService.emitStationOccupancyChanged(stationId, null, session.stationStatus)`.
4. **Cancellation ([`station.service.ts:387-415`](<../backend/src/services/station.service.ts>)):**
   - Non-transactional `findUnique` → checks `session.userId === userId` and `session.status === 'BOOKED'` → unconditional `prisma.chargingSession.update({ where: { id: bookingId }, data: { status: 'CANCELLED' } })` (no `status: 'BOOKED'` predicate in `where`).
5. **Other Booking/Session Paths:**
   - No other production file creates, transitions, or expires `ChargingSession` rows (`ACTIVE` and `COMPLETED` exist in `SessionStatus` enum, but no endpoint or background worker transitions `BOOKED` → `ACTIVE`/`COMPLETED`/`EXPIRED`).

---

## 3. Database Model & Constraints

From [`backend/prisma/schema.prisma:225-392`](<../backend/prisma/schema.prisma>) and [`0001_phase1_foundation/migration.sql:209-423`](<../backend/prisma/migrations/0001_phase1_foundation/migration.sql>):

- **`charging_sessions` table:**
  - `id` UUID PK, `station_id` UUID FK (`ON DELETE CASCADE`), `user_id` UUID FK (`ON DELETE CASCADE`), `vehicle_id` UUID FK (`ON DELETE CASCADE`), `slot_start_time` `TIMESTAMPTZ`, `slot_end_time` `TIMESTAMPTZ`, `energy_delivered_kwh` `DECIMAL(6,2)`, `total_cost` `DECIMAL(8,2)`, `status` `SessionStatus` (`BOOKED | ACTIVE | COMPLETED | CANCELLED`, default `'BOOKED'`), `created_at`, `updated_at`.
  - **Indexes:** Non-unique B-tree on `(station_id, slot_start_time, slot_end_time)`, `user_id`, `vehicle_id`.
  - **Missing DB invariants:**
    - No `connector_id` or physical bay identifier.
    - No `CHECK (slot_end_time > slot_start_time)`.
    - No `EXCLUDE USING gist` or capacity-limiting trigger/constraint.
    - No `idempotency_key` column or unique index.
    - No `expires_at` / hold-TTL column.
- **`station_availabilities` table:** Append-only observations (`state`, `available_count`, `total_count`, `connector_id`, `observed_at`, `expires_at`). `station.totalSlots` comes from the latest non-expired observation with `connector_id IS NULL` (`station.mapper.ts:15,36-63,129`).

---

## 4. Required Booking Invariants

| Question | Observed System Contract |
|----------|--------------------------|
| Same connector & overlapping interval? | `ChargingSession` has **no `connectorId`**. Capacity is tracked at **station level** (`station.totalSlots`), so all connectors share the station's `totalSlots` pool. |
| Fixed interval or start/end range? | **Arbitrary start/end range** (`slotStartTime` ISO datetime + `durationMinutes` `30` or `60`), not discrete pre-allocated slot IDs. |
| What defines an active booking? | `status IN ('BOOKED', 'ACTIVE')` (`station.service.ts:211, 324`). |
| Do cancelled/completed/expired release capacity? | `CANCELLED` and `COMPLETED` release capacity immediately; **no `EXPIRED` status or expiry job exists**, so uncancelled `BOOKED` holds never expire. |
| Capacity tracked per connector, station, or bay? | **Station** (`station.totalSlots`). |
| Multiple connectors share a capacity limit? | **Yes**, implicitly, because capacity is station-wide. |
| Idempotency mechanism? | **None.** |
| Booking after station deactivation? | Should be rejected (`409 Conflict`), currently checked on an unlocked out-of-transaction read. |
| Reservation expiry / hold mechanism? | `holdKind: 'LOCAL_HOLD'` (`operatorConfirmed: false`), stored indefinitely until cancelled; no TTL/expiry. |

---

## 5. Eight-Scenario Concurrency Analysis

| # | Scenario | Existing Behavior | Race Possible? | Required DB / TX Invariant | Enforced Currently? |
|---|----------|-------------------|----------------|----------------------------|---------------------|
| 1 | Two users book the same slot simultaneously | Both run `count()` under `READ COMMITTED`, see `count < totalSlots`, and both `create()`. | **Yes (P0 oversubscription)** | Serialize per-station booking writes (e.g., `FOR UPDATE` on `charging_stations`) + in-tx `count()`. | **No** |
| 2 | Same user submits the same request twice | Creates 2 `BOOKED` rows (consuming 2 bays) or `409` on the 2nd if 1 bay left. | **Yes (duplicate hold)** | Idempotency key and/or per-user/vehicle overlap uniqueness. | **No** |
| 3 | Booking races with cancellation | `bookSlot` sees `BOOKED` (409) or `CANCELLED` (201); `cancelBooking` does non-atomic `findUnique` + unconditional `update`. | **Yes (on `cancelBooking` status transition)** | Conditional `updateMany` with `where: { id, userId, status: 'BOOKED' }` (or `FOR UPDATE`). | **No** |
| 4 | Booking races with station/slot deactivation | `bookSlot` reads `stationRepository.findById` **outside `tx`** with no lock; concurrent `updateStationStatus` to `OFFLINE` is missed. | **Yes** | Lock `charging_stations` row `FOR UPDATE` inside `tx` and re-check `status = 'ACTIVE'`. | **No** |
| 5 | Booking races with another booking for the same connector | Connectors share `station.totalSlots`; same `READ COMMITTED` phantom-read race as Scenario 1. | **Yes** | Same per-station serialization (or per-connector lock if modeled later). | **No** |
| 6 | Overlapping bookings with different intervals/identifiers for same capacity | Arbitrary `slotStartTime` + `30\|60` min overlaps (`start < end2 && end > start2`) suffer from `READ COMMITTED` phantom reads. | **Yes** | Per-station lock (`FOR UPDATE` on `charging_stations`) before overlap `count()`. | **No** |
| 7 | Transaction fails after partial work | `vehicle.findFirst`, `count`, `create` run inside `prisma.$transaction` and roll back atomically; socket emit is post-commit. | **No** (for DB writes) | Atomic transaction boundary around all writes. | **Yes** |
| 8 | Client retries after ambiguous timeout | Without an idempotency key, retry either creates a duplicate hold or falsely returns `409 Conflict`. | **Yes** | Client-supplied `Idempotency-Key` persisted with unique `(user_id, key)` constraint. | **No** |

---

## 6. Correction Strategy Comparison

| Strategy | Fits Existing Model? | Deadlock / Retry Risk | Migration Needed? | Offline-Implementable? |
|----------|---------------------|-----------------------|-------------------|------------------------|
| **Row-level lock on parent `charging_stations` (`SELECT id FROM charging_stations WHERE id = $1 FOR UPDATE` inside `tx`) + all reads inside `tx`** | **Best fit.** Capacity is station-level across arbitrary overlapping intervals; locking the parent station row serializes all bookings & status changes for that station. | Very low deadlock risk (single parent row lock per station); zero `P2034` retry storms. | **No** (for P0 concurrency fix) | Code can be drafted offline, but **locking & concurrency must be verified on PostgreSQL**. |
| **`SERIALIZABLE` transaction + `P2034` retry** | Partial fit, but coarse predicate locks on `(station_id, slot_start_time, slot_end_time)` cause spurious aborts even for non-overlapping slots at the same station. | High retry / `P2034` abort rate under load. | **No** | Must be verified on PostgreSQL. |
| **DB `UNIQUE` / `EXCLUDE USING gist` constraint** | `UNIQUE` fails for overlapping `[start, end)` intervals. `EXCLUDE USING gist` enforces `N = 1`, not `count < totalSlots` (`N > 1`), unless physical bays `1..N` are assigned. | None (DB-enforced). | **Yes** | Requires PostgreSQL `btree_gist` + migration. |
| **Conditional writes (`updateMany`)** | **Ideal for `cancelBooking`** (`where: { id, userId, status: 'BOOKED' }`). Cannot alone prevent `bookSlot` count-then-insert races. | None. | **No** | Yes (unit-testable), verify on PostgreSQL. |
| **Atomic capacity counter** | **Does not fit.** Capacity is per-time-interval, not a single global scalar. | N/A | N/A | N/A |
| **Idempotency keys** | Solves Scenarios 2 & 8 (retries / double-submits). | Low. | **Yes** (new column/table + unique index). | Requires schema + product decision. |

**Recommended P0 Correction:**
1. Move `stationRepository.findById` (or an equivalent station + latest-availability lookup) **inside `tx`** and acquire `SELECT id FROM charging_stations WHERE id = $1 FOR UPDATE` at the start of `bookSlot`'s `prisma.$transaction`.
2. Also acquire `FOR UPDATE` (or update `charging_stations` inside `tx`) in `updateStationStatus` / `updateStation` so station deactivation cannot race with `bookSlot`.
3. Change `cancelBooking` to an atomic conditional `updateMany({ where: { id: bookingId, userId, status: 'BOOKED' }, data: { status: 'CANCELLED' } })` (checking `count === 0` to distinguish `404` vs `400`).

---

## 7. Required Test Strategy

- **Unit tests (mocked):** Validate input parsing (`durationMinutes`, past-time rejection), `NotFoundError` / `ConflictError` / `BadRequestError` mapping, and `cancelBooking` conditional `updateMany` branch handling. *(Does **not** prove PostgreSQL locking or isolation.)*
- **Mock-based transaction tests:** Verify `tx` (not `defaultPrisma`) is used for station lookup, availability lookup, count, and create; verify no `socketService` emit on rollback. *(Does **not** prove PostgreSQL `FOR UPDATE` serialization.)*
- **PostgreSQL integration tests (single-connection):** Verify real SQL `FOR UPDATE` query syntax, `ChargingSession` persistence, `CANCELLED`/`COMPLETED` capacity release, and `station.status !== 'ACTIVE'` rejection.
- **True concurrent PostgreSQL integration tests (`Promise.all` over independent connections):**
  - `totalSlots = 1`, 2–5 concurrent `bookSlot` calls for overlapping intervals → **exactly 1 succeeds (`201`), remaining fail with `409 Conflict`**, `COUNT(*) = 1` in `charging_sessions`.
  - `totalSlots = 2`, 2 concurrent overlapping `bookSlot` calls → **both succeed (`201`)**; 3rd fails (`409`).
  - Concurrent `bookSlot` + `updateStationStatus('OFFLINE')` → either booking commits before deactivation or fails with `409`; never creates a `BOOKED` row after `OFFLINE` commits without seeing it.
  - Concurrent `cancelBooking` calls on the same `BOOKED` row → **exactly 1 succeeds (`200`), 2nd fails (`400`)**.

---

## 8. PostgreSQL-Only Validation Requirements

1. Verify `SELECT id FROM charging_stations WHERE id = $1::uuid FOR UPDATE` executes cleanly inside Prisma `$transaction` and blocks concurrent `bookSlot` transactions for the same `stationId` until commit/rollback.
2. Verify `Promise.all` concurrency tests against a real PostgreSQL 16 instance (not mocked `prisma.$transaction`).
3. Verify no deadlock occurs between `bookSlot`, `updateStationStatus`, and `provider-sync` reconciliation updates.

---

## 9. Files Inspected

- [`backend/src/services/station.service.ts`](<../backend/src/services/station.service.ts>)
- [`backend/src/controllers/station.controller.ts`](<../backend/src/controllers/station.controller.ts>)
- [`backend/src/routes/station.routes.ts`](<../backend/src/routes/station.routes.ts>)
- [`backend/src/repositories/station.repository.ts`](<../backend/src/repositories/station.repository.ts>)
- [`backend/src/repositories/station.mapper.ts`](<../backend/src/repositories/station.mapper.ts>)
- [`backend/src/db/prisma.ts`](<../backend/src/db/prisma.ts>)
- [`backend/src/middleware/error.middleware.ts`](<../backend/src/middleware/error.middleware.ts>)
- [`backend/prisma/schema.prisma`](<../backend/prisma/schema.prisma>)
- [`backend/prisma/migrations/0001_phase1_foundation/migration.sql`](<../backend/prisma/migrations/0001_phase1_foundation/migration.sql>)
- [`packages/types/src/station/index.ts`](<../packages/types/src/station/index.ts>)
- [`backend/src/routes/station.slot-hold.test.ts`](<../backend/src/routes/station.slot-hold.test.ts>)
- [`backend/src/routes/r1e-validation.test.ts`](<../backend/src/routes/r1e-validation.test.ts>)

---

## 10. Explicit Unresolved Questions

1. **Idempotency & duplicate user holds:** Should a user/vehicle be prevented from holding overlapping `BOOKED` slots at the same station, and should `POST /stations/:id/book` require/support an `Idempotency-Key` header (requires a migration)?
2. **Hold expiration (TTL):** Should uncancelled `BOOKED` local holds expire automatically after `slotEndTime` (or a hold timeout), or remain `BOOKED` until manually cancelled?
3. **Per-connector vs. station-level capacity:** Should future bookings track capacity per `StationConnector` (`connectorId` + `quantity`) instead of station-wide `totalSlots`?

---

## Final Verdict

`GO — safe correction strategy established`
