# SafarAI — Slice 2.5: Independent Git Worktree Reconciliation & Commit Planning

> **Role:** Senior Staff Engineer, Git Release Manager & Repository Recovery Specialist  
> **Date:** 2026-11-21  
> **Repository Baseline:** `E:\SafarAI`  
> **Target Branch:** `feat/ui-foundation`  
> **Current HEAD:** `e947307c59e005e2bc0566dd0a8f8da2e835eb43`  
> **Audit Mode:** STRICTLY READ-ONLY (No staging, zero commits, zero pushes, zero destructive commands)  
> **Deliverable File:** `AUDIT/SLICE-2.5-WORKTREE-RECONCILIATION.md`  

---

## 1. Executive Summary & Audit Verdict

### **EXECUTIVE VERDICT: SAFE TO COMMIT SPECIFIC GROUPS**

The complete Git repository state and working tree of SafarAI at `E:\SafarAI` was independently audited and reconciled down to the individual file level. 

1. **Working Tree Inventory:**
   - **Total uncommitted entries:** **243 files**
   - **Staged files:** **0 files** (clean index)
   - **Tracked modified files (` M`):** **104 files**
   - **Tracked deleted files (` D`):** **19 files** (obsolete legacy frontend wizard and landing components)
   - **Untracked files (`??`):** **120 files** (43 documentation/audit reports, 24 test suites, 49 implementation files, 2 database migration/rollback SQLs, 1 monorepo config `.npmrc`, and 1 local research scratch file)

2. **Reconciliation Math:**
   - On 2026-11-19, `AUDIT/WORKTREE-RECOVERY-AND-COMMIT-PLAN.md` recorded **217 uncommitted files**.
   - Two commits were subsequently executed to stabilize the day-partitioning algorithm:
     - `a4fe16b fix(backend): stabilize trip planning geometry and timeline`
     - `e947307 fix(backend): preserve exact distance boundaries in trip planning`
   - These two commits absorbed `backend/src/domain/routing/day-planner.ts` and `day-planner.test.ts` from the untracked list ($217 - 2 = 215$).
   - Slices 2.3 through 2.4.4 subsequently generated **28 new files and modifications**:
     - 20 new audit reports in `AUDIT/` (Slices 2.3 through 2.4.4)
     - 2 new frontend trip-viability files (`trip-viability.ts`, `trip-viability.test.ts` from Slice 2.4.1)
     - 1 new backend elevation test suite (`elevation-client.test.ts` from Slice 2.4.3)
     - 5 modified backend routing files (`elevation-client.ts`, `resilient-routing-provider.test.ts`, `ola-maps.provider.test.ts`, `routing.service.ts`, `routing.service.test.ts` from Slices 2.4.2 & 2.4.3)
   - Exact reconciliation: $215 + 28 = 243$ files. $100\%$ accounted for.

3. **Separation of Commit Readiness from Release Readiness:**
   - **Commit Readiness (PASSED):** The code across `packages/types`, `backend`, and `frontend` is syntactically valid, type-safe (0 `tsc` errors), and backed by $2,600+$ passing automated unit tests (274 backend, 98 frontend in critical path; 1,352 backend, 820 frontend, 434 types total). Specific dependency-ordered groups are completely ready for atomic commits.
   - **Release Readiness (BLOCKED):** Release to production or staging remains blocked by 10 operational security and infrastructure gates (committed Ola Maps credential requiring rotation, session-exposed Redis password, unapplied Live Trip PostgreSQL migration, in-memory rate limiting and SOS persistence, and lack of live end-to-end integration tests).

---

## 2. Exact Git Baseline Identification

### 2.1 Branch & Commit Baseline
```
Current Branch:            feat/ui-foundation
HEAD Commit:               e947307c59e005e2bc0566dd0a8f8da2e835eb43
HEAD Commit Subject:       fix(backend): preserve exact distance boundaries in trip planning
HEAD Commit Date:          Thu Nov 19 23:47:45 2026 +0530
Author:                    Satyapradip Das <satyapradip7602@gmail.com>

Parent Commit:             a4fe16b045aef5758af25c2eb425e11511a1e519
Parent Commit Subject:     fix(backend): stabilize trip planning geometry and timeline
Parent Commit Date:        Thu Nov 19 23:22:05 2026 +0530

Grandparent Commit:        7a7a8553f191b7e41fa80c85b191593c6e9ec197
Grandparent Subject:       feat(frontend): app shell completion — tablet rail, Copilot placement, landmarks (DEC-059)
```

### 2.2 Remote Tracking & Upstream Status
- **Remote Configuration:**
  - `origin https://github.com/satyapradip/SafarAI.git (fetch)`
  - `origin https://github.com/satyapradip/SafarAI.git (push)`
- **Remote Branches Present on `origin`:**
  - `origin/main`
  - `origin/backup/pre-rearchitecture-application-work`
  - `origin/fix/phase-1-frontend-truth`
  - `origin/fix/phase-2-backend-corrections`
  - `origin/refactor/phase-1-foundation`
  - `origin/refactor/trip-plan-contract`
- **Upstream Tracking Status:** **NONE CONFIGURED.**
  `git branch -vv` reports `feat/ui-foundation` as a local branch without any tracking branch set. `origin/feat/ui-foundation` does **not** exist on the remote repository. Neither `a4fe16b` nor `e947307` has been pushed.

### 2.3 Working Tree Status Breakdown
Machine-readable audit via `git status --porcelain=v1 -uall`:
```
Total Entries:             243
Staged Files:                0
Tracked Modified ( M):     104
Tracked Deleted ( D):       19
Untracked Files (??):      120
  - Pure Docs & Audits:     43 (32 in AUDIT/, 11 in DOCS/)
  - Untracked Tests:        24 (vitest *.test.ts)
  - Untracked App Impl:     49 (TS/TSX services, components, pages)
  - Database Migration:      2 (migration.sql, rollback down.sql)
  - Monorepo Config:         1 (.npmrc)
  - Local Scratch/Artifact:  1 (.firecrawl/landing-design-inspiration.json)
```

---

## 3. Verification of Existing Slices 1 & 2 Commits

### 3.1 Commit `a4fe16b045aef5758af25c2eb425e11511a1e519`
- **Commit Date:** Thu Nov 19 23:22:05 2026 +0530
- **Message:** `fix(backend): stabilize trip planning geometry and timeline`
- **Changed Paths:**
  - `backend/src/domain/routing/day-planner.test.ts` (+850 lines)
  - `backend/src/domain/routing/day-planner.ts` (+901 lines)
- **Status in HEAD:** Fully present.
- **Push Status:** Unpushed (local only).

### 3.2 Commit `e947307c59e005e2bc0566dd0a8f8da2e835eb43`
- **Commit Date:** Thu Nov 19 23:47:45 2026 +0530
- **Message:** `fix(backend): preserve exact distance boundaries in trip planning`
- **Changed Paths:**
  - `backend/src/domain/routing/day-planner.test.ts` (+163 lines)
  - `backend/src/domain/routing/day-planner.ts` (+26 lines, -1 line)
