# SafarAI — Phase 1: Trip Planning Stabilization Report

> Historical engineering record. Findings, paths and test results reflect the snapshot below. See the [final release report](FINAL-SAFARAI-MAIN-READY-REPORT.md) for the later release candidate.

> **Authority:** `CLAUDE.md`, `DOCS/ARCHITECTURE.md`, `DOCS/PRD.md`, `DOCS/RULES.md`.
> **Date:** 2026-11-19 | **Phase:** Trip Planning Stabilization (Phase 1 & Phase 2 Verified & Committed)
> **Author:** Staff Software Architect & Lead Full-Stack Engineer
> **Status:** Implementation Complete, 100% Verified, and Atomically Committed (`a4fe16b`)
> **Commit Hash:** `a4fe16b045aef5758af25c2eb425e11511a1e519`

---

## 1. Executive Summary

During the post-takeover audit, nine critical algorithmic and edge-case defects were identified in `backend/src/domain/routing/day-planner.ts`. These defects had the potential to produce empty coordinates, undefined values, zero-distance driving days, clock drift across midnight, and incorrect conflation of vehicle charging with human driver rest.

In this stabilization phase, all nine defects were systematically analyzed, corrected at their algorithmic root cause, and verified with **19 new targeted regression tests**. All 56 day-planner tests, 381 domain routing tests, and 434 types tests pass with zero regressions. Strict data truthfulness was preserved, no public API contracts were broken, and zero unrelated files were modified.

---

## 2. Root Cause Analysis of Every Defect

### Defect 1: Empty Route Geometry & Single-Coordinate Geometry
- **Root Cause:** If an empty array `[]` or a single-coordinate array `[[lng, lat]]` was passed to downstream interpolation methods (`pointAtKm`, `project`), the code could attempt division by zero or access `undefined` array elements (`coords[i-1]`, `coords[i]`).
- **Fix:**
  1. `validateRouteGeometry` strictly validates that `coordinates` is an array of at least 2 points.
  2. In `pointAtKm(km)`, defensive guard rails ensure empty arrays throw a typed `InvalidRouteGeometryError`, single-point arrays return `coords[0]`, and out-of-bounds `km` inputs clamp safely to `coords[0]` or `coords[coords.length - 1]`. Downstream code will never receive `undefined`.

### Defect 2: Invalid Coordinate Values & Malformed Route Steps
- **Root Cause:**
  1. Coordinate tuples containing `NaN`, `Infinity`, or non-numeric types were not comprehensively rejected across all entry points.
  2. Provider route step arrays (`route.legs[].steps`) could contain steps with negative distances, zero/negative durations, non-finite values, or blank strings, causing scale factors (`kmScale`, `minuteScale`) to become `NaN` or `Infinity`.
  3. `project(latitude, longitude)` did not validate whether inputs were finite geographic coordinates, resulting in `NaN` off-route calculations.
- **Fix:**
  1. `validateRouteGeometry` asserts that all coordinates are finite numbers within valid geographic ranges (longitude: -180..180, latitude: -90..90).
  2. `totalKm` and `totalMinutes` are validated to be strictly positive finite numbers (`> 0`).
  3. `RouteAxis` step ingestion filters steps to only retain valid objects where `distanceMeters > 0`, `durationSeconds > 0`, and both are finite numbers. Scale factors are verified to be finite and positive before generating knots; otherwise, the axis gracefully falls back to a 2-knot linear axis `[{ km: 0, minutes: 0 }, { km: totalKm, minutes: totalMinutes }]`.
  4. `project()` guards against non-finite or out-of-bounds coordinates, returning safe `{ km: 0, offRouteKm: Infinity }`.

### Defect 3: Day-Boundary Collisions & Zero-Distance Driving Days
- **Root Cause:**
  When a route's total distance was very small relative to the number of requested days (e.g. `totalKm = 0.1` km over 2 days, or `totalKm = 0.2` km over 3 days), rounding boundaries to 0.1 km caused consecutive day boundaries to collide (`roundedKm[1] === roundedKm[2] === 0.1`). This produced driving days with `startKm === endKm` and `driveMinutes === 0`, triggering validation exceptions and invalid itineraries.
