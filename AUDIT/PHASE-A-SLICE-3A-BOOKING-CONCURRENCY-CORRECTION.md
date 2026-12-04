# Phase A — Slice 3A: Booking Concurrency Correction

> Historical engineering record. Findings, paths and test results reflect the snapshot below. See the [final release report](FINAL-SAFARAI-MAIN-READY-REPORT.md) for the later release candidate.

**Date:** 2026-11-28\
**Branch:** `feat/ui-foundation`\
**HEAD:** `d041d1251297187616aca1a5b07af46513eab0b1`\
**Scope:** Offline implementation of `bookSlot`, `updateStation`, `updateStationStatus`, and `cancelBooking` concurrency & atomicity fixes\

---

## 1. Original Defects

1. **Out-of-transaction unlocked station read in `bookSlot()`:** [`station.service.ts:292`](<../backend/src/services/station.service.ts>) called `stationRepository.findById(stationId)` on `defaultPrisma` (`this.db`) instead of `tx`, with no `FOR UPDATE` lock.
2. **Unserialized count-then-insert under `READ COMMITTED` in `bookSlot()`:** Concurrent `bookSlot()` calls could observe the same `tx.chargingSession.count(...) < station.totalSlots` snapshot and all insert `BOOKED` rows, oversubscribing the station.
3. **Unlocked `updateStation()` / `updateStationStatus()`:** Admin status/capacity updates did not acquire a `FOR UPDATE` lock on `charging_stations`, allowing races with concurrent `bookSlot()` transactions.
4. **Non-atomic `cancelBooking()`:** Used `findUnique` followed by an unconditional `prisma.chargingSession.update({ where: { id: bookingId }, data: { status: 'CANCELLED' } })` without a `status: 'BOOKED'` predicate.

---

## 2. Confirmed Booking Invariants

- **Active booking:** `status IN ('BOOKED', 'ACTIVE')` ([`station.service.ts:211,324`](<../backend/src/services/station.service.ts>)).
- **Time-overlap predicate:** Half-open interval overlap `slotStartTime < endDateTime AND slotEndTime > startDateTime` (`station.service.ts:325-326`).
- **Capacity scope:** Station-level `station.totalSlots` (from freshest non-expired `StationAvailability` with `connectorId: null`); connectors share station capacity.
- **Reducing `totalSlots` below existing bookings:** Existing `BOOKED` holds are not cancelled; `getStationSlotAvailability` clamps `Math.max(0, totalSlots - bookedCount)` and `bookSlot` rejects new overlapping bookings with `409 Conflict` until active count drops below `totalSlots`.
- **Provider-sync reconciliation path:** `provider-sync.repository.ts` (`applyReconciliationUpdate`) only updates unprotected stations (`adminUserId: null`, `lastVerifiedAt: null`, eligible `sourceType`) and does not touch `charging_sessions`.

---

## 3. Transaction & Locking Design

Added transaction-scoped support to [`StationRepository`](<../backend/src/repositories/station.repository.ts>):
- `lockForUpdate(id: string, db: StationDbClient = this.db)`: executes parameterized `SELECT id::text AS id FROM charging_stations WHERE id = ${id}::uuid FOR UPDATE`.
- `findById(id, db)`, `update(id, data, db)`, `replaceConnectors(stationId, connectors, source, db)`, and `appendAvailability(data, db)` all accept `Prisma.TransactionClient` (defaulting to `this.db` for standalone callers).

---

## 4. Lock Acquisition Order

Every competing station-booking and station-mutation transaction follows the same deterministic lock order:
1. Begin `prisma.$transaction(async (tx) => { ... })`.
2. Acquire `FOR UPDATE` row lock on parent `charging_stations` row via `stationRepository.lockForUpdate(stationId, tx)`.
3. Read `stationRow` inside `tx` via `stationRepository.findById(stationId, tx)`.
4. Validate business rules / ownership (`status === 'ACTIVE'`, `totalSlots !== null`, or `existing.adminUserId === adminUserId`).
5. In `bookSlot`: check `tx.vehicle.findFirst(...)` → `tx.chargingSession.count(...)` → `tx.chargingSession.create(...)`.
6. Commit atomically, then emit `socketService.emitStationOccupancyChanged(...)` post-commit.

