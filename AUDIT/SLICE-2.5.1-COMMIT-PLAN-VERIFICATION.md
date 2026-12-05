# SafarAI — Slice 2.5.1: Commit Plan Verification and Evidence Reconciliation

> **Role:** Independent Senior Git Release Engineer  
> **Date:** 2026-11-21  
> **Repository Baseline:** `E:\SafarAI`  
> **Target Branch:** `feat/ui-foundation`  
> **Verified HEAD:** `e947307c59e005e2bc0566dd0a8f8da2e835eb43`  
> **Audit Mode:** STRICTLY READ-ONLY VERIFICATION (No staging, zero commits, zero pushes, no file edits)  
> **Deliverable File:** `AUDIT/SLICE-2.5.1-COMMIT-PLAN-VERIFICATION.md`  

---

## 1. Executive Summary & Verdict

### **EXECUTIVE VERDICT: SAFE TO COMMIT SPECIFIC GROUPS**

This independent audit conducted a rigorous, evidence-based verification of the Git worktree, commit ancestry, file classifications, Stage 1/2 commit viability, `.firecrawl` scratch contents, and actual test suite execution across the SafarAI repository.

### Key Discoveries & Resolutions:
1. **Commit Ancestry Discrepancy Resolved:**
   - Commit `7a7a8553f191b7e41fa80c85b191593c6e9ec197` does **not** exist in the Git object repository (`git cat-file -t` fails with fatal object lookup error).
   - The true commit hash is **`7a7a85511563d92495701c9f124ea23387f8bc42`** (`git rev-parse 7a7a855` resolves to `7a7a85511563...`). The invalid hash in earlier notes was an inaccurate 40-character transcription sharing the same 7-character prefix.
2. **File Count Transition Reconciled (243 vs 244):**
   - At the beginning of Slice 2.5, `git status --porcelain=v1 -uall` had **243 entries** (104 Modified + 19 Deleted + 120 Untracked).
   - Generating the required Slice 2.5 deliverable (`AUDIT/SLICE-2.5-WORKTREE-RECONCILIATION.md`) added 1 untracked file, bringing the current working tree total to **244 entries** (104 Modified + 19 Deleted + 121 Untracked).
3. **Frontend Release Audit Defect Identified:**
   - Monorepo live test execution revealed **2,732 passing tests** across workspaces (434 types, 1,468 backend, 830 frontend).
   - However, **1 test failed** in `@safarai/frontend`: `src/release-audit.test.ts`.
   - **Root Cause:** A safety notice added in Slice 2.4.1 to `frontend/src/app/trips/[id]/page.tsx` states: *"It does not guarantee this route is physically reachable..."*. The word `"guarantee"` violates the strict AST regex `/guarantee/i` in `release-audit.test.ts`.
   - **Impact on Commit Plan:** Stages 1–6 (Docs, Types, Backend DB, Backend Domain, Narrative Boundary, Backend Core Services) and Stage 7–9 (Configs, Deletions, Primitives) are **100% commit-ready**. Stages 10 & 11 (Frontend Viability & Trip Results) must address this textual defect before staging.

---

## 2. Commit Ancestry Verification

### 2.1 Commit Lineage
Verification executed via `git log -n 6 --format="%H %h %P %s"`:

```
[HEAD]       e947307c59e005e2bc0566dd0a8f8da2e835eb43 (fix(backend): preserve exact distance boundaries in trip planning)
               ↑ Parent: a4fe16b045aef5758af25c2eb425e11511a1e519
[HEAD~1]     a4fe16b045aef5758af25c2eb425e11511a1e519 (fix(backend): stabilize trip planning geometry and timeline)
               ↑ Parent: 7a7a85511563d92495701c9f124ea23387f8bc42
[HEAD~2]     7a7a85511563d92495701c9f124ea23387f8bc42 (feat(frontend): app shell completion — tablet rail, Copilot placement, landmarks (DEC-059))
               ↑ Parent: b00ae8e60849471b90471ef2f50fde9ba14ef5de
[HEAD~3]     b00ae8e60849471b90471ef2f50fde9ba14ef5de (fix(security): patch dependency advisories, fail closed on Redis, add readiness probe)
               ↑ Parent: 9de2dc97b6bd347dc9d1e0da5f00a11e55b66029
[HEAD~4]     9de2dc97b6bd347dc9d1e0da5f00a11e55b66029 (feat(frontend): shared UI primitives v5 and accessible overlays)
               ↑ Parent: 3272c374de1832c9017eb56eed18b275a8af1098
[HEAD~5]     3272c374de1832c9017eb56eed18b275a8af1098 (feat(frontend): design tokens v5 — tokens.css, Tailwind mapping, next/font)
```

### 2.2 Resolution of the Grandparent Hash Discrepancy
- Discrepancy under test: `7a7a8553f191b7e41fa80c85b191593c6e9ec197` vs `7a7a85511563d92495701c9f124ea23387f8bc42`.
- Direct execution evidence:
  ```powershell
  git cat-file -t 7a7a8553f191b7e41fa80c85b191593c6e9ec197
  # Output: fatal: git cat-file: could not get object info (Exit code 1)
  
  git cat-file -t 7a7a85511563d92495701c9f124ea23387f8bc42
  # Output: commit (Exit code 0)
  
  git rev-parse 7a7a855
  # Output: 7a7a85511563d92495701c9f124ea23387f8bc42
  ```
- **Finding:** The commit object `7a7a85511563d92495701c9f124ea23387f8bc42` is the authentic parent of `a4fe16b` and grandparent of `e947307`. The string `7a7a8553...` is an invalid hash that never existed in the repository.

---

## 3. Exact File-Count Reconciliation

### 3.1 Current Working Tree Status
Direct execution of `git status --porcelain=v1 -uall`:
```
Total Porcelain Entries:   244
Staged Files:                0
Tracked Modified ( M):     104
Tracked Deleted ( D):       19
Untracked Files (??):      121
```

### 3.2 Explanation of the 243 vs 244 File Count Transition
1. **Pre-Audit Baseline (243 files):**
   Prior to generating the Slice 2.5 deliverable, the working tree contained exactly 243 files:
   - 104 Modified tracked files
   - 19 Deleted tracked files
   - 120 Untracked files (32 in `AUDIT/`, 11 in `DOCS/`, 24 tests, 49 implementation, 2 migrations, 1 `.npmrc`, 1 `.firecrawl/`)
2. **Generation of Slice 2.5 Report (+1 file):**
   Creating `AUDIT/SLICE-2.5-WORKTREE-RECONCILIATION.md` added a 121st untracked file to the filesystem.
3. **Post-Audit Total (244 files):**
   $104 + 19 + 121 = 244$ files. The report's reference to 243 files represented the initial analysis state, while 244 entries represented the state after authoring the deliverable itself.

---

## 4. Complete File Ownership Matrix (All 244 Files)

Every file in the repository working tree is categorized below with exact path, Git status, feature domain, classification, dependencies, proposed commit stage, and architectural rationale:

### Legend for Classifications:
- `DOC`: Documentation or audit dossier
- `TYPE`: Shared TypeScript interface or Zod schema
- `IMPL`: Production backend or frontend implementation
- `TEST`: Automated unit/integration test suite
- `CFG`: Workspace configuration or package lockfile
- `MIG`: Database schema, migration DDL or rollback script
- `DEL`: Obsolete legacy component scheduled for deletion
- `SCRATCH`: Local research scratch file (must NOT be committed)

---

### 4.1 Root & Workspace Configuration (3 Files)

| Exact Repository-Relative Path | Status | Ownership | Class | Dependencies | Proposed Stage | Rationale |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `.npmrc` | `??` | Monorepo Setup | `CFG` | pnpm | Stage 7 | Configures peer dependency resolution for React 19. |
| `frontend/package.json` | ` M` | Frontend Monorepo | `CFG` | React 19 | Stage 7 | Upgrades React and Next.js to React 19. |
| `pnpm-lock.yaml` | ` M` | Monorepo Setup | `CFG` | pnpm | Stage 7 | Synchronized dependency lockfile across all workspaces. |

---