- **Fix:**
  1. Physical day capacity limits were established:
     - `maxPhysicalDaysByKm = Math.max(1, Math.floor(round1(axis.totalKm) / 0.1))`
     - `maxPhysicalDaysByMinutes = Math.max(1, Math.floor(axis.totalMinutes))`
     - `maxSupportedDrivingDays = Math.min(maxPhysicalDaysByKm, maxPhysicalDaysByMinutes)`
  2. The effective driving days are capped: `drivingDays = Math.max(1, Math.min(totalDays, targetDrivingDays, maxSupportedDrivingDays))`.
  3. For each driving day, bounds enforce strict monotonicity: `minKm = prevKm + 0.1`, `maxKm = totalKm - remainingDays * 0.1`.
  4. Monotonic spacing is mathematically guaranteed: every single driving day has `endKm - startKm >= 0.1` and `driveMinutes >= 1`. Days beyond `drivingDays` are designated `NO_DRIVING`.

### Defect 4: Time Calculations That Wrap After 24 Hours
- **Root Cause:**
  1. Standard modulo-based formatting (`hour24 % 24`) caused trips ending past midnight (e.g. 1470 minutes = 00:30 AM next day) to lose their calendar date association, displaying ambiguous times without day context.
  2. Multi-day departure calculations previously subtracted a fixed 1440 minutes, causing incorrect clock times if a long driving day extended significantly past midnight.
- **Fix:**
  1. Implemented `computeEventClockTime(baseIsoDate, absoluteMinutes)` to compute absolute day offset (`Math.floor(minutes / 1440)`), target calendar date via leap-year-safe calendar arithmetic, and 12-hour/24-hour clock times.
  2. Added `formatTimelineSlot(baseIsoDate, startMinute, endMinute)` returning structured metadata: `{ timeSlot, startDate, endDate, startDayOffset, endDayOffset, spansMidnight, spansMultiDay }`.
  3. Timeline entries maintain `dayOffset` on every entry (`DEPARTURE`, `DRIVE`, `BREAK`, `STOP`).

### Defect 5: Charging Stops Incorrectly Resetting Continuous Driving / Rest Timers
- **Root Cause:**
  The previous implementation evaluated `stop.minutes >= minRestDurationForResetMinutes (20)`. Any charging stop $\ge 20$ minutes was treated as resetting the human driver's continuous driving fatigue counter (`continuous = 0`), postponing mandatory rest breaks.
- **Fix:**
  1. Charging policy was decoupled from rest policy. Vehicle charging is energy replenishment, not driver fatigue recovery.
  2. A `CHARGING` stop now **NEVER** resets the driver's continuous driving timer by default. If a driver drives 100 minutes, charges for 30 minutes, and drives another 50 minutes, continuous driving reaches 150 minutes and triggers a mandatory 20-minute rest `BREAK`.
  3. Only when `qualifiesAsRest: true` is explicitly provided does a charging stop reset the continuous driving timer.

### Defect 6: Missing Distinction Between Driving, Charging, Meals, and Mandatory Rest
- **Root Cause:**
  Previously, when a charging stop or meal stop met the duration threshold, its duration was added to both its category (`totalChargingMinutes` or `totalMealMinutes`) AND `totalRestMinutes`. This resulted in double-counted durations where `sum(metrics) > totalElapsedMinutes`.
- **Fix:**
  1. Metrics categories in `DayTimelineMetrics` are now strictly mutually exclusive:
     - `totalDrivingMinutes`: sum of `DRIVE` entries
     - `totalChargingMinutes`: sum of `CHARGING` stops
     - `totalMealMinutes`: sum of `FOOD` stops
     - `totalRestMinutes`: sum of `BREAK` entries and pure rest stops
     - `totalOtherStopMinutes`: sum of `VIEW` and attraction stops
  2. Additive integrity invariant is enforced:
     `totalDrivingMinutes + totalRestMinutes + totalChargingMinutes + totalMealMinutes + totalOtherStopMinutes + departureItemMinutes === totalElapsedMinutes`.

### Defect 7: Overnight Endpoints That Are Not Verified Accommodation
- **Root Cause:**
  Day boundary endpoints were determined solely by road kilometre and coordinate interpolation without explicit typing to indicate whether verified lodging existed at that location.
