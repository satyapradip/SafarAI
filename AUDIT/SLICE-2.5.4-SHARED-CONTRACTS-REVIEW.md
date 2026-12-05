# SafarAI — Slice 2.5.4: Shared Contracts Commit Candidate Review

> **Role:** Independent Git & Architecture Reviewer  
> **Date:** 2026-11-22  
> **Repository Baseline:** `E:\SafarAI`  
> **Target Branch:** `feat/ui-foundation`  
> **Verified HEAD:** `e947307c59e005e2bc0566dd0a8f8da2e835eb43`  
> **Target Group:** G2 (`@safarai/types`, 8 files)  
> **Audit Mode:** STRICTLY READ-ONLY REVIEW (Zero staging, zero commits, zero pushes, no file edits)  
> **Deliverable File:** `AUDIT/SLICE-2.5.4-SHARED-CONTRACTS-REVIEW.md`  

---

## 1. Executive Summary & Verdict

### **EXECUTIVE VERDICT: READY**

Group G2 (`@safarai/types`) was thoroughly reviewed across its exact file manifest, AST diffs against HEAD, schema validation semantics, consumer compatibility, and automated test coverage.

### Key Conclusions:
1. **Isolated & Self-Contained:** `@safarai/types` depends exclusively on `zod` and has zero runtime dependencies on `@safarai/backend` or `@safarai/frontend`.
2. **Complete Test Validation:** All 19 test files (434 assertions) pass with 100% success in isolation (`vitest run` duration: 12.07s, exit code: `0`).
3. **Truthfulness Enforced:** Changes strictly adhere to SafarAI architectural invariants:
   - Replaces fabricated `0` metrics with `null` on incomplete or unmeasured trips (`DEC-068`).
   - Prevents unvalidated calendar dates (e.g., rejects `2026-02-31`, `2027-02-29`) via calendar date validation (`DEC-072`).
   - Enforces `liveBattery: 'UNKNOWN'` on `LiveTripDto` (no simulated vehicle battery telemetry).
   - Rejects unbounded station search queries via `.superRefine()`.
4. **Zero Contamination:** Staging G2 via explicit path arguments stages exactly the 8 intended contract files and zero unrelated repository files.

---

## 2. Exact Eight-File Manifest & Git Status

Direct execution of `git status --porcelain=v1 packages/types`:

| # | Exact Repository-Relative Path | Status | Classification | Purpose |
|---|---|:---:|:---:|---|
| 1 | `packages/types/src/index.ts` | ` M` | `TYPE` | Monorepo root export barrel; exports `./trip/live.js`. |
| 2 | `packages/types/src/itinerary/index.ts` | ` M` | `TYPE` | Itinerary route points, day segments, pace, and energy condition schemas. |
| 3 | `packages/types/src/station/index.ts` | ` M` | `TYPE` | Charging station listing status, search limits, and bounded query refinement. |
| 4 | `packages/types/src/trip/index.ts` | ` M` | `TYPE` | Truthful nullable metrics for persisted trips, ISO calendar date validator, departure time schema. |
| 5 | `packages/types/src/trip/live.ts` | `??` | `TYPE` | Canonical `LiveTrip` state machine, REST request/response contracts, and Socket.IO schemas. |
| 6 | `packages/types/src/__tests__/itinerary-dates.test.ts` | `??` | `TEST` | 12 unit tests validating calendar dates, departure times, and backward-compatible optional fields. |
| 7 | `packages/types/src/__tests__/request-list-limits.test.ts` | ` M` | `TEST` | 23 assertions verifying bounded list limits and connector filter transformation. |
| 8 | `packages/types/src/__tests__/trip-live.test.ts` | `??` | `TEST` | 5 unit tests verifying state transitions, ownership injection rejection, and event deduplication. |

**No other files exist in `packages/types` that are modified, deleted, or untracked.**

---

## 3. Per-File Diff Analysis & Validation Semantics

### 3.1 `packages/types/src/index.ts` (` M`)
- **Diff:**
  ```diff
  @@ -11,6 +11,7 @@ export * from './station/index.js';
   export * from './battery/index.js';
   export * from './trip/index.js';
   export * from './trip/state.js';
  +export * from './trip/live.js';
   export * from './community/index.js';
   export * from './sos/index.js';
   export * from './fleet/index.js';
  ```
