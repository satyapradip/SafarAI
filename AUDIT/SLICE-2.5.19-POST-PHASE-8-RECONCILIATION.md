# SafarAI — Slice 2.5.19: Post-Phase-8 Worktree Reconciliation & Next-Slice Planning Report

**Date:** 2026-11-26  
**Status:** READ-ONLY AUDIT COMPLETE  
**Execution Context:** Windows PowerShell, Node.js v20  
**Constraints Enforced:** Zero modifications to existing code, zero staging, zero commits, zero pushes, zero DB/Docker operations.  

---

## 1. Verified Git Baseline & Porcelain Status

- **Branch:** `feat/ui-foundation`
- **Current HEAD:** `1cd116de1625db2b61158ac99af9f833bb4a828f` *(Phase 8 Live Trip Integration: 12 files, +1,590 / -66)*
- **Parent:** `7d8573ce0b5fd0b55c57af33fe4a11b9e46be609` *(G3 DB Migration 0003)*
- **Commit Lineage:** `1cd116d` (Phase 8) → `7d8573c` (G3) → `562abc4` (G6) → `c37bb07` (G5A) → `55e8895` (G4) → `c98f8c7` (G2)
- **Staged Files (Git Index):** **0** (`git diff --cached --name-status` is empty; clean index)
- **Remote Push Status:** 0 commits pushed; no upstream branch configured.
- **Remaining Uncommitted Worktree (`git status -uall --porcelain`):**
  - **Total Entries:** **224** (`77 M` modified, `19 D` deleted, `128 ??` untracked)
  - **By Package / Directory:**
    - `backend/`: **12 entries** (`11 M`, `1 ??`) — *note: 1 of the `11 M` entries (`route.service.ts`) has a 0-byte diff against HEAD*
    - `frontend/`: **142 entries** (`60 M`, `19 D`, `63 ??`)
    - `DOCS/`: **16 entries** (`5 M`, `11 ??`)
    - `AUDIT/`: **51 entries** (`51 ??`)
    - `root`: **3 entries** (`pnpm-lock.yaml` M, `.npmrc` ??, `.firecrawl/landing-design-inspiration.json` ??)
    - `packages/`: **0 entries** *(100% committed)*

---

## 2. Complete Categorized Worktree Inventory

### 2.1 Shared Contracts & Types (`packages/types`)
- **Status:** **Committed** in G2 (`c98f8c7`). **0 remaining uncommitted files.**
- **Notes:** 19 test files / 434 tests verified passing against current contracts.

### 2.2 Database & Migrations (`backend/prisma`)
- **Status:** **Committed** in G3 (`7d8573c`). **0 remaining uncommitted files.**
- **Notes:** Includes `schema.prisma`, `0003_live_trip/migration.sql`, `0003_live_trip.down.sql`, `migration-0003-live-trip.test.ts`, and `seed-safety.ts`. Physical PostgreSQL execution remains pending.

### 2.3 Routing & Map Integration
- **Status:** Backend routing & elevation engines committed in G4 (`55e8895`) and `route.service.ts` committed in G6 (`562abc4`).
- **Remaining Uncommitted:**
  - `backend/src/services/route.service.ts` (`M` in status, **0 bytes diff against HEAD** — Windows CRLF/stat artifact only).
  - Frontend map components (`frontend/src/components/map/LeafletRouteMap.tsx`, `frontend/src/components/map/StationLocatorMap.tsx`, and geocoding helpers) remain uncommitted under Frontend (`§2.8`).
- **Overlap:** None with code; CRLF artifact should not be re-committed.

### 2.4 Trip Planning & AI
- **Status:** Narrative boundary committed in G5A (`c37bb07`); AI planning orchestration, route policy resolution, and DEC-072 weather validation committed in G6 (`562abc4`).
- **Remaining Backend Files (2 test files):**
  - `backend/src/routes/ev-inputs.test.ts` (`M`): Adds DEC-072 route tests (`startDate`, `departureTime`, `drivingConditions` bounds, calendar date validation).
  - `backend/src/api-integration.test.ts` (`M`): Shared with Charging Stations; updates modeHeadline truth assertions (`Electric trip`, no `guarantee`) and adds station location/search 200 vs missing-criteria 400 checks.
- **Dependencies:** Depends only on committed G2 & G6. Safe to include alongside station discovery tests.