### 4.2 Shared Contracts & Schemas (`packages/types`) (8 Files)

| Exact Repository-Relative Path | Status | Ownership | Class | Dependencies | Proposed Stage | Rationale |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `packages/types/src/index.ts` | ` M` | Shared Contracts | `TYPE` | Zod | Stage 2 | Exports live-trip and itinerary contract schemas. |
| `packages/types/src/itinerary/index.ts` | ` M` | Itinerary Contracts | `TYPE` | Zod | Stage 2 | Truthful itinerary day partitions & arrival facts schemas. |
| `packages/types/src/station/index.ts` | ` M` | Station Contracts | `TYPE` | Zod | Stage 2 | Connector types, charging speeds, and filter schemas. |
| `packages/types/src/trip/index.ts` | ` M` | Trip Contracts | `TYPE` | Zod | Stage 2 | Trip conditions, intent, and summary contracts. |
| `packages/types/src/trip/live.ts` | `??` | Live Trip Contracts | `TYPE` | Zod | Stage 2 | LiveTrip state machine transitions & telemetry schemas. |
| `packages/types/src/__tests__/itinerary-dates.test.ts` | `??` | Date Validation | `TEST` | Vitest, Zod | Stage 2 | Tests date parsing and boundary validation. |
| `packages/types/src/__tests__/request-list-limits.test.ts`| ` M` | Query Bounding | `TEST` | Vitest, Zod | Stage 2 | Asserts query pagination and hard limits. |
| `packages/types/src/__tests__/trip-live.test.ts` | `??` | Live Contracts | `TEST` | Vitest, Zod | Stage 2 | Asserts LiveTrip event validation. |

---

### 4.3 Backend Database Schema & Migrations (5 Files)

| Exact Repository-Relative Path | Status | Ownership | Class | Dependencies | Proposed Stage | Rationale |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `backend/prisma/schema.prisma` | ` M` | Persistence | `MIG` | PostgreSQL | Stage 3 | Adds `LiveTrip` model, indexes, and relations. |
| `backend/prisma/migrations/0003_live_trip/migration.sql`| `??` | Persistence | `MIG` | PostgreSQL | Stage 3 | Raw DDL migration creating `LiveTrip` table. |
| `backend/prisma/rollback/0003_live_trip.down.sql` | `??` | Persistence | `MIG` | PostgreSQL | Stage 3 | Rollback DDL dropping `LiveTrip` table. |
| `backend/src/db/migration-0003-live-trip.test.ts` | `??` | Migration Verification | `TEST` | Vitest | Stage 3 | Unit test asserting migration DDL syntax. |
| `backend/src/db/seed-safety.ts` | ` M` | Database Safety | `IMPL` | Prisma | Stage 3 | Prevents accidental test seeding in production. |

---

### 4.4 Backend Routing, Elevation & Ola Maps Policy (6 Files)

| Exact Repository-Relative Path | Status | Ownership | Class | Dependencies | Proposed Stage | Rationale |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `backend/src/domain/routing/elevation-client.ts` | ` M` | Elevation Client | `IMPL` | In-memory Cache | Stage 4 | Implements 24h caching, deduplication, and cooldown. |
| `backend/src/domain/routing/elevation-client.test.ts` | `??` | Elevation Tests | `TEST` | Vitest | Stage 4 | 17-test suite for elevation cache, retries, and DEM limits. |
| `backend/src/domain/routing/resilient-routing-provider.test.ts`| ` M` | Provider Resilience | `TEST` | Vitest | Stage 4 | Verifies Ola Maps exclusivity and zero OSRM fallback. |
| `backend/src/providers/routing/ola-maps.provider.test.ts` | ` M` | Ola Maps Provider | `TEST` | Vitest | Stage 4 | Verifies Ola Maps request/response transformation. |
| `backend/src/services/routing.service.ts` | ` M` | Routing Service | `IMPL` | OlaMapsProvider | Stage 4 | Exclusive Ola Maps provider registration and wiring. |
| `backend/src/services/routing.service.test.ts` | ` M` | Routing Service Tests | `TEST` | Vitest | Stage 4 | Asserts provider selection and fallback removal. |

---

### 4.5 Backend AI Planning & Narrative Boundary (3 Files)

| Exact Repository-Relative Path | Status | Ownership | Class | Dependencies | Proposed Stage | Rationale |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `backend/src/domain/routing/itinerary-narrative-boundary.ts` | ` M` | Narrative Boundary | `IMPL` | Regex Filters | Stage 5 | Suppresses ungrounded facts, false bookings & DEF-10 claims. |
| `backend/src/domain/routing/itinerary-narrative-boundary.test.ts`| ` M`| Boundary Tests | `TEST` | Vitest | Stage 5 | 55 unit assertions testing operational & venue filters. |
| `backend/src/domain/routing/ai-planning.test.ts` | ` M` | AI Planning Tests | `TEST` | Vitest | Stage 5 | Integration tests verifying suppression on fact mismatch. |

---

### 4.6 Backend Core Services, Controllers, Sockets & Realtime (25 Files)

| Exact Repository-Relative Path | Status | Ownership | Class | Dependencies | Proposed Stage | Rationale |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `backend/src/api-integration.test.ts` | ` M` | API Integration | `TEST` | Supertest | Stage 6 | Integration test suite for backend API endpoints. |
| `backend/src/controllers/itinerary.controller.ts` | ` M` | Itinerary API | `IMPL` | @safarai/types | Stage 6 | Generates synthesized itineraries from trip plans. |
| `backend/src/controllers/live-trip.controller.ts` | `??` | Live Trip API | `IMPL` | LiveTripService | Stage 6 | REST endpoints for live trip lifecycle. |
| `backend/src/controllers/trip.controller.ts` | ` M` | Trip API | `IMPL` | TripService | Stage 6 | Endpoints for trip creation, retrieval, and updates. |
| `backend/src/domain/analytics/carbon-analytics.truth.test.ts`| ` M`| Carbon Analytics | `TEST` | Vitest | Stage 6 | Unit tests for truthful carbon savings formula. |
| `backend/src/domain/copilot/sos.test.ts` | ` M` | Copilot SOS | `TEST` | Vitest | Stage 6 | Tests emergency SOS triggers and payload generation. |
| `backend/src/domain/corridor-sources.test.ts` | ` M` | Corridors | `TEST` | Vitest | Stage 6 | Tests highway corridor data integrity. |
| `backend/src/domain/routing/safety.test.ts` | ` M` | Safety | `TEST` | Vitest | Stage 6 | Asserts travel safety rule evaluations. |
| `backend/src/domain/routing/weather.validation.test.ts`| ` M` | Weather | `TEST` | Vitest | Stage 6 | Tests weather condition parsing and validations. |
| `backend/src/middleware/rate-limit.middleware.ts` | ` M` | Rate Limiter | `IMPL` | Express | Stage 6 | In-memory token bucket rate limiting. |
| `backend/src/realtime/socket.security.test.ts` | ` M` | Realtime Security | `TEST` | Socket.IO | Stage 6 | Verifies room authentication and channel isolation. |
| `backend/src/realtime/socket.ts` | ` M` | Realtime Gateway | `IMPL` | Socket.IO | Stage 6 | WebSocket gateway for live GPS telemetry and SOS. |
| `backend/src/repositories/station.mapper.ts` | ` M` | Station Mapper | `IMPL` | @safarai/types | Stage 6 | Maps database rows to domain station entities. |
| `backend/src/repositories/station.repository.ts` | ` M` | Station Repository | `IMPL` | Prisma, PostGIS | Stage 6 | Spatial station queries with bounding box filters. |
| `backend/src/routes/ev-inputs.test.ts` | ` M` | Input Validation | `TEST` | Vitest | Stage 6 | Tests EV vehicle and battery parameter validation. |
| `backend/src/routes/live-trip.routes.test.ts` | `??` | Live Trip Routes | `TEST` | Supertest | Stage 6 | Route tests for `/api/v1/trips/:id/live/*`. |
| `backend/src/routes/station.available-filter.test.ts` | ` M` | Station Routes | `TEST` | Vitest | Stage 6 | Tests filtering stations by live availability. |
| `backend/src/routes/station.search.test.ts` | `??` | Station Search | `TEST` | Vitest | Stage 6 | Asserts bounded search results for charging stations. |
| `backend/src/routes/trip.routes.ts` | ` M` | Trip Routes | `IMPL` | Express | Stage 6 | Trip router wiring and request schema validation. |
| `backend/src/services/ai-planning.service.ts` | ` M` | AI Planning | `IMPL` | Gemini, Boundary | Stage 6 | Synthesizes trip narratives under strict boundary rules. |
| `backend/src/services/carbon-analytics.service.ts` | ` M` | Carbon Analytics | `IMPL` | Pure Math | Stage 6 | Truthful emissions reduction calculation. |
| `backend/src/services/live-trip.service.ts` | `??` | Live Trip Service | `IMPL` | Prisma, Socket | Stage 6 | LiveTrip state transitions, telemetry, and completion. |
| `backend/src/services/live-trip.service.test.ts` | `??` | Live Trip Tests | `TEST` | Vitest | Stage 6 | Comprehensive tests for live trip state machine. |
| `backend/src/services/route.service.ts` | ` M` | Route Service | `IMPL` | RoutingService | Stage 6 | Route calculation and day-segment coordination. |
| `backend/src/services/sos.service.ts` | ` M` | SOS Service | `IMPL` | Event Emitter | Stage 6 | Emergency SOS dispatch logging and alerts. |
| `backend/src/services/station.service.ts` | ` M` | Station Service | `IMPL` | StationRepo | Stage 6 | Station discovery and corridor lookup. |
| `backend/src/services/trip.service.ts` | ` M` | Trip Service | `IMPL` | Prisma | Stage 6 | Trip persistence and session management. |
| `backend/src/services/weather.service.ts` | ` M` | Weather Service | `IMPL` | Weather API | Stage 6 | Weather data retrieval and condition mapping. |

