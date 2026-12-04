# Testing strategy and evidence

This document preserves earlier test evidence. See the [final offline test results](../../AUDIT/FINAL-TEST-EVIDENCE.md) and [other-device runbook](../../AUDIT/OTHER-DEVICE-INFRASTRUCTURE-VALIDATION.md).

Passing unit tests do not mean a feature works. Each feature needs automated regression tests and an end-to-end
check at the highest level its dependencies allow.

## Results, 2026-11-07 (Stabilized)

| Command | Baseline | Takeover Audit | Stabilization Phase |
|---|---|---|---|
| `pnpm --filter @safarai/types test` | 422 passed | 434 passed | **434 passed** |
| `pnpm --filter @safarai/backend test` | 1279 passed, 13 skipped | 1328 passed, 13 skipped | **1352 passed, 13 skipped** (+24 tests) |
| `pnpm --filter @safarai/frontend test` | 805 passed | 820 passed | **820 passed** |
| `pnpm typecheck` | - | 5 of 5 tasks pass | **5 of 5 tasks pass** |
| `pnpm lint` | - | 0 errors, 1 warning | **0 errors, 1 warning** (`CorridorPlacesCard` `<img>`) |
| `pnpm build` | - | Production build passes | **Production builds pass** (`types`, `backend`, `frontend`) |

Production builds of `@safarai/types`, `@safarai/backend` and `@safarai/frontend` (`next build`) all succeed with 0 errors. The 13 skipped tests need `SAFARAI_INTEGRATION_DB=1` with live PostGIS and were deliberately kept hermetic without starting containers.

## Regression tests added

| File | Covers |
|---|---|
| `backend/src/domain/routing/day-planner.test.ts` | • **Geometry validation:** Empty coordinates, single point, NaN/Infinity, geographic bounds, non-negative totals, pointAtKm safety clamping.<br>• **Day boundaries:** Monotonic boundary progression, zero-distance/duration driving day prevention, validateDaySegments.<br>• **Time calculations:** computeEventClockTime, month and year rollover, leap years, non-negative start/end, timeSlotWithDate, validateTimelineEntries non-overlapping assertion.<br>• **Rest policy:** Charging stops < 20 min not resetting continuous drive timer, stops >= 20 min resetting timer, explicit qualifiesAsRest overrides, separate metrics (drive, rest, charge, meals). |
| `backend/src/domain/routing/ai-planning.test.ts` | • **Route-aware day plan:** Stretches, day boundaries, no invented venues or costs, dates, conditions, `/routes/plan` parity, stops by day, per-day weather, AI narrative boundary.<br>• **Short routes:** Tested across 1, 2, 3, 5, 7 days. Non-driving days emit grounded REST_STOP destination flexible-day item (no blank screens or empty timelines).<br>• **Overnight location honesty:** Unconfirmed overnight points explicitly state lack of verified accommodation on record; zero fake hotels or amenities. |
| `backend/src/routes/ev-inputs.test.ts` | HTTP: hydration of date and time; conditions validated; bad dates refused |
| `backend/src/domain/routing/weather.validation.test.ts` | Out-of-window date is UNKNOWN; midday entry preferred |
| `packages/types/src/__tests__/itinerary-dates.test.ts` (new) | Date, time and conditions contract; old stored itineraries still parse |
| `frontend/src/lib/trip-results.test.ts` | Conditions sent; day facts; every notice |
| `frontend/src/lib/trip-planner-form.test.ts` | Departure time, impossible dates, draft |

## Existing tests that were changed

About 30 existing tests pinned the behaviour this work deliberately replaced, and they were rewritten to assert the
correct behaviour, not relaxed. Each one was reviewed:

- **Even split and fixed copy** (`75 km` per day, `Highway drive`, `Day 1: departure day`) now assert the route-based values.
- **Template costs** (`2 * 200` tolls) now assert known costs only.
- **Model-written items and slots surviving** now assert that deterministic items win. All rejection tests for invented stations, bad slots and charging claims still run unchanged.
- **Prompt text** moved to `itinerary-v3`.
- **The `modeHeadline` assertion** pinned marketing copy. It now also forbids "guarantee".
- Two seed-place tests use a longer route, since a stay only appears when a night on the road is needed.

## What has not been verified

| Check | Status | Reason |
|---|---|---|
| Corrected planner in a browser, all viewports | **BLOCKED / NOT VERIFIED** | Playwright MCP failed to connect; needs a running stack |
| `POST /itinerary/plan` against a real backend, DB and Redis | **BLOCKED / NOT VERIFIED** | Docker daemon stopped; 0.7 to 1.4 GB free |
| Charging stops on the itinerary with real station rows | **BLOCKED / NOT VERIFIED** | Same; and no real station source |
| Populated weather | **BLOCKED / NOT VERIFIED** | No OpenWeather key |
| OSRM fallback against a live server | NOT VERIFIED | Mocked only |
| DB integration suites (13 tests) | **BLOCKED / NOT VERIFIED** | Same |
| Migration 0003, Live Trip, sockets | **BLOCKED / NOT VERIFIED** | `DOCS/PHASE-8-VERIFICATION-HANDOFF.md` |

## Procedure to finish verification

Needs Docker and about 4 GB free. Use disposable containers only, never the Neon development database, and set URLs
in the shell, not in `.env`.

```sh
docker run --rm -d --name safarai-it -e POSTGRES_PASSWORD=<local-only> -p 5433:5432 postgis/postgis:16-3.4
docker run --rm -d --name safarai-it-redis -p 56379:6379 redis:7
# In backend/, with DATABASE_URL, DIRECT_URL and REDIS_URL set in the shell to these containers:
pnpm exec prisma migrate deploy
SAFARAI_INTEGRATION_DB=1 pnpm exec vitest run src/repositories/station.repository.integration.test.ts src/api-integration.test.ts
pnpm dev
```

Applying migrations, even to a disposable database, follows the Phase 8 handoff's target-safety rules.

In a browser at 375, 768, 1024 and 1440 px:

1. EV plan, Kolkata to Siliguri, 2 days, with conditions and a departure time. Open the day-by-day plan.
   Expect different stretches per day, a start and end on each driving day, the entered departure time, and dates shown.
2. Same trip, 1 day. Expect a long-day warning that suggests 2 days.
3. Pune to Nashik, 3 days. Expect one driving day and two no-driving days, explained by a notice.
4. Insert a disposable fixture station on the route. Expect one charging item on the correct day, and energy that matches the battery section.
5. Open the plan with no conditions (remove the URL parameters and local storage entry). Expect the conditions form and a notice instead of stops.
6. Petrol trip. Expect no charging content.
7. Stop Redis or simulate route failure. Expect clear errors, not an empty plan.
8. Keyboard through the plan and check the console and network panels.

Record results here and in `AUDIT/FRONTEND-REBUILD-PROGRESS.md`.