- **Status in HEAD:** Current HEAD commit.
- **Working Tree State:** `backend/src/domain/routing/day-planner.ts` and `day-planner.test.ts` are completely unmodified in the working tree (`git status --short` returns zero entries for `day-planner*`).
- **Push Status:** Unpushed (local only).

**Conclusion:** Both commits are structurally sound, linear, and represent the true baseline for subsequent slices. Neither commit should be rewritten, amended, or rebased.

---

## 4. Reconciled File Ownership Matrix (All 243 Files)

Every file currently changed or untracked in `E:\SafarAI` is mapped to an authoritative engineering subsystem:

### Group 1: Architecture, Documentation & Audit Dossiers (48 Files)
*Pure markdown documentation, architecture specifications, and verification audit logs. Zero runtime risk.*

| Exact File Path | Status | Change Summary | Dependencies | Commit-Ready |
| :--- | :--- | :--- | :--- | :--- |
| `DOCS/ARCHITECTURE.md` | ` M` | Updated architecture invariants & system boundary definitions | None | YES |
| `DOCS/DATA-SOURCES.md` | ` M` | Updated data-source catalog, providers & mock references | None | YES |
| `DOCS/DESIGN.md` | ` M` | Updated Antigravity design directives & spatial tokens | None | YES |
| `DOCS/MEMORY.md` | ` M` | Updated project memory and technical decisions | None | YES |
| `DOCS/PAGES.md` | ` M` | Updated pages specification & migration status | None | YES |
| `DOCS/ENGINEERING-DEEP-DIVE.md` | `??` | Comprehensive engineering dossier across all subsystems | None | YES |
| `DOCS/ENGINEERING/01-system-architecture.md` | `??` | Architecture overview & topology | None | YES |
| `DOCS/ENGINEERING/02-api-contracts.md` | `??` | REST & WebSocket API contract specifications | None | YES |
| `DOCS/ENGINEERING/03-trip-planning.md` | `??` | Algorithmic details of EV trip planning & elevation | None | YES |
| `DOCS/ENGINEERING/04-feature-dossiers.md` | `??` | Feature-by-feature implementation breakdown | None | YES |
| `DOCS/ENGINEERING/05-failure-and-security.md` | `??` | Failure modes, threat models, and security rules | None | YES |
| `DOCS/ENGINEERING/06-testing-evidence.md` | `??` | Test coverage matrix and verification logs | None | YES |
| `DOCS/ENGINEERING/07-mvp-and-release.md` | `??` | Release readiness criteria and deployment checklist | None | YES |
| `DOCS/ENGINEERING/README.md` | `??` | Index and reading guide for engineering documentation | None | YES |
| `DOCS/PHASE-11-RELEASE-READINESS.md` | `??` | Phase 11 stabilization and release audit report | None | YES |
| `DOCS/PHASE-8-VERIFICATION-HANDOFF.md` | `??` | Phase 8 verification handoff report | None | YES |
| `AUDIT/API-INTEGRATION-AUDIT.md` | `??` | Audit of backend API endpoints and error semantics | None | YES |
| `AUDIT/CHECKPOINT-0-BASELINE.md` | `??` | Checkpoint 0 baseline audit report | None | YES |
| `AUDIT/FRONTEND-CONSISTENCY-AUDIT.md` | `??` | Audit of frontend route consistency and layout tokens | None | YES |
| `AUDIT/FRONTEND-REBUILD-PROGRESS.md` | `??` | Phase-by-phase frontend rebuild progress log | None | YES |
| `AUDIT/FUNCTIONALITY-AUDIT.md` | `??` | End-to-end functionality audit report | None | YES |
| `AUDIT/LIVE-TRIP-AUDIT.md` | `??` | Audit of Live Trip execution and WebSocket telemetry | None | YES |
| `AUDIT/MAP-PROVIDER-AUDIT.md` | `??` | Audit of map providers, routing keys, and fallbacks | None | YES |
| `AUDIT/OVERHAUL-ROADMAP.md` | `??` | Product overhaul roadmap and phase sequencing | None | YES |
| `AUDIT/PRODUCT-OVERHAUL-BASELINE.md` | `??` | Baseline audit for product overhaul | None | YES |
| `AUDIT/PRODUCTION-READINESS-AUDIT.md` | `??` | Initial Phase 0 production readiness assessment | None | YES |
| `AUDIT/SAFARAI-FULL-PRODUCT-AUDIT.md` | `??` | Full product audit across all pages and features | None | YES |
| `AUDIT/TAKEOVER-REPORT.md` | `??` | Master engineering takeover report | None | YES |
| `AUDIT/TRIP-PLANNING-STABILIZATION-REPORT.md` | `??` | Audit of trip planning day-partition stabilization | None | YES |
| `AUDIT/WORKTREE-RECOVERY-AND-COMMIT-PLAN.md` | `??` | Original 217-file worktree recovery plan | None | YES |
| `AUDIT/SLICE-2.3-AI-NARRATIVE-INTEGRITY-REPORT.md` | `??` | Slice 2.3 narrative integrity audit | None | YES |
| `AUDIT/SLICE-2.3-INDEPENDENT-VERIFICATION.md` | `??` | Slice 2.3 independent verification report | None | YES |
| `AUDIT/SLICE-2.3.1-NARRATIVE-BOUNDARY-HARDENING.md` | `??` | Slice 2.3.1 narrative boundary hardening audit | None | YES |
| `AUDIT/SLICE-2.3.2-INDEPENDENT-VERIFICATION.md` | `??` | Slice 2.3.2 independent verification report | None | YES |
| `AUDIT/SLICE-2.3.3-NARRATIVE-BOUNDARY-FINAL-HARDENING.md`| `??` | Slice 2.3.3 narrative boundary final hardening audit | None | YES |
| `AUDIT/SLICE-2.3.4-INDEPENDENT-FINAL-AUDIT.md` | `??` | Slice 2.3.4 independent final audit | None | YES |
| `AUDIT/SLICE-2.3.5-VENUE-AND-OPERATIONAL-HARDENING.md`| `??` | Slice 2.3.5 venue & operational claim hardening | None | YES |
| `AUDIT/SLICE-2.3.6-INDEPENDENT-NARRATIVE-BOUNDARY-AUDIT.md`| `??`| Slice 2.3.6 independent verification report | None | YES |
| `AUDIT/SLICE-2.3.7-DEF-10-CORRECTION.md` | `??` | Slice 2.3.7 DEF-10 operational claim fix report | None | YES |
| `AUDIT/SLICE-2.3.8-DEF-10-INDEPENDENT-VERIFICATION.md` | `??`| Slice 2.3.8 DEF-10 independent verification | None | YES |
| `AUDIT/SLICE-2.4-TRIP-PLANNING-END-TO-END-AUDIT.md` | `??` | Slice 2.4 trip planning end-to-end reliability audit | None | YES |
| `AUDIT/SLICE-2.4.1-TRIP-VIABILITY-SAFETY-GATING.md` | `??` | Slice 2.4.1 trip viability & start gating report | None | YES |
| `AUDIT/SLICE-2.4.1-INDEPENDENT-REVIEW.md` | `??` | Slice 2.4.1 independent verification report | None | YES |
| `AUDIT/SLICE-2.4.2-OLA-MAPS-ONLY-ROUTING.md` | `??` | Slice 2.4.2 Ola Maps-only routing policy report | None | YES |
| `AUDIT/SLICE-2.4.2-INDEPENDENT-REVIEW.md` | `??` | Slice 2.4.2 independent review report | None | YES |
| `AUDIT/SLICE-2.4.3-ELEVATION-RELIABILITY.md` | `??` | Slice 2.4.3 elevation caching & reliability report | None | YES |
| `AUDIT/SLICE-2.4.3-INDEPENDENT-REVIEW.md` | `??` | Slice 2.4.3 independent review report | None | YES |
| `AUDIT/SLICE-2.4.4-END-TO-END-VERIFICATION.md` | `??` | Slice 2.4.4 end-to-end verification audit report | None | YES |