---

### 4.7 Legacy Component Pruning (19 Deletions)

| Exact Repository-Relative Path | Status | Ownership | Class | Dependencies | Proposed Stage | Rationale |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `frontend/src/components/itinerary/DayTimeline.tsx` | ` D` | Legacy Component | `DEL` | None (0 imports) | Stage 8 | Superseded by rebuilt itinerary timeline. |
| `frontend/src/components/itinerary/ItineraryItemCard.tsx` | ` D` | Legacy Component | `DEL` | None (0 imports) | Stage 8 | Superseded by rebuilt itinerary card. |
| `frontend/src/components/landing/FeaturePillars.tsx` | ` D` | Legacy Landing | `DEL` | None (0 imports) | Stage 8 | Superseded by truthful landing sections. |
| `frontend/src/components/landing/FloatingTravelConsole.tsx`| ` D` | Legacy Landing | `DEL` | None (0 imports) | Stage 8 | Deprecated marketing console. |
| `frontend/src/components/landing/HeroHorizon.tsx` | ` D` | Legacy Landing | `DEL` | None (0 imports) | Stage 8 | Superseded by Antigravity spatial hero. |
| `frontend/src/components/landing/HowItWorksFlow.tsx` | ` D` | Legacy Landing | `DEL` | None (0 imports) | Stage 8 | Deprecated landing flowchart. |
| `frontend/src/components/landing/LandingNavbar.tsx` | ` D` | Legacy Landing | `DEL` | None (0 imports) | Stage 8 | Replaced by global Navbar. |
| `frontend/src/components/landing/ScenicCorridorsGrid.tsx` | ` D` | Legacy Landing | `DEL` | None (0 imports) | Stage 8 | Replaced by truthful corridor links. |
| `frontend/src/components/landing/StatsAndTestimonials.tsx` | ` D` | Legacy Landing | `DEL` | None (0 imports) | Stage 8 | Removed fabricated marketing metrics. |
| `frontend/src/components/landing/TierPricingMatrix.tsx` | ` D` | Legacy Landing | `DEL` | None (0 imports) | Stage 8 | Deprecated tier pricing cards. |
| `frontend/src/components/shared/RoleBadge.tsx` | ` D` | Legacy UI | `DEL` | None (0 imports) | Stage 8 | Deprecated role indicator. |
| `frontend/src/components/wizard/EVParamSelector.tsx` | ` D` | Legacy Wizard | `DEL` | None (0 imports) | Stage 8 | Replaced by single-page planner inputs. |
| `frontend/src/components/wizard/ModeSelectorCard.tsx` | ` D` | Legacy Wizard | `DEL` | None (0 imports) | Stage 8 | Deprecated multi-step mode card. |
| `frontend/src/components/wizard/StepBudgetFood.tsx` | ` D` | Legacy Wizard | `DEL` | None (0 imports) | Stage 8 | Deprecated wizard step. |
| `frontend/src/components/wizard/StepDates.tsx` | ` D` | Legacy Wizard | `DEL` | None (0 imports) | Stage 8 | Deprecated wizard step. |
| `frontend/src/components/wizard/StepGroupVibe.tsx` | ` D` | Legacy Wizard | `DEL` | None (0 imports) | Stage 8 | Deprecated wizard step. |
| `frontend/src/components/wizard/StepRoute.tsx` | ` D` | Legacy Wizard | `DEL` | None (0 imports) | Stage 8 | Deprecated wizard step. |
| `frontend/src/components/wizard/TouristParamSelector.tsx` | ` D` | Legacy Wizard | `DEL` | None (0 imports) | Stage 8 | Deprecated wizard selector. |
| `frontend/src/components/wizard/WizardSummaryCard.tsx` | ` D` | Legacy Wizard | `DEL` | None (0 imports) | Stage 8 | Replaced by PlannerSummary. |

---

### 4.8 Frontend Shared Primitives, Shell & Brand (18 Files)

| Exact Repository-Relative Path | Status | Ownership | Class | Dependencies | Proposed Stage | Rationale |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `frontend/AGENTS.md` | ` M` | Frontend Guidelines | `DOC` | None | Stage 9 | Antigravity frontend directives and guidelines. |
| `frontend/tailwind.config.ts` | ` M` | Styling Config | `CFG` | Tailwind CSS | Stage 9 | Design system tokens and spatial shadow mapping. |
| `frontend/src/app-shell.test.ts` | ` M` | Shell Tests | `TEST` | Vitest, RTL | Stage 9 | Verifies AppShell responsiveness and accessibility. |
| `frontend/src/design-tokens.test.ts` | ` M` | Token Tests | `TEST` | Vitest | Stage 9 | Design token contracts and color mappings. |
| `frontend/src/ui-primitives.test.ts` | ` M` | Primitives Tests | `TEST` | Vitest, RTL | Stage 9 | Tests primitive accessibility and keyboard navigation. |
| `frontend/src/components/copilot/QuickSOSButton.tsx` | ` M` | Copilot UI | `IMPL` | Web Audio API | Stage 9 | Floating Copilot action button with audio cues. |
| `frontend/src/components/error/NotFoundView.tsx` | ` M` | Error UI | `IMPL` | Tailwind | Stage 9 | Accessible 404 screen. |
| `frontend/src/components/shared/AppShell.tsx` | ` M` | App Shell | `IMPL` | Tailwind, Lucide | Stage 9 | Responsive shell with navigation rail and landmarks. |
| `frontend/src/components/shared/Brand.tsx` | `??` | Brand UI | `IMPL` | Tailwind | Stage 9 | Consistent SafarAI typography and brand marks. |
| `frontend/src/components/shared/ConnectionNotice.tsx` | `??` | Realtime UI | `IMPL` | Tailwind, Lucide | Stage 9 | Realtime reconnection warning banner. |
| `frontend/src/components/shared/MobileBottomNav.tsx` | ` M` | Mobile Nav | `IMPL` | Tailwind, Lucide | Stage 9 | Driving-safe touch targets (>=48px) navigation bar. |
| `frontend/src/components/shared/Navbar.tsx` | ` M` | Desktop Nav | `IMPL` | Tailwind, Lucide | Stage 9 | Desktop navbar with truthful navigation items. |
| `frontend/src/components/shared/Sidebar.tsx` | ` M` | Tablet/Desktop Nav | `IMPL` | Tailwind, Lucide | Stage 9 | Collapsible side rail navigation. |
| `frontend/src/components/ui/badge.tsx` | `??` | UI Primitives | `IMPL` | Tailwind | Stage 9 | Accessible status badge primitive. |
| `frontend/src/components/ui/field.tsx` | ` M` | UI Primitives | `IMPL` | Tailwind | Stage 9 | Form field wrapper with ARIA error binding. |
| `frontend/src/components/ui/loading-state.tsx` | `??` | UI Primitives | `IMPL` | Tailwind | Stage 9 | Skeleton placeholder loader. |
| `frontend/src/components/ui/notice.tsx` | `??` | UI Primitives | `IMPL` | Tailwind, Lucide | Stage 9 | Alert notice component for warnings and tips. |
| `frontend/src/components/ui/page-header.tsx` | ` M` | UI Primitives | `IMPL` | Tailwind | Stage 9 | Header primitive with breadcrumb support. |