Because each transaction locks only a single `charging_stations` row first, deadlock risk between `bookSlot`, `updateStation`, and `updateStationStatus` is avoided.

---

## 5. Station Update Synchronization

Both `updateStation()` and `updateStationStatus()` in [`station.service.ts`](<../backend/src/services/station.service.ts>) now:
1. Run inside `prisma.$transaction(async (tx) => { ... })`.
2. Acquire `stationRepository.lockForUpdate(stationId, tx)` first.
3. Re-read `existing = await stationRepository.findById(stationId, tx)`.
4. Enforce the Phase A Slice 1 strict ownership check (`if (existing.adminUserId !== adminUserId) throw new ForbiddenError(...)`).
5. Apply `update`, `replaceConnectors`, `appendAvailability`, and reload via `tx`.

---

## 6. Atomic Cancellation Behavior

`cancelBooking(userId, bookingId)` in [`station.service.ts`](<../backend/src/services/station.service.ts>) now executes:
1. `prisma.chargingSession.updateMany({ where: { id: bookingId, userId, status: 'BOOKED' }, data: { status: 'CANCELLED' } })`.
2. If `transition.count === 0`, queries `findUnique({ where: { id: bookingId }, select: { userId: true, status: true } })`:
   - Missing or `existing.userId !== userId` → `NotFoundError('Booking')` (`404`, preserving R1-E).
   - `existing.status !== 'BOOKED'` → `BadRequestError('Cannot cancel booking in <STATUS> state.')` (`400`).
3. If `transition.count === 1`, loads `stationId` and `station.status` and emits `socketService.emitStationOccupancyChanged`.

---

## 7. Files Changed

| File | Change | Reason |
|------|--------|--------|
| [`backend/src/repositories/station.repository.ts`](<../backend/src/repositories/station.repository.ts>) | Modified | Added `lockForUpdate` (`FOR UPDATE`) and optional `db` (`Prisma.TransactionClient`) parameter on `findById`, `update`, `replaceConnectors`, `appendAvailability`. |
| [`backend/src/services/station.service.ts`](<../backend/src/services/station.service.ts>) | Modified | Locked parent `charging_stations` row inside `tx` in `bookSlot`, `updateStation`, `updateStationStatus`; made `cancelBooking` atomic via conditional `updateMany`. |
| [`backend/src/services/station.booking-concurrency.test.ts`](<../backend/src/services/station.booking-concurrency.test.ts>) | Created | 10 unit/mocked-tx tests verifying lock ordering, `tx` client usage, overlap predicate, rejection without writes, admin update locking, and atomic `cancelBooking`. |
| [`backend/src/services/station.admin-authorization.test.ts`](<../backend/src/services/station.admin-authorization.test.ts>) | Modified | Updated Prisma mock to provide `$transaction` and `lockForUpdate` spy and assert `tx` argument on `update`. |
| [`backend/src/routes/station.slot-hold.test.ts`](<../backend/src/routes/station.slot-hold.test.ts>) | Modified | Added `lockForUpdate` spy in `holdTransaction()` and updated `cancelBooking` test spy to `updateMany`. |
| [`backend/src/routes/r1e-validation.test.ts`](<../backend/src/routes/r1e-validation.test.ts>) | Modified | Added `lockForUpdate` spy and updated `cancelBooking` test spy to `updateMany`. |
| `AUDIT/PHASE-A-SLICE-3A-BOOKING-CONCURRENCY-CORRECTION.md` | Created | Slice 3A implementation & audit report. |

---

## 8. Regression Tests & Exact Results

Command:
`pnpm --filter @safarai/backend exec vitest run src/services/station.booking-concurrency.test.ts src/services/station.admin-authorization.test.ts src/routes/station.slot-hold.test.ts src/routes/r1e-validation.test.ts src/routes/station.search.test.ts src/routes/station.available-filter.test.ts src/repositories/station.repository.test.ts src/repositories/station.mapper.test.ts --minWorkers=1 --maxWorkers=1`