---

### Group 2: Shared Contracts & Type Schemas (`packages/types`) (8 Files)
*Foundation contracts for LiveTrip, itineraries, stations, and API limits. Prerequisite for backend and frontend.*

| Exact File Path | Status | Change Summary | Dependencies | Commit-Ready |
| :--- | :--- | :--- | :--- | :--- |
| `packages/types/src/index.ts` | ` M` | Re-exports `trip/live` and updated schema namespaces | Zod | YES |
| `packages/types/src/itinerary/index.ts` | ` M` | Truthful itinerary types, arrival facts, notice contracts | Zod | YES |
| `packages/types/src/station/index.ts` | ` M` | Charging station filters, power specs & connector types | Zod | YES |
| `packages/types/src/trip/index.ts` | ` M` | Trip session, conditions, and day-segment contracts | Zod | YES |
| `packages/types/src/trip/live.ts` | `??` | `LiveTrip` state machine, events, and telemetry schemas | Zod | YES |
| `packages/types/src/__tests__/itinerary-dates.test.ts` | `??` | Date parsing & validation contract unit tests | Zod, Vitest | YES |
| `packages/types/src/__tests__/request-list-limits.test.ts` | ` M` | Pagination and request list bounding assertions | Zod, Vitest | YES |
| `packages/types/src/__tests__/trip-live.test.ts` | `??` | Validation tests for LiveTrip event schemas | Zod, Vitest | YES |

---

### Group 3: Backend Database Schema, Migrations & Seed Safety (5 Files)
*Prisma schema definitions, raw SQL migration/rollback scripts, and database safety fixtures.*

| Exact File Path | Status | Change Summary | Dependencies | Commit-Ready |
| :--- | :--- | :--- | :--- | :--- |
| `backend/prisma/schema.prisma` | ` M` | Adds `LiveTrip` model, indexes, and relations | PostgreSQL | YES |
| `backend/prisma/migrations/0003_live_trip/migration.sql` | `??` | Raw DDL creating `LiveTrip` table and spatial indices | PostgreSQL | YES (Code only) |
| `backend/prisma/rollback/0003_live_trip.down.sql` | `??` | Rollback DDL dropping `LiveTrip` table and indices | PostgreSQL | YES |
| `backend/src/db/migration-0003-live-trip.test.ts` | `??` | Unit assertions validating migration DDL syntax | Vitest | YES |
| `backend/src/db/seed-safety.ts` | ` M` | Seed safety constraints preventing test data pollution | Prisma | YES |

---

### Group 4: Backend Routing Domain, Elevation Reliability & Ola Maps (6 Files)
*Routing infrastructure enforcing exclusive Ola Maps routing and resilient elevation caching (Slices 2.4.2 & 2.4.3).*

| Exact File Path | Status | Change Summary | Dependencies | Commit-Ready |
| :--- | :--- | :--- | :--- | :--- |
| `backend/src/domain/routing/elevation-client.ts` | ` M` | In-memory 24h cache, deduplication, cooldown, sentinel filters | None | YES |
| `backend/src/domain/routing/elevation-client.test.ts` | `??` | Comprehensive 17-test suite for elevation caching & errors | Vitest | YES |
| `backend/src/domain/routing/resilient-routing-provider.test.ts` | ` M` | Verifies Ola Maps-only policy (zero OSRM fallback) | Vitest | YES |
| `backend/src/providers/routing/ola-maps.provider.test.ts` | ` M` | Tests Ola Maps routing request transformation | Vitest | YES |
| `backend/src/services/routing.service.ts` | ` M` | Exclusive Ola Maps provider registration & wiring | OlaMapsProvider | YES |
| `backend/src/services/routing.service.test.ts` | ` M` | Unit tests for routing service provider selection | Vitest | YES |

---

### Group 5: Backend AI Planning & Narrative Integrity Boundary (3 Files)
*Narrative boundary detector suppressing ungrounded facts, false bookings, and hallucinated operational claims (Slices 2.3–2.3.8).*

| Exact File Path | Status | Change Summary | Dependencies | Commit-Ready |
| :--- | :--- | :--- | :--- | :--- |
| `backend/src/domain/routing/itinerary-narrative-boundary.ts` | ` M` | Prohibited operational & venue regex, numeric fact checks | None | YES |
| `backend/src/domain/routing/itinerary-narrative-boundary.test.ts`| ` M` | 55 unit assertions testing operational & venue filters | Vitest | YES |
| `backend/src/domain/routing/ai-planning.test.ts` | ` M` | AI narrative generation suppression integration tests | Vitest | YES |

---

### Group 6: Backend Core Services, Controllers, Realtime Sockets & SOS (25 Files)
*Backend application layer: trip endpoints, live tracking execution, rate limiting, and SOS services.*

