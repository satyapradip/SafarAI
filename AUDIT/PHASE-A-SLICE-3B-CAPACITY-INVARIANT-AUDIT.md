# Phase A — Slice 3B: Capacity Invariant & Mutation-Path Audit

> Historical engineering record. Findings, paths and test results reflect the snapshot below. See the [final release report](FINAL-SAFARAI-MAIN-READY-REPORT.md) for the later release candidate.

**Date:** 2026-11-28\
**Branch:** `feat/ui-foundation`\
**HEAD:** `d041d1251297187616aca1a5b07af46513eab0b1`\
**Audit Type:** Strictly read-only\

---

## 1. Fresh Git Baseline

| Metric | Value |
|--------|-------|
| Branch | `feat/ui-foundation` |
| HEAD | `d041d1251297187616aca1a5b07af46513eab0b1` |
| Staged | `0` |
| Modified | `75` |
| Deleted | `20` |
| Untracked | `173` (before creating this audit report) |
| Total | `268` |

No existing source files, tests, schemas, migrations, or reports were modified.

---

## 2. Capacity Reduction Invariant (`updateStation`)

Inspected [`station.service.ts:514-591`](<../backend/src/services/station.service.ts>), [`station.repository.ts:41-49,128-165`](<../backend/src/repositories/station.repository.ts>), [`packages/types/src/station/index.ts:143-159`](<../packages/types/src/station/index.ts>), and [`0001_phase1_foundation/migration.sql:482-486`](<../backend/prisma/migrations/0001_phase1_foundation/migration.sql>).

- **Can `updateStation()` reduce `totalSlots` below active overlapping `BOOKED` + `ACTIVE` sessions?**
  - **Yes.** When `data.totalSlots !== undefined` (`station.service.ts:568-581`), `updateStation()` appends a `StationAvailability` row (`totalCount: data.totalSlots`) without querying `tx.chargingSession`.
- **Transaction & locking check:**
  - `updateStation()` opens `prisma.$transaction`, acquires `stationRepository.lockForUpdate(stationId, tx)` (`520`) before reading/updating, and writes via `tx`. Thus concurrent `bookSlot()` and `updateStation()` calls serialize on the `charging_stations` row lock:
    - If `updateStation()` commits first, `bookSlot()` reads the new `totalSlots` via `findById(stationId, tx)` and rejects with `409 Conflict` if `overlappingBookingsCount >= newTotalSlots`.
    - If `bookSlot()` commits first, `updateStation()` waits on `FOR UPDATE`, then appends the reduced `totalSlots` afterward.
  - Because `updateStation()` never reads `charging_sessions`, there is no overlap check inside `updateStation()` itself.
- **Policy status (no undocumented policy assumed):**
  - Neither `DOCS/` nor code defines a rejection rule or cancellation cascade when `totalSlots` is reduced.
  - **Observed de facto behavior:** Silent grandfathering — existing `BOOKED`/`ACTIVE` holds remain valid, [`getStationSlotAvailability()`](<../backend/src/services/station.service.ts>) clamps `availableCount = Math.max(0, totalSlots - bookedCount)`, and [`bookSlot()`](<../backend/src/services/station.service.ts>) rejects new overlapping bookings with `409 Conflict` while `overlappingBookingsCount >= totalSlots`.
  - **Recommendation:** Adopt explicit grandfathering in product docs (or add an admin-facing warning/rejection if reducing below peak active bookings should be disallowed), rather than silent cancellation.
- **Increasing capacity:** Safe; serialized via `FOR UPDATE`, subsequent `bookSlot()` calls see the higher `totalCount`.
- **`null`, `0`, negative, and unchanged capacity values:**
  - HTTP Zod schema (`createStationSchema.partial()`, `packages/types/src/station/index.ts:151,158`) defines `totalSlots: z.number().int().positive().optional()`, rejecting `null`, `0`, and negative integers with `400 VALIDATION_ERROR`.
  - DB constraint `station_availabilities_counts_valid` (`0001_phase1_foundation/migration.sql:482-486`) allows `NULL` or `>= 0` and rejects `< 0`.
  - Unchanged `totalSlots` (`data.totalSlots === current.totalSlots`) appends a redundant `StationAvailability` row with refreshed `observedAt` (benign for capacity).

---

## 3. Station & Booking Mutation-Path Table

Exhaustive scan of `backend/src/**/*.ts` (excluding `*.test.ts`) for writes to `charging_stations`, `station_availabilities`, and `charging_sessions`:

