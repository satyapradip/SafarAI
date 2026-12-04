# Phase A — Slice 1: Post-Fix Authorization Review

> Historical engineering record. Findings, paths and test results reflect the snapshot below. See the [final release report](FINAL-SAFARAI-MAIN-READY-REPORT.md) for the later release candidate.

**Date:** 2026-11-28\
**Branch:** `feat/ui-foundation`\
**HEAD:** `d041d1251297187616aca1a5b07af46513eab0b1`\
**Review Type:** Strictly read-only post-fix security & test-quality review\

---

## 1. Git Baseline & Safety Verification

| Metric | Value |
|--------|-------|
| Branch | `feat/ui-foundation` |
| HEAD | `d041d1251297187616aca1a5b07af46513eab0b1` |
| Staged | `0` |
| Modified | `72` |
| Deleted | `19` |
| Untracked | `166` (before creating this review report) |
| Total | `257` |

All safety constraints observed: no source-code edits, no commits, no `.env` access, no Docker/WSL/PostgreSQL/PostGIS/Redis started, no migrations or external provider calls executed.

---

## 2. Ownership Policy Findings (with File & Line References)

### Q1. What does `adminUserId === null` actually represent in the current domain model?
In [`backend/prisma/schema.prisma`](<../backend/prisma/schema.prisma>), `ChargingStation.adminUserId` is defined as:
- `adminUserId String? @map("admin_user_id") @db.Uuid`
- `adminUser User? @relation("AdminStation", fields: [adminUserId], references: [id], onDelete: SetNull)`

Therefore, `adminUserId === null` represents **any station without an assigned station-admin owner**, which covers three cases in the current schema:
1. **External provider-imported directory stations** (`OPEN_CHARGE_MAP`, `BEE`, `OCPI`, `OPERATOR_API`), which carry `(provider, providerStationId)` and `adminUserId: null`.
2. **Manual/unassigned directory stations** with `(provider: null, providerStationId: null, adminUserId: null)`.
3. **Orphaned admin-created stations** whose owning `User` was deleted (`onDelete: SetNull` at `schema.prisma:228`).

In the provider-sync reconciliation domain ([`backend/src/domain/charging/reconciliation.ts`](<../backend/src/domain/charging/reconciliation.ts>), [`backend/src/domain/charging/quarantine.ts`](<../backend/src/domain/charging/quarantine.ts>), [`backend/src/repositories/provider-sync.repository.ts`](<../backend/src/repositories/provider-sync.repository.ts>)), `adminUserId !== null` denotes an `ADMIN_OWNED` station protected from automated external feed overwrites, while `adminUserId === null` is a prerequisite for reconciliation eligibility.

### Q2. Are unclaimed stations and provider-imported stations distinguishable?
**Partially via other columns, not via `adminUserId`.** Both have `adminUserId === null`:
- **Provider-imported stations** have non-null `(provider, providerStationId)` enforced by `@@unique([provider, providerStationId])` ([`schema.prisma:229-230, 263`](<../backend/prisma/schema.prisma>)) and `normalizeProviderIdentity` ([`backend/src/domain/charging/station-identity.ts`](<../backend/src/domain/charging/station-identity.ts>)), plus `sourceType` in `['BEE', 'OPEN_CHARGE_MAP', 'OCPI', 'OPERATOR_API']`.
- **Manual/unclaimed stations** retain `(provider: null, providerStationId: null)` (`station-identity.ts:4`). Note that an orphaned admin-created station (`onDelete: SetNull`) also has `adminUserId: null, provider: null, providerStationId: null` with `sourceType: 'USER_REPORTED'`, making it structurally similar to a manually reported unclaimed station (distinguishable only if `sourceName` is `'station-admin-portal'`).

### Q3. Is there a supported station claim workflow?
**No.** A full scan of all tracked and untracked `.ts` files in `backend/src` found no `claimStation` method, no ownership-transfer endpoint, and no mutation path that sets `adminUserId` on an existing station. `adminUserId` is only assigned at creation time ([`station.service.ts:482-483`](<../backend/src/services/station.service.ts>), [`station.repository.ts:74`](<../backend/src/repositories/station.repository.ts>)) and in [`seed.demo.ts:168-249`](<../backend/src/db/seed.demo.ts>).