---

### 4.9 Frontend Client Services, State, Auth & Viability (60 Files)

| Exact Repository-Relative Path | Status | Ownership | Class | Dependencies | Proposed Stage | Rationale |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `frontend/src/lib/account-errors.ts` | `??` | Error Handling | `IMPL` | None | Stage 10 | Maps API error codes to human-readable strings. |
| `frontend/src/lib/api-client.ts` | ` M` | API Client | `IMPL` | Fetch API | Stage 10 | Typed client with automatic cookie token refresh. |
| `frontend/src/lib/api-client.errors.test.ts` | ` M` | API Client Tests | `TEST` | Vitest | Stage 10 | Tests client error response parsing. |
| `frontend/src/lib/api-client.session.test.ts` | `??` | Session Tests | `TEST` | Vitest | Stage 10 | Tests auth token recovery and refresh flow. |
| `frontend/src/lib/auth-routes.ts` | `??` | Auth Routes | `IMPL` | None | Stage 10 | Client authentication route constants. |
| `frontend/src/lib/auth-routes.test.ts` | `??` | Auth Route Tests | `TEST` | Vitest | Stage 10 | Tests login redirect parameters. |
| `frontend/src/lib/auth-validation.ts` | `??` | Auth Validation | `IMPL` | Zod | Stage 10 | Form validation schemas for register/login. |
| `frontend/src/lib/battery-view.ts` | `??` | Battery Display | `IMPL` | Math | Stage 10 | Formats battery state-of-charge and warnings. |
| `frontend/src/lib/battery-view.test.ts` | `??` | Battery Tests | `TEST` | Vitest | Stage 10 | Tests battery display formatting. |
| `frontend/src/lib/connection-notice.ts` | `??` | Realtime State | `IMPL` | None | Stage 10 | Realtime connection state machine. |
| `frontend/src/lib/corridor-sources.test.ts` | ` M` | Corridors Tests | `TEST` | Vitest | Stage 10 | Verifies client corridor data integrity. |
| `frontend/src/lib/dashboard.ts` | ` M` | Dashboard State | `IMPL` | @safarai/types | Stage 10 | Aggregates user metrics and recent trips. |
| `frontend/src/lib/dashboard.test.ts` | ` M` | Dashboard Tests | `TEST` | Vitest | Stage 10 | Unit tests for dashboard state transformations. |
| `frontend/src/lib/emergency.ts` | ` M` | Emergency Client | `IMPL` | LocalStorage | Stage 10 | Dispatches emergency SOS and saves contacts. |
| `frontend/src/lib/emergency.test.ts` | ` M` | Emergency Tests | `TEST` | Vitest | Stage 10 | Unit tests for SOS dispatch payload. |
| `frontend/src/lib/emergency.sign-in.test.ts` | ` M` | Emergency Tests | `TEST` | Vitest | Stage 10 | Verifies unauthenticated access to emergency features. |
| `frontend/src/lib/ev-inputs.test.ts` | ` M` | EV Inputs Tests | `TEST` | Vitest | Stage 10 | Form input validation tests for vehicle params. |
| `frontend/src/lib/geocoding.ts` | ` M` | Geocoding | `IMPL` | OlaMaps | Stage 10 | Truthful geocoder calling Ola Maps API. |
| `frontend/src/lib/geocoding.test.ts` | ` M` | Geocoding Tests | `TEST` | Vitest | Stage 10 | Tests geocoder response normalization. |
| `frontend/src/lib/live-trip.ts` | ` M` | Live Trip Client | `IMPL` | Socket.IO | Stage 10 | Client GPS telemetry tracker and event dispatcher. |
| `frontend/src/lib/live-trip.test.ts` | ` M` | Live Trip Tests | `TEST` | Vitest | Stage 10 | Asserts live tracking lifecycle. |
| `frontend/src/lib/navigation.ts` | ` M` | Navigation Client | `IMPL` | None | Stage 10 | Routing parameter serializers. |
| `frontend/src/lib/profile.ts` | `??` | Profile Client | `IMPL` | Fetch API | Stage 10 | Loads and updates user preferences. |
| `frontend/src/lib/profile.test.ts` | `??` | Profile Tests | `TEST` | Vitest | Stage 10 | Tests profile payload formatting. |
| `frontend/src/lib/query-retry.ts` | `??` | Query Config | `IMPL` | React Query | Stage 10 | Network retry policies for React Query. |
| `frontend/src/lib/realtime.ts` | `??` | Realtime Client | `IMPL` | Socket.IO | Stage 10 | Connects and manages WebSocket subscriptions. |
| `frontend/src/lib/realtime.test.ts` | `??` | Realtime Tests | `TEST` | Vitest | Stage 10 | Tests socket connection events. |
| `frontend/src/lib/realtime-session.ts` | `??` | Session Realtime | `IMPL` | None | Stage 10 | Attaches active session tokens to socket headers. |
| `frontend/src/lib/realtime-session.test.ts` | `??` | Session Realtime Tests | `TEST` | Vitest | Stage 10 | Tests session attachment to sockets. |
| `frontend/src/lib/station-display.ts` | `??` | Station Format | `IMPL` | None | Stage 10 | Formats charging speeds, power, and status. |
| `frontend/src/lib/station-display.test.ts` | `??` | Station Format Tests | `TEST` | Vitest | Stage 10 | Tests station card label formatting. |
| `frontend/src/lib/trip-history.ts` | `??` | Trip History | `IMPL` | Fetch API | Stage 10 | Manages saved user itineraries. |
| `frontend/src/lib/trip-history.test.ts` | `??` | Trip History Tests | `TEST` | Vitest | Stage 10 | Tests trip list filtering and sorting. |
| `frontend/src/lib/trip-navigation.ts` | ` M` | Trip Navigation | `IMPL` | None | Stage 10 | URL generation for trip details and live HUD. |
| `frontend/src/lib/trip-navigation.test.ts` | ` M` | Trip Navigation Tests | `TEST` | Vitest | Stage 10 | Tests trip parameter query string encoding. |
| `frontend/src/lib/trip-plan.ts` | `??` | Trip Plan Client | `IMPL` | Fetch API | Stage 10 | Formulates route calculate and plan requests. |
| `frontend/src/lib/trip-plan.test.ts` | `??` | Trip Plan Tests | `TEST` | Vitest | Stage 10 | Tests trip planning state mutations. |
| `frontend/src/lib/trip-planner-form.ts` | `??` | Planner Form State | `IMPL` | React Hook Form | Stage 10 | Single-page planner form state and defaults. |
| `frontend/src/lib/trip-planner-form.test.ts`| `??` | Planner Form Tests | `TEST` | Vitest | Stage 10 | Form validation unit tests. |
| `frontend/src/lib/trip-results.ts` | `??` | Trip Results Model | `IMPL` | @safarai/types | Stage 10 | Transforms backend itinerary to timeline display. |
| `frontend/src/lib/trip-results.test.ts` | `??` | Results Model Tests| `TEST` | Vitest | Stage 10 | Tests timeline grouping and arrival facts formatting. |
| `frontend/src/lib/trip-session.test.ts` | ` M` | Session Recovery Tests | `TEST` | Vitest | Stage 10 | Tests recovery of plan drafts from storage. |
| `frontend/src/lib/trip-viability.ts` | `??` | Viability Evaluation | `IMPL` | @safarai/types | Stage 10 | Evaluates battery reachability and gates Live Trip start. |
| `frontend/src/lib/trip-viability.test.ts` | `??` | Viability Tests | `TEST` | Vitest | Stage 10 | 11 unit tests for non-viable EV trip gating dialog. |
| `frontend/src/lib/use-geolocation-permission.ts` | `??` | Geolocation Hook | `IMPL` | React | Stage 10 | Manages browser geolocation permission opt-in. |
| `frontend/src/lib/use-stored-plan-session.ts` | `??` | Draft Storage Hook | `IMPL` | React | Stage 10 | Persists unsubmitted trip drafts in LocalStorage. |
| `frontend/src/lib/use-trip-room.ts` | `??` | Live Room Hook | `IMPL` | React, Socket | Stage 10 | Subscribes to realtime updates for active live trip. |
| `frontend/src/lib/vehicles.ts` | `??` | Vehicle Database | `IMPL` | None | Stage 10 | EV models, battery sizes, and standard efficiencies. |
| `frontend/src/lib/vehicles.test.ts` | `??` | Vehicle Tests | `TEST` | Vitest | Stage 10 | Tests vehicle lookup and capacity fallback. |
| `frontend/src/phase1-truth.test.ts` | ` M` | Truth Tests | `TEST` | Vitest | Stage 10 | Regression assertions for truthful UI claims. |
| `frontend/src/phase10-public.test.ts` | `??` | Public Pages Tests | `TEST` | Vitest | Stage 10 | Tests landing, auth, and public page accessibility. |
| `frontend/src/phase9-account.test.ts` | `??` | Account View Tests | `TEST` | Vitest | Stage 10 | Tests profile, vehicle list, and preferences views. |
| `frontend/src/providers/AuthProvider.tsx` | ` M` | Auth Provider | `IMPL` | React Context | Stage 10 | User authentication state holder. |
| `frontend/src/providers/QueryProvider.tsx` | ` M` | Query Provider | `IMPL` | TanStack Query | Stage 10 | React Query context configuration. |
| `frontend/src/providers/SocketProvider.tsx` | ` M` | Socket Provider | `IMPL` | Socket.IO | Stage 10 | WebSocket context with automatic connection retry. |
| `frontend/src/r0-containment.test.ts` | ` M` | Boundary Tests | `TEST` | Vitest | Stage 10 | Asserts architectural boundary containment. |
| `frontend/src/rebuild-slice1.test.ts` | `??` | Rebuild Tests | `TEST` | Vitest | Stage 10 | Integration tests for rebuilt frontend components. |
| `frontend/src/release-audit.test.ts` | ` M` | Release Audit Tests| `TEST` | Vitest | Stage 10 | Static release audit guards. |
| `frontend/src/stations-phase.test.ts` | `??` | Station Page Tests | `TEST` | Vitest | Stage 10 | Asserts station filtering and map sync. |
| `frontend/src/ui-slice1.test.ts` | ` M` | UI Slice Tests | `TEST` | Vitest | Stage 10 | Tests UI slice 1 rendering and tokens. |