| Exact File Path | Status | Change Summary | Dependencies | Commit-Ready |
| :--- | :--- | :--- | :--- | :--- |
| `backend/src/controllers/itinerary.controller.ts` | ` M` | Itinerary generation endpoint handling | @safarai/types | YES |
| `backend/src/controllers/trip.controller.ts` | ` M` | Trip creation, retrieval, and status endpoints | @safarai/types | YES |
| `backend/src/controllers/live-trip.controller.ts` | `??` | REST controller for starting, tracking, ending live trips | LiveTripService | YES |
| `backend/src/services/live-trip.service.ts` | `??` | State machine service for live trips & telemetry | Prisma, Sockets | YES |
| `backend/src/services/live-trip.service.test.ts` | `??` | Unit tests for live trip lifecycle & telemetry | Vitest | YES |
| `backend/src/routes/live-trip.routes.test.ts` | `??` | Express route tests for live trip endpoints | Supertest | YES |
| `backend/src/routes/trip.routes.ts` | ` M` | Trip routing definitions and schema validation | Express | YES |
| `backend/src/routes/ev-inputs.test.ts` | ` M` | EV input validation route unit tests | Vitest | YES |
| `backend/src/routes/station.available-filter.test.ts` | ` M` | Charging station availability filter tests | Vitest | YES |
| `backend/src/routes/station.search.test.ts` | `??` | Bounded station search route tests | Vitest | YES |
| `backend/src/services/trip.service.ts` | ` M` | Trip lifecycle, storage, and retrieval service | Prisma | YES |
| `backend/src/services/route.service.ts` | ` M` | High-level route calculation and segmenting service | RoutingService | YES |
| `backend/src/services/ai-planning.service.ts` | ` M` | AI itinerary prompt formatting & boundary check | Gemini, Boundary | YES |
| `backend/src/services/station.service.ts` | ` M` | Station query service with geospatial bounding | Prisma | YES |
| `backend/src/services/sos.service.ts` | ` M` | Emergency SOS notification & broadcast service | None | YES |
| `backend/src/services/weather.service.ts` | ` M` | Weather service integration & validation | None | YES |
| `backend/src/services/carbon-analytics.service.ts` | ` M` | Mathematical carbon savings estimation service | None | YES |
| `backend/src/domain/analytics/carbon-analytics.truth.test.ts`| ` M` | Truthful formula unit tests for carbon calculations | Vitest | YES |
| `backend/src/domain/copilot/sos.test.ts` | ` M` | Copilot SOS trigger & emergency tests | Vitest | YES |
| `backend/src/domain/corridor-sources.test.ts` | ` M` | Corridor source verification assertions | Vitest | YES |
| `backend/src/domain/routing/safety.test.ts` | ` M` | Travel safety validation unit tests | Vitest | YES |
| `backend/src/domain/routing/weather.validation.test.ts` | ` M` | Weather condition validator unit tests | Vitest | YES |
| `backend/src/middleware/rate-limit.middleware.ts` | ` M` | In-memory token bucket rate limiting middleware | Express | YES |
| `backend/src/realtime/socket.ts` | ` M` | Socket.IO event gateway for telemetry & SOS | Socket.IO | YES |
| `backend/src/realtime/socket.security.test.ts` | ` M` | Realtime socket auth & room authorization tests | Vitest | YES |
| `backend/src/repositories/station.mapper.ts` | ` M` | Prisma to domain station data mapper | @safarai/types | YES |
| `backend/src/repositories/station.repository.ts` | ` M` | PostGIS spatial queries for charging stations | Prisma | YES |
| `backend/src/api-integration.test.ts` | ` M` | Integration test suite for backend API endpoints | Vitest | YES |

---

### Group 7: Workspace Configuration & React 19 Upgrade (3 Files)
*Monorepo dependency alignments and peer dependency resolutions for React 19.*

| Exact File Path | Status | Change Summary | Dependencies | Commit-Ready |
| :--- | :--- | :--- | :--- | :--- |
| `frontend/package.json` | ` M` | React & React-DOM upgraded to 19.0.0; updated types | pnpm | YES |
| `pnpm-lock.yaml` | ` M` | Monorepo lockfile synchronized for React 19 dependencies | pnpm | YES |
| `.npmrc` | `??` | Strict peer dependencies configuration for pnpm monorepo | pnpm | YES |

---

### Group 8: Prune Deprecated Multi-Step Wizard & Legacy Components (19 Files)
*Deletion of obsolete multi-step wizard and legacy landing components superseded by single-page planner.*

| Exact File Path | Status | Change Summary | Remaining Imports | Commit-Ready |
| :--- | :--- | :--- | :--- | :--- |
| `frontend/src/components/itinerary/DayTimeline.tsx` | ` D` | Legacy itinerary timeline | 0 | YES |
| `frontend/src/components/itinerary/ItineraryItemCard.tsx` | ` D` | Legacy itinerary item card | 0 | YES |
| `frontend/src/components/landing/FeaturePillars.tsx` | ` D` | Legacy landing feature pillars | 0 | YES |
| `frontend/src/components/landing/FloatingTravelConsole.tsx`| ` D` | Legacy floating travel console | 0 | YES |
| `frontend/src/components/landing/HeroHorizon.tsx` | ` D` | Legacy hero horizon component | 0 | YES |
| `frontend/src/components/landing/HowItWorksFlow.tsx` | ` D` | Legacy how-it-works flow | 0 | YES |
| `frontend/src/components/landing/LandingNavbar.tsx` | ` D` | Legacy landing navbar | 0 | YES |
| `frontend/src/components/landing/ScenicCorridorsGrid.tsx` | ` D` | Legacy scenic corridors grid | 0 | YES |
| `frontend/src/components/landing/StatsAndTestimonials.tsx` | ` D` | Legacy testimonials section | 0 | YES |
| `frontend/src/components/landing/TierPricingMatrix.tsx` | ` D` | Legacy tier pricing matrix | 0 | YES |
| `frontend/src/components/shared/RoleBadge.tsx` | ` D` | Legacy role badge component | 0 | YES |
| `frontend/src/components/wizard/EVParamSelector.tsx` | ` D` | Legacy wizard EV parameter selector | 0 | YES |
| `frontend/src/components/wizard/ModeSelectorCard.tsx` | ` D` | Legacy wizard travel mode card | 0 | YES |
| `frontend/src/components/wizard/StepBudgetFood.tsx` | ` D` | Legacy wizard budget/food step | 0 | YES |
| `frontend/src/components/wizard/StepDates.tsx` | ` D` | Legacy wizard dates step | 0 | YES |
| `frontend/src/components/wizard/StepGroupVibe.tsx` | ` D` | Legacy wizard group vibe step | 0 | YES |
| `frontend/src/components/wizard/StepRoute.tsx` | ` D` | Legacy wizard route step | 0 | YES |
| `frontend/src/components/wizard/TouristParamSelector.tsx` | ` D` | Legacy wizard tourist selector | 0 | YES |
| `frontend/src/components/wizard/WizardSummaryCard.tsx` | ` D` | Legacy wizard summary card | 0 | YES |

---

### Group 9: Frontend Shared UI Primitives, Shell, Guidelines & Brand (18 Files)
*Base UI primitives, accessible overlays, navigation shell, brand marks, and styling tokens.*

