# SafarAI — Slice 2.5.20: SOS Emergency Helpline Truth & DEC-071 Enforcement Report

> Historical engineering record. Findings, paths and test results reflect the snapshot below. See the [final release report](FINAL-SAFARAI-MAIN-READY-REPORT.md) for the later release candidate.

**Date:** 2026-11-26\
**Status:** VERIFIED — VERDICT: APPROVE WITH LIMITATIONS\
**Execution Context:** Windows PowerShell, Node.js v20, pnpm 9.15.0\
**Constraints Enforced:** No staging, no commits, no pushes, no DB/Docker operations, no frontend modifications.\

---

## 1. Baseline & Final Git Status

- **Branch:** `feat/ui-foundation`
- **HEAD Commit:** `1cd116de1625db2b61158ac99af9f833bb4a828f` *(Phase 8 Live Trip Integration)*
- **Parent Commit:** `7d8573ce0b5fd0b55c57af33fe4a11b9e46be609` *(G3 DB Migration 0003)*
- **Git Index State:** Clean (`0` staged files; `git diff --cached` is empty).
- **Modified Manifest Files:** Exactly the **4** scoped backend files (`sos.service.ts`, `sos.test.ts`, `corridor-sources.test.ts`, `safety.test.ts`).
- **Untracked Report Added:** `AUDIT/SLICE-2.5.20-SOS-HELPLINE-TRUTH-REPORT.md`.
- **Preservation:** All other dirty and untracked files (station discovery, `ev-inputs.test.ts`, frontend, docs, `.firecrawl/`) remain completely untouched.

---

## 2. Root Cause Analysis

In committed HEAD (`1cd116d`), **DEC-071** was partially applied:
- `backend/src/db/seed-safety.ts` (`NATIONAL_EMERGENCY_HELPLINES`, committed in G3 `7d8573c`) was narrowed strictly to `112` and `1033`.
- However, `backend/src/services/sos.service.ts` in committed HEAD still retained unverified/state-dependent helpline entries (`108` ambulance and `1091` women helpline) as universal nationwide numbers.
- Furthermore, while the dirty worktree already contained the `112`/`1033` list update in `sos.service.ts`, callers received direct references to the shared constant array and backend tests lacked explicit assertions covering:
  - Exact `112` display fields (`name`, `description`, `iconType: 'POLICE'`).
  - Field-for-field parity between `sosService.getHelplines()` and committed `NATIONAL_EMERGENCY_HELPLINES`.
  - Complete `['112', '1033']` enforcement in demo `GET /api/v1/safety/corridor` and `sosService.getIncident()` responses.
  - Explicit absence of `108`, `1091`, `181`, `102`, `104`, duplicate entries, and fabricated GPS-sharing/dispatch claims.

---

## 3. Exact Response Paths Inspected

All backend SOS, safety, and assistant paths were inspected:

1. **`GET /api/v1/sos/helplines`** (`sos.routes.ts` → `sosController.getHelplines` → `sosService.getHelplines()`):
   - Public endpoint; returns `{ success: true, data: EmergencyHelplineEntry[] }`.
   - Serves only `112` and `1033` (cloned objects).
2. **`POST /api/v1/sos`** (`sos.routes.ts` → `authenticate` → `rateLimiters.sos` → `sosController.triggerSos` → `sosService.createSosIncident()`):
   - Authenticated traveler only (`201 Created`).
   - Returns `SosIncidentResponse` with `dispatch: { state: 'NOT_CONNECTED', message: SOS_DISPATCH_NOT_CONNECTED_MESSAGE }` and `helplines` matching DEC-071 (`112`, `1033`).
3. **`GET /api/v1/sos/:id`** (`sos.routes.ts` → `authenticate` → `sosController.getIncident` → `sosService.getIncident()`):
   - Owner-scoped lookup (`404 NOT_FOUND` for foreign or malformed IDs).
   - Returns stored `SosIncidentResponse` carrying DEC-071 helplines and `NOT_CONNECTED` dispatch state.