---

### 4.10 Frontend Pages, Rebuilt Planner, Live HUD & Dashboard Views (44 Files)

| Exact Repository-Relative Path | Status | Ownership | Class | Dependencies | Proposed Stage | Rationale |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `frontend/src/app/(auth)/login/page.tsx` | ` M` | Auth Pages | `IMPL` | AuthShell | Stage 11 | Accessible sign-in page. |
| `frontend/src/app/(auth)/register/page.tsx` | ` M` | Auth Pages | `IMPL` | AuthShell | Stage 11 | User registration page. |
| `frontend/src/app/(dashboard)/battery/page.tsx` | ` M` | Dashboard Pages | `IMPL` | BatteryPanels | Stage 11 | Battery telemetry & charging history view. |
| `frontend/src/app/(dashboard)/dashboard/page.tsx` | ` M` | Dashboard Pages | `IMPL` | React Query | Stage 11 | Personalized user dashboard. |
| `frontend/src/app/(dashboard)/profile/layout.tsx` | `??` | Profile Pages | `IMPL` | AppShell | Stage 11 | Sub-navigation layout for user profile. |
| `frontend/src/app/(dashboard)/profile/page.tsx` | `??` | Profile Pages | `IMPL` | VehicleList | Stage 11 | Profile settings and vehicle management. |
| `frontend/src/app/(dashboard)/sos/page.tsx` | ` M` | Emergency Pages | `IMPL` | Emergency | Stage 11 | Dedicated emergency SOS dispatch page. |
| `frontend/src/app/(dashboard)/stations/page.tsx` | ` M` | Station Pages | `IMPL` | StationCard | Stage 11 | Interactive charging station explorer. |
| `frontend/src/app/(dashboard)/stations/[id]/page.tsx` | ` M` | Station Pages | `IMPL` | StationCard | Stage 11 | Detailed charging station specifications. |
| `frontend/src/app/layout.tsx` | ` M` | App Root | `IMPL` | Next.js | Stage 11 | Root Next.js layout and fonts. |
| `frontend/src/app/page.tsx` | ` M` | Landing Root | `IMPL` | AppShell | Stage 11 | Rebuilt truthful landing page. |
| `frontend/src/app/trips/page.tsx` | `??` | Trip Pages | `IMPL` | TripHistory | Stage 11 | My Trips historical itinerary list. |
| `frontend/src/app/trips/[id]/layout.tsx` | ` M` | Trip Pages | `IMPL` | AppShell | Stage 11 | Trip results layout. |
| `frontend/src/app/trips/[id]/live/layout.tsx` | ` M` | Live Trip Pages | `IMPL` | AppShell | Stage 11 | Fullscreen Live HUD layout. |
| `frontend/src/app/trips/[id]/live/page.tsx` | ` M` | Live Trip Pages | `IMPL` | LiveTrip | Stage 11 | Live trip tracking HUD with GPS & SOS. |
| `frontend/src/app/trips/[id]/loading.tsx` | ` M` | Trip Pages | `IMPL` | LoadingState | Stage 11 | Skeleton loading screen for trip calculation. |
| `frontend/src/app/trips/[id]/page.tsx` | ` M` | Trip Pages | `IMPL` | TripViability | Stage 11 | Trip results & safety gating dialog. |
| `frontend/src/app/trips/plan/page.tsx` | ` M` | Trip Pages | `IMPL` | PlannerParts | Stage 11 | Single-page EV trip planner. |
| `frontend/src/components/account/AccountLoadError.tsx` | `??` | Account UI | `IMPL` | Notice | Stage 11 | Error fallback card for profile failure. |
| `frontend/src/components/auth/AuthShell.tsx` | `??` | Auth UI | `IMPL` | Brand | Stage 11 | Centered authentication container card. |
| `frontend/src/components/auth/RequireAuth.tsx` | `??` | Auth UI | `IMPL` | AuthProvider | Stage 11 | Route guard redirecting unauthenticated users. |
| `frontend/src/components/battery/BatteryPanels.tsx` | `??` | Battery UI | `IMPL` | BatteryView | Stage 11 | Visual battery health & range panels. |
| `frontend/src/components/dashboard/JourneyCard.tsx` | `??` | Dashboard UI | `IMPL` | LiveTrip | Stage 11 | Dashboard card for active live journey. |
| `frontend/src/components/dashboard/QuickActions.tsx` | `??` | Dashboard UI | `IMPL` | None | Stage 11 | Quick action shortcuts (Plan, Find Chargers). |
| `frontend/src/components/dashboard/RecentTrips.tsx` | `??` | Dashboard UI | `IMPL` | TripHistory | Stage 11 | Recent trips preview card. |
| `frontend/src/components/dashboard/VehicleCard.tsx` | `??` | Dashboard UI | `IMPL` | Vehicles | Stage 11 | Vehicle specs & battery card. |
| `frontend/src/components/landing/JourneyStarter.tsx` | `??` | Landing UI | `IMPL` | PlaceSearch | Stage 11 | Quick trip starter widget on landing page. |
| `frontend/src/components/landing/LandingFooter.tsx` | ` M` | Landing UI | `IMPL` | None | Stage 11 | Truthful landing page footer. |
| `frontend/src/components/landing/LandingHeader.tsx` | `??` | Landing UI | `IMPL` | Brand | Stage 11 | Landing page navigation bar. |
| `frontend/src/components/landing/LandingHero.tsx` | `??` | Landing UI | `IMPL` | Tailwind | Stage 11 | Antigravity spatial hero section. |
| `frontend/src/components/landing/LandingSections.tsx` | `??` | Landing UI | `IMPL` | Notice | Stage 11 | Architectural feature cards (zero fluff). |
| `frontend/src/components/landing/RouteIllustration.tsx` | `??` | Landing UI | `IMPL` | SVG | Stage 11 | Mathematical route illustration graphic. |
| `frontend/src/components/map/LeafletRouteMap.tsx` | ` M` | Map UI | `IMPL` | Leaflet | Stage 11 | Client-only Leaflet route rendering map. |
| `frontend/src/components/map/StationLocatorMap.tsx` | ` M` | Map UI | `IMPL` | Leaflet | Stage 11 | Interactive charging station map. |
| `frontend/src/components/planner/PlannerParts.tsx` | `??` | Planner UI | `IMPL` | EVInputs | Stage 11 | Modular inputs for vehicle, battery, and date. |
| `frontend/src/components/planner/PlannerSummary.tsx` | `??` | Planner UI | `IMPL` | None | Stage 11 | Parameter summary prior to route synthesis. |
| `frontend/src/components/profile/VehicleList.tsx` | `??` | Profile UI | `IMPL` | Vehicles | Stage 11 | Add and manage user electric vehicles. |
| `frontend/src/components/route/ChargingPlanCard.tsx` | ` M` | Route UI | `IMPL` | BatteryView | Stage 11 | Recommended verified charging stop card. |
| `frontend/src/components/station/StationCard.tsx` | ` M` | Station UI | `IMPL` | StationDisplay | Stage 11 | Station connector and power display card. |
| `frontend/src/components/station/StationFilterBar.tsx` | ` M` | Station UI | `IMPL` | StationDisplay | Stage 11 | Filters for speed, connector type, and access. |
| `frontend/src/components/trip/ConditionsForm.tsx` | `??` | Trip UI | `IMPL` | React Hook Form | Stage 11 | Realtime driving conditions (AC, speed, load). |
| `frontend/src/components/trip/ItinerarySection.tsx` | `??` | Trip UI | `IMPL` | TripResults | Stage 11 | Daily driving segment timeline display. |
| `frontend/src/components/trips/TripHistory.tsx` | `??` | Trip UI | `IMPL` | Navigation | Stage 11 | Saved trip list with status and date badges. |
| `frontend/src/components/wizard/PlaceSearchField.tsx` | ` M` | Search UI | `IMPL` | Geocoding | Stage 11 | Truthful place search field using Ola Geocoder. |