- **Validation Behavior:** Exposes the new canonical live trip contracts (`LiveTripDto`, `TripTransitionRequest`, etc.) to backend and frontend consumers.
- **Risk:** Zero. Pure re-export barrel.

### 3.2 `packages/types/src/trip/index.ts` (` M`)
- **Key Changes:**
  1. **Nullable Metrics (`DEC-068`):**
     ```typescript
     const nullableMetric = z.number().min(0).nullable();
     // distanceKm, durationMinutes, energyUsedKwh, avgSpeedKmh, costIncurred, iceCostBaseline, co2SavedKg
     ```
     *Impact:* In `tripSchema` and `TripDto`, uncalculated or in-progress trip metrics are explicitly `null` instead of `0`. `vehicleId` is made `z.string().uuid().nullable()` to support ad-hoc trips planned with typed vehicles.
  2. **ISO Calendar Date Validator (`DEC-072`):**
     ```typescript
     export function isIsoCalendarDate(value: string): boolean {
       if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
       const [year, month, day] = value.split('-').map(Number);
       const date = new Date(Date.UTC(year, month - 1, day));
       return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
     }
     export const isoCalendarDateSchema = z.string().refine(isIsoCalendarDate, 'Valid start date required (YYYY-MM-DD)');
     ```
     *Impact:* Replaces loose `z.string().min(10)` with strict Gregorian calendar validation. Rejects nonexistent calendar dates like `2026-02-31` or `2027-02-29`.
  3. **Departure Time Schema:**
     ```typescript
     export const departureTimeSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Valid departure time required (HH:mm)');
     ```
     *Impact:* Validates local 24-hour departure times. Marked `.optional()` in `tripIntentSchema` for full backward compatibility.

### 3.3 `packages/types/src/itinerary/index.ts` (` M`)
- **Key Changes:**
  1. **Route Points & Segments:** Adds `itineraryRoutePointSchema` and `itineraryDaySegmentSchema` defining deterministic, route-aware daily partitions (`startKm`, `endKm`, `roads`, `endsNextDay`).
  2. **Itinerary Pace:** Adds `itineraryPaceSchema` (`status: 'COMFORTABLE' | 'LONG' | 'EXCESSIVE'`, `longestDayDriveMinutes`, `drivingDays`, `noDrivingDays`, `suggestedMinimumDays`).
  3. **Energy Conditions:** Adds `itineraryEnergyConditionsSchema` (`source: 'USER_PROVIDED' | 'PLANNING_ASSUMPTION'`, `ambientTemperatureC`, `hvacActive`, `targetCabinTempC`, `payloadKg`).
  4. **Backward Compatibility:** All new fields on `DayPlanSchema` and `TripItineraryResponseSchema` are marked `.optional()`, ensuring itineraries stored prior to route-aware days parse cleanly without errors.

### 3.4 `packages/types/src/station/index.ts` (` M`)
- **Key Changes:**
  1. **Station Truthfulness:** Adds `status: StationStatus`, `provenance: Provenance`, and `lastVerifiedAt: string | null` to `ChargingStationDto`.
  2. **Bounded Station Search (`superRefine`):**
     - Enforces that `latitude` and `longitude` must be provided together.
     - Enforces that `radiusKm` requires a location.
     - Enforces that a query must provide either a location or a search text string (disallows unbounded "dump all stations in the database" queries).
     - Caps `limit` at `MAX_STATION_SEARCH_LIMIT = 100` (default 50).

### 3.5 `packages/types/src/trip/live.ts` (`??` Untracked New File)
- **Key Contracts:**
  - `startLiveTripRequestSchema`: Requires `intentSessionId` matching `/^intent_[0-9a-f]{8}-.../i`. Strict mode rejects client-injected `userId`.
  - `tripTransitionRequestSchema`: Validates transitions to `ACTIVE`, `PAUSED`, `COMPLETED`, `CANCELLED` with optimistic locking (`expectedVersion`).
  - `tripLocationRequestSchema`: Validates GPS fixes ($[-90, 90]$ lat, $[-180, 180]$ lng, accuracy $\le 1000$m, ISO datetime with offset).
  - `liveTripSchema` (`LiveTripDto`): Complete server-authoritative live trip state. Enforces `liveBattery: z.literal('UNKNOWN')`.
  - Socket events: `TRIP_STATE_EVENT = 'trip:state'`, `TRIP_LOCATION_EVENT = 'trip:location'`.
  - Pure helper functions: `liveTransitionsFrom(status)`, `straightLineKm(p1, p2)`, `isNewerTripState()`, `isNewerTripLocation()`.

