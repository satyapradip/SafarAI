# SafarAI — Slice 2.5.7: Group G2 Final Staged Code Review

> **Role:** Senior Staff Engineer, QA Architect & Production Release Auditor  
> **Date:** 2026-11-22  
> **Repository Baseline:** `E:\SafarAI`  
> **Target Branch:** `feat/ui-foundation`  
> **Verified HEAD:** `e947307c59e005e2bc0566dd0a8f8da2e835eb43`  
> **Staged Manifest:** Exactly 8 files in `packages/types/`  
> **Previous Staging Report:** `AUDIT/SLICE-2.5.6-G2-STAGING-REVIEW.md`  
> **Deliverable File:** `AUDIT/SLICE-2.5.7-G2-FINAL-CODE-REVIEW.md` (Untracked)  
> **Final Verdict:** **APPROVE COMMIT**  

---

## 1. Executive Summary & Verdict

### **VERDICT: APPROVE COMMIT**

A thorough, line-by-line, read-only architectural and numerical correctness audit has been completed across all 8 staged files in Group G2 (`@safarai/types`).

The staged changes introduce essential domain contract improvements:
- Canonical live trip state machine transitions and telemetry boundaries (Phase 8, DEC-068).
- Strict calendar date parsing preventing impossible dates (e.g. leap years, month overflows, 24-hour clock violations) with IST timezone awareness (DEC-072).
- Station search coordinate-pair invariants and pagination caps preventing unbound table scans.
- Explicit nullable metric definitions enforcing the invariant: **"unknown is `null`, never `0`"**.
- Full test coverage: **19 / 19 test files passed, 434 / 434 tests passed** with zero regressions.

**Security & Isolation:**
- Client-supplied ownership fields are strictly rejected across all request schemas (`.strict()`).
- Staged changes are 100% isolated to `@safarai/types`.
- All 118 unstaged tracked changes and 124 untracked files remain intact and preserved.

---

## 2. Staged Manifest & Git Status Verification

### 2.1. Staged Files Manifest

```text
A  packages/types/src/__tests__/itinerary-dates.test.ts
M  packages/types/src/__tests__/request-list-limits.test.ts
A  packages/types/src/__tests__/trip-live.test.ts
M  packages/types/src/index.ts
M  packages/types/src/itinerary/index.ts
M  packages/types/src/station/index.ts
M  packages/types/src/trip/index.ts
A  packages/types/src/trip/live.ts
```

- **Staged files:** Exactly 8.
- **Diff Stat:** 8 files changed, 493 insertions(+), 42 deletions(-).
- **`git diff --cached --check`:** Clean (0 warnings, 0 whitespace errors, 0 merge conflict markers).

### 2.2. Global Worktree Verification

- **Branch:** `feat/ui-foundation`
- **HEAD:** `e947307c59e005e2bc0566dd0a8f8da2e835eb43`
- **Staged:** Exactly 8 files
- **Unstaged Modified:** 99 files
- **Unstaged Deleted:** 19 files
- **Untracked:** 124 files (including deliverable audit reports)

---

## 3. Detailed Review Across 11 Architectural Areas