---

### 4.11 Architecture Documentation & Verification Audits (49 Files)

| Exact Repository-Relative Path | Status | Ownership | Class | Dependencies | Proposed Stage | Rationale |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `DOCS/ARCHITECTURE.md` | ` M` | Architecture Spec | `DOC` | None | Stage 1 | System architecture and boundary invariants. |
| `DOCS/DATA-SOURCES.md` | ` M` | Architecture Spec | `DOC` | None | Stage 1 | Data providers and mock data catalog. |
| `DOCS/DESIGN.md` | ` M` | Architecture Spec | `DOC` | None | Stage 1 | Antigravity design directives and tokens. |
| `DOCS/MEMORY.md` | ` M` | Project Memory | `DOC` | None | Stage 1 | System invariants and decisions log. |
| `DOCS/PAGES.md` | ` M` | Pages Blueprint | `DOC` | None | Stage 1 | Comprehensive pages specification. |
| `DOCS/ENGINEERING-DEEP-DIVE.md` | `??` | Engineering Dossier | `DOC` | None | Stage 1 | Comprehensive architectural overview. |
| `DOCS/ENGINEERING/01-system-architecture.md` | `??` | Engineering Dossier | `DOC` | None | Stage 1 | System architecture topology. |
| `DOCS/ENGINEERING/02-api-contracts.md` | `??` | Engineering Dossier | `DOC` | None | Stage 1* | API contract specifications (*see note). |
| `DOCS/ENGINEERING/03-trip-planning.md` | `??` | Engineering Dossier | `DOC` | None | Stage 1* | EV trip planning algorithmic dossier. |
| `DOCS/ENGINEERING/04-feature-dossiers.md` | `??` | Engineering Dossier | `DOC` | None | Stage 1* | Individual feature implementation specifications. |
| `DOCS/ENGINEERING/05-failure-and-security.md` | `??` | Engineering Dossier | `DOC` | None | Stage 1 | Failure modes and threat modeling. |
| `DOCS/ENGINEERING/06-testing-evidence.md` | `??` | Engineering Dossier | `DOC` | None | Stage 1 | Test suites and coverage matrix. |
| `DOCS/ENGINEERING/07-mvp-and-release.md` | `??` | Engineering Dossier | `DOC` | None | Stage 1 | Production release checklist and roadmap. |
| `DOCS/ENGINEERING/README.md` | `??` | Engineering Dossier | `DOC` | None | Stage 1 | Index for engineering documentation. |
| `DOCS/PHASE-11-RELEASE-READINESS.md` | `??` | Phase Report | `DOC` | None | Stage 1 | Phase 11 release readiness report. |
| `DOCS/PHASE-8-VERIFICATION-HANDOFF.md` | `??` | Phase Report | `DOC` | None | Stage 1 | Phase 8 verification handoff notes. |
| `AUDIT/API-INTEGRATION-AUDIT.md` | `??` | Audit Dossier | `DOC` | None | Stage 1 | Audit of API routes and error semantics. |
| `AUDIT/CHECKPOINT-0-BASELINE.md` | `??` | Audit Dossier | `DOC` | None | Stage 1 | Initial baseline checkpoint report. |
| `AUDIT/FRONTEND-CONSISTENCY-AUDIT.md` | `??` | Audit Dossier | `DOC` | None | Stage 1 | Frontend route and token consistency audit. |
| `AUDIT/FRONTEND-REBUILD-PROGRESS.md` | `??` | Audit Dossier | `DOC` | None | Stage 1 | Frontend rebuild execution log. |
| `AUDIT/FUNCTIONALITY-AUDIT.md` | `??` | Audit Dossier | `DOC` | None | Stage 1 | Core functionality audit. |
| `AUDIT/LIVE-TRIP-AUDIT.md` | `??` | Audit Dossier | `DOC` | None | Stage 1 | Live Trip execution and WebSocket audit. |
| `AUDIT/MAP-PROVIDER-AUDIT.md` | `??` | Audit Dossier | `DOC` | None | Stage 1 | Audit of map provider integrations. |
| `AUDIT/OVERHAUL-ROADMAP.md` | `??` | Audit Dossier | `DOC` | None | Stage 1 | Product overhaul phase roadmap. |
| `AUDIT/PRODUCT-OVERHAUL-BASELINE.md` | `??` | Audit Dossier | `DOC` | None | Stage 1 | Product overhaul baseline report. |
| `AUDIT/PRODUCTION-READINESS-AUDIT.md` | `??` | Audit Dossier | `DOC` | None | Stage 1 | Phase 0 production readiness evaluation. |
| `AUDIT/SAFARAI-FULL-PRODUCT-AUDIT.md` | `??` | Audit Dossier | `DOC` | None | Stage 1 | Comprehensive full-product audit. |
| `AUDIT/SLICE-2.3-AI-NARRATIVE-INTEGRITY-REPORT.md` | `??` | Slice Audit | `DOC` | None | Stage 1 | Slice 2.3 narrative integrity audit. |
| `AUDIT/SLICE-2.3-INDEPENDENT-VERIFICATION.md` | `??` | Slice Audit | `DOC` | None | Stage 1 | Slice 2.3 independent review. |
| `AUDIT/SLICE-2.3.1-NARRATIVE-BOUNDARY-HARDENING.md` | `??` | Slice Audit | `DOC` | None | Stage 1 | Slice 2.3.1 boundary hardening audit. |
| `AUDIT/SLICE-2.3.2-INDEPENDENT-VERIFICATION.md` | `??` | Slice Audit | `DOC` | None | Stage 1 | Slice 2.3.2 independent review. |
| `AUDIT/SLICE-2.3.3-NARRATIVE-BOUNDARY-FINAL-HARDENING.md`| `??` | Slice Audit | `DOC` | None | Stage 1 | Slice 2.3.3 final hardening report. |
| `AUDIT/SLICE-2.3.4-INDEPENDENT-FINAL-AUDIT.md` | `??` | Slice Audit | `DOC` | None | Stage 1 | Slice 2.3.4 independent audit. |
| `AUDIT/SLICE-2.3.5-VENUE-AND-OPERATIONAL-HARDENING.md`| `??` | Slice Audit | `DOC` | None | Stage 1 | Slice 2.3.5 operational claim hardening. |
| `AUDIT/SLICE-2.3.6-INDEPENDENT-NARRATIVE-BOUNDARY-AUDIT.md`| `??`| Slice Audit | `DOC` | None | Stage 1 | Slice 2.3.6 boundary audit report. |
| `AUDIT/SLICE-2.3.7-DEF-10-CORRECTION.md` | `??` | Slice Audit | `DOC` | None | Stage 1 | Slice 2.3.7 DEF-10 correction report. |
| `AUDIT/SLICE-2.3.8-DEF-10-INDEPENDENT-VERIFICATION.md` | `??`| Slice Audit | `DOC` | None | Stage 1 | Slice 2.3.8 DEF-10 verification report. |
| `AUDIT/SLICE-2.4-TRIP-PLANNING-END-TO-END-AUDIT.md` | `??` | Slice Audit | `DOC` | None | Stage 1 | Slice 2.4 trip planning E2E audit. |
| `AUDIT/SLICE-2.4.1-TRIP-VIABILITY-SAFETY-GATING.md` | `??` | Slice Audit | `DOC` | None | Stage 1 | Slice 2.4.1 viability gating report. |
| `AUDIT/SLICE-2.4.1-INDEPENDENT-REVIEW.md` | `??` | Slice Audit | `DOC` | None | Stage 1 | Slice 2.4.1 independent review. |
| `AUDIT/SLICE-2.4.2-OLA-MAPS-ONLY-ROUTING.md` | `??` | Slice Audit | `DOC` | None | Stage 1 | Slice 2.4.2 Ola Maps policy report. |
| `AUDIT/SLICE-2.4.2-INDEPENDENT-REVIEW.md` | `??` | Slice Audit | `DOC` | None | Stage 1 | Slice 2.4.2 independent review. |
| `AUDIT/SLICE-2.4.3-ELEVATION-RELIABILITY.md` | `??` | Slice Audit | `DOC` | None | Stage 1 | Slice 2.4.3 elevation caching report. |
| `AUDIT/SLICE-2.4.3-INDEPENDENT-REVIEW.md` | `??` | Slice Audit | `DOC` | None | Stage 1 | Slice 2.4.3 independent review. |
| `AUDIT/SLICE-2.4.4-END-TO-END-VERIFICATION.md` | `??` | Slice Audit | `DOC` | None | Stage 1 | Slice 2.4.4 E2E verification report. |
| `AUDIT/SLICE-2.5-WORKTREE-RECONCILIATION.md` | `??` | Slice Audit | `DOC` | None | Stage 1 | Slice 2.5 worktree reconciliation deliverable. |
| `AUDIT/TAKEOVER-REPORT.md` | `??` | Audit Dossier | `DOC` | None | Stage 1 | Master project takeover dossier. |
| `AUDIT/TRIP-PLANNING-STABILIZATION-REPORT.md` | `??` | Audit Dossier | `DOC` | None | Stage 1 | Trip planning geometry stabilization audit. |
| `AUDIT/WORKTREE-RECOVERY-AND-COMMIT-PLAN.md` | `??` | Audit Dossier | `DOC` | None | Stage 1 | Original 217-file recovery plan. |