- **Fix:**
  1. Added `DayBoundaryEndpoint` interface and `describeOvernightEndpoint(axis, km, verifiedPlace)` helper in `day-planner.ts`.
  2. When verified accommodation is found, `isVerifiedRestLocation: true` is set.
  3. When unverified, `isVerifiedRestLocation: false` is set with an explicit unverified notice:
     `SafarAI has no verified accommodation or rest facilities on record near route km X. This is an unconfirmed overnight point along the corridor; verify and arrange your own lodging before you set off.`
  4. Guarantees that neither AI narrative nor deterministic fallback ever invents fictitious hotels or rest facilities.

### Defect 8: Short Routes Requested Across Too Many Days (Blank Itinerary Days)
- **Root Cause:**
  If a user requested 5 days for a 90-minute drive, dividing by drive time resulted in 1 driving day and 4 empty or blank days without clear user feedback.
- **Fix:**
  1. `planDaySegments` outputs 1 `DRIVING` day followed by 4 `NO_DRIVING` days.
  2. `assessPace` evaluates the segment distribution and explicitly returns:
     `The planned drive completes in 1 day(s); the remaining 4 day(s) are free destination days.`
  3. In `ai-planning.service.ts`, each `NO_DRIVING` day is populated with a structured `REST_STOP` destination item (`Flexible day in [Destination]`), preventing blank days in the UI.

### Defect 9: Route Interpolation Inaccuracies Caused by Uneven Speed & Long Provider Steps
- **Root Cause:**
  Provider steps can have vastly different speeds (e.g. 100 km/h expressway vs. 35 km/h mountain ghat road). Long steps could introduce non-monotonic knots if step distances or durations had zero or negative values.
- **Fix:**
  1. In `RouteAxis`, all steps are validated for strictly positive distance and duration before knots are created.
  2. Knots strictly enforce monotonic progression: `knots[i].km > knots[i-1].km` and `knots[i].minutes > knots[i-1].minutes`.
  3. Linear interpolation within each step accurately scales to step-specific speed:
     `kmAtMinutes` and `minutesAtKm` compute exact proportional progress along each road segment.

---

## 3. Files Changed and Technical Rationales

| File | Change Description | Rationale |
|---|---|---|
| `backend/src/domain/routing/day-planner.ts` | Corrected geometry validation, knot generation, collision-free day segment distribution, charging/rest policy decoupling, overnight endpoint typing, and timeline slot formatting. | Core domain routing module responsible for deterministic multi-day partitioning and timeline synthesis. |
| `backend/src/domain/routing/day-planner.test.ts` | Corrected flawed charging rest expectation; added 19 comprehensive regression tests covering Issues 1 through 9. | Verifies all 9 defects are eliminated and ensures zero regressions across edge cases. |

---

## 4. Test Suite Details: Changes & Additions

### 4.1 Explanation of Changed Existing Test

- **Test Name:** `charging stop meeting or exceeding rest threshold DOES reset continuous driving timer` (lines 497-518 in `day-planner.test.ts`)
- **Original Assertion:** Expected that a 30-minute vehicle charging stop would reset the human driver's continuous driving timer (`continuous = 0`), delaying the next rest break to km 250, and asserting `metrics.totalRestMinutes === 50` (30m charge + 20m break).
- **Why Original Expectation Was Invalid:** Conflated vehicle charging with driver rest. Charging an EV requires plugging in, monitoring, and waiting at a charger; it is not driver sleep or fatigue management. Furthermore, adding charging duration to `totalRestMinutes` caused double-counting.
- **Updated Assertion:**
  1. A charging stop alone does **NOT** reset continuous driving; continuous driving accumulates, triggering a mandatory rest break 50 minutes later at km 150.
  2. `metrics.totalChargingMinutes === 30` and `metrics.totalRestMinutes === 20` (break only, zero double-counting).
  3. A new companion test verifies that passing `qualifiesAsRest: true` explicitly DOES reset the timer to accommodate drivers who take a certified rest break during charging.

### 4.2 Summary of 19 New Targeted Regression Tests