### 2.5 Live Trip
- **Status:** Backend Live Trip lifecycle, privacy gates, rate limiters, and Socket.IO security **committed** in Phase 8 (`1cd116d`). **0 remaining backend files.**
- **Remaining Frontend Files:** Client live-trip state/API/realtime modules (`frontend/src/lib/live-trip.ts`, `frontend/src/lib/realtime.ts`, `frontend/src/app/trips/[id]/live/*`, etc.) remain uncommitted under Frontend (`§2.8`).

### 2.6 Charging Stations & Station Discovery (Backend — 5 dedicated + 1 shared)
- **Status:** **Uncommitted**
- **Exact File Paths:**
  - `backend/src/repositories/station.repository.ts` (`M`): Adds `take` limit option to `findMany()`, `findIdsWhere()`, and deterministic tie-breaker ordering (`[{ name: 'asc' }, { id: 'asc' }]`).
  - `backend/src/repositories/station.mapper.ts` (`M`): Narrows `toAvailabilityDto()` parameter to `Pick<StationRow, 'availabilities'>`; ensures `lastVerifiedAt` comes strictly from explicit verification timestamp (never derived from `createdAt`/`updatedAt`/`fetchedAt`).
  - `backend/src/services/station.service.ts` (`M`): Replaces full-table memory filtering with PostGIS `findWithinRadius` spatial candidate bounding (`SPATIAL_CANDIDATE_CAP = 2000`), DB-side attribute filters, `DEFAULT_STATION_SEARCH_RADIUS_KM`, and strict `limit` enforcement.
  - `backend/src/routes/station.available-filter.test.ts` (`M`): Updates `GET /stations` requests to pass `search: 'Fixture'` per tightened search query rules.
  - `backend/src/routes/station.search.test.ts` (`??`): Comprehensive route/service validation test suite for spatial candidate capping, query parameter pairing, and `limit`/`radiusKm` constraints.
  - *(Shared)* `backend/src/api-integration.test.ts` (`M`): Station list endpoint 200/400 coverage.
- **Dependencies:** Committed G2 (`@safarai/types` `DEFAULT_STATION_SEARCH_RADIUS_KM`, `StationFilterQuery`).
- **Independently Implementable?** **Yes**, zero frontend or G3 migration dependency.

### 2.7 SOS & Safety (Backend — 4 files)
- **Status:** **Uncommitted**
- **Exact File Paths:**
  - `backend/src/services/sos.service.ts` (`M`): Applies DEC-071 (`NATIONAL_HELPLINES` narrowed strictly to verified nationwide `112` and NHAI `1033`; removes `108` and `1091`).
  - `backend/src/domain/copilot/sos.test.ts` (`M`): Asserts `['112', '1033']` and NHAI coverage description.
  - `backend/src/domain/corridor-sources.test.ts` (`M`): Asserts `GET /api/v1/sos/helplines` returns `['112', '1033']`.
  - `backend/src/domain/routing/safety.test.ts` (`M`): Asserts corridor safety report returns `['112', '1033']`.
- **Overlap & Contradiction with HEAD:** `backend/src/db/seed-safety.ts` was already updated for DEC-071 and committed in G3 (`7d8573c`), so in committed HEAD right now `seed-safety.ts` returns `['112', '1033']` while `sos.service.ts` still returns `['112', '1033', '108', '1091']`.
- **Independently Implementable?** **Yes**, completely self-contained.

### 2.8 Frontend Pages & Components (`frontend/` — 140 code/test files)
- **Status:** **Uncommitted** (excluding `frontend/package.json` & `frontend/AGENTS.md` categorized in `§2.10`):
  - **19 Deletions (`D`):** Obsolete multi-step wizard components (`StepRoute`, `StepDates`, `StepBudgetFood`, `StepGroupVibe`, etc.), `RoleBadge`, and legacy landing/itinerary blocks.
  - **17 Shared UI & Shell files (`M` / `??`):** `frontend/tailwind.config.ts`, `AppShell`, `Navbar`, `Sidebar`, `MobileBottomNav`, `Brand`, `QuickSOSButton`, `NotFoundView`, `ConnectionNotice`, `ui/*` primitives, and shell/design-token tests.
  - **~61 Client Libraries, Providers & Unit Tests (`M` / `??`):** `api-client.ts`, `AuthProvider`, `QueryProvider`, `SocketProvider`, `live-trip.ts`, `emergency.ts`, `trip-plan.ts`, `trip-viability.ts`, `trip-results.ts`, `station-display.ts`, `vehicles.ts`, `battery-view.ts`, `geocoding.ts`, etc.
  - **~43 Pages & Feature Components (`M` / `??`):** Landing (`app/page.tsx`), Single-Page Planner (`app/trips/plan/page.tsx`, `components/planner/*`), Results & Live HUD (`app/trips/[id]/*`), Dashboard/Stations/SOS/Battery/Profile (`app/(dashboard)/*`), Auth (`app/(auth)/*`).