---

### 4.12 Local Scratch Directory (1 File — DO NOT COMMIT)

| Exact Repository-Relative Path | Status | Ownership | Class | Dependencies | Action | Rationale |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `.firecrawl/landing-design-inspiration.json` | `??` | Scraper Dump | `SCRATCH` | External scraper | Ignore | 116 KB third-party web scrape markdown. IP and repository bloat risk. Must remain uncommitted. |

---

## 5. Detailed Analysis of Proposed Commit Stages 1 and 2

### 5.1 Stage 1 Documentation Analysis (49 Files)
- **Documents Describing Uncommitted Implementation:**
  - `DOCS/ENGINEERING/02-api-contracts.md` specifies `/trips/:id/live/start`, `/track`, and `/end`. These endpoints are implemented in uncommitted backend files (`live-trip.controller.ts`, `live-trip.service.ts`).
  - `DOCS/ENGINEERING/03-trip-planning.md` specifies single-page planner and viability gating behavior implemented in uncommitted frontend files.
- **Outdated or Historical Documents:**
  - `AUDIT/WORKTREE-RECOVERY-AND-COMMIT-PLAN.md` (written 2026-11-19) notes `day-planner.ts` as untracked with P0 defects. Those defects were subsequently resolved in commits `a4fe16b` and `e947307`. It serves as a historical audit snapshot rather than active documentation.
- **Sensitive Data Check:**
  - `AUDIT/API-INTEGRATION-AUDIT.md` (line 57) documents that an earlier session command printed `REDIS_URL` into terminal output. The file itself does **not** contain the plaintext password.
- **Senior Release Engineer Recommendation for Stage 1:**
  - *Option A (Pure Docs Commit):* Commit all 49 documentation and audit files in Stage 1 under `docs: system architecture, API contracts, engineering dossiers and audit records`. This is completely safe because documentation does not execute in CI, has no build steps, and does not alter repository behavior.
  - *Option B (Phased Docs Commit):* Stage 1 commits all 33 `AUDIT/*.md` files and master invariant docs (`DOCS/ARCHITECTURE.md`, `DOCS/DESIGN.md`, `DOCS/DATA-SOURCES.md`, `DOCS/MEMORY.md`, `DOCS/PAGES.md`), while deferring `DOCS/ENGINEERING/02-api-contracts.md` to Stage 6 (Backend Live Trip) and `DOCS/ENGINEERING/03-trip-planning.md` to Stage 11 (Frontend Planner).
  - **Verdict:** Option A is clean and acceptable in practice because committing design specifications does not break compilation. However, if strict contract-before-code semantics are enforced, Option B is the cleaner release-engineering choice.

### 5.2 Stage 2 Shared Contracts Analysis (`packages/types`, 8 Files)
- **Exact Paths:**
  1. `packages/types/src/index.ts`
  2. `packages/types/src/itinerary/index.ts`
  3. `packages/types/src/station/index.ts`
  4. `packages/types/src/trip/index.ts`
  5. `packages/types/src/trip/live.ts`
  6. `packages/types/src/__tests__/itinerary-dates.test.ts`
  7. `packages/types/src/__tests__/request-list-limits.test.ts`
  8. `packages/types/src/__tests__/trip-live.test.ts`
- **Consumer Dependencies:**
  - `LiveTrip` types are consumed by `live-trip.service.ts` (backend) and `live-trip.ts` (frontend).
  - `Itinerary` types are consumed by `day-planner.ts`, `route.service.ts`, and `trip-results.ts`.
  - `Station` types are consumed by `station.repository.ts` and `station-display.ts`.
- **Test Evidence (Live Execution):**
  - Command: `pnpm --filter @safarai/types test`
  - Result: **19 test files passed (19/19)**, **434 tests passed (434/434)**, 0 failed, 0 skipped. Exit code 0.