- `src/services/station.booking-concurrency.test.ts`: **10 passed**
- `src/services/station.admin-authorization.test.ts`: **11 passed**
- `src/routes/station.slot-hold.test.ts`: **7 passed**
- `src/routes/r1e-validation.test.ts`: **33 passed**
- `src/routes/station.search.test.ts`: **31 passed**
- `src/routes/station.available-filter.test.ts`: **4 passed**
- `src/repositories/station.mapper.test.ts`: **6 passed**
- `src/repositories/station.repository.test.ts`: **3 passed**
- **Total:** **8 test files passed, 105 tests passed (0 failed)**.

*(All tests above are offline/mocked; they verify transaction call ordering, predicates, and affected-row handling, **not** PostgreSQL lock acquisition at runtime.)*

---

## 9. Typecheck & Lint Results

- `pnpm --filter @safarai/backend typecheck` (`tsc --noEmit`): **Passed (exit 0)**
- `pnpm --filter @safarai/backend lint` (`eslint src --ext .ts`): **Passed (exit 0, 0 errors, 0 warnings)**

---

## 10. Deferred PostgreSQL 16 Tests (`DEFERRED — PostgreSQL environment required`)

1. **Two independent concurrent transactions booking the same station and overlapping interval (`DEFERRED — PostgreSQL environment required`):** With `totalSlots = 1`, `Promise.all` of 2+ `bookSlot` calls must yield exactly one `201` and `409 Conflict` for the rest, with `COUNT(*) = 1` in `charging_sessions`.
2. **Two non-conflicting bookings (`DEFERRED — PostgreSQL environment required`):** Two concurrent `bookSlot` calls for non-overlapping intervals on `totalSlots = 1` must both succeed (`201`, `COUNT(*) = 2`).
3. **Booking racing with station deactivation (`DEFERRED — PostgreSQL environment required`):** Concurrent `bookSlot` and `updateStationStatus('OFFLINE')` must serialize on `FOR UPDATE`; if `OFFLINE` commits first, `bookSlot` must fail with `409 Conflict` and insert `0` rows.
4. **Booking racing with capacity reduction (`DEFERRED — PostgreSQL environment required`):** Concurrent `bookSlot` and `updateStation({ totalSlots: 0/1 })` must serialize on `FOR UPDATE` so `bookSlot` sees the committed `totalSlots`.
5. **Cancellation racing with another cancellation (`DEFERRED — PostgreSQL environment required`):** Two concurrent `cancelBooking` calls on the same `BOOKED` row must yield one `200` (`count = 1`) and one `400` (`Cannot cancel booking in CANCELLED state.`).
6. **Client retry after an ambiguous timeout (`DEFERRED — PostgreSQL environment required`):** Currently creates a duplicate `BOOKED` row (if capacity remains) or returns `409` (if full) until an `Idempotency-Key` schema/product decision is implemented.

---

## 11. Remaining Risks & Unresolved Decisions

- **No `Idempotency-Key` or per-user/vehicle overlap uniqueness:** Client retries after timeouts can still double-book when capacity remains (requires schema migration + product decision).
- **No `BOOKED` hold TTL/expiry:** Uncancelled `BOOKED` holds never expire automatically.
- **Provider-sync status updates (`applyReconciliationUpdate`):** Only touch `adminUserId: null` stations and do not acquire `FOR UPDATE` locks; if a provider-imported station has `totalSlots` and `status = 'ACTIVE'`, reconciliation soft-deactivation does not serialize with `bookSlot`.

---

## 12. Final Git Baseline

- **Branch:** `feat/ui-foundation`
- **HEAD:** `d041d1251297187616aca1a5b07af46513eab0b1`
- **Staged:** `0`
- **Modified:** `75` (2 files `station.repository.ts`, `station.service.ts` were already modified in pre-existing worktree; +3 test files newly modified: `station.admin-authorization.test.ts`, `station.slot-hold.test.ts`, `r1e-validation.test.ts` — note `station.admin-authorization.test.ts` is untracked)
- **Deleted:** `20`
- **Untracked:** `172` (`+2`: `backend/src/services/station.booking-concurrency.test.ts`, `AUDIT/PHASE-A-SLICE-3A-BOOKING-CONCURRENCY-CORRECTION.md`)
- **Total:** `267`

---

## Final Verdict

`GO — offline correction implemented; PostgreSQL proof deferred`
