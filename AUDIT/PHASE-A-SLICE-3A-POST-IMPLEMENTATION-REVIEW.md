# Phase A — Slice 3A: Post-Implementation Review

> Historical engineering record. Findings, paths and test results reflect the snapshot below. See the [final release report](FINAL-SAFARAI-MAIN-READY-REPORT.md) for the later release candidate.

**Date:** 2026-11-28\
**Branch:** `feat/ui-foundation`\
**HEAD:** `d041d1251297187616aca1a5b07af46513eab0b1`\
**Review Type:** Strictly read-only senior-engineer review\

---

## 1. Safety & Git Baseline

| Metric | Value |
|--------|-------|
| Branch | `feat/ui-foundation` |
| HEAD | `d041d1251297187616aca1a5b07af46513eab0b1` |
| Staged | `0` |
| Modified | `75` |
| Deleted | `20` |
| Untracked | `172` (before creating this review report) |
| Total | `267` |

No source code or tests were modified. No database, Docker, WSL, Redis, or `.env` files were accessed.

---

## 2. Review A — Lock Correctness

1. **Exact SQL issued by `lockForUpdate()` ([`station.repository.ts:41-49`](<../backend/src/repositories/station.repository.ts>)):**
   ```sql
   SELECT id::text AS id
   FROM charging_stations
   WHERE id = ${id}::uuid
   FOR UPDATE
   ```
2. **Prisma schema & migration alignment:**
   - `ChargingStation` maps to `"charging_stations"` ([`schema.prisma:268`](<../backend/prisma/schema.prisma>), [`0001_phase1_foundation/migration.sql:92`](<../backend/prisma/migrations/0001_phase1_foundation/migration.sql>)).
   - `id` maps to `"id" UUID NOT NULL` ([`schema.prisma:226`](<../backend/prisma/schema.prisma>), `migration.sql:93`).
   - Parameterized via `Prisma.sql` (`${id}::uuid`).
   - **P2:** If a non-UUID `stationId` is passed directly to `StationService` (bypassing [`station.controller.ts:19-25`](<../backend/src/controllers/station.controller.ts>) `routeId()`), PostgreSQL will raise `22P02` on `${id}::uuid` instead of `NotFoundError`. HTTP routes are protected by `routeId()`.
3. **Transaction client & lock lifetime:** `bookSlot` (`station.service.ts:292`), `updateStation` (`520`), and `updateStationStatus` (`599`) all pass `tx` into `lockForUpdate(stationId, tx)` inside `prisma.$transaction(async (tx) => ...)`, holding the row lock until `COMMIT` or `ROLLBACK`.
4. **Lock-before-read ordering:** In `bookSlot` (`278-364`), only input/clock checks run before `$transaction`. Inside `tx`, `lockForUpdate(stationId, tx)` runs before `findById(stationId, tx)`, `tx.vehicle.findFirst`, `tx.chargingSession.count`, and `tx.chargingSession.create`. In `updateStation` (`519-585`) and `updateStationStatus` (`598-615`), `lockForUpdate(stationId, tx)` runs before `findById(stationId, tx)`, ownership check, and mutations.
5. **Competing write paths & lock order:**
   - All `StationService` booking and station-mutation methods lock `charging_stations` (`FOR UPDATE`) first for a single `stationId`, eliminating lock-order inversion deadlocks among them.
   - **P2:** `providerSyncRepository.applyReconciliationUpdate` ([`provider-sync.repository.ts:481-509`](<../backend/src/repositories/provider-sync.repository.ts>)) updates `charging_stations` via `updateMany` for `adminUserId: null` stations without `lockForUpdate`. PostgreSQL's `UPDATE` row lock still serializes it against `bookSlot`'s `FOR UPDATE`, so `bookSlot` will observe the committed `OFFLINE` status and return `409 Conflict`.

---

## 3. Review B — Capacity Invariants

