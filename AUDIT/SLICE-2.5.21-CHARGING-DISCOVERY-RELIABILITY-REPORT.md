# SafarAI — Slice 2.5.21: Charging Station Discovery Reliability & Backend Integration Report

> Historical engineering record. Findings, paths and test results reflect the snapshot below. See the [final release report](FINAL-SAFARAI-MAIN-READY-REPORT.md) for the later release candidate.

**Date:** 2026-11-26\
**Branch:** `feat/ui-foundation`\
**HEAD:** `3e4d64257a9ebe8a0d8de63fe50139888838bae8` (parent `1cd116de1625db2b61158ac99af9f833bb4a828f`)\
**Git Index:** Clean (`0` staged files)\
**Verdict:** **APPROVE WITH LIMITATIONS** (targeted backend discovery hardening and unit/mocked-HTTP regression tests pass; no real external charging provider adapter exists in the codebase and real PostGIS/PostgreSQL integration verification could not run in this environment)

---

## 1. Scope & Baseline Verification

Before inspecting or modifying any code:
- Verified branch `feat/ui-foundation`, HEAD `3e4d64257a9ebe8a0d8de63fe50139888838bae8`, parent `1cd116de1625db2b61158ac99af9f833bb4a828f`, and empty staged index (`git diff --cached --name-status`).
- Preserved all unrelated dirty modifications and untracked files across `DOCS/`, `AUDIT/`, `frontend/`, `pnpm-lock.yaml`, `.npmrc`, `.firecrawl/`, and non-station backend files (`route.service.ts`, `ev-inputs.test.ts`).
- Confirmed zero commits, zero staging operations, zero database/Docker startups, and zero `.env` modifications were performed.

---

## 2. Existing Architecture & Inventory Inspected

### Backend Discovery, Mapping, Persistence, & Routing Consumers
- [station.routes.ts](<../backend/src/routes/station.routes.ts>) — Exposes public discovery (`GET /`, `GET /:id`, `GET /:id/slots`), authenticated local slot holds (`GET /bookings/my`, `POST /:id/book`, `DELETE /bookings/:id`), and `STATION_ADMIN` management routes.
- [station.controller.ts](<../backend/src/controllers/station.controller.ts>) — Validates queries using `@safarai/types` `stationFilterQuerySchema`, rejects malformed `routeId` UUIDs with `NotFoundError` (`404`), and validates slot query dates with `slotDateSchema`.
- [station.service.ts](<../backend/src/services/station.service.ts>) — Implements `listStations` (PostGIS radius lookup capped at `SPATIAL_CANDIDATE_CAP = 2000`, name/attribute search, fresh-availability filtering), `getStationById`, `getStationSlotAvailability`, local-hold booking (`holdKind: 'LOCAL_HOLD'`, `operatorConfirmed: false`), and admin CRUD.
- [station.repository.ts](<../backend/src/repositories/station.repository.ts>) — Executes parameterized `Prisma.sql` PostGIS `ST_DWithin` / `ST_Distance` queries (`findWithinRadius`, `findIdsAlongCorridor`) over active stations (`status = 'ACTIVE'`).
- [station.mapper.ts](<../backend/src/repositories/station.mapper.ts>) — Implements `isReportedAvailable`, `toAvailabilityDto` (degrading `EXPIRED` observations to `UNKNOWN`), `toCorridorStation`, and `toStationDto` (`lastVerifiedAt` sourced strictly from `row.lastVerifiedAt`, never derived from `createdAt`, `updatedAt`, or `fetchedAt`).
- [corridor-finder.ts](<../backend/src/domain/routing/corridor-finder.ts>) — Consumes corridor station IDs (`fetchCorridorStations` with 1,500 ms PostGIS timeout failing closed with `CHARGER_DATA_UNAVAILABLE`), applies `UNVERIFIED_ACCESS` (`'UNVERIFIED'`) and `PRODUCTION_CONNECTOR_TRUST` (`trustedSources: []`), and outputs `COMPATIBILITY_UNKNOWN` candidate lists rather than false-positive confirmed stops.
- [connector-compatibility.ts](<../backend/src/domain/routing/connector-compatibility.ts>) — Enforces DEC-052 trust policy (`PRODUCTION_CONNECTOR_TRUST` has `trustedSources: []` and is frozen).
- [charging-section.ts](<../backend/src/domain/routing/charging-section.ts>) — Preserves only `FRESH` or `STALE` availability states and degrades everything else to `UNKNOWN`.