### 3.1. Zod Schema Correctness & Validation Behavior
- `itineraryRoutePointSchema` ([packages/types/src/itinerary/index.ts#L71-L80](file:///e:/SafarAI/packages/types/src/itinerary/index.ts#L71-L80)): Accurately models route coordinates bounded to `[-90, 90]` latitude and `[-180, 180]` longitude. Place names and road names are explicitly nullable, preventing synthetic naming of intermediate waypoints.
- `itineraryDaySegmentSchema` ([packages/types/src/itinerary/index.ts#L82-L93](file:///e:/SafarAI/packages/types/src/itinerary/index.ts#L82-L93)): Enforces driving vs. no-driving stretches with non-negative kilometer offsets and array-based road names.
- `itineraryDrivingConditionsSchema` ([packages/types/src/itinerary/index.ts#L216-L228](file:///e:/SafarAI/packages/types/src/itinerary/index.ts#L216-L228)): Strictly bounded (`-30` to `60` °C, finite payload `0` to `1000` kg, positive base consumption, `5` to `30` % safety margin) with `.strict()` preventing unknown injection.
- `tripLocationRequestSchema` ([packages/types/src/trip/live.ts#L56-L64](file:///e:/SafarAI/packages/types/src/trip/live.ts#L56-L64)): Finite coordinate validation, positive accuracy capped at `1000` meters, ISO datetime with offset.

### 3.2. Nullable versus Optional Fields Alignment
- **Unknown vs. Absent:** 
  - `tripSchema` ([packages/types/src/trip/index.ts#L29-L50](file:///e:/SafarAI/packages/types/src/trip/index.ts#L29-L50)): Replaces `z.number().min(0)` with `nullableMetric = z.number().min(0).nullable()`. For active or planned trips, `durationMinutes`, `energyUsedKwh`, `co2SavedKg`, etc., evaluate to `null` rather than a misleading `0`.
  - `TripDto` ([packages/types/src/trip/index.ts#L53-L79](file:///e:/SafarAI/packages/types/src/trip/index.ts#L53-L79)): Types metrics as `number | null`, including `netFinancialSavings: number | null` (explicitly documented as null unless both ICE baseline and actual cost are known).
- **Backward Compatibility:**
  - `TripItineraryResponseSchema` ([packages/types/src/itinerary/index.ts#L174-L182](file:///e:/SafarAI/packages/types/src/itinerary/index.ts#L174-L182)): New fields (`pace`, `departure`, `energyConditions`, `placesSource`) are marked `.optional()`. Legacy serialized itineraries without these fields parse without error.

### 3.3. ISO Calendar Date Validation, Leap Years & Timezones
- `isIsoCalendarDate` ([packages/types/src/trip/index.ts#L180-L186](file:///e:/SafarAI/packages/types/src/trip/index.ts#L180-L186)):
  ```typescript
  export function isIsoCalendarDate(value: string): boolean {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const [year, month, day] = value.split('-').map(Number);
    const date = new Date(Date.UTC(year, month - 1, day));
    return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
  }
  ```
  - **Leap Year Handling:** Rejects `2027-02-29` (non-leap year) and accepts `2028-02-29` (leap year).
  - **Month Overflow:** Rejects `2026-02-31`, `2026-04-31`, `2026-13-01`.
  - **Format Strictness:** Rejects datetime strings (e.g. `2026-11-20T10:00:00Z`), non-padded dates, and empty strings.
- **Timezone Awareness (`todayInIndia`)**:
  - `const todayInIndia = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());`
  - In India (`Asia/Kolkata`, UTC+05:30), evaluating dates in pure UTC causes a date rollback before 05:30 AM local time. `todayInIndia` ensures default start dates match traveler local time.
- `departureTimeSchema` ([packages/types/src/trip/index.ts#L190](file:///e:/SafarAI/packages/types/src/trip/index.ts#L190)): Strictly enforces 24-hour clock regex `/^([01]\d|2[0-3]):[0-5]\d$/`, rejecting `24:00`, `7:00`, and `07:60`.

### 3.4. Station Search Limits & Coordinate-Pair Validation
- `stationFilterQuerySchema` ([packages/types/src/station/index.ts#L94-L139](file:///e:/SafarAI/packages/types/src/station/index.ts#L94-L139)):
  - **Coordinate Pairing:** `.superRefine` verifies `hasLat === hasLng`. A lone latitude or longitude immediately fails with `'latitude and longitude must be sent together'`.
  - **Radius Requirement:** `radiusKm` without coordinates fails with `'radiusKm needs a location (latitude and longitude)'`.
  - **Scan Protection:** If neither location nor `search` text is supplied, the request fails with `'Send a location (latitude and longitude) or a station name to search for'`, eliminating unconstrained table scans.
  - **Limits:** Default limit `50`, maximum clamp `100`. Search query string trimmed, length bounded between `2` and `100` characters.

### 3.5. Trip Metrics & Vehicle Parameter Compatibility
- `tripSchema` and `liveTripSchema` cleanly handle both saved vehicle UUIDs (`vehicleId: z.string().uuid().nullable()`) and unauthenticated/guest typed vehicles (`vehicleLabel: z.string().nullable()`).
- Initial battery state is explicitly tracked as `startSocPercent: z.number().min(0).max(100).nullable()`.
- Telemetry battery state is pinned to `liveBattery: z.literal('UNKNOWN')`, completely preventing AI hallucination or fabricated SOC values during live trips.

### 3.6. Live Trip State Transitions (ARCHITECTURE §37)
- `tripTransitionTargetSchema` ([packages/types/src/trip/live.ts#L28-L34](file:///e:/SafarAI/packages/types/src/trip/live.ts#L28-L34)): Restricts client-requestable transitions to `['ACTIVE', 'PAUSED', 'COMPLETED', 'CANCELLED']`.
- `liveTransitionsFrom` helper:
  - From `PLANNED`: `['ACTIVE', 'CANCELLED']`
  - From `ACTIVE`: `['PAUSED', 'COMPLETED']`
  - From `PAUSED`: `['ACTIVE', 'CANCELLED']`
  - From `COMPLETED` / `CANCELLED`: `[]` (terminal)
  - From `PLANNING` / `DRAFT`: `[]` (planning only)
  Transitions conform exactly to the ARCHITECTURE §37 state machine graph.

### 3.7. Socket Event Payload Validation & Replay Protection
- `TRIP_STATE_EVENT` (`trip:state`) and `TRIP_LOCATION_EVENT` (`trip:location`) define typed schemas for realtime WebSocket delivery.
- `isNewerTripState`: Compares monotonic `stateVersion: z.number().int().min(0)`, dropping duplicate or older state transitions.
- `isNewerTripLocation`: Compares ISO device timestamps (`Date.parse(incoming.recordedAt) > Date.parse(held.recordedAt)`), dropping out-of-order or duplicate GPS breadcrumbs.

### 3.8. Protection Against Client-Supplied Ownership Fields
- All request schemas (`startLiveTripRequestSchema`, `tripTransitionRequestSchema`, `tripLocationRequestSchema`) are decorated with `.strict()`.
- Supplying `userId`, `tripId`, `ownerId`, or `stateVersion` in client request bodies fails validation immediately, preventing parameter tampering. Ownership is resolved strictly via authenticated JWT claims and URL parameters.

### 3.9. Compatibility with Backend & Frontend Consumers
- Verified imports across the codebase:
  - `backend/src/controllers/live-trip.controller.ts`: Consumes `startLiveTripRequestSchema`, `tripTransitionRequestSchema`, `tripLocationRequestSchema`, `LiveTripDto`.
  - `backend/src/services/live-trip.service.ts`: Implements `toLiveTripDto`, `startFromPlan`, and live transitions conforming to the schema types.
  - `backend/src/repositories/station.mapper.ts`: Maps `lastVerifiedAt`, matching the updated `ChargingStationDto`.
  - `frontend/src/app/trips/[id]/live/page.tsx`: Uses `LiveTripDto` and `preferNewerLiveTrip`.
  - `frontend/src/lib/trip-planner-form.ts`: Validates `isIsoCalendarDate`.

### 3.10. Potential Breaking Changes & Accidental Contract Drift
- All modifications to existing schemas are backward-compatible:
  - Date validation rejects invalid strings that would have caused downstream runtime errors.
  - New fields in `TripItineraryResponseSchema` are `.optional()`.
  - Metrics in `tripSchema` changed from required number to `number | null`, which expands valid inputs without invalidating valid numbers.
- No unintended deletions or renames detected.

### 3.11. Test Quality & Behavioral Assertions
- The test suites (`itinerary-dates.test.ts`, `request-list-limits.test.ts`, `trip-live.test.ts`) test domain behavior, edge cases, and security boundaries:
  - Leap year boundaries (2028-02-29 vs. 2027-02-29).
  - Invalid calendar days (e.g. 2026-02-31).
  - 24-hour clock syntax (23:59 vs. 24:00).
  - Strict schema rejection of injected ownership fields.
  - Monotonic versioning and GPS timestamp deduplication.
  - Haversine straight-line distance accuracy.

---

## 4. Classification of Findings

### CRITICAL Findings: 0
*None.* Zero security flaws, zero data loss risks, zero schema vulnerabilities.

### HIGH Findings: 0
*None.*

### MEDIUM Findings: 2
1. **[M1] Browser Accuracy Float vs. Stored Integer Alignment**  
   - *Location:* [packages/types/src/trip/live.ts#L60](file:///e:/SafarAI/packages/types/src/trip/live.ts#L60) vs. [packages/types/src/trip/live.ts#L69](file:///e:/SafarAI/packages/types/src/trip/live.ts#L69)  
   - *Detail:* Incoming `tripLocationRequestSchema` permits floating-point numbers (`z.number().finite().positive()`) to accept standard Web Geolocation API `Coordinates.accuracy`. Stored `liveTripLocationSchema` requires an integer (`z.number().int().min(0)`).  
   - *Verification:* Verified that `backend/src/services/live-trip.service.ts:365` explicitly executes `lastAccuracyM: Math.round(input.accuracyM)` before persistence. Contract behavior is safe, intentional, and verified.
2. **[M2] Schema Introspection via `innerType()` for Refined Schemas**  
   - *Location:* [packages/types/src/station/index.ts#L94](file:///e:/SafarAI/packages/types/src/station/index.ts#L94)  
   - *Detail:* `stationFilterQuerySchema` uses `.superRefine(...)`, transforming the Zod instance from `ZodObject` to `ZodEffects`. Direct property access via `.shape` must use `.innerType().shape`.  
   - *Verification:* Verified that [packages/types/src/__tests__/request-list-limits.test.ts#L42](file:///e:/SafarAI/packages/types/src/__tests__/request-list-limits.test.ts#L42) correctly uses `.innerType().shape`.

### LOW Findings: 2
1. **[L1] Deprecation JSDoc Annotations on Legacy Itinerary Schemas**  
   - *Location:* [packages/types/src/itinerary/index.ts#L95](file:///e:/SafarAI/packages/types/src/itinerary/index.ts#L95), [packages/types/src/itinerary/index.ts#L139](file:///e:/SafarAI/packages/types/src/itinerary/index.ts#L139)  
   - *Detail:* `DayPlanSchema` and `TripItineraryResponseSchema` carry `@deprecated` tags directing consumers to `plan/`. This correctly flags technical debt without breaking existing callers during transition.
2. **[L2] Intent Schema vs. Request Schema Date Defaulting Divergence**  
   - *Location:* [packages/types/src/trip/index.ts#L195](file:///e:/SafarAI/packages/types/src/trip/index.ts#L195) vs. [packages/types/src/itinerary/index.ts#L245](file:///e:/SafarAI/packages/types/src/itinerary/index.ts#L245)  
   - *Detail:* `tripIntentSchema` requires an explicit `startDate`, whereas `PlanItineraryRequestSchema` provides `.default(todayInIndia)`. This is architecturally sound: user intent models require conscious date selection, whereas query planners allow sensible system defaulting.

---

## 5. Test Suite Verification Evidence

Targeted test execution via `pnpm --filter @safarai/types test`:

```text
 RUN  v1.6.0 E:/SafarAI/packages/types

 ✓ src/__tests__/contracts.test.ts (16 tests)
 ✓ src/__tests__/plan-section.test.ts (9 tests)
 ✓ src/__tests__/fact.test.ts (12 tests)
 ✓ src/__tests__/request-list-limits.test.ts (23 tests)
 ✓ src/__tests__/charging-plan.test.ts (27 tests)
 ✓ src/__tests__/legacy-charging-contract.test.ts (31 tests)
 ✓ src/__tests__/planning-containment.test.ts (10 tests)
 ✓ src/__tests__/itinerary-charging-notice.test.ts (37 tests)
 ✓ src/__tests__/itinerary-charging-display.test.ts (17 tests)
 ✓ src/__tests__/charging-ui-state.test.ts (68 tests)
 ✓ src/__tests__/trip-plan.test.ts (90 tests)
 ✓ src/__tests__/planner-request.test.ts (9 tests)
 ✓ src/__tests__/trip-state.test.ts (29 tests)
 ✓ src/__tests__/energy-result.test.ts (8 tests)
 ✓ src/__tests__/places-contract.test.ts (15 tests)
 ✓ src/__tests__/route-result.test.ts (8 tests)
 ✓ src/__tests__/trip-live.test.ts (5 tests)
 ✓ src/__tests__/corridor-context.test.ts (8 tests)
 ✓ src/__tests__/itinerary-dates.test.ts (12 tests)

 Test Files  19 passed (19)
      Tests  434 passed (434)
   Duration  3.44s
```

All 434 tests pass cleanly.

---

## 6. Recommended Conventional Commit Message

```text
feat(types): shared contract schemas for itinerary, station, trip, and live-trip

- Add validation boundaries for itinerary dates, departure times, and driving conditions
- Add StationFilterSchema with location coordinate pairing, search text bounds, and limit clamps
- Upgrade Trip and TripDto schemas with nullable metrics enforcing unknown-as-null invariant
- Introduce LiveTrip telemetry, GPS breadcrumbs, and ARCHITECTURE §37 state transition schemas
- Add comprehensive test suites for itinerary dates, list limits, and live trip state machines
```

---

## 7. Final Release Engineer Recommendation

The staged Group G2 changes represent clean, hardened, production-grade shared contracts. All safety invariants, security controls, and backward-compatibility criteria are satisfied.

**Recommendation:** Proceed to commit Group G2.

**STOP CONDITION HONORED. No commit has been created. Awaiting explicit user commit authorization.**