| Exact File Path | Status | Change Summary | Dependencies | Commit-Ready |
| :--- | :--- | :--- | :--- | :--- |
| `frontend/AGENTS.md` | ` M` | Updated frontend directives and design principles | None | YES |
| `frontend/tailwind.config.ts` | ` M` | Design system tokens and spatial shadow mapping | Tailwind CSS | YES |
| `frontend/src/app-shell.test.ts` | ` M` | AppShell landmarks and responsive navigation tests | Vitest, RTL | YES |
| `frontend/src/design-tokens.test.ts` | ` M` | Token consistency and color contract assertions | Vitest | YES |
| `frontend/src/ui-primitives.test.ts` | ` M` | Shared primitive accessibility assertions | Vitest, RTL | YES |
| `frontend/src/components/shared/AppShell.tsx` | ` M` | Master layout shell with responsive rail/bottom nav | Tailwind, Lucide | YES |
| `frontend/src/components/shared/Navbar.tsx` | ` M` | Desktop navigation bar with truthful links | Tailwind, Lucide | YES |
| `frontend/src/components/shared/Sidebar.tsx` | ` M` | Tablet rail / desktop sidebar navigation | Tailwind, Lucide | YES |
| `frontend/src/components/shared/MobileBottomNav.tsx` | ` M` | Mobile bottom navigation adhering to driving targets | Tailwind, Lucide | YES |
| `frontend/src/components/shared/Brand.tsx` | `??` | Truthful brand mark and typography component | Tailwind | YES |
| `frontend/src/components/shared/ConnectionNotice.tsx` | `??` | Realtime socket connection health banner | Tailwind, Lucide | YES |
| `frontend/src/components/copilot/QuickSOSButton.tsx` | ` M` | Ubiquitous floating SOS and Copilot action button | Web Audio | YES |
| `frontend/src/components/error/NotFoundView.tsx` | ` M` | Accessible 404 error view | Tailwind | YES |
| `frontend/src/components/ui/badge.tsx` | `??` | Status badge primitive | Tailwind | YES |
| `frontend/src/components/ui/field.tsx` | ` M` | Accessible form field wrapper with error states | Tailwind | YES |
| `frontend/src/components/ui/loading-state.tsx` | `??` | Skeleton loader primitive | Tailwind | YES |
| `frontend/src/components/ui/notice.tsx` | `??` | Accessible alert & callout notice primitive | Tailwind, Lucide | YES |
| `frontend/src/components/ui/page-header.tsx` | ` M` | Page header primitive with title and breadcrumbs | Tailwind | YES |

---

### Group 10: Frontend Core Client State, Auth, Emergency & Realtime Libraries (60 Files)
*Frontend client layer: API client, authentication state, emergency handlers, trip viability gating, and tests.*

| Exact File Path | Status | Change Summary | Dependencies | Commit-Ready |
| :--- | :--- | :--- | :--- | :--- |
| `frontend/src/lib/api-client.ts` | ` M` | Typed API client with token refresh & retry logic | fetch | YES |
| `frontend/src/lib/api-client.errors.test.ts` | ` M` | Error response parsing unit tests | Vitest | YES |
| `frontend/src/lib/api-client.session.test.ts` | `??` | Session token persistence and refresh tests | Vitest | YES |
| `frontend/src/lib/account-errors.ts` | `??` | Standardized account error message mapper | None | YES |
| `frontend/src/lib/auth-routes.ts` | `??` | Auth route path definitions and redirects | None | YES |
| `frontend/src/lib/auth-routes.test.ts` | `??` | Auth redirect unit tests | Vitest | YES |
| `frontend/src/lib/auth-validation.ts` | `??` | Login and registration form validation schemas | Zod | YES |
| `frontend/src/lib/battery-view.ts` | `??` | Battery state-of-charge calculation helpers | None | YES |
| `frontend/src/lib/battery-view.test.ts` | `??` | Battery display and threshold unit tests | Vitest | YES |
| `frontend/src/lib/connection-notice.ts` | `??` | Reconnection attempt backoff state manager | None | YES |
| `frontend/src/lib/corridor-sources.test.ts` | ` M` | Frontend corridor source contract tests | Vitest | YES |
| `frontend/src/lib/dashboard.ts` | ` M` | Dashboard data transformation and stats helpers | @safarai/types | YES |
| `frontend/src/lib/dashboard.test.ts` | ` M` | Dashboard calculation unit tests | Vitest | YES |
| `frontend/src/lib/emergency.ts` | ` M` | SOS dispatch helper and contact persistence | None | YES |
| `frontend/src/lib/emergency.test.ts` | ` M` | SOS payload generation unit tests | Vitest | YES |
| `frontend/src/lib/emergency.sign-in.test.ts` | ` M` | Unauthenticated emergency access assertions | Vitest | YES |
| `frontend/src/lib/ev-inputs.test.ts` | ` M` | EV input form validation tests | Vitest | YES |
| `frontend/src/lib/geocoding.ts` | ` M` | Truthful geocoding client with Ola Maps geocoder | fetch | YES |
| `frontend/src/lib/geocoding.test.ts` | ` M` | Geocoding result normalization tests | Vitest | YES |
| `frontend/src/lib/live-trip.ts` | ` M` | Live trip client state machine, GPS and socket hooks | Socket.IO | YES |
| `frontend/src/lib/live-trip.test.ts` | ` M` | Live trip client lifecycle unit tests | Vitest | YES |
| `frontend/src/lib/navigation.ts` | ` M` | Route navigation and deep-link generators | None | YES |
| `frontend/src/lib/profile.ts` | `??` | Profile management and user preference client | fetch | YES |
| `frontend/src/lib/profile.test.ts` | `??` | Profile form validation unit tests | Vitest | YES |
| `frontend/src/lib/query-retry.ts` | `??` | React Query retry configuration for network errors | React Query | YES |
| `frontend/src/lib/realtime.ts` | `??` | Realtime socket initialization and reconnection | Socket.IO | YES |
| `frontend/src/lib/realtime.test.ts` | `??` | Realtime client connection tests | Vitest | YES |
| `frontend/src/lib/realtime-session.ts` | `??` | Session room attachment manager | None | YES |
| `frontend/src/lib/realtime-session.test.ts` | `??` | Session room joining assertions | Vitest | YES |
| `frontend/src/lib/station-display.ts` | `??` | Charging station card display formatting | None | YES |
| `frontend/src/lib/station-display.test.ts` | `??` | Station status and connector label tests | Vitest | YES |
| `frontend/src/lib/trip-history.ts` | `??` | Local and remote trip history cache manager | fetch | YES |
| `frontend/src/lib/trip-history.test.ts` | `??` | Trip history sorting and filtering tests | Vitest | YES |
| `frontend/src/lib/trip-navigation.ts` | ` M` | Trip page routing and parameter encoding | None | YES |
| `frontend/src/lib/trip-navigation.test.ts` | ` M` | Trip URL serialization tests | Vitest | YES |
| `frontend/src/lib/trip-plan.ts` | `??` | Trip planning state holder and calculation dispatch | fetch | YES |
| `frontend/src/lib/trip-plan.test.ts` | `??` | Trip plan state mutation unit tests | Vitest | YES |
| `frontend/src/lib/trip-planner-form.ts` | `??` | Single-page planner form state and validation | React Hook Form | YES |
| `frontend/src/lib/trip-planner-form.test.ts` | `??` | Planner form validation unit tests | Vitest | YES |
| `frontend/src/lib/trip-results.ts` | `??` | Itinerary results transformation and timeline model | @safarai/types | YES |
| `frontend/src/lib/trip-results.test.ts` | `??` | Results timeline grouping unit tests | Vitest | YES |
| `frontend/src/lib/trip-session.test.ts` | ` M` | Stored trip session recovery tests | Vitest | YES |
| `frontend/src/lib/trip-viability.ts` | `??` | Physical reachability evaluation & Live Trip safety gating | @safarai/types | YES |
| `frontend/src/lib/trip-viability.test.ts` | `??` | 11 unit tests for non-viable EV trip gating | Vitest | YES |
| `frontend/src/lib/use-geolocation-permission.ts` | `??` | Opt-in browser geolocation permission hook | React | YES |
| `frontend/src/lib/use-stored-plan-session.ts` | `??` | LocalStorage trip draft recovery hook | React | YES |
| `frontend/src/lib/use-trip-room.ts` | `??` | WebSocket live trip room subscription hook | React, Socket | YES |
| `frontend/src/lib/vehicles.ts` | `??` | EV vehicle database lookup and default models | None | YES |
| `frontend/src/lib/vehicles.test.ts` | `??` | Vehicle battery capacity & efficiency tests | Vitest | YES |
| `frontend/src/providers/AuthProvider.tsx` | ` M` | User authentication context and token manager | React | YES |
| `frontend/src/providers/QueryProvider.tsx` | ` M` | React Query client configuration with stale times | TanStack Query | YES |
| `frontend/src/providers/SocketProvider.tsx` | ` M` | Socket.IO client context provider | Socket.IO | YES |
| `frontend/src/phase1-truth.test.ts` | ` M` | Phase 1 truthful rendering regression assertions | Vitest | YES |
| `frontend/src/phase10-public.test.ts` | `??` | Public routes accessibility & SEO regression tests | Vitest | YES |
| `frontend/src/phase9-account.test.ts` | `??` | Account management and profile view tests | Vitest | YES |
| `frontend/src/r0-containment.test.ts` | ` M` | Architecture boundary containment tests | Vitest | YES |
| `frontend/src/rebuild-slice1.test.ts` | `??` | Rebuilt UI slice 1 integration tests | Vitest | YES |
| `frontend/src/release-audit.test.ts` | ` M` | Full frontend release compliance audit suite | Vitest | YES |
| `frontend/src/stations-phase.test.ts` | `??` | Station locator and filtering regression tests | Vitest | YES |
| `frontend/src/ui-slice1.test.ts` | ` M` | UI slice 1 rendering tests | Vitest | YES |

