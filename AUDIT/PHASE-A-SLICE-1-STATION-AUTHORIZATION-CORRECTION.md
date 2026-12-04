# Phase A — Slice 1: Station Administration Authorization Boundary Correction

> Historical engineering record. Findings, paths and test results reflect the snapshot below. See the [final release report](FINAL-SAFARAI-MAIN-READY-REPORT.md) for the later release candidate.

**Date:** 2026-11-27\
**Branch:** `feat/ui-foundation`\
**HEAD:** `d041d1251297187616aca1a5b07af46513eab0b1`\
**Scope:** Security correction — station admin ownership guard\

---

## 1. Safety Baseline

| Metric | Before | After |
|--------|--------|-------|
| Branch | `feat/ui-foundation` | `feat/ui-foundation` |
| HEAD | `d041d12` | `d041d12` |
| Staged | 0 | 0 |
| Modified | 71 | 72 (+1 `station.service.ts`) |
| Deleted | 19 | 19 |
| Untracked | 164 | 165 (+1 test file) |
| Total | 254 | 256 |

No `.env` files read. No Docker/WSL/PostgreSQL/Redis started. No migrations executed. No git operations (stage/commit/push/etc.) performed. No dependencies changed.

---

## 2. Defect Analysis

### Root Cause

Two methods in [`backend/src/services/station.service.ts`](<../backend/src/services/station.service.ts>) used a **truthy guard** on `existing.adminUserId` before checking ownership:

```typescript
// DEFECTIVE — line 514 (updateStation) and line 578 (updateStationStatus)
if (existing.adminUserId && existing.adminUserId !== adminUserId) {
  throw new ForbiddenError('Unauthorized to modify this charging station.');
}
```

When `existing.adminUserId` is `null` (unowned station — provider-imported from OCM, BEE, etc.), the truthy check short-circuits to `false`, **bypassing the guard entirely**. Any authenticated `STATION_ADMIN` could modify or disable any unowned station.

### Severity: P0

- Affects all provider-imported stations (the vast majority of the directory).
- Permits unauthorized data modification and status changes.
- No mitigation at the controller, route, or middleware layers.

### Affected Methods

| Method | Line | File |
|--------|------|------|
| `updateStation()` | 514 | `station.service.ts` |
| `updateStationStatus()` | 578 | `station.service.ts` |

### Not Affected

- `createStation()` — always sets `adminUserId` to the creating admin. Correct.
- `getAdminStations()` — queries only `findByAdmin(adminUserId)`. Correct.
- Traveler-facing routes — blocked by `requireRole(['STATION_ADMIN'])` middleware.

---

## 3. Established Ownership Policy

Evidence from codebase analysis (8 files inspected):

1. **`adminUserId === null`** = unowned. Global directory records from providers. NOT freely editable.
2. **`createStation()`** always sets `adminUserId` to the creating admin — explicit ownership at creation.
3. **`getAdminStations()`** returns only the admin's own stations via `findByAdmin(adminUserId)`.
4. **Reconciliation domain** (`reconciliation.ts:130-167`, `station-identity.ts:13`) explicitly protects `adminUserId !== null` stations from provider feed overwrites — proving admin-owned is a privileged category.
5. **No "claim unowned station" workflow** exists anywhere in the codebase.
6. **`updateStationSchema`** does not include `adminUserId` — ownership cannot be changed via update payload (Zod strips it).

**Policy: A STATION_ADMIN may only modify stations where `existing.adminUserId === adminUserId`.**

---

## 4. Correction Applied

### Code Change (2 lines)

[`backend/src/services/station.service.ts`](<../backend/src/services/station.service.ts>)

**Line 514** (`updateStation`):
```diff
- if (existing.adminUserId && existing.adminUserId !== adminUserId) {
+ if (existing.adminUserId !== adminUserId) {
```

**Line 578** (`updateStationStatus`):
```diff
- if (existing.adminUserId && existing.adminUserId !== adminUserId) {
+ if (existing.adminUserId !== adminUserId) {
```

The fix changes the guard from a truthy check to strict inequality. This means:

| Scenario | `existing.adminUserId` | `adminUserId` | Before | After |
|----------|----------------------|---------------|--------|-------|
| Own station | `"admin-A"` | `"admin-A"` | ✅ Allow | ✅ Allow |
| Cross-admin | `"admin-A"` | `"admin-B"` | ✅ Deny | ✅ Deny |
| Unowned station | `null` | `"admin-A"` | ❌ **Allow** | ✅ Deny |
| Provider-imported | `null` | `"admin-A"` | ❌ **Allow** | ✅ Deny |

---

## 5. Regression Tests

**New file:** [`backend/src/services/station.admin-authorization.test.ts`](<../backend/src/services/station.admin-authorization.test.ts>)

### Test Matrix (11 tests)

| # | Describe | Test | Expectation |
|---|----------|------|-------------|
| 1 | `updateStation ownership` | Admin updates own station | ✅ Succeeds, `update()` called |
| 2 | | Admin B updates Admin A's station | 🚫 `ForbiddenError`, `update()` NOT called |
| 3 | | Admin updates unowned station (`null`) | 🚫 `ForbiddenError`, `update()` NOT called |
| 4 | | Admin updates provider-imported station (OCM) | 🚫 `ForbiddenError`, `update()` + `replaceConnectors()` NOT called |
| 5 | | Non-existent station | 🚫 `NotFoundError` |
| 6 | `updateStationStatus ownership` | Admin toggles own station status | ✅ Succeeds, `update()` called |
| 7 | | Admin B toggles Admin A's station | 🚫 `ForbiddenError`, `update()` NOT called |
| 8 | | Admin toggles unowned station | 🚫 `ForbiddenError`, `update()` NOT called |
| 9 | | Admin toggles provider-imported station (BEE) | 🚫 `ForbiddenError`, `update()` NOT called |
| 10 | | Non-existent station | 🚫 `NotFoundError` |
| 11 | `source guard` | No truthy guard on `adminUserId` in source code; ≥2 strict equality guards | ✅ Source assertion |

---

## 6. Verification Results

### New Tests
```
✓ src/services/station.admin-authorization.test.ts  (11 tests) 16ms
 Test Files  1 passed (1)
      Tests  11 passed (11)
```

### Existing Station Tests (regression check)
```
✓ src/routes/station.search.test.ts        (31 tests)
✓ src/routes/station.slot-hold.test.ts     (7 tests)
✓ src/routes/station.available-filter.test.ts (4 tests)
✓ src/repositories/station.mapper.test.ts  (6 tests)
✓ src/repositories/station.repository.test.ts (3 tests)
 Test Files  5 passed (5)
      Tests  51 passed (51)
```

### TypeScript
```
pnpm --filter @safarai/backend typecheck → exit code 0
```

### ESLint
```
pnpm --filter @safarai/backend lint → exit code 0 (0 errors, 0 warnings)
```

### Total Test Count
- **New:** 11 passed
- **Existing:** 51 passed
- **Grand total:** 62 passed, 0 failed

---

## 7. Files Changed

| File | Change |
|------|--------|
| `backend/src/services/station.service.ts` | Modified (2 lines — ownership guard fix) |
| `backend/src/services/station.admin-authorization.test.ts` | **New** (11 regression tests) |

---

## 8. Remaining Risks

| Risk | Severity | Notes |
|------|----------|-------|
| No "claim unowned station" workflow | LOW | If a future feature allows admins to claim unowned stations, a separate `claimStation()` method with explicit business logic should be added. The current fix correctly blocks all modifications to unowned stations. |
| Provider-imported stations cannot be admin-edited | INFO | This is the intended policy. Provider data is managed through the sync/reconciliation pipeline. |

---

## 9. Verdict

> **GO — ready for the next P0 correction.**

The P0 authorization defect is corrected. Both affected methods now enforce strict ownership. 11 new regression tests cover own-station/cross-admin/unowned/provider-imported scenarios. All 62 tests pass. TypeScript compiles. Lint clean. No existing functionality broken. No git index contamination.