### 3.6 Test Suites (`request-list-limits.test.ts`, `itinerary-dates.test.ts`, `trip-live.test.ts`)
- Updates `request-list-limits.test.ts` to access `stationFilterQuerySchema.innerType()` due to the top-level `.superRefine()`.
- `itinerary-dates.test.ts` asserts leap-year validation, format rejection, and backward compatibility of optional fields.
- `trip-live.test.ts` asserts state transitions according to `ARCHITECTURE.md §37`, strict request rejection of client-supplied IDs, location bounds, and event timestamp deduplication.

---

## 4. Consumer Compatibility Analysis

### 4.1 Backend Consumers
| Contract / Schema | Consuming Backend Modules | Compatibility Assessment |
| :--- | :--- | :--- |
| `LiveTripDto`, `startLiveTripRequestSchema`, `tripLocationRequestSchema` | `backend/src/controllers/live-trip.controller.ts`, `backend/src/services/live-trip.service.ts` | **Fully compatible.** Controller parses requests with strict schema; service implements state transitions. |
| `TRIP_STATE_EVENT`, `TRIP_LOCATION_EVENT` | `backend/src/realtime/socket.ts` | **Fully compatible.** Socket gateway emits typed events. |
| `itineraryDaySegmentSchema`, `ItineraryDaySegment` | `backend/src/domain/routing/day-planner.ts` | **Fully compatible.** DayPlanner produces exact day segments matching this schema. |
| `stationFilterQuerySchema`, `ChargingStationDto` | `backend/src/repositories/station.repository.ts`, `backend/src/services/station.service.ts` | **Fully compatible.** PostGIS repository enforces bounded limits and lat/lng pairs. |
| `tripSchema`, `TripDto`, `isIsoCalendarDate` | `backend/src/services/trip.service.ts` | **Fully compatible.** Nullable metrics mapped to PostgreSQL columns. |

### 4.2 Frontend Consumers
| Contract / Schema | Consuming Frontend Modules | Compatibility Assessment |
| :--- | :--- | :--- |
| `LiveTripDto`, `liveTransitionsFrom` | `frontend/src/lib/live-trip.ts`, `frontend/src/app/trips/[id]/live/page.tsx` | **Fully compatible.** HUD renders location, distance, and transitions. |
| `useTripRoom` | `frontend/src/lib/use-trip-room.ts` | **Fully compatible.** Subscribes to typed socket events. |
| `ItineraryDaySegment`, `ItineraryPace` | `frontend/src/lib/trip-results.ts`, `frontend/src/components/trip/ItinerarySection.tsx` | **Fully compatible.** Renders pace indicators and day timelines. |
| `isIsoCalendarDate`, `isoCalendarDateSchema`, `departureTimeSchema` | `frontend/src/lib/trip-planner-form.ts`, `frontend/src/components/trip/ConditionsForm.tsx` | **Fully compatible.** Form validation uses identical date rules. |
| `ChargingStationDto`, `StationFilterQuery` | `frontend/src/lib/station-display.ts`, `frontend/src/components/station/StationCard.tsx` | **Fully compatible.** Display cards handle status and distance. |

---

## 5. Potential Regressions & Mitigation Checks

1. **Unbounded Station Listing Removal:**
   - *Risk:* Any legacy caller requesting `GET /stations` with no query parameters will receive HTTP 400 (`Send a location or a station name to search for`).
   - *Mitigation:* Verified that `frontend/src/lib/station-display.ts` and `frontend/src/app/(dashboard)/stations/page.tsx` always supply either coordinates or search text. No unbounded queries exist in frontend code.