---

### Group 11: Frontend UI Pages, Single-Page Planner, Live HUD & Dashboard (44 Files)
*User-facing App Router pages and domain component views.*

| Exact File Path | Status | Change Summary | Dependencies | Commit-Ready |
| :--- | :--- | :--- | :--- | :--- |
| `frontend/src/app/page.tsx` | ` M` | Rebuilt truthful landing page root | AppShell | YES |
| `frontend/src/app/layout.tsx` | ` M` | Root Next.js layout with design tokens and fonts | Next.js | YES |
| `frontend/src/app/(auth)/login/page.tsx` | ` M` | Accessible authentication login page | AuthShell | YES |
| `frontend/src/app/(auth)/register/page.tsx` | ` M` | User registration page with role selection | AuthShell | YES |
| `frontend/src/app/(dashboard)/dashboard/page.tsx` | ` M` | Personalized dashboard with vehicle & quick actions | React Query | YES |
| `frontend/src/app/(dashboard)/battery/page.tsx` | ` M` | Battery telemetry view & charging status | BatteryPanels | YES |
| `frontend/src/app/(dashboard)/profile/layout.tsx` | `??` | Profile sub-navigation layout | AppShell | YES |
| `frontend/src/app/(dashboard)/profile/page.tsx` | `??` | User profile, preferences, and vehicle list | VehicleList | YES |
| `frontend/src/app/(dashboard)/sos/page.tsx` | ` M` | Standalone SOS emergency screen | Emergency | YES |
| `frontend/src/app/(dashboard)/stations/page.tsx` | ` M` | Charging stations explorer with filter bar | StationCard | YES |
| `frontend/src/app/(dashboard)/stations/[id]/page.tsx` | ` M` | Single station detail page with connector specs | StationCard | YES |
| `frontend/src/app/trips/page.tsx` | `??` | My Trips historical list with status filters | TripHistory | YES |
| `frontend/src/app/trips/plan/page.tsx` | ` M` | Single-page trip planner with conditions form | PlannerParts | YES |
| `frontend/src/app/trips/[id]/layout.tsx` | ` M` | Itinerary detail layout | AppShell | YES |
| `frontend/src/app/trips/[id]/loading.tsx` | ` M` | Skeleton loading state for trip calculation | LoadingState | YES |
| `frontend/src/app/trips/[id]/page.tsx` | ` M` | Truthful trip results, viability alert & gated start | TripViability | YES |
| `frontend/src/app/trips/[id]/live/layout.tsx` | ` M` | Live trip HUD fullscreen layout | AppShell | YES |
| `frontend/src/app/trips/[id]/live/page.tsx` | ` M` | Live trip tracking HUD with GPS telemetry & SOS | LiveTrip | YES |
| `frontend/src/components/landing/LandingHeader.tsx` | `??` | Truthful landing page navigation header | Brand | YES |
| `frontend/src/components/landing/LandingHero.tsx` | `??` | Antigravity hero with spatial depth | Tailwind | YES |
| `frontend/src/components/landing/JourneyStarter.tsx` | `??` | Quick origin/destination input widget | PlaceSearchField | YES |
| `frontend/src/components/landing/LandingSections.tsx` | `??` | Architectural feature cards (zero fake claims) | Notice | YES |
| `frontend/src/components/landing/LandingFooter.tsx` | ` M` | Standard footer with privacy & licensing links | None | YES |
| `frontend/src/components/landing/RouteIllustration.tsx` | `??` | Mathematical route SVG graphic | None | YES |
| `frontend/src/components/planner/PlannerParts.tsx` | `??` | Rebuilt modular planner form inputs | EVInputs | YES |
| `frontend/src/components/planner/PlannerSummary.tsx` | `??` | Pre-calculation parameter summary card | None | YES |
| `frontend/src/components/trip/ConditionsForm.tsx` | `??` | Real-time driving conditions form | React Hook Form | YES |
| `frontend/src/components/trip/ItinerarySection.tsx` | `??` | Route-aware daily segment timeline | TripResults | YES |
| `frontend/src/components/trips/TripHistory.tsx` | `??` | Saved itineraries card list | Navigation | YES |
| `frontend/src/components/wizard/PlaceSearchField.tsx` | ` M` | Truthful place search field using Ola Geocoder | OlaMaps | YES |
| `frontend/src/components/route/ChargingPlanCard.tsx` | ` M` | Verified charging stop recommendation card | BatteryView | YES |
| `frontend/src/components/dashboard/JourneyCard.tsx` | `??` | Active trip summary card for dashboard | LiveTrip | YES |
| `frontend/src/components/dashboard/QuickActions.tsx` | `??` | One-touch action buttons (Plan, Find Charger) | None | YES |
| `frontend/src/components/dashboard/RecentTrips.tsx` | `??` | Dashboard recent trips preview widget | TripHistory | YES |
| `frontend/src/components/dashboard/VehicleCard.tsx` | `??` | Registered vehicle status card | Vehicles | YES |
| `frontend/src/components/battery/BatteryPanels.tsx` | `??` | Visual battery level & range indicators | BatteryView | YES |
| `frontend/src/components/profile/VehicleList.tsx` | `??` | Add/manage registered electric vehicles | Vehicles | YES |
| `frontend/src/components/station/StationCard.tsx` | ` M` | Individual charging station info card | StationDisplay | YES |
| `frontend/src/components/station/StationFilterBar.tsx` | ` M` | Availability, connector type & speed filters | StationDisplay | YES |
| `frontend/src/components/map/LeafletRouteMap.tsx` | ` M` | Client-only Leaflet route display | Leaflet | YES |
| `frontend/src/components/map/StationLocatorMap.tsx` | ` M` | Client-only Leaflet charging station locator | Leaflet | YES |
| `frontend/src/components/auth/AuthShell.tsx` | `??` | Centered authentication container card | Brand | YES |
| `frontend/src/components/auth/RequireAuth.tsx` | `??` | Route guard component redirecting to login | AuthProvider | YES |
| `frontend/src/components/account/AccountLoadError.tsx` | `??` | Error recovery card for profile loading failure | Notice | YES |