### Shared Contracts & Frontend Consumers (Read-Only)
- [packages/types/src/station/index.ts](<../packages/types/src/station/index.ts>) — Enforces coordinate bounds (`-90..90`, `-180..180`), `DEFAULT_STATION_SEARCH_RADIUS_KM = 25`, `DEFAULT_STATION_SEARCH_LIMIT = 50`, `MAX_STATION_SEARCH_LIMIT = 100`, paired latitude/longitude, rejection of `radiusKm` without location, and rejection of queries with neither location nor search (`MIN_STATION_SEARCH_LENGTH = 2`, `MAX_STATION_SEARCH_LENGTH = 100`). No contract changes were needed.
- [frontend/src/lib/station-availability.ts](<../frontend/src/lib/station-availability.ts>) & [frontend/src/lib/station-display.ts](<../frontend/src/lib/station-display.ts>) — Verified parity with backend availability truth rules (`state === 'AVAILABLE' && freshness === 'FRESH' && (availableCount === null || availableCount > 0)`), distinct listing vs verification vs live-availability semantics, and coordinate/search query construction.

---

## 3. Defects Found & Hardening Implemented

All edits were strictly confined to backend station discovery and its test suites:

1. **Sub-meter distance inversion, duplicate hit handling, & deterministic tie-breaking ([station.service.ts](<../backend/src/services/station.service.ts>))**
   - **Defect:** `listStations` previously populated a `distance` Map using `Math.round(Number(h.distanceMeters))` before sorting and overwrote any duplicate hit IDs unconditionally. Two stations at `1200.4 m` and `1200.1 m` both rounded to `1200`, losing nearest-first ordering and tie determinism.
   - **Fix:** Retained exact finite non-negative float distances in `rawDistance` (keeping the closest finite distance on duplicate IDs and ignoring non-finite/negative hits), sorted by exact float difference with deterministic `a.localeCompare(b)` ID tie-breaking, and rounded `dto.distanceMeters` only at DTO projection.

2. **Unbounded `findMany` on name-only `availableOnly` search ([station.service.ts](<../backend/src/services/station.service.ts>))**
   - **Defect:** Non-`availableOnly` name searches applied `{ take: limit }`, whereas `availableOnly` name searches called `stationRepository.findMany(...)` without a row cap, risking unbounded memory reads as station rows scale.
   - **Fix:** Bounded the candidate query with `{ take: SPATIAL_CANDIDATE_CAP }` and logged a structured warning when the cap is reached.

3. **Unchecked `Invalid Date` propagation in slot availability and booking ([station.service.ts](<../backend/src/services/station.service.ts>))**
   - **Defect:** Calling `getStationSlotAvailability` with an invalid `dateString` threw `RangeError` during formatting or invalid Prisma dates; calling `bookSlot` with an invalid `slotStartTime` bypassed `startDateTime < pastThreshold` (`NaN < number` evaluates `false`).
   - **Fix:** Added explicit `Number.isNaN(targetDate.getTime())` and `Number.isNaN(startDateTime.getTime())` guards throwing `BadRequestError` (`400`).

---

## 4. Regression Tests Added

- **[station.search.test.ts](<../backend/src/routes/station.search.test.ts>)** — Added 13 new test cases (31 total):
  - Rejects out-of-range latitude/longitude (`90.1`, `-90.1`, `180.1`, `-180.1`, `NaN`) with `400` before querying.
  - Accepts `-90, -180` and `90, 180` boundary coordinates.
  - Verifies sub-meter float sorting (`1200.1` before `1200.4`, rounded output `1200`), deterministic lexicographical ID tie-breaking, deduplication of duplicate IDs by closest distance, and filtering out `NaN` distance entries.
  - Verifies combined `latitude + longitude + search + connectorTypes + minPowerKw` attribute filtering.
  - Verifies `availableOnly` name search bounds `findMany` with `{ take: SPATIAL_CANDIDATE_CAP }`.
  - Verifies `availableOnly` location search excludes zero-slot and expired `AVAILABLE` observations.
  - Verifies PostGIS radius query failure fails closed (`500`) without falling back to `findMany` or `findManyByIds`.
  - Verifies `stationService.getStationSlotAvailability` and `stationService.bookSlot` reject invalid date strings with `BadRequestError`.
- **[station.mapper.test.ts](<../backend/src/repositories/station.mapper.test.ts>)** — Added 2 new test cases (6 total):
  - Verifies `toStationDto` keeps `lastVerifiedAt: null`, `maxPowerKw: null`, `totalSlots: null`, and `availableSlots: null` instead of guessing from `updatedAt` or connector rows.
  - Verifies `toCorridorStation` preserves per-connector `sourceType` provenance and degrades expired availability observations to `UNKNOWN` / `EXPIRED`.