### Q4. Can a legitimate system-level administrator update or deactivate unowned stations?
**No, not via the HTTP API.**
- `UserRole` ([`schema.prisma:13-19`](<../backend/prisma/schema.prisma>), [`packages/types/src/enums.ts:3-9`](<../packages/types/src/enums.ts>)) only defines `TRAVELER`, `DRIVER`, `FLEET_MANAGER`, `STATION_ADMIN`, and `SUPPORT_STAFF`. There is **no `SUPER_ADMIN` or `SYSTEM_ADMIN` role**.
- All station admin endpoints in [`station.routes.ts:10, 20-22`](<../backend/src/routes/station.routes.ts>) require `STATION_ADMIN`.
- With `if (existing.adminUserId !== adminUserId)` ([`station.service.ts:514, 578`](<../backend/src/services/station.service.ts>)), no `STATION_ADMIN` (and no `SUPPORT_STAFF`) can update or deactivate `adminUserId === null` stations via the API. Unowned provider stations are managed only by the provider-sync reconciliation pipeline ([`provider-sync.repository.ts:481-498`](<../backend/src/repositories/provider-sync.repository.ts>)) or direct database operations.

### Q5. Does the corrected service logic preserve every legitimate authorization path?
**Yes.**
- `getAdminStations(adminUserId)` ([`station.service.ts:472-476`](<../backend/src/services/station.service.ts>)) queries `stationRepository.findByAdmin(adminUserId)` (`where: { adminUserId }`).
- `createStation(adminUserId, data)` ([`station.service.ts:478-501`](<../backend/src/services/station.service.ts>)) sets `adminUserId` to the creating admin (`req.user.sub`).
- `updateStation(adminUserId, stationId, data)` ([`station.service.ts:503-565`](<../backend/src/services/station.service.ts>)) permits modification iff `existing.adminUserId === adminUserId`.
- `updateStationStatus(adminUserId, stationId, status)` ([`station.service.ts:567-587`](<../backend/src/services/station.service.ts>)) permits status change iff `existing.adminUserId === adminUserId`.

### Q6. Do tests prove that unauthorized update and deactivation attempts leave persisted state unchanged?
**No — only inferred via mocked repository spies, not proven against a real database.**
- [`station.admin-authorization.test.ts:17-19`](<../backend/src/services/station.admin-authorization.test.ts>) mocks `prisma` as `{}` and spies on `stationRepository`.
- Denied tests assert `expect(updateSpy).not.toHaveBeenCalled()` (and `expect(replaceConnectorsSpy).not.toHaveBeenCalled()` in test 4), which verifies the service throws `ForbiddenError` before calling `stationRepository.update` or `replaceConnectors`.
- They do not spy on `appendAvailability` or `socketService.emitStationOccupancyChanged` (though `station.service.ts:514-516` throws before lines `520`, `535`, `548`, and `562`), and they do not verify persisted DB state after a rejected HTTP request.

### Q7. Are malicious ownership fields in request payloads ignored or rejected?
**Ignored (stripped), not rejected.**
- `updateStationSchema = createStationSchema.partial()` ([`packages/types/src/station/index.ts:158`](<../packages/types/src/station/index.ts>)) is a Zod `z.object(...).partial()` without `.strict()`, so `updateStationSchema.parse(req.body)` ([`station.controller.ts:144`](<../backend/src/controllers/station.controller.ts>)) silently strips unknown fields such as `adminUserId`.
- `stationService.updateStation` ([`station.service.ts:520-528`](<../backend/src/services/station.service.ts>)) also explicitly enumerates allowed Prisma update fields and never passes `adminUserId`.
- `updateStationStatus` parses only `req.body?.status` via `stationStatusSchema.parse` ([`station.controller.ts:159`](<../backend/src/controllers/station.controller.ts>)).
- Note: No test currently verifies that an injected `adminUserId` in the request body is stripped/ignored.

### Q8. Can an ordinary user bypass the station-admin boundary through another controller or route?
**No.**
- [`backend/src/routes/index.ts:18-30`](<../backend/src/routes/index.ts>) mounts `stationRoutes` at `/api/v1/stations`.
- All 4 station-admin routes in [`station.routes.ts:10, 20-22`](<../backend/src/routes/station.routes.ts>) apply `authenticate` followed by `requireRole(['STATION_ADMIN'])`.
- `requireRole` ([`auth.middleware.ts:129-155`](<../backend/src/middleware/auth.middleware.ts>)) validates both the JWT `role` claim and the persisted `User.role` in PostgreSQL via `prisma.user.findUnique`, returning `403` on mismatch and `503` on lookup failure.
- No other controller or route in `backend/src` calls `stationRepository.update`, `replaceConnectors`, or `prisma.chargingStation.update`.

---

## 3. Test Quality Review (`station.admin-authorization.test.ts` — All 11 Tests)