| Path | Location | Mutates | Uses `FOR UPDATE` Lock? | Can Invalidate Capacity Invariant? |
|------|----------|---------|-------------------------|------------------------------------|
| `StationService.bookSlot` | [`station.service.ts:271-387`](<../backend/src/services/station.service.ts>) | `charging_sessions` (`BOOKED`) | **Yes** (`tx`, `lockForUpdate`) | **No** (serialized on `charging_stations` row) |
| `StationService.updateStation` | [`station.service.ts:514-591`](<../backend/src/services/station.service.ts>) | `charging_stations`, `station_connectors`, `station_availabilities` (`totalCount`) | **Yes** (`tx`, `lockForUpdate`) | **P2 (policy gap):** Can reduce `totalSlots` below existing active holds (grandfathered, not rejected) |
| `StationService.updateStationStatus` | [`station.service.ts:593-620`](<../backend/src/services/station.service.ts>) | `charging_stations.status` | **Yes** (`tx`, `lockForUpdate`) | **No** for new bookings; existing `BOOKED` holds remain `BOOKED` if station goes `UNDER_MAINTENANCE`/`OFFLINE` |
| `StationService.cancelBooking` | [`station.service.ts:392-426`](<../backend/src/services/station.service.ts>) | `charging_sessions` (`BOOKED -> CANCELLED`) | No (atomic conditional `updateMany`) | **No** (only releases capacity; concurrent `bookSlot` sees either `BOOKED` or `CANCELLED`) |
| `StationService.createStation` | [`station.service.ts:489-512`](<../backend/src/services/station.service.ts>) | `charging_stations`, `station_connectors`, `station_availabilities` | No (new station UUID) | **No** (no pre-existing sessions) |
| `ProviderSyncRepository.applyReconciliationUpdate` | [`provider-sync.repository.ts:481-509`](<../backend/src/repositories/provider-sync.repository.ts>) | `charging_stations.status` (`OFFLINE` / `ACTIVE` for `adminUserId: null`) | No (`updateMany` acquires PG row lock during `UPDATE`) | **P2:** Does not conflict mid-tx with `bookSlot`, but can soft-deactivate a station that still has `BOOKED` holds |
| Station deletion / `BOOKED -> ACTIVE\|COMPLETED` | — | None in production code | N/A | N/A (not implemented) |

---

## 4. Verification of Existing P2 Observations (from Slice 3A Review)

| Observation | Location | Classification | Assessment |
|-------------|----------|----------------|------------|
| Post-commit `findUnique` + `socketService.emit` outside `try/catch` in `cancelBooking` | [`station.service.ts:417-423`](<../backend/src/services/station.service.ts>) | **Real correctness risk (P2)** | `updateMany` already committed `CANCELLED` at line `393`. A transient DB error on `findUnique` (`417`) or throw in `emitStationOccupancyChanged` (`422`) returns `500` to the client after cancellation succeeded. |
| `${id}::uuid` cast in `lockForUpdate` if malformed ID bypasses controller | [`station.repository.ts:45`](<../backend/src/repositories/station.repository.ts>) | **Defense-in-depth improvement (P3)** | HTTP routes validate `:id` via `routeId()` (`station.controller.ts:19-25`), returning `404`. Only direct internal callers passing non-UUIDs would trigger PG `22P02`. |
| Missing DB `CHECK (slot_end_time > slot_start_time)` on `charging_sessions` | [`0001_phase1_foundation/migration.sql:209-223`](<../backend/prisma/migrations/0001_phase1_foundation/migration.sql>) | **Defense-in-depth improvement (P2)** | HTTP Zod schema (`durationMinutes: '30' \| '60'`) prevents inverted intervals from API callers, but the DB lacks a `CHECK` constraint (unlike `routes`, `station_availabilities`, etc. at lines `470-489`). |

---

## 5. Required Tests (Offline + Deferred PostgreSQL 16)

1. **Offline unit test (missing):** `updateStation` reducing `totalSlots` below existing active overlapping bookings, verifying `StationAvailability` is appended and subsequent `bookSlot` returns `409 Conflict` while existing `BOOKED` rows remain intact.
2. **Offline unit test (missing):** `cancelBooking` post-commit `findUnique` / `socketService.emit` failure still returns `{ success: true }` once guarded by `try/catch`.
3. **Deferred PostgreSQL 16 concurrency tests (must run on higher-RAM PC):**
   - Concurrent `bookSlot` × `bookSlot` on `totalSlots = 1` (overlapping) → 1 × `201`, rest `409`, `COUNT(*) = 1`.
   - Concurrent `bookSlot` × `updateStation({ totalSlots: 1 })` (with 1 existing `BOOKED` row, starting from `totalSlots = 2`) → serialized via `FOR UPDATE`, never exceeds committed `totalSlots` for new bookings.
   - Concurrent `bookSlot` × `updateStationStatus('OFFLINE')` → serialized via `FOR UPDATE`, never books after `OFFLINE` commits.
   - Concurrent `cancelBooking` × `cancelBooking` → 1 × `200`, 1 × `400`.

---

## 6. Recommended Minimal Correction Slices

1. **Slice 3C (offline, small):** Wrap post-commit `findUnique` + `socketService.emitStationOccupancyChanged` in `cancelBooking` (`station.service.ts:416-423`) in a best-effort `try/catch` (logging a warning on failure), and add a unit test for capacity-reduction grandfathering + post-commit socket/lookup resilience.
2. **Deferred DB migration slice (when PostgreSQL is available):** Add `CHECK ("slot_end_time" > "slot_start_time")` to `charging_sessions` alongside any future booking schema decision (`Idempotency-Key`, hold TTL).

---

## Final Verdict

`CONDITIONAL — implementation is sound but specific gaps remain.`