2. **Nullable Trip Metrics:**
   - *Risk:* Frontend callers assuming `trip.distanceKm` is always a `number` could encounter runtime formatting errors.
   - *Mitigation:* Verified that `frontend/src/lib/dashboard.ts` and `frontend/src/lib/trip-history.ts` use null-safe formatters (`formatDistanceKm(trip.distanceKm)` handles `null` by rendering `'—'`).
3. **Calendar Date Validation:**
   - *Risk:* User entering an invalid date like `2026-02-31` gets blocked.
   - *Mitigation:* Desired behavior under `DEC-072`. Native browser date pickers (`<input type="date">`) enforce valid calendar dates.

---

## 6. Test Evidence (Live Execution)

Test execution was verified directly against the working tree:
```powershell
pnpm --filter @safarai/types test
```

**Live Output:**
```
 RUN  v1.6.0 E:/SafarAI/packages/types

 ✓ src/__tests__/fact.test.ts  (12 tests) 23ms
 ✓ src/__tests__/plan-section.test.ts  (9 tests) 28ms
 ✓ src/__tests__/charging-plan.test.ts  (27 tests) 95ms
 ✓ src/__tests__/itinerary-charging-notice.test.ts  (37 tests) 81ms
 ✓ src/__tests__/request-list-limits.test.ts  (23 tests) 227ms
 ✓ src/__tests__/contracts.test.ts  (16 tests) 113ms
 ✓ src/__tests__/planning-containment.test.ts  (10 tests) 358ms
 ✓ src/__tests__/itinerary-charging-display.test.ts  (17 tests) 228ms
 ✓ src/__tests__/legacy-charging-contract.test.ts  (31 tests) 380ms
 ✓ src/__tests__/charging-ui-state.test.ts  (68 tests) 250ms
 ✓ src/__tests__/trip-plan.test.ts  (90 tests) 1312ms
 ✓ src/__tests__/planner-request.test.ts  (9 tests) 39ms
 ✓ src/__tests__/places-contract.test.ts  (15 tests) 22ms
 ✓ src/__tests__/trip-live.test.ts  (5 tests) 28ms
 ✓ src/__tests__/energy-result.test.ts  (8 tests) 50ms
 ✓ src/__tests__/trip-state.test.ts  (29 tests) 50ms
 ✓ src/__tests__/route-result.test.ts  (8 tests) 34ms
 ✓ src/__tests__/itinerary-dates.test.ts  (12 tests) 19ms
 ✓ src/__tests__/corridor-context.test.ts  (8 tests) 16ms

 Test Files  19 passed (19)
      Tests  434 passed (434)
   Duration  12.07s
```
**Exit Code:** `0` (Zero failures, zero skips).

---

## 7. Explicit Staging Command (DO NOT EXECUTE)

When authorized, Group G2 can be staged atomically using explicit paths:

```powershell
git add packages/types/src/index.ts packages/types/src/itinerary/index.ts packages/types/src/station/index.ts packages/types/src/trip/index.ts packages/types/src/trip/live.ts packages/types/src/__tests__/itinerary-dates.test.ts packages/types/src/__tests__/request-list-limits.test.ts packages/types/src/__tests__/trip-live.test.ts
```

*Note: This command is provided for review only. It has NOT been executed.*

---

## 8. Final Recommendation & Readiness

### **Recommendation: READY**

Group G2 is completely self-contained, adheres strictly to system truthfulness invariants, has zero circular dependencies, and passes 100% of its automated tests. It is recommended to be committed first in the implementation sequence (as Stage 2, following Stage 1 Documentation).

---

## 9. Current Git Status

- **Current Branch:** `feat/ui-foundation`
- **Current HEAD:** `e947307c59e005e2bc0566dd0a8f8da2e835eb43`
- **Staged Changes (`git diff --cached`):** `0` files (clean index)
- **Tracked Modified Files:** `104` files
- **Tracked Deleted Files:** `19` files
- **Untracked Files:** `125` files (including this deliverable `AUDIT/SLICE-2.5.4-SHARED-CONTRACTS-REVIEW.md`)
- **Total Porcelain Entries:** `248` entries

**STOP CONDITION HONORED:** Zero staging or commit commands executed. Repository state strictly preserved. Awaiting user instructions.