- **Dependencies:** React 19 upgrade (`frontend/package.json`, `pnpm-lock.yaml`), G2 shared contracts, and Backend parity (SOS DEC-071, Station Search, Phase 8 Live Trip).

### 2.9 Documentation & Architecture (`DOCS/` & `AUDIT/` — 67 files)
- **Status:** **Uncommitted**
- **Exact File Paths:**
  - `DOCS/` modified (5): `DOCS/ARCHITECTURE.md`, `DOCS/DATA-SOURCES.md`, `DOCS/DESIGN.md`, `DOCS/MEMORY.md`, `DOCS/PAGES.md`.
  - `DOCS/` untracked (11): `DOCS/ENGINEERING-DEEP-DIVE.md`, `DOCS/ENGINEERING/*` (8 files), `DOCS/PHASE-11-RELEASE-READINESS.md`, `DOCS/PHASE-8-VERIFICATION-HANDOFF.md`.
  - `AUDIT/` untracked (51): `SLICE-2.3*` through `SLICE-2.5.18*`, `TAKEOVER-REPORT.md`, `LIVE-TRIP-AUDIT.md`, etc.
- **Dependencies:** Should remain unstaged/tracked alongside or after the features they document, never bundled into narrow code commits.

### 2.10 Configuration & Cleanup (`4 files`)
- **Exact File Paths:**
  - `frontend/package.json` (`M`): Upgrades `react`, `react-dom`, `@types/react`, `@types/react-dom` to `^19.0.0`.
  - `pnpm-lock.yaml` (`M`): Workspace lockfile sync for React 19 upgrade.
  - `frontend/AGENTS.md` (`M`): Updated Next.js/UI agent instructions.
  - `.npmrc` (`??`): Workspace pnpm registry/config settings.
- **Dependencies:** Prerequisite for staging Frontend groups (Stages 8–11).

### 2.11 Unrelated / Scratch / Excluded Artifacts
- `.firecrawl/landing-design-inspiration.json` (`??`): 116 KB third-party design scrape dump. Must be **excluded** from commits (and eventually ignored/removed).
- `backend/src/services/route.service.ts` (`M` with 0-byte diff): Windows CRLF/stat index mismatch; already committed in `562abc4`.

---

## 3. Recommended Next Slice

### Recommendation: **Slice 2.5.20 — Backend SOS Emergency Helpline Truth (DEC-071 Parity)**

#### Proposed Exact Manifest (4 Files)
1. `backend/src/services/sos.service.ts`
2. `backend/src/domain/copilot/sos.test.ts`
3. `backend/src/domain/corridor-sources.test.ts`
4. `backend/src/domain/routing/safety.test.ts`