---

## 5. Verification Ledger (Post-Final-Edit)

All checks below ran **after** the final edit:

| Check / Suite | Command | Evidence Tier | Result |
|---|---|---|---|
| Backend TypeScript | `pnpm --filter @safarai/backend exec tsc --noEmit` | Static typecheck | Passed (exit 0) |
| Backend ESLint | `pnpm --filter @safarai/backend run lint` | Static lint | Passed (exit 0) |
| Targeted Station & Routing Tests | `pnpm --filter @safarai/backend test src/routes/station.search.test.ts src/routes/station.available-filter.test.ts src/repositories/station.mapper.test.ts src/repositories/station.repository.test.ts src/routes/station.slot-hold.test.ts src/domain/routing/corridor-finder.test.ts src/domain/routing/connector-compatibility.test.ts src/domain/routing/charging-section.test.ts` | Pure unit + mocked HTTP + mocked Prisma | **8 files passed, 152 tests passed** (`31 + 4 + 6 + 3 + 7 + 70 + 7 + 24`) |
| Full Backend Suite | `pnpm --filter @safarai/backend test` | Unit + mocked HTTP + mocked DB (+ gated integration skips) | **62 passed \| 1 skipped (63 files); 1492 passed \| 13 skipped (1505 tests)** |
| DB-Gated Integration Tests | Included in full backend run (`station.repository.integration.test.ts`, `api-integration.test.ts`) | Real PostgreSQL + PostGIS (gated by `SAFARAI_INTEGRATION_DB=1`) | **13 skipped (`9` in `station.repository.integration.test.ts`, `4` in `api-integration.test.ts`; `22` mocked/validation cases in `api-integration.test.ts` passed)** |
| External Provider Calls | N/A | Real external APIs | **None run / none implemented** (`OPEN_CHARGE_MAP_API_KEY` in `backend/src/config/index.ts` is config-only; zero OCPI/OCM HTTP clients exist) |
| Frontend Station Parity (read-only) | `pnpm --filter @safarai/frontend test src/lib/station-availability.test.ts src/lib/station-display.test.ts` | Pure unit | **2 files passed, 22 tests passed** (`4 + 18`) |
| Diff Integrity | `git diff --check HEAD -- ...` & `git diff --cached --name-status` | Git hygiene | Clean index (`0` staged); exit `0` |

---

## 6. Release Readiness & Operational Truth Statement

1. **No External Charging Provider Connected:** `OPEN_CHARGE_MAP_API_KEY` exists in config only; SafarAI has no live OCPI, OCM, or operator feed client in `backend/src`. Discovery queries SafarAI's PostgreSQL/PostGIS `charging_stations` table only.
2. **Conservative Availability & Compatibility Semantics Intact:** Unreported or expired `StationAvailability` rows degrade to `UNKNOWN`; `PRODUCTION_CONNECTOR_TRUST` (`trustedSources: []`) and `UNVERIFIED_ACCESS` prevent `CorridorFinder` from claiming verified compatibility until trusted operator feeds exist.
3. **Physical PostGIS Verification Pending:** SQL parameterization is unit-tested, and `station.repository.integration.test.ts` defines GiST/trigger/check-constraint verification, but those 9 PostGIS tests and 4 DB-backed `api-integration.test.ts` cases remain **SKIPPED** until run against a disposable PostGIS instance with `SAFARAI_INTEGRATION_DB=1`.
4. **Public Discovery Endpoint Rate Limiting (Non-blocking Note):** `GET /api/v1/stations` currently has no dedicated route-level rate limiter (`station.routes.ts`), relying on DB candidate caps (`SPATIAL_CANDIDATE_CAP = 2000`) and query limits (`MAX_STATION_SEARCH_LIMIT = 100`). Adding a read rate limiter can be considered alongside API hardening without altering search semantics.

---

## 7. Files Touched in Slice 2.5.21 (Unstaged Working Tree)

- [backend/src/services/station.service.ts](<../backend/src/services/station.service.ts>)
- [backend/src/routes/station.search.test.ts](<../backend/src/routes/station.search.test.ts>)
- [backend/src/repositories/station.mapper.test.ts](<../backend/src/repositories/station.mapper.test.ts>)
- [AUDIT/SLICE-2.5.21-CHARGING-DISCOVERY-RELIABILITY-REPORT.md](<SLICE-2.5.21-CHARGING-DISCOVERY-RELIABILITY-REPORT.md>) (this report)