| # | Lines | Behavior Tested | Invokes Actual Service? | Repository Mocked or Real? | Checks Persisted State or Only Error? | Could Pass If Auth Check Removed? |
|---|-------|----------------|------------------------|---------------------------|---------------------------------------|-----------------------------------|
| 1 | 79–91 | `updateStation`: admin updates own station | Yes (`stationService.updateStation`) | Mocked (`vi.spyOn`) | Checks `updateSpy` called once + returned DTO `id` (no real DB) | **Yes** |
| 2 | 93–103 | `updateStation`: Admin B denied updating Admin A's station | Yes | Mocked (`vi.spyOn`) | Asserts `ForbiddenError` + `updateSpy` not called | **No** |
| 3 | 105–115 | `updateStation`: admin denied updating unowned (`null`) station | Yes | Mocked (`vi.spyOn`) | Asserts `ForbiddenError` + `updateSpy` not called | **No** |
| 4 | 117–135 | `updateStation`: admin denied updating OCM provider station (`null`) | Yes | Mocked (`vi.spyOn`) | Asserts `ForbiddenError` + `update` & `replaceConnectors` not called | **No** |
| 5 | 137–143 | `updateStation`: throws `NotFoundError` when station missing | Yes | Mocked (`vi.spyOn`) | Asserts `NotFoundError` only | **Yes** |
| 6 | 151–161 | `updateStationStatus`: admin toggles own station status | Yes (`stationService.updateStationStatus`) | Mocked (`vi.spyOn`) | Asserts `updateSpy` called with `{ status: 'MAINTENANCE' }` (no real DB) | **Yes** |
| 7 | 163–173 | `updateStationStatus`: Admin B denied toggling Admin A's station | Yes | Mocked (`vi.spyOn`) | Asserts `ForbiddenError` + `updateSpy` not called | **No** |
| 8 | 175–185 | `updateStationStatus`: admin denied toggling unowned (`null`) station | Yes | Mocked (`vi.spyOn`) | Asserts `ForbiddenError` + `updateSpy` not called | **No** |
| 9 | 187–203 | `updateStationStatus`: admin denied toggling BEE provider station (`null`) | Yes | Mocked (`vi.spyOn`) | Asserts `ForbiddenError` + `updateSpy` not called | **No** |
| 10 | 205–211 | `updateStationStatus`: throws `NotFoundError` when station missing | Yes | Mocked (`vi.spyOn`) | Asserts `NotFoundError` only | **Yes** |
| 11 | 219–240 | Source-code regex check: no `existing.adminUserId &&`, `>= 2` strict checks | **No** (reads `.ts` file) | N/A | Static source assertion only | **No** |

---

## 4. Missing Authorization Cases & Test Defects

1. **No HTTP / controller / middleware boundary tests for station mutations:** There are no `supertest` route tests for `PUT /api/v1/stations/:id` or `PATCH /api/v1/stations/:id/status` verifying `401` (unauthenticated), `403` (ordinary `TRAVELER`/`DRIVER`/`FLEET_MANAGER`/`SUPPORT_STAFF`), and `403` (wrong/unowned station as `STATION_ADMIN`).
2. **No malicious payload test:** No test sends `adminUserId` inside the `PUT /api/v1/stations/:id` request body to verify Zod strips it and `stationRepository.update` never receives it.
3. **Incomplete side-effect assertions on denied `updateStation`:** Test 3 and Test 4 do not assert `appendAvailability` and `socketService.emitStationOccupancyChanged` were not called when `totalSlots` or connector fields are included in the payload.
4. **No `createStation` / `getAdminStations` ownership tests:** No test verifies `createStation` binds `adminUserId` to the caller or `getAdminStations` scopes `findByAdmin` to the caller.
5. **Invalid enum values in Tests 6 & 8:** [`station.admin-authorization.test.ts:157, 181`](<../backend/src/services/station.admin-authorization.test.ts>) cast `'MAINTENANCE' as StationStatus` and `'INACTIVE' as StationStatus`, which are not valid `StationStatusEnum` values (`'ACTIVE' | 'UNDER_MAINTENANCE' | 'OFFLINE'` in [`packages/types/src/enums.ts:49-53`](<../packages/types/src/enums.ts>)). Direct service calls bypass `stationStatusSchema`.
6. **No DB-backed persistence test:** Deferred offline environment prevents running PostgreSQL integration tests; persisted state invariance is currently proven by repository spy non-invocation only.

---

## 5. Semantic Correctness & Unresolved Ambiguity

- **Is the change safe and semantically correct?** **Yes.** Replacing `if (existing.adminUserId && existing.adminUserId !== adminUserId)` with `if (existing.adminUserId !== adminUserId)` in both `updateStation` and `updateStationStatus` closes the P0 unowned-station takeover/tampering vulnerability without breaking any legitimate `STATION_ADMIN` workflow.
- **Unresolved ambiguity (product-level, non-blocking for this P0):**
  - If SafarAI later introduces a `SUPER_ADMIN` role or an explicit station-claiming workflow for unclaimed manual/orphaned stations (`adminUserId === null, provider === null`), dedicated role checks or a separate `claimStation` workflow will be needed. Currently, no such role or workflow exists.

---

## 6. Final Verdict

`GO — proceed to next P0`