#### Prioritization Rationale (Why This Must Precede Alternatives)
1. **User-Facing Correctness (Life-Safety Priority #1):** As flagged in `DOCS/PHASE-11-RELEASE-READINESS.md` §6, committed `sos.service.ts` currently serves `1091` (unverified as a national women's helpline) and `108` (state-dependent ambulance code) as nationwide numbers. Aligning to DEC-071 (`112` ERSS and `1033` NHAI tolled highways) removes potentially misleading emergency dialing information.
2. **Resolves Active Inconsistency in Committed HEAD:** Commit G3 (`7d8573c`) already updated `backend/src/db/seed-safety.ts` to `['112', '1033']`, whereas `sos.service.ts` still serves `['112', '1033', '108', '1091']`. Leaving these out of sync creates conflicting API responses between SOS endpoints and corridor safety reports.
3. **Minimal Scope & Unblocks Frontend Emergency Parity:** Only 4 files are required, with zero database migration or React 19 dependencies. Frontend truth tests (`frontend/src/lib/emergency.test.ts`, `phase1-truth.test.ts`) require frontend fallback numbers to stay identical to backend `sos.service.ts`.
4. **Logical Sequence to Complete Backend Before Frontend Rebuild:**
   - **Next (Slice 2.5.20):** Backend SOS DEC-071 Truth (4 files).
   - **Following (Slice 2.5.21):** Backend Charging Station Discovery & Remaining Integration Tests (7 files: `station.repository.ts`, `station.mapper.ts`, `station.service.ts`, `station.available-filter.test.ts`, `station.search.test.ts`, `ev-inputs.test.ts`, `api-integration.test.ts`). This brings `@safarai/backend` to 100% committed completion before transitioning to the React 19 upgrade (`pnpm-lock.yaml`, `frontend/package.json`) and Frontend UI rebuild (G8–G11).

#### Test Strategy for Slice 2.5.20
- Run targeted SOS & safety specs:
  - `pnpm --filter @safarai/backend test src/domain/copilot/sos.test.ts src/domain/corridor-sources.test.ts src/domain/routing/safety.test.ts src/routes/sos.ownership.test.ts src/routes/sos.logging.test.ts`
- Run full backend verification after final review:
  - `pnpm --filter @safarai/backend exec tsc --noEmit`
  - `pnpm --filter @safarai/backend run lint`
  - `pnpm --filter @safarai/backend test`

#### Explicit Out-of-Scope for Slice 2.5.20
- Backend station search & EV-inputs test files (reserved for Slice 2.5.21).
- React 19 upgrade & lockfile sync (`frontend/package.json`, `pnpm-lock.yaml`).
- Frontend UI shell, components, client libs, and pages (G8–G11).
- Physical PostgreSQL / Redis execution, `DOCS/`, `AUDIT/`, and `.firecrawl/`.

---

## 4. Outstanding Release Blockers (Unresolved)

All release blockers below remain **OPEN** and must not be marked resolved:

1. **PostgreSQL Migration `0003_live_trip` Physical Execution:**
   - Verified via static SQL assertions (`migration-0003-live-trip.test.ts`) and mocked transactions (`live-trip.service.test.ts`), **never executed** against PostgreSQL 16 + PostGIS 3.4 due to insufficient local free RAM (~1 GB) and no disposable DB running (`13` DB integration tests remain skipped when `SAFARAI_INTEGRATION_DB` is unset).
   - Concurrent unique index `trips_one_live_trip_per_user`, CHECK constraints, and rollback `0003_live_trip.down.sql` must be verified against a live disposable PostgreSQL database (`DOCS/PHASE-8-VERIFICATION-HANDOFF.md`).
2. **Real Redis Verification & Production Durability:**
   - Intent sessions, Socket.IO token revocation, and rate limits currently rely on in-memory `Map` fallbacks (`db/redis.ts`, `rate-limit.middleware.ts`) in tests and local environments; Redis failure behavior and multi-instance synchronization are unverified.
3. **Real Ola Maps & Elevation Provider Verification:**
   - Routing and elevation paths rely on mocked fixtures in tests; real Open-Elevation API calls returned HTTP 503 on 2026-11-07 (`DOCS/DATA-SOURCES.md` §5), leaving terrain modeling and charging requirements `UNKNOWN` on real runs unless addressed.
4. **Ola Maps Credential Rotation (`CLAUDE.md` Known Blocker):**
   - Hardcoded fallback literal committed earlier in `128372b` remains in `main` source/history; must be revoked/rotated at Krutrim Cloud and strictly separated into a domain-restricted `NEXT_PUBLIC_*` browser key distinct from server `OLA_MAPS_API_KEY`.
5. **Browser End-to-End & Real-Backend QA:**
   - Zero real-backend browser journeys have run across Phases 7–10 (Live Trip HUD, Socket.IO reconnect reconciliation, SOS, Station Search, My Trips, Battery, Profile).
6. **Additional Production Durability Blockers (`DOCS/DATA-SOURCES.md` §5 & `DOCS/PHASE-11-RELEASE-READINESS.md` §8):**
   - SOS incidents (`sos.service.ts`), expenses (`expense.service.ts`), and trip summaries (`carbon-analytics.service.ts`) are held in process memory `Map`s.
   - No verified places, safety, or real-time charging station availability provider integrated (`OPEN_CHARGE_MAP_API_KEY` config-only).
   - `Vehicle` schema defaults (80 / 0.150 / 0 / 0) lack provenance; `ChargingSession` lacks hold origin column; `GET /trips` lacks pagination; `SameSite=Strict` refresh cookie requires same-site web/API hosting.