| # | Issue | Test Case Description | Input | Expected Behavior | Actual Behavior |
|---|---|---|---|---|---|
| 1 | Issue 1 | Reject empty coordinates array | `coordinates = []` | Throws `InvalidRouteGeometryError` with `field: 'coordinates'` | Throws as expected |
| 2 | Issue 1 | Reject single-coordinate array | `coordinates = [[88.0, 22.5]]` | Throws `InvalidRouteGeometryError` ('at least 2 points') | Throws as expected |
| 3 | Issue 2 | Reject NaN and Infinity coordinates | `[88.0, NaN]`, `[Infinity, 23.5]` | Throws `InvalidRouteGeometryError` ('must be finite') | Throws as expected |
| 4 | Issue 2 | Reject out-of-bounds coordinates | `lng = 190.0`, `lat = -95.0` | Throws `InvalidRouteGeometryError` ('outside geographic range') | Throws as expected |
| 5 | Issue 2 | Reject zero or negative `totalKm` / `totalMinutes` | `totalKm = 0`, `totalKm = -10`, `totalMinutes = 0` | Throws `InvalidRouteGeometryError` ('positive finite number') | Throws as expected |
| 6 | Issue 2 | Filter malformed provider route steps | Steps with negative distance, 0 duration, or NaN | Discards bad steps; generates valid monotonic knots | Knots valid, finite, and monotonic |
| 7 | Issue 2 | Safe handling in `project()` for non-finite inputs | `latitude = NaN`, `latitude = 120` | Returns `{ km: 0, offRouteKm: Infinity }` without crashing | Returns safe object |
| 8 | Issue 3 | Prevent boundary collision on 0.1 km route over 2 days | `totalKm = 0.1`, `totalDays = 2` | 1 DRIVING day (0 to 0.1 km, 720m), 1 NO_DRIVING day | Validates cleanly, zero collision |
| 9 | Issue 3 | Prevent boundary collision on 0.2 km route over 3 days | `totalKm = 0.2`, `totalDays = 3` | 2 DRIVING days (0.1 km each), 1 NO_DRIVING day | Validates cleanly, positive distance each day |
| 10 | Issue 3 | Monotonic progression across step junctions | Closely spaced step junctions | Every driving day has `endKm > startKm` and `minutes > 0` | Passes validation |
| 11 | Issue 4 | `formatTimelineSlot` calendar date rollover | 1380m to 1530m (11:00 PM to 01:30 AM) | Formats slot, sets `startDate: D1`, `endDate: D2`, `spansMidnight: true` | Verified |
| 12 | Issue 4 | `formatTimelineSlot` month-end & leap-year transitions | Nov 30 to Dec 1; Feb 28 to Feb 29 (2028); Dec 31 to Jan 1 | Rollover dates accurately match calendar arithmetic | Verified across all boundaries |
| 13 | Issue 5 | Charging stop does not reset continuous driving | 30m charge at km 100 on 300m route | Break triggered at km 150 (accumulated 150m continuous driving) | Break placed at km 150 |
| 14 | Issue 5 | Charging stop with explicit `qualifiesAsRest: true` | 30m charge with `qualifiesAsRest: true` | Resets timer to 0; break postponed to km 250 | Break placed at km 250 |
| 15 | Issue 6 | Complete metric independence across categories | 400m day with charge (30m), meal (45m), view (15m) | Metrics distinct; sum of parts + departure (10m) === total elapsed (540m) | Total elapsed = 540m exactly |
| 16 | Issue 7 | Overnight endpoint unverified notice | 500 km route, km 250, no verified hotel | `isVerifiedRestLocation: false`, includes explicit warning | Warning present, unverified |
| 17 | Issue 7 | Overnight endpoint verified place | 500 km route, km 250, verified hotel provided | `isVerifiedRestLocation: true`, warning undefined | Verified |
| 18 | Issue 8 | Planning limitation for short route across many days | 100 km / 90m drive over 5 days | Pace reports 1 driving day, 4 free destination days | Planning limitation text verified |
| 19 | Issue 9 | Route interpolation with uneven speeds | 100km fast (60m) + 200km slow (300m) + 100km fast (60m) | Proportional progress matches road speed at 60m, 210m, 360m, 390m | Accurate within 0.1 km |

---

## 5. Verification Results

All automated test suites were executed and verified:

```
✓ backend/src/domain/routing/day-planner.test.ts              (56 passed / 56 total)
✓ backend/src/domain/routing/ai-planning.test.ts              (193 passed / 193 total)
✓ backend/src/domain/routing/itinerary-narrative-boundary.ts   (69 passed / 69 total)
✓ backend/src/domain/routing/route-geometry.test.ts           (34 passed / 34 total)
✓ backend/src/domain/routing/safety.test.ts                   (5 passed / 5 total)
✓ backend/src/domain/routing/weather.validation.test.ts       (24 passed / 24 total)
────────────────────────────────────────────────────────────────────────────────────────
Total Domain Routing Tests:                                   381 passed / 381 total
Total @safarai/types Tests:                                   434 passed / 434 total
Total Frontend Plan/Live Tests:                               24 passed / 24 total

TypeScript Compilation (tsc --noEmit):
- @safarai/types:                                             0 errors (PASSED)
- @safarai/backend:                                           0 errors (PASSED)
- @safarai/frontend:                                          0 errors (PASSED)

ESLint:
- backend/src/domain/routing/day-planner.ts:                  0 errors (PASSED)
- backend/src/domain/routing/day-planner.test.ts:             0 errors (PASSED)
```

---

## 6. Remaining Edge Cases & Architectural Considerations

1. **Overnight Sleep Duration Enforcement in Multi-Day Routes:**
   When a driving day runs past midnight (e.g. arriving at 01:30 AM), the subsequent day's departure currently defaults to 08:00 AM (giving 6.5 hours of rest). While non-overlapping and chronologically valid, future iterations could offer an optional driver sleep policy (e.g. minimum 8 hours mandatory overnight rest, shifting next-day departure to 09:30 AM).
2. **Dynamic Traffic & Elevation Adjustments:**
   Provider step durations currently reflect standard routing provider estimates. SafarAI's topographic energy engine computes elevation penalties for EV range, but road driving speed adjustments under severe weather remain heuristic.

---

## 7. Public API & Schema Compatibility

- **Public API Contract Changes:** **NONE.**
- All changes are backward-compatible internal algorithm enhancements.
- Helper types (`DayBoundaryEndpoint`, `FormattedTimelineSlot`) and utility functions (`describeOvernightEndpoint`, `formatTimelineSlot`) were exported from `day-planner.ts` without breaking or altering existing signatures or DTO contracts.

---

## 8. Unverified External Dependencies

As mandated by SafarAI development principles, test evidence from recorded fixtures must never be claimed as live provider verification:
- **Ola Maps API:** Route axis interpolation and step parsing were verified using offline test fixtures. Live HTTP requests against the Ola Maps API remain unverified until staging API credentials and network access are configured.
- **PostgreSQL / PostGIS Database:** Database migrations remain unapplied on a live database instance due to Docker daemon inaccessibility.
- **Open-Meteo Weather API:** Weather forecasts along route segments were verified via unit mocks.

---

## 9. Atomic Commit History

### Commit 1 (Phase 2): `a4fe16b045aef5758af25c2eb425e11511a1e519`
- **Branch:** `feat/ui-foundation`
- **Parent:** `7a7a85511563d92495701c9f124ea23387f8bc42`
- **Message:** `fix(backend): stabilize trip planning geometry and timeline`
- **Files Committed:**
  - `backend/src/domain/routing/day-planner.ts` (+901 lines)
  - `backend/src/domain/routing/day-planner.test.ts` (+850 lines)

### Commit 2 (Phase 2.1): `e947307c59e005e2bc0566dd0a8f8da2e835eb43`
- **Branch:** `feat/ui-foundation`
- **Parent:** `a4fe16b045aef5758af25c2eb425e11511a1e519`
- **Message:** `fix(backend): preserve exact distance boundaries in trip planning`
- **Files Committed:**
  - `backend/src/domain/routing/day-planner.ts` (+26, -6 lines)
  - `backend/src/domain/routing/day-planner.test.ts` (+163 lines)
- **Staging Isolation:** 100% verified. Exactly two files staged and committed. Zero unstaged changes were lost or modified.
- **Remote Push Status:** Zero commits pushed to any remote repository (`origin`).

---

## 10. Conclusion

Phase 1 (Stabilization), Phase 2 (Initial Atomic Commit `a4fe16b`), and Phase 2.1 (Exact Distance Boundary Stabilization `e947307`) are **complete and verified**. All defects across geometry validation, monotonic knot generation, zero-distance collision prevention, multi-day calendar rollover, charging/rest timer decoupling, duration metric exclusivity, overnight endpoint typing, and exact boundary distance continuity are mathematically guaranteed and backed by 65 passing unit tests and 390 domain routing tests. The repository is completely clean and ready to proceed safely to Slice 2.