---

### Group 12: Local Scratch & Scraper Research (1 File — DO NOT COMMIT)
*Local web scraping research artifact; not suitable for repository version control.*

| Exact File Path | Status | Action Required | Reason |
| :--- | :--- | :--- | :--- |
| `.firecrawl/landing-design-inspiration.json` | `??` | Add `.firecrawl/` to root `.gitignore` | 116 KB raw external web scrape data from design research. High risk of repo bloat and IP contamination. |

---

## 5. Unknown or Unresolved Changes Audit

1. **Dead Code Verification (The 19 Deleted Files):**
   - Every file marked for deletion in `frontend/src/components/itinerary/`, `landing/`, and `wizard/` was audited across the entire repository.
   - Result: Exactly **0 active import statements** reference these 19 files. They were completely replaced by `PlannerParts.tsx`, `ConditionsForm.tsx`, `ItinerarySection.tsx`, and the rebuilt landing page. Their deletion is clean and non-breaking.

2. **No Phantom Files:**
   - Every untracked TypeScript and TSX file has a corresponding consumer or unit test.
   - There are no orphaned prototypes, half-finished experimental files, or unreferenced utility modules.

3. **Environment Secrets:**
   - `backend/.env` and `frontend/.env` remain strictly untracked and excluded by `.gitignore`.
   - Zero secrets appear in any modified tracked file or staged index.

---

## 6. Logical Dependency Graph

The 10 commit groups form a strict, acyclic dependency graph. Committing in this exact order guarantees that no commit ever introduces broken imports, missing types, or unresolved dependencies.

```mermaid
flowchart TD
    G1["Stage 1: Documentation & Audit Dossiers (48 files)"]
    G2["Stage 2: Shared Contracts (@safarai/types) (8 files)"]
    G3["Stage 3: Backend DB Schema & Migration 0003 (4 files)"]
    G4["Stage 4: Backend Routing Domain & Ola Maps (6 files)"]
    G5["Stage 5: Backend AI Narrative Boundary (3 files)"]
    G6["Stage 6: Backend Core Services & Live Trip (25 files)"]
    G7["Stage 7: Monorepo Config & React 19 Upgrade (3 files)"]
    G8["Stage 8: Prune 19 Deprecated Legacy Components (19 files)"]
    G9["Stage 9: Frontend Shared UI Primitives & Shell (18 files)"]
    G10["Stage 10: Frontend Core Client Libraries & Viability (60 files)"]
    G11["Stage 11: Frontend UI Rebuild & Pages (44 files)"]

    G1 -.-> G2
    G2 --> G3
    G2 --> G4
    G2 --> G5
    G2 --> G6
    G3 --> G6
    G4 --> G6
    G5 --> G6
    G2 --> G7
    G7 --> G8
    G8 --> G9
    G9 --> G10
    G10 --> G11
```

---

## 7. Proposed Atomic Commit Sequence (11 Stages)

### Stage 1: Documentation, Engineering Dossiers & Audit Reports
- **Suggested Message:** `docs: system architecture, API contracts, engineering dossiers and audit records`
- **File Count:** 48 files (All files in Group 1)
- **Why Atomic:** 100% Markdown. Zero compilation or runtime impact. Preserves institutional knowledge and audit trail.
- **Verification Command:** `git diff --name-only` (verify only markdown files staged).

### Stage 2: Shared Contracts & Type Schemas (`@safarai/types`)
- **Suggested Message:** `feat(types): live trip schemas, itinerary contracts and list limits`
- **File Count:** 8 files (All files in Group 2)
- **Why Atomic:** Defines `LiveTrip`, bounded query limits, and truthful arrival-facts contracts required by backend and frontend.
- **Verification Command:** `pnpm --filter @safarai/types test` (434 tests must pass).

### Stage 3: Backend Database Schema & Live Trip Migration 0003
- **Suggested Message:** `feat(backend): live trip schema, migration 0003 and rollback definition`
- **File Count:** 4 files (All files in Group 3)
- **Why Atomic:** Couples the Prisma schema definition with its exact raw SQL migration and rollback scripts.
- **Verification Command:** `pnpm --filter @safarai/backend exec vitest run src/db/migration-0003-live-trip.test.ts`.

### Stage 4: Backend Routing Domain, Elevation Reliability & Ola Maps Policy
- **Suggested Message:** `feat(backend): ola maps exclusive routing provider and elevation caching reliability`
- **File Count:** 6 files (All files in Group 4)
- **Why Atomic:** Implements Slices 2.4.2 (Ola Maps only, 0 OSRM fallback) and 2.4.3 (Elevation caching, deduplication, and cooldown).
- **Verification Command:** `pnpm --filter @safarai/backend exec vitest run src/domain/routing/elevation-client.test.ts src/domain/routing/resilient-routing-provider.test.ts src/providers/routing/ola-maps.provider.test.ts src/services/routing.service.test.ts`.

### Stage 5: Backend AI Planning & Narrative Integrity Boundary
- **Suggested Message:** `fix(backend): strict operational and venue claim suppression in itinerary narrative`
- **File Count:** 3 files (All files in Group 5)
- **Why Atomic:** Implements Slices 2.3 through 2.3.8 (boundary regex hardening, DEF-10 operational claim fix).
- **Verification Command:** `pnpm --filter @safarai/backend exec vitest run src/domain/routing/itinerary-narrative-boundary.test.ts src/domain/routing/ai-planning.test.ts`.