1. **Station-wide independent bays:** Confirmed. `toStationDto` reads the freshest `StationAvailability` with `connectorId: null` ([`station.mapper.ts:15,129`](<../backend/src/repositories/station.mapper.ts>)).
2. **One unit per active booking:** Confirmed. Each `ChargingSession` with `status IN ('BOOKED', 'ACTIVE')` counts as 1 unit ([`station.service.ts:326-333`](<../backend/src/services/station.service.ts>)).
3. **Consistent overlap predicate:** Confirmed. Both `getStationSlotAvailability` (`station.service.ts:240`: `s.slotStartTime < slotEnd && s.slotEndTime > slotStart`) and `bookSlot` (`330-331`: `slotStartTime: { lt: endDateTime }, slotEndTime: { gt: startDateTime }`) use half-open interval overlap.
4. **Duration validation:** `bookSlotRequestSchema` ([`packages/types/src/station/index.ts:164`](<../packages/types/src/station/index.ts>)) restricts `durationMinutes` to `30 | 60` (`endDateTime > startDateTime`). *(P2: `charging_sessions` has no DB `CHECK (slot_end_time > slot_start_time)`.)*
5. **Capacity reduction below active bookings:** Existing `BOOKED`/`ACTIVE` holds are preserved; `getStationSlotAvailability` clamps `Math.max(0, totalSlots - bookedCount)` (`station.service.ts:244`) and `bookSlot` rejects new overlapping holds with `409 Conflict` (`335`).
6. **Observations & reported capacity consistency:** `updateStation` appends a `StationAvailability` row (`state: 'UNKNOWN', totalCount: data.totalSlots`) inside `tx`, and `toStationDto` reads the latest observation.

---

## 4. Review C — Cancellation

1. **Conditional update predicate ([`station.service.ts:393-400`](<../backend/src/services/station.service.ts>)):** `prisma.chargingSession.updateMany({ where: { id: bookingId, userId, status: 'BOOKED' }, data: { status: 'CANCELLED' } })`.
2. **Affected-row handling (`402-414`):** When `transition.count === 0`, `findUnique({ where: { id: bookingId }, select: { userId: true, status: true } })` distinguishes missing/other-user (`NotFoundError('Booking')`, `404`, preserving R1-E anti-enumeration) from non-`BOOKED` states (`BadRequestError('Cannot cancel booking in <STATUS> state.')`, `400`).
3. **Concurrent cancellation:** Under PostgreSQL row locking on `UPDATE`, two concurrent `cancelBooking` calls on a `BOOKED` row serialize; one gets `count === 1` (`200`) and the other gets `count === 0` and sees `status === 'CANCELLED'` (`400`).
4. **Post-cancellation lookup & socket emit (`417-423`) — P2 finding:** `prisma.chargingSession.findUnique` and `socketService.emitStationOccupancyChanged` execute *after* `updateMany` has already committed `CANCELLED`, without a `try/catch`. A transient DB error on that post-commit read would return `500` even though the cancellation succeeded.

---

## 5. Review D — Test Quality Assessment

- **[`station.booking-concurrency.test.ts`](<../backend/src/services/station.booking-concurrency.test.ts>) (10 tests):**
  - **What is genuinely verified:** Call ordering (`lockForUpdate` → `findById` → `tx.vehicle.findFirst` → `tx.chargingSession.count` → `tx.chargingSession.create`), `tx` identity passed to `lockForUpdate`/`findById`/`update`/`appendAvailability`, exact overlap predicate (`lt`/`gt` + `['BOOKED', 'ACTIVE']`), zero `create`/socket calls on `NotFoundError`/`ConflictError`/`ForbiddenError`, and `cancelBooking` `updateMany` predicate + `count === 0` `404`/`400` branches.
  - **Mocking limitation:** `prisma`, `tx`, and `lockForUpdate` are mocked (`vi.hoisted` / `vi.spyOn`). These tests prove TypeScript wiring, call order, and predicates — **they do not prove PostgreSQL `FOR UPDATE` blocking, SQL `${id}::uuid` execution, or concurrent transaction serialization.**