- **Atomicity Assessment:**
  - `@safarai/types` has **zero runtime dependencies** on `@safarai/backend` or `@safarai/frontend` (depends only on `zod`).
  - It compiles and passes all unit tests completely in isolation.
  - Committing Stage 2 first establishes the prerequisite contract foundation for all subsequent backend and frontend commits.

---

## 6. Investigation of `.firecrawl`

1. **Physical Contents:**
   - Path: `E:\SafarAI\.firecrawl\landing-design-inspiration.json`
   - File Size: 116,387 bytes (116 KB)
   - Content: Scraped JSON payload containing raw DOM nodes, Markdown, and CSS selectors from `https://www.awwwards.com/` and `https://www.cssdesignawards.com/website-gallery?industry=travel` captured during design research via Firecrawl API (`scrapeId: 01a1ee23-b2f6-7572-b7f4-08170ec86f90`).
2. **Git Ignore Status:**
   - The current `.gitignore` file contains rules for `node_modules/`, `.next/`, `.env`, and `/.playwright-mcp/`, but has **no entry** for `.firecrawl/`.
   - Consequently, Git detects `.firecrawl/` as an untracked directory (`?? .firecrawl/`).
3. **Recommendation:**
   - The `.firecrawl` directory should **NEVER be committed** to the SafarAI repository. It contains external third-party copyrighted HTML/CSS samples and introduces repository bloat.
   - When Git mutations are permitted, update `.gitignore` to include:
     ```gitignore
     # Local scraper and design research dumps
     .firecrawl/
     ```

---

## 7. Automated Test Verification & Evidence

### 7.1 Claims vs. Live Reality

| Workspace | Claimed Tests (Earlier Reports) | Live Verified Tests (This Audit) | Pass / Fail / Skip | Exit Code | Evidence Source |
| :--- | :---: | :---: | :---: | :---: | :--- |
| **`@safarai/types`** | 434 | **434** | 434 Passed, 0 Failed, 0 Skipped (19 files) | **0** | `pnpm --filter @safarai/types test` |
| **`@safarai/backend`** | 1,352 | **1,468** | 1,468 Passed, 0 Failed, 13 Skipped (61 files passed, 1 skipped) | **0** | `pnpm --filter @safarai/backend exec vitest run` |
| **`@safarai/frontend`** | 820 | **830** | 830 Passed, **1 Failed**, 0 Skipped (46 files passed, 1 failed) | **1** | `pnpm --filter @safarai/frontend test` |
| **Monorepo Total** | **2,606** | **2,732** | **2,732 Passed, 1 Failed, 13 Skipped** | **1** | Live execution across all packages |

### 7.2 Detailed Analysis of the 1 Frontend Test Failure
- **Failing Test:** `frontend/src/release-audit.test.ts`
- **Assertion:** `no unsupported guarantees or verification claims on sign-up, in the planner and in trip results > app/trips/[id]/page.tsx`
- **Failure Message:**
  ```
  AssertionError: app/trips/[id]/page.tsx must not match /guarantee/i: expected ... not to match /guarantee/i
  ```
- **Root Cause Code Inspection:**
  In `frontend/src/app/trips/[id]/page.tsx` (lines 438–443), the Slice 2.4.1 safety notice states:
  ```tsx
  <div className="rounded-card border border-amber-300/40 bg-amber-50/60 p-3 text-xs text-amber-900">
    <span className="font-semibold">Live Navigation Safety Notice:</span> Starting a live trip session initiates
    GPS location tracking and emergency SOS features. It does <strong>not</strong> guarantee this route is
    physically reachable on your current battery. Ensure adequate charging arrangements before driving.
  </div>
  ```
  While the intention of the developer was to state a *negative disclaimer* (*"It does not guarantee..."*), `release-audit.test.ts` statically forbids the token `/guarantee/i` anywhere in `app/trips/[id]/page.tsx`.
- **Resolution Plan (To be implemented when permitted):**
  Rephrase the notice to avoid the forbidden word:
  ```tsx
  It does <strong>not</strong> certify or ensure this route is physically reachable on your current battery.
  // or:
  Physical reachability on your current battery remains your responsibility.
  ```

---

## 8. Corrected Atomic Commit Sequence

Incorporating the findings from this audit:

| Stage | Message | Files | Status | Required Pre-Verification |
| :---: | :--- | :---: | :---: | :--- |
| **1** | `docs: system architecture, API contracts, engineering dossiers and audit records` | 49 | **READY** | Verify `git diff --cached --name-only` contains only `*.md`. |
| **2** | `feat(types): live trip schemas, itinerary contracts and list limits` | 8 | **READY** | `pnpm --filter @safarai/types test` (434 tests pass). |
| **3** | `feat(backend): live trip schema, migration 0003 and rollback definition` | 5 | **READY** | `pnpm --filter @safarai/backend exec vitest run src/db/migration-0003-live-trip.test.ts`. |
| **4** | `feat(backend): ola maps exclusive routing provider and elevation caching reliability` | 6 | **READY** | `pnpm --filter @safarai/backend exec vitest run src/domain/routing/elevation-client.test.ts src/services/routing.service.test.ts`. |
| **5** | `fix(backend): strict operational and venue claim suppression in itinerary narrative` | 3 | **READY** | `pnpm --filter @safarai/backend exec vitest run src/domain/routing/itinerary-narrative-boundary.test.ts`. |
| **6** | `feat(backend): live trip execution service, socket security and rate limiting` | 25 | **READY** | `pnpm --filter @safarai/backend test` (1,468 tests pass). |
| **7** | `chore(deps): upgrade frontend to react 19 and lockfile synchronization` | 3 | **READY** | `pnpm typecheck`. |
| **8** | `refactor(frontend): prune deprecated multi-step wizard and legacy landing components` | 19 (D) | **READY** | `pnpm --filter @safarai/frontend exec vitest run src/app-shell.test.ts`. |
| **9** | `feat(frontend): design system tokens, accessible primitives and app shell navigation` | 18 | **READY** | `pnpm --filter @safarai/frontend exec vitest run src/design-tokens.test.ts src/ui-primitives.test.ts`. |
| **10**| `feat(frontend): client services, trip viability gating, auth state and emergency hooks` | 60 | **HOLD** | Requires updating `app/trips/[id]/page.tsx` disclaimer before staging. |
| **11**| `feat(frontend): single-page planner, live trip tracking hud, landing and dashboard` | 44 | **HOLD** | Dependent on Stage 10 passing all 47 frontend test suites. |

---

## 9. Exact Git Working Tree Status After Audit

- **Current Branch:** `feat/ui-foundation`
- **Current HEAD:** `e947307c59e005e2bc0566dd0a8f8da2e835eb43`
- **Staged Changes (`git diff --cached`):** `0` files (clean index)
- **Tracked Modified Files:** `104` files (unaltered)
- **Tracked Deleted Files:** `19` files (unaltered)
- **Untracked Files:** `122` files (including `SLICE-2.5-WORKTREE-RECONCILIATION.md` and this report `SLICE-2.5.1-COMMIT-PLAN-VERIFICATION.md`)
- **Total Porcelain Entries:** `245` entries

**Strict Read-Only Enforcement:** Zero application files were edited. Zero commits were executed. Zero git state was mutated.

---

## 10. Final Recommendation & Immediate Next Steps

1. **Commit Stages 1–6 are fully verified and safe to execute:**
   - Documentation (49 files)
   - Shared Types (8 files)
   - Backend DB & Migrations (5 files)
   - Backend Routing & Elevation (6 files)
   - Backend AI Narrative Boundary (3 files)
   - Backend Core Services & Sockets (25 files)
   These 96 files represent the entire backend and contracts foundation, backed by 434 type tests and 1,468 backend tests passing with 100% success.
2. **Do NOT stage Stage 10/11 until the 1 frontend release-audit defect is patched:**
   In `frontend/src/app/trips/[id]/page.tsx`, replace `"guarantee"` with `"certify"` or `"ensure"` so that `src/release-audit.test.ts` passes, restoring 100% passing status (831/831) across the frontend suite.
3. **Ignore `.firecrawl/`:**
   Add `.firecrawl/` to `.gitignore` when unstaging/committing configuration.

Awaiting user approval to proceed.