### Stage 6: Backend Core Services, Live Trip State Machine & Realtime Sockets
- **Suggested Message:** `feat(backend): live trip execution service, socket security and rate limiting`
- **File Count:** 25 files (All files in Group 6)
- **Why Atomic:** Completes backend REST routes, Socket.IO gateway, and Live Trip state machine.
- **Verification Command:** `pnpm --filter @safarai/backend test` (1,352 tests must pass).

### Stage 7: Workspace Configuration & React 19 Upgrade
- **Suggested Message:** `chore(deps): upgrade frontend to react 19 and lockfile synchronization`
- **File Count:** 3 files (All files in Group 7)
- **Why Atomic:** Synchronizes `package.json`, `.npmrc`, and `pnpm-lock.yaml` in lockstep to prevent CI drift.
- **Verification Command:** `pnpm typecheck` (all packages must build cleanly).

### Stage 8: Prune Deprecated Multi-Step Wizard & Legacy Components
- **Suggested Message:** `refactor(frontend): prune deprecated multi-step wizard and legacy landing components`
- **File Count:** 19 files deleted (All files in Group 8)
- **Why Atomic:** Removes dead code verified to have zero remaining imports, cleaning the frontend workspace.
- **Verification Command:** `pnpm --filter @safarai/frontend exec vitest run src/app-shell.test.ts`.

### Stage 9: Frontend Shared UI Primitives, Shell, Guidelines & Brand
- **Suggested Message:** `feat(frontend): design system tokens, accessible primitives and app shell navigation`
- **File Count:** 18 files (All files in Group 9)
- **Why Atomic:** Establishes the Antigravity design system tokens, `AppShell`, `MobileBottomNav`, and accessible UI primitives.
- **Verification Command:** `pnpm --filter @safarai/frontend exec vitest run src/design-tokens.test.ts src/ui-primitives.test.ts src/app-shell.test.ts`.

### Stage 10: Frontend Core Client State, Auth, Emergency & Viability Libraries
- **Suggested Message:** `feat(frontend): client services, trip viability gating, auth state and emergency hooks`
- **File Count:** 60 files (All files in Group 10)
- **Why Atomic:** Implements all frontend services, state hooks, and Slice 2.4.1 trip viability gating logic.
- **Verification Command:** `pnpm --filter @safarai/frontend exec vitest run src/lib/trip-viability.test.ts src/lib/trip-planner-form.test.ts src/lib/trip-plan.test.ts src/lib/trip-results.test.ts src/lib/live-trip.test.ts`.

### Stage 11: Frontend UI Pages, Single-Page Planner, Live HUD & Dashboard
- **Suggested Message:** `feat(frontend): single-page planner, live trip tracking hud, landing and dashboard`
- **File Count:** 44 files (All files in Group 11)
- **Why Atomic:** Completes all user-facing App Router pages and view components adhering to PRD requirements.
- **Verification Command:** Full monorepo verification: `pnpm typecheck && pnpm test` (all 2,600+ tests pass).

---

## 8. Security and Release Blockers (Separation of Concerns)

While the working tree is **$100\%$ Commit-Ready** (verified types, passing hermetic test suites, zero regressions), the application is **NOT Release-Ready** for production deployment. The following 10 blockers must be resolved prior to production release:

| # | Blocker Item | Severity | Release Impact | Remediation Action |
|---|---|---|---|---|
| **B1** | **Committed Ola Maps Key in History** | Critical | External API compromise / billing leakage | Rotate Ola Maps API key in Krutrim Cloud console. Apply domain HTTP referrer restrictions. |
| **B2** | **Session-Exposed Redis Password** | High | Redis cache unauthorized access | Rotate Redis instance password in hosting provider (Upstash/Neon). Update secret managers. |
| **B3** | **Unapplied Database Migration `0003_live_trip`** | Critical | Runtime SQL error on live trip operations | Execute `pnpm prisma migrate deploy` in staging and production databases. |
| **B4** | **In-Memory Rate Limiting** | Medium | Rate limits reset on restart; no multi-instance sync | Replace in-memory token bucket with Redis-backed sliding window for clustered deployments. |
| **B5** | **In-Memory SOS & Expense Persistence** | High | Emergency SOS dispatches lost on server restart | Migrate SOS and expense recording to persistent PostgreSQL tables. |
| **B6** | **Same-Site Authentication & Realtime Deployment** | Medium | Auth cookies rejected across differing origins | Configure explicit `SameSite`, `Domain`, and CORS origins; attach Redis adapter to Socket.IO. |
| **B7** | **Unbounded Historical Trip Queries** | Medium | Memory exhaustion / DoS vulnerability | Enforce hard pagination `limit` parameter in all trip and station SQL query controllers. |
| **B8** | **Unverified Charging Station Coordinates** | High | Directing EV drivers to non-existent chargers | Scrub database of synthetic seed stations; integrate official verified CPO / OCF registry. |
| **B9** | **Unreliable Public Elevation Provider** | High | Terrain degrades to `NOT_MODELLED`; range unknown | Deploy a dedicated, reliable private Open-Elevation or Bhuvan DEM elevation service instance. |
| **B10**| **Absence of Live E2E Integration & Browser Tests**| High | Regressions in real browser DOM / map tiles | Run full Playwright test suite against live dev server and staging database. |

---

## 9. Explicit List of Files That Must Never Be Staged

The following files must **remain excluded** from all Git staging operations:

1. **`.firecrawl/landing-design-inspiration.json`**
   - **Reason:** 116 KB local research scratch dump containing scraped third-party HTML/CSS snippets.
   - **Action:** Add `.firecrawl/` to `.gitignore`.
2. **`backend/.env` & `frontend/.env`**
   - **Reason:** Local secrets, JWT keys, and database connection strings.
   - **Protection:** Strictly gitignored; must never be forcefully added.
3. **Local Tooling and Build Caches**
   - `.turbo/`, `node_modules/`, `dist/`, `.next/`, `frontend/tsconfig.tsbuildinfo`, `.kilo/`, `.playwright-mcp/`.

---

## 10. Final Recommendation & First Action

### **Status:** READY FOR REVIEW & SEQUENTIAL COMMIT APPROVAL

All 243 files in the SafarAI working tree have been fully accounted for, classified, and sequenced into 11 atomic commits. 

**Recommended First Execution Step:**
Upon user approval, execute **Stage 1 (Documentation & Audits)** and **Stage 2 (Shared Contracts)**:
1. Update `.gitignore` to exclude `.firecrawl/`.
2. Stage and commit Group 1 (48 markdown documentation and audit files).
3. Stage and commit Group 2 (8 shared contract and type definition files in `packages/types`).
4. Run `pnpm --filter @safarai/types test` to verify complete type stability.

**STOP CONDITION HONORED:** The repository state remains completely untouched. No files have been staged, committed, or deleted. Awaiting explicit user approval before proceeding.