- **[`station.admin-authorization.test.ts`](<../backend/src/services/station.admin-authorization.test.ts>) (11 tests), [`station.slot-hold.test.ts`](<../backend/src/routes/station.slot-hold.test.ts>) (7 tests), [`r1e-validation.test.ts`](<../backend/src/routes/r1e-validation.test.ts>) (33 tests):** Mock `lockForUpdate` and `$transaction`/`updateMany`; verify route/auth/validation contracts, not DB locking.

---

## 6. Review E — Deferred PostgreSQL 16 Validation Suite

Run on PostgreSQL 16 using independent connections and `Promise.all` (never mocked `$transaction`):

1. **Concurrent overlapping bookings (`totalSlots = 1`):** 2–5 concurrent `bookSlot` requests for the same station and overlapping `[start, end)` → **1 × `201`, rest `409 Conflict`**. Persisted state: `COUNT(*) = 1` `BOOKED` row in `charging_sessions`.
2. **Concurrent non-conflicting bookings (`totalSlots = 1`):** 2 concurrent `bookSlot` requests for disjoint intervals (e.g. `10:00–10:30` and `10:30–11:00`) → **2 × `201`**. Persisted state: `COUNT(*) = 2` `BOOKED` rows.
3. **Booking vs. station deactivation:** Concurrent `bookSlot` and `updateStationStatus('OFFLINE')` → either booking commits first (`201`, 1 `BOOKED` row) and station ends `OFFLINE`, or `OFFLINE` commits first and `bookSlot` fails (`409`, 0 `BOOKED` rows). Never `201` after `OFFLINE` was visible.
4. **Booking vs. capacity reduction:** Station starts with `totalSlots = 2` and 1 existing `BOOKED` row; concurrent `bookSlot` and `updateStation({ totalSlots: 1 })` → if `updateStation` commits first, `bookSlot` fails (`409`, `COUNT(*) = 1`); if `bookSlot` commits first, `COUNT(*) = 2` and subsequent `bookSlot` fails (`409`).
5. **Concurrent cancellations:** 2 concurrent `cancelBooking` calls on 1 `BOOKED` row → **1 × `200`, 1 × `400`** (`Cannot cancel booking in CANCELLED state.`). Persisted state: `status = 'CANCELLED'`.
6. **Client retry after timeout (unresolved product/schema gap):** 2 identical `bookSlot` calls on `totalSlots = 2` currently create **2 `BOOKED` rows** until `Idempotency-Key` is added.

---

## 7. Findings Summary & Unresolved Decisions

| Severity | Finding | Location |
|----------|---------|----------|
| **P0 / P1** | None in the offline Slice 3A concurrency implementation | — |
| **P2** | Post-commit `findUnique` + `socketService.emit` in `cancelBooking` lack `try/catch` (transient read failure after commit could throw `500`) | [`station.service.ts:417-423`](<../backend/src/services/station.service.ts>) |
| **P2** | `lockForUpdate` `${id}::uuid` cast throws `22P02` if a non-UUID bypasses controller `routeId()` | [`station.repository.ts:45`](<../backend/src/repositories/station.repository.ts>) |
| **P2** | `charging_sessions` lacks DB `CHECK (slot_end_time > slot_start_time)` | [`0001_phase1_foundation/migration.sql:209-223`](<../backend/prisma/migrations/0001_phase1_foundation/migration.sql>) |

**Unresolved product/schema decisions (deferred):**
1. `Idempotency-Key` / per-user-vehicle overlap uniqueness for retries.
2. `BOOKED` local-hold TTL / automatic expiration.
3. Per-connector vs. station-wide `totalSlots` capacity.

---

## 8. Final Git Baseline

- **Branch:** `feat/ui-foundation`
- **HEAD:** `d041d1251297187616aca1a5b07af46513eab0b1`
- **Staged:** `0` | **Modified:** `75` | **Deleted:** `20` | **Untracked:** `173` (+1 this review report) | **Total:** `268`

---

## Final Verdict

`APPROVED — offline implementation is internally consistent`