4. **`GET /api/v1/safety/corridor`** (`safety.controller.ts` → `safetyService.getCorridorSafetyReport()`):
   - Production (`DEMO_MODE=false`): refuses with `503 SAFETY_SOURCE_UNAVAILABLE` pointing to `112` without reading seed data.
   - Demo (`DEMO_MODE=true`): serves `emergencyHelplines: NATIONAL_EMERGENCY_HELPLINES` (`112`, `1033`).
5. **`CopilotService` (`copilot.service.ts`) & `AiPlanningService` (`ai-planning.service.ts`)**:
   - Read-only inspection confirmed neither injects fabricated helpline numbers or overrides `112`/`1033`.
6. **Frontend Fallback (`frontend/src/lib/emergency.ts`, read-only)**:
   - Confirmed `NATIONAL_HELPLINES_FALLBACK` is already field-for-field identical to `sos.service.ts`, verified by `frontend/src/lib/emergency.test.ts` (23/23 passing).

---

## 4. Before vs After Helpline Behavior

| Helpline | Committed HEAD Behavior | Slice 2.5.20 Enforced Behavior (DEC-071) |
|---|---|---|
| **`112`** | `{ name: 'National Emergency Number', number: '112', description: 'Police, fire and ambulance', iconType: 'POLICE' }` | **Preserved** (`Police, fire and ambulance`, `POLICE`). Zero GPS auto-share or dispatch claim. |
| **`1033`** | `{ name: 'National Highway Helpline (NHAI)', number: '1033', description: 'National highway assistance', iconType: 'HIGHWAY' }` | **Qualified** (`name: 'NHAI Highway Helpline'`, `description: 'Assistance on NHAI tolled National Highways'`, `iconType: 'HIGHWAY'`). |
| **`108`** | Exposed nationally as `'Ambulance — Emergency medical services'` | **Removed** (state-operated; not uniform nationally). |
| **`1091`** | Exposed nationally as `'Women Helpline — Women in distress'` | **Removed** (unverified/inconsistent nationally; `181` also omitted due to uneven state availability). |

### Service Hardening Added
- `sosService.getHelplines()` and `sosService.createSosIncident()` now return defensive shallow clones (`NATIONAL_HELPLINES.map((entry) => ({ ...entry }))`) so callers cannot mutate the shared module-level constant array or entries in memory.

---

## 5. Exact File Manifest (4 Files)

| File Path | Status | Summary of Changes | Diff Stats vs HEAD |
|---|---|---|---|
| `backend/src/services/sos.service.ts` | Modified | Applies DEC-071 helpline list (`112`, qualified `1033`), removes `108`/`1091`, and returns defensive shallow clones. | `+16 / -28` lines |
| `backend/src/domain/copilot/sos.test.ts` | Modified | Asserts exact `112`/`1033` fields, no unverified numbers (`108`/`1091`/`181`/`102`/`104`), no duplicates, no GPS/dispatch claims, `EmergencyHelplineSchema` validity, `getIncident()` parity, and equality with `NATIONAL_EMERGENCY_HELPLINES`. | `+47 / -16` lines |
| `backend/src/domain/corridor-sources.test.ts` | Modified | Asserts exact `GET /api/v1/sos/helplines` payload and tightens demo `GET /api/v1/safety/corridor` `emergencyHelplines` assertion to `['112', '1033']`. | `+19 / -3` lines |
| `backend/src/domain/routing/safety.test.ts` | Modified | Verifies `SafetyService.getCorridorSafetyReport()` returns exact DEC-071 `112` & `1033` objects and excludes `108`/`1091`/`181`. | `+21 / -5` lines |

---

## 6. Verification & Test Evidence

All checks were executed **after** final edits:

| Command / Suite | Type | Result | Exit Code |
|---|---|---|---|
| `pnpm --filter @safarai/backend exec tsc --noEmit` | Static | 0 errors | **0** |
| `pnpm --filter @safarai/backend run lint` | Static | 0 warnings, 0 errors | **0** |
| `git diff --check HEAD -- <4 SOS files>` | Static | Clean (0 whitespace/conflict errors) | **0** |
| `src/domain/copilot/sos.test.ts` | Unit | **4 passed (4)** | **0** |
| `src/domain/corridor-sources.test.ts` | Mocked HTTP Integration | **9 passed (9)** | **0** |
| `src/domain/routing/safety.test.ts` | Unit | **5 passed (5)** | **0** |
| `src/routes/sos.ownership.test.ts` | Mocked HTTP Integration | **8 passed (8)** | **0** |
| `src/routes/sos.logging.test.ts` | Mocked HTTP Integration | **3 passed (3)** | **0** |
| `pnpm --filter @safarai/frontend test src/lib/emergency.test.ts` | Cross-Repo Unit (Read-Only) | **23 passed (23)** *(verifies parity with `sos.service.ts`)* | **0** |
| `pnpm --filter @safarai/backend test` | Full Backend Suite | **62 files passed, 1 skipped (63); 1,477 passed, 13 skipped (1,490)** | **0** |

*Integration Qualification:* The `1` skipped file (`station.repository.integration.test.ts`) and `13` skipped tests in `api-integration.test.ts` / `station.repository.integration.test.ts` require a live PostgreSQL/PostGIS database (`SAFARAI_INTEGRATION_DB=1`). Zero live database or browser E2E checks ran.

---

## 7. API Compatibility Assessment

- **Fully Backward-Compatible Contracts:** `EmergencyHelplineEntry`, `EmergencyHelplineSchema`, `SosIncidentResponse`, and `CorridorSafetyReportSchema` in `@safarai/types` required **zero** changes.
- **Click-to-Call Behavior Preserved:** Valid numeric strings `'112'` and `'1033'` continue to conform to `EmergencyHelplineEntry.number`.
- **Empty / Unavailable States Preserved:** Production `GET /api/v1/safety/corridor` continues returning `503 SAFETY_SOURCE_UNAVAILABLE` referencing `112`; `POST /api/v1/sos` continues returning `dispatch.state = 'NOT_CONNECTED'`.

---

## 8. Remaining Limitations

1. **In-Memory Incident Store:** `sosService` stores recorded SOS incidents in a process-local `Map` (`incidentStore`), lost on restart.
2. **No Dispatch Integration:** `dispatch.state` remains `NOT_CONNECTED` (`SOS_DISPATCH_NOT_CONNECTED_MESSAGE`).
3. **No Jurisdiction-Specific Configuration:** State-dependent numbers (`108`, `181`, etc.) remain excluded until verified jurisdictional rules exist.
4. **Deferred E2E & DB Verification:** Real-browser SOS E2E and PostgreSQL migration `0003_live_trip` verification remain deferred.

---

## 9. Verdict & Recommended Next Slice

### Verdict: **APPROVE WITH LIMITATIONS**
*(All DEC-071 emergency helpline parity, schema, safety, and cross-package truth assertions pass cleanly without modifying shared types or frontend files; limitations above are inherited platform blockers).*

### Recommended Next Step
1. Request authorization to stage and locally commit the **4-file Slice 2.5.20 SOS manifest**:
   - `backend/src/services/sos.service.ts`
   - `backend/src/domain/copilot/sos.test.ts`
   - `backend/src/domain/corridor-sources.test.ts`
   - `backend/src/domain/routing/safety.test.ts`
2. Proceed next to **Slice 2.5.21: Charging Stations Search & Remaining Backend Integration Tests** (the final 7 uncommitted backend files) to complete `@safarai/backend` 100% prior to React 19 / Frontend UI integration.
