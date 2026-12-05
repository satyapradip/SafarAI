# SafarAI — Working Tree Recovery and Commit Plan

> **Authority:** Master Engineering Documentation (`DOCS/ARCHITECTURE.md`, `DOCS/PRD.md`, `DOCS/RULES.md`).
> **Date:** 2026-11-19 | **Auditor:** Senior Git & Software Architecture Reviewer
> **Scope:** Complete Working Tree Recovery, File Inventory (217 files), Risky Files Analysis, Cross-Workspace Dependency Graph, Verification Matrix, Blockers, and 10-Stage Dependency-Aware Commit Plan.

## Executive Summary

During the transition from the previous coding agent, the SafarAI working tree accumulated **217 uncommitted file changes** across three workspaces (`packages/types`, `backend`, `frontend`) and project documentation:
- **99 Modified tracked files** (`M`)
- **19 Deleted tracked files** (`D`)
- **99 Untracked new files** (`??`)
- **0 Staged files** (clean index)

To avoid repository corruption, accidental data loss, or premature publication of unverified features, this plan establishes a strict, dependency-aware commit strategy. **No blanket `git add .` or destructive git commands are permitted.**

### Summary of File Classifications

| Classification | Definition | Count | Safety Status |
|---|---|---|---|
| **A. Complete and verified** | Tested with automated unit suites, verified contracts, zero regressions | **75** | Safe to commit |
| **B. Implemented but not fully verified** | Code implemented and passing unit/type checks, awaiting live DB/browser E2E | **92** | Safe to commit as feature slice |
| **C. Incomplete or needs correction** | Algorithmic P0/P1 defects identified (`backend/src/domain/routing/day-planner.ts`) | **1** | Hold for stabilization commit |
| **D. Documentation & Audit** | Architecture specs, engineering dossiers, API contracts, takeover reports | **29** | Safe to commit |
| **E. Local-only or sensitive** | Scratch research files (`.firecrawl/landing-design-inspiration.json`) | **1** | **MUST NOT COMMIT** (add to `.gitignore`) |
| **F. Deleted file requiring review** | Obsolete legacy frontend components, verified 0 remaining active imports | **19** | Safe to record deletions |
| **Total** | | **217** | |

---

## Step 1 — Exact Git State

### 1.1 Branch & Commit Identification
- **Current Branch:** `feat/ui-foundation`
- **Current HEAD Commit:** `7a7a85511563d92495701c9f124ea23387f8bc42`
- **HEAD Commit Subject:** `feat(frontend): app shell completion — tablet rail, Copilot placement, landmarks (DEC-059)`
- **Upstream Tracking Branch:** None configured (`git branch -vv` confirms `feat/ui-foundation` is local-only with no remote tracking branch set).
- **Divergence from `origin/main`:** The branch diverged at common ancestor `cdd4ea1203d4c4d7ac025bfe2fccbe269b6918e7` and is currently **5 commits ahead** locally:
  1. `dca5a64` - `feat(frontend): UI slice 1 — truthful place selection, navigation and opt-in location`
  2. `3272c37` - `feat(frontend): design tokens v5 — tokens.css, Tailwind mapping, next/font`
  3. `9de2dc9` - `feat(frontend): shared UI primitives v5 and accessible overlays`
  4. `b00ae8e` - `fix(security): patch dependency advisories, fail closed on Redis, add readiness probe`
  5. `7a7a855` - `feat(frontend): app shell completion — tablet rail, Copilot placement, landmarks (DEC-059)`

### 1.2 Working Tree Status
- **Staged Changes (`git diff --cached`):** `0` files (Index is completely clean).
- **Unstaged Tracked Modifications (` M `):** `99` files.
- **Unstaged Tracked Deletions (` D `):** `19` files.
- **Untracked Files (`??`):** `99` files.
- **Renamed Files:** `0` files.
- **Total Worktree Changes:** `217` files.

### 1.3 Ignored Files Assessment
The following directories and files are actively ignored by `.gitignore` and remain untracked:
- Node modules: `node_modules/`, `backend/node_modules/`, `frontend/node_modules/`, `packages/types/node_modules/`
- Build caches & outputs: `.turbo/`, `backend/.turbo/`, `frontend/.turbo/`, `packages/types/.turbo/`, `backend/dist/`, `packages/types/dist/`, `frontend/.next/`, `frontend/tsconfig.tsbuildinfo`
- Environment secrets: `backend/.env`, `frontend/.env` (correctly ignored, zero secrets committed)
- Tooling cache: `.kilo/`, `.playwright-mcp/`
- **Unignored Risk:** `.firecrawl/` is **not** currently listed in `.gitignore` and appears as an untracked directory containing `landing-design-inspiration.json`.

### 1.4 Working Tree Immutability Check
The working tree state was verified before and after this audit using `git status --porcelain=v1 -uall`. Exact file count remains precisely **217**. Zero application code modifications, stashes, or resets were executed during this inspection.

---

## Step 2 — Complete File-by-File Inventory

The table below inventories all 217 changed files with exact paths, git status, functional subsystem, dependencies, change type, commit safety, classification (A–F), and audit rationale:

| # | Exact File Path | Git Status | Functional Subsystem | Dependencies | Change Type | Safe to Commit | Class | Rationale / Evidence |
|---|---|---|---|---|---|---|---|---|
| 1 | `.firecrawl/landing-design-inspiration.json` | `Untracked` | Local Scratch | None | New | No | **E** | Local web scraping research artifact (116 KB JSON); not intended for repository version control. |
| 2 | `.npmrc` | `Untracked` | Monorepo Configuration | pnpm | New | Yes | **A** | Sets strict-peer-dependencies=false and auto-install-peers=true for consistent monorepo package installation. |
| 3 | `AUDIT/API-INTEGRATION-AUDIT.md` | `Untracked` | Audit & Evidence | None (Markdown) | New | Yes | **D** | Engineering audit report establishing baseline metrics, consistency checks, and takeover findings. |
| 4 | `AUDIT/CHECKPOINT-0-BASELINE.md` | `Untracked` | Audit & Evidence | None (Markdown) | New | Yes | **D** | Engineering audit report establishing baseline metrics, consistency checks, and takeover findings. |
| 5 | `AUDIT/FRONTEND-CONSISTENCY-AUDIT.md` | `Untracked` | Audit & Evidence | None (Markdown) | New | Yes | **D** | Engineering audit report establishing baseline metrics, consistency checks, and takeover findings. |
| 6 | `AUDIT/FRONTEND-REBUILD-PROGRESS.md` | `Untracked` | Audit & Evidence | None (Markdown) | New | Yes | **D** | Engineering audit report establishing baseline metrics, consistency checks, and takeover findings. |
| 7 | `AUDIT/FUNCTIONALITY-AUDIT.md` | `Untracked` | Audit & Evidence | None (Markdown) | New | Yes | **D** | Engineering audit report establishing baseline metrics, consistency checks, and takeover findings. |
| 8 | `AUDIT/LIVE-TRIP-AUDIT.md` | `Untracked` | Audit & Evidence | None (Markdown) | New | Yes | **D** | Engineering audit report establishing baseline metrics, consistency checks, and takeover findings. |
| 9 | `AUDIT/MAP-PROVIDER-AUDIT.md` | `Untracked` | Audit & Evidence | None (Markdown) | New | Yes | **D** | Engineering audit report establishing baseline metrics, consistency checks, and takeover findings. |
| 10 | `AUDIT/OVERHAUL-ROADMAP.md` | `Untracked` | Audit & Evidence | None (Markdown) | New | Yes | **D** | Engineering audit report establishing baseline metrics, consistency checks, and takeover findings. |
| 11 | `AUDIT/PRODUCT-OVERHAUL-BASELINE.md` | `Untracked` | Audit & Evidence | None (Markdown) | New | Yes | **D** | Engineering audit report establishing baseline metrics, consistency checks, and takeover findings. |
| 12 | `AUDIT/PRODUCTION-READINESS-AUDIT.md` | `Untracked` | Audit & Evidence | None (Markdown) | New | Yes | **D** | Engineering audit report establishing baseline metrics, consistency checks, and takeover findings. |
| 13 | `AUDIT/SAFARAI-FULL-PRODUCT-AUDIT.md` | `Untracked` | Audit & Evidence | None (Markdown) | New | Yes | **D** | Engineering audit report establishing baseline metrics, consistency checks, and takeover findings. |
| 14 | `AUDIT/TAKEOVER-REPORT.md` | `Untracked` | Audit & Evidence | None (Markdown) | New | Yes | **D** | Engineering audit report establishing baseline metrics, consistency checks, and takeover findings. |
| 15 | `backend/prisma/migrations/0003_live_trip/migration.sql` | `Untracked` | Backend Persistence (Prisma) | PostgreSQL, PostGIS, Prisma CLI | New | Yes | **B** | LiveTrip table schema, indexes, and rollback script; syntax tested via unit suite, pending live PostgreSQL execution. |
| 16 | `backend/prisma/rollback/0003_live_trip.down.sql` | `Untracked` | Backend Persistence (Prisma) | PostgreSQL, PostGIS, Prisma CLI | New | Yes | **B** | LiveTrip table schema, indexes, and rollback script; syntax tested via unit suite, pending live PostgreSQL execution. |
| 17 | `backend/prisma/schema.prisma` | `Modified` | Backend Persistence (Prisma) | PostgreSQL, PostGIS, Prisma CLI | Modified | Yes | **B** | LiveTrip table schema, indexes, and rollback script; syntax tested via unit suite, pending live PostgreSQL execution. |
| 18 | `backend/src/api-integration.test.ts` | `Modified` | Backend Application | Express, Prisma, Redis, @safarai/types | Modified | Yes | **A** | Backend service/controller/test verified against strict truthfulness directives; 1352 tests passing. |
| 19 | `backend/src/controllers/itinerary.controller.ts` | `Modified` | Backend Application | Express, Prisma, Redis, @safarai/types | Modified | Yes | **A** | Backend service/controller/test verified against strict truthfulness directives; 1352 tests passing. |
| 20 | `backend/src/controllers/live-trip.controller.ts` | `Untracked` | Backend Live Trip Execution | Prisma, Socket.IO, @safarai/types | New | Yes | **B** | REST endpoints and service for live trip state machine; unit tested with mocks, pending live DB integration. |
| 21 | `backend/src/controllers/trip.controller.ts` | `Modified` | Backend Application | Express, Prisma, Redis, @safarai/types | Modified | Yes | **A** | Backend service/controller/test verified against strict truthfulness directives; 1352 tests passing. |
| 22 | `backend/src/db/migration-0003-live-trip.test.ts` | `Untracked` | Backend Application | Express, Prisma, Redis, @safarai/types | New | Yes | **A** | Backend service/controller/test verified against strict truthfulness directives; 1352 tests passing. |
| 23 | `backend/src/db/seed-safety.ts` | `Modified` | Backend Application | Express, Prisma, Redis, @safarai/types | Modified | Yes | **A** | Backend service/controller/test verified against strict truthfulness directives; 1352 tests passing. |
| 24 | `backend/src/domain/analytics/carbon-analytics.truth.test.ts` | `Modified` | Backend Application | Express, Prisma, Redis, @safarai/types | Modified | Yes | **A** | Backend service/controller/test verified against strict truthfulness directives; 1352 tests passing. |
| 25 | `backend/src/domain/copilot/sos.test.ts` | `Modified` | Backend Application | Express, Prisma, Redis, @safarai/types | Modified | Yes | **A** | Backend service/controller/test verified against strict truthfulness directives; 1352 tests passing. |
| 26 | `backend/src/domain/corridor-sources.test.ts` | `Modified` | Backend Application | Express, Prisma, Redis, @safarai/types | Modified | Yes | **A** | Backend service/controller/test verified against strict truthfulness directives; 1352 tests passing. |
| 27 | `backend/src/domain/routing/ai-planning.test.ts` | `Modified` | Backend Application | Express, Prisma, Redis, @safarai/types | Modified | Yes | **A** | Backend service/controller/test verified against strict truthfulness directives; 1352 tests passing. |
| 28 | `backend/src/domain/routing/day-planner.test.ts` | `Untracked` | Backend Domain Routing Tests | day-planner.ts, vitest | New | Yes | **B** | Tests day partitioning logic; all 13 existing assertions pass, but test suite must be expanded to cover edge case fixes. |
| 29 | `backend/src/domain/routing/day-planner.ts` | `Untracked` | Backend Domain Routing | @safarai/types, luxon | New | Pending Stabilization | **C** | Core itinerary day-partitioning algorithm; working for standard routes but identified P0/P1 defects (empty geometry, boundary collision, modulo time) require stabilization. |
| 30 | `backend/src/domain/routing/itinerary-narrative-boundary.test.ts` | `Modified` | Backend Application | Express, Prisma, Redis, @safarai/types | Modified | Yes | **A** | Backend service/controller/test verified against strict truthfulness directives; 1352 tests passing. |
| 31 | `backend/src/domain/routing/itinerary-narrative-boundary.ts` | `Modified` | Backend Application | Express, Prisma, Redis, @safarai/types | Modified | Yes | **A** | Backend service/controller/test verified against strict truthfulness directives; 1352 tests passing. |
| 32 | `backend/src/domain/routing/safety.test.ts` | `Modified` | Backend Application | Express, Prisma, Redis, @safarai/types | Modified | Yes | **A** | Backend service/controller/test verified against strict truthfulness directives; 1352 tests passing. |
| 33 | `backend/src/domain/routing/weather.validation.test.ts` | `Modified` | Backend Application | Express, Prisma, Redis, @safarai/types | Modified | Yes | **A** | Backend service/controller/test verified against strict truthfulness directives; 1352 tests passing. |
| 34 | `backend/src/middleware/rate-limit.middleware.ts` | `Modified` | Backend Application | Express, Prisma, Redis, @safarai/types | Modified | Yes | **A** | Backend service/controller/test verified against strict truthfulness directives; 1352 tests passing. |
| 35 | `backend/src/realtime/socket.security.test.ts` | `Modified` | Backend Application | Express, Prisma, Redis, @safarai/types | Modified | Yes | **A** | Backend service/controller/test verified against strict truthfulness directives; 1352 tests passing. |
| 36 | `backend/src/realtime/socket.ts` | `Modified` | Backend Application | Express, Prisma, Redis, @safarai/types | Modified | Yes | **A** | Backend service/controller/test verified against strict truthfulness directives; 1352 tests passing. |
| 37 | `backend/src/repositories/station.mapper.ts` | `Modified` | Backend Application | Express, Prisma, Redis, @safarai/types | Modified | Yes | **A** | Backend service/controller/test verified against strict truthfulness directives; 1352 tests passing. |
| 38 | `backend/src/repositories/station.repository.ts` | `Modified` | Backend Application | Express, Prisma, Redis, @safarai/types | Modified | Yes | **A** | Backend service/controller/test verified against strict truthfulness directives; 1352 tests passing. |
| 39 | `backend/src/routes/ev-inputs.test.ts` | `Modified` | Backend Application | Express, Prisma, Redis, @safarai/types | Modified | Yes | **A** | Backend service/controller/test verified against strict truthfulness directives; 1352 tests passing. |
| 40 | `backend/src/routes/live-trip.routes.test.ts` | `Untracked` | Backend Live Trip Execution | Prisma, Socket.IO, @safarai/types | New | Yes | **B** | REST endpoints and service for live trip state machine; unit tested with mocks, pending live DB integration. |
| 41 | `backend/src/routes/station.available-filter.test.ts` | `Modified` | Backend Application | Express, Prisma, Redis, @safarai/types | Modified | Yes | **A** | Backend service/controller/test verified against strict truthfulness directives; 1352 tests passing. |
| 42 | `backend/src/routes/station.search.test.ts` | `Untracked` | Backend Application | Express, Prisma, Redis, @safarai/types | New | Yes | **A** | Backend service/controller/test verified against strict truthfulness directives; 1352 tests passing. |
| 43 | `backend/src/routes/trip.routes.ts` | `Modified` | Backend Application | Express, Prisma, Redis, @safarai/types | Modified | Yes | **A** | Backend service/controller/test verified against strict truthfulness directives; 1352 tests passing. |
| 44 | `backend/src/services/ai-planning.service.ts` | `Modified` | Backend Application | Express, Prisma, Redis, @safarai/types | Modified | Yes | **A** | Backend service/controller/test verified against strict truthfulness directives; 1352 tests passing. |
| 45 | `backend/src/services/carbon-analytics.service.ts` | `Modified` | Backend Application | Express, Prisma, Redis, @safarai/types | Modified | Yes | **A** | Backend service/controller/test verified against strict truthfulness directives; 1352 tests passing. |
| 46 | `backend/src/services/live-trip.service.test.ts` | `Untracked` | Backend Live Trip Execution | Prisma, Socket.IO, @safarai/types | New | Yes | **B** | REST endpoints and service for live trip state machine; unit tested with mocks, pending live DB integration. |
| 47 | `backend/src/services/live-trip.service.ts` | `Untracked` | Backend Live Trip Execution | Prisma, Socket.IO, @safarai/types | New | Yes | **B** | REST endpoints and service for live trip state machine; unit tested with mocks, pending live DB integration. |
| 48 | `backend/src/services/route.service.ts` | `Modified` | Backend Application | Express, Prisma, Redis, @safarai/types | Modified | Yes | **A** | Backend service/controller/test verified against strict truthfulness directives; 1352 tests passing. |
| 49 | `backend/src/services/sos.service.ts` | `Modified` | Backend Application | Express, Prisma, Redis, @safarai/types | Modified | Yes | **A** | Backend service/controller/test verified against strict truthfulness directives; 1352 tests passing. |
| 50 | `backend/src/services/station.service.ts` | `Modified` | Backend Application | Express, Prisma, Redis, @safarai/types | Modified | Yes | **A** | Backend service/controller/test verified against strict truthfulness directives; 1352 tests passing. |
| 51 | `backend/src/services/trip.service.ts` | `Modified` | Backend Application | Express, Prisma, Redis, @safarai/types | Modified | Yes | **A** | Backend service/controller/test verified against strict truthfulness directives; 1352 tests passing. |
| 52 | `backend/src/services/weather.service.ts` | `Modified` | Backend Application | Express, Prisma, Redis, @safarai/types | Modified | Yes | **A** | Backend service/controller/test verified against strict truthfulness directives; 1352 tests passing. |
| 53 | `DOCS/ARCHITECTURE.md` | `Modified` | Architecture & Specifications | None (Markdown) | Modified | Yes | **D** | System architecture, API contracts, engineering dossiers, and product specifications. |
| 54 | `DOCS/DATA-SOURCES.md` | `Modified` | Architecture & Specifications | None (Markdown) | Modified | Yes | **D** | System architecture, API contracts, engineering dossiers, and product specifications. |
| 55 | `DOCS/DESIGN.md` | `Modified` | Architecture & Specifications | None (Markdown) | Modified | Yes | **D** | System architecture, API contracts, engineering dossiers, and product specifications. |
| 56 | `DOCS/ENGINEERING-DEEP-DIVE.md` | `Untracked` | Architecture & Specifications | None (Markdown) | New | Yes | **D** | System architecture, API contracts, engineering dossiers, and product specifications. |
| 57 | `DOCS/ENGINEERING/01-system-architecture.md` | `Untracked` | Architecture & Specifications | None (Markdown) | New | Yes | **D** | System architecture, API contracts, engineering dossiers, and product specifications. |
| 58 | `DOCS/ENGINEERING/02-api-contracts.md` | `Untracked` | Architecture & Specifications | None (Markdown) | New | Yes | **D** | System architecture, API contracts, engineering dossiers, and product specifications. |
| 59 | `DOCS/ENGINEERING/03-trip-planning.md` | `Untracked` | Architecture & Specifications | None (Markdown) | New | Yes | **D** | System architecture, API contracts, engineering dossiers, and product specifications. |
| 60 | `DOCS/ENGINEERING/04-feature-dossiers.md` | `Untracked` | Architecture & Specifications | None (Markdown) | New | Yes | **D** | System architecture, API contracts, engineering dossiers, and product specifications. |
| 61 | `DOCS/ENGINEERING/05-failure-and-security.md` | `Untracked` | Architecture & Specifications | None (Markdown) | New | Yes | **D** | System architecture, API contracts, engineering dossiers, and product specifications. |
| 62 | `DOCS/ENGINEERING/06-testing-evidence.md` | `Untracked` | Architecture & Specifications | None (Markdown) | New | Yes | **D** | System architecture, API contracts, engineering dossiers, and product specifications. |
| 63 | `DOCS/ENGINEERING/07-mvp-and-release.md` | `Untracked` | Architecture & Specifications | None (Markdown) | New | Yes | **D** | System architecture, API contracts, engineering dossiers, and product specifications. |
| 64 | `DOCS/ENGINEERING/README.md` | `Untracked` | Architecture & Specifications | None (Markdown) | New | Yes | **D** | System architecture, API contracts, engineering dossiers, and product specifications. |
| 65 | `DOCS/MEMORY.md` | `Modified` | Architecture & Specifications | None (Markdown) | Modified | Yes | **D** | System architecture, API contracts, engineering dossiers, and product specifications. |
| 66 | `DOCS/PAGES.md` | `Modified` | Architecture & Specifications | None (Markdown) | Modified | Yes | **D** | System architecture, API contracts, engineering dossiers, and product specifications. |
| 67 | `DOCS/PHASE-11-RELEASE-READINESS.md` | `Untracked` | Architecture & Specifications | None (Markdown) | New | Yes | **D** | System architecture, API contracts, engineering dossiers, and product specifications. |
| 68 | `DOCS/PHASE-8-VERIFICATION-HANDOFF.md` | `Untracked` | Architecture & Specifications | None (Markdown) | New | Yes | **D** | System architecture, API contracts, engineering dossiers, and product specifications. |
| 69 | `frontend/AGENTS.md` | `Modified` | Frontend Guidelines | None (Markdown) | Modified | Yes | **D** | Frontend directives and design system guidelines. |
| 70 | `frontend/package.json` | `Modified` | Frontend Dependencies | React 19, Next.js 16.4.3 | Modified | Yes | **B** | Upgraded React and React-DOM to 19.0.0; builds and passes all 820 tests, pending browser runtime verification. |
| 71 | `frontend/src/app-shell.test.ts` | `Modified` | Frontend Test Suites & Providers | Vitest, React Testing Library | Modified | Yes | **A** | Comprehensive frontend regression and integration test suites enforcing architecture and design compliance. |
| 72 | `frontend/src/app/(auth)/login/page.tsx` | `Modified` | Frontend Application Routes | Next.js App Router, React Query | Modified | Yes | **B** | App Router pages for authentication, dashboard, stations, and trips; unit tested and build cleanly, pending browser navigation tests. |
| 73 | `frontend/src/app/(auth)/register/page.tsx` | `Modified` | Frontend Application Routes | Next.js App Router, React Query | Modified | Yes | **B** | App Router pages for authentication, dashboard, stations, and trips; unit tested and build cleanly, pending browser navigation tests. |
| 74 | `frontend/src/app/(dashboard)/battery/page.tsx` | `Modified` | Frontend Application Routes | Next.js App Router, React Query | Modified | Yes | **B** | App Router pages for authentication, dashboard, stations, and trips; unit tested and build cleanly, pending browser navigation tests. |
| 75 | `frontend/src/app/(dashboard)/dashboard/page.tsx` | `Modified` | Frontend Application Routes | Next.js App Router, React Query | Modified | Yes | **B** | App Router pages for authentication, dashboard, stations, and trips; unit tested and build cleanly, pending browser navigation tests. |
| 76 | `frontend/src/app/(dashboard)/profile/layout.tsx` | `Untracked` | Frontend Application Routes | Next.js App Router, React Query | New | Yes | **B** | App Router pages for authentication, dashboard, stations, and trips; unit tested and build cleanly, pending browser navigation tests. |
| 77 | `frontend/src/app/(dashboard)/profile/page.tsx` | `Untracked` | Frontend Application Routes | Next.js App Router, React Query | New | Yes | **B** | App Router pages for authentication, dashboard, stations, and trips; unit tested and build cleanly, pending browser navigation tests. |
| 78 | `frontend/src/app/(dashboard)/sos/page.tsx` | `Modified` | Frontend Application Routes | Next.js App Router, React Query | Modified | Yes | **B** | App Router pages for authentication, dashboard, stations, and trips; unit tested and build cleanly, pending browser navigation tests. |
| 79 | `frontend/src/app/(dashboard)/stations/[id]/page.tsx` | `Modified` | Frontend Application Routes | Next.js App Router, React Query | Modified | Yes | **B** | App Router pages for authentication, dashboard, stations, and trips; unit tested and build cleanly, pending browser navigation tests. |
| 80 | `frontend/src/app/(dashboard)/stations/page.tsx` | `Modified` | Frontend Application Routes | Next.js App Router, React Query | Modified | Yes | **B** | App Router pages for authentication, dashboard, stations, and trips; unit tested and build cleanly, pending browser navigation tests. |
| 81 | `frontend/src/app/layout.tsx` | `Modified` | Frontend Test Suites & Providers | Vitest, React Testing Library | Modified | Yes | **A** | Comprehensive frontend regression and integration test suites enforcing architecture and design compliance. |
| 82 | `frontend/src/app/page.tsx` | `Modified` | Frontend Test Suites & Providers | Vitest, React Testing Library | Modified | Yes | **A** | Comprehensive frontend regression and integration test suites enforcing architecture and design compliance. |
| 83 | `frontend/src/app/trips/[id]/layout.tsx` | `Modified` | Frontend Application Routes | Next.js App Router, React Query | Modified | Yes | **B** | App Router pages for authentication, dashboard, stations, and trips; unit tested and build cleanly, pending browser navigation tests. |
| 84 | `frontend/src/app/trips/[id]/live/layout.tsx` | `Modified` | Frontend Application Routes | Next.js App Router, React Query | Modified | Yes | **B** | App Router pages for authentication, dashboard, stations, and trips; unit tested and build cleanly, pending browser navigation tests. |
| 85 | `frontend/src/app/trips/[id]/live/page.tsx` | `Modified` | Frontend Application Routes | Next.js App Router, React Query | Modified | Yes | **B** | App Router pages for authentication, dashboard, stations, and trips; unit tested and build cleanly, pending browser navigation tests. |
| 86 | `frontend/src/app/trips/[id]/loading.tsx` | `Modified` | Frontend Application Routes | Next.js App Router, React Query | Modified | Yes | **B** | App Router pages for authentication, dashboard, stations, and trips; unit tested and build cleanly, pending browser navigation tests. |
| 87 | `frontend/src/app/trips/[id]/page.tsx` | `Modified` | Frontend Application Routes | Next.js App Router, React Query | Modified | Yes | **B** | App Router pages for authentication, dashboard, stations, and trips; unit tested and build cleanly, pending browser navigation tests. |
| 88 | `frontend/src/app/trips/page.tsx` | `Untracked` | Frontend Application Routes | Next.js App Router, React Query | New | Yes | **B** | App Router pages for authentication, dashboard, stations, and trips; unit tested and build cleanly, pending browser navigation tests. |
| 89 | `frontend/src/app/trips/plan/page.tsx` | `Modified` | Frontend Application Routes | Next.js App Router, React Query | Modified | Yes | **B** | App Router pages for authentication, dashboard, stations, and trips; unit tested and build cleanly, pending browser navigation tests. |
| 90 | `frontend/src/components/account/AccountLoadError.tsx` | `Untracked` | Frontend Test Suites & Providers | Vitest, React Testing Library | New | Yes | **A** | Comprehensive frontend regression and integration test suites enforcing architecture and design compliance. |
| 91 | `frontend/src/components/auth/AuthShell.tsx` | `Untracked` | Frontend Test Suites & Providers | Vitest, React Testing Library | New | Yes | **A** | Comprehensive frontend regression and integration test suites enforcing architecture and design compliance. |
| 92 | `frontend/src/components/auth/RequireAuth.tsx` | `Untracked` | Frontend Test Suites & Providers | Vitest, React Testing Library | New | Yes | **A** | Comprehensive frontend regression and integration test suites enforcing architecture and design compliance. |
| 93 | `frontend/src/components/battery/BatteryPanels.tsx` | `Untracked` | Frontend Dashboard & Account UI | React Query, @safarai/types | New | Yes | **B** | Dashboard cards, battery monitoring panels, and vehicle management UI; unit tested. |
| 94 | `frontend/src/components/copilot/QuickSOSButton.tsx` | `Modified` | Frontend Test Suites & Providers | Vitest, React Testing Library | Modified | Yes | **A** | Comprehensive frontend regression and integration test suites enforcing architecture and design compliance. |
| 95 | `frontend/src/components/dashboard/JourneyCard.tsx` | `Untracked` | Frontend Dashboard & Account UI | React Query, @safarai/types | New | Yes | **B** | Dashboard cards, battery monitoring panels, and vehicle management UI; unit tested. |
| 96 | `frontend/src/components/dashboard/QuickActions.tsx` | `Untracked` | Frontend Dashboard & Account UI | React Query, @safarai/types | New | Yes | **B** | Dashboard cards, battery monitoring panels, and vehicle management UI; unit tested. |
| 97 | `frontend/src/components/dashboard/RecentTrips.tsx` | `Untracked` | Frontend Dashboard & Account UI | React Query, @safarai/types | New | Yes | **B** | Dashboard cards, battery monitoring panels, and vehicle management UI; unit tested. |
| 98 | `frontend/src/components/dashboard/VehicleCard.tsx` | `Untracked` | Frontend Dashboard & Account UI | React Query, @safarai/types | New | Yes | **B** | Dashboard cards, battery monitoring panels, and vehicle management UI; unit tested. |
| 99 | `frontend/src/components/error/NotFoundView.tsx` | `Modified` | Frontend Test Suites & Providers | Vitest, React Testing Library | Modified | Yes | **A** | Comprehensive frontend regression and integration test suites enforcing architecture and design compliance. |
| 100 | `frontend/src/components/itinerary/DayTimeline.tsx` | `Deleted` | Legacy Frontend Component (Deprecated) | Replaced by single-page planner / rebuilt UI | Deleted | Yes | **F** | Obsolete multi-step wizard or legacy landing component; verified 0 active imports exist across entire codebase. |
| 101 | `frontend/src/components/itinerary/ItineraryItemCard.tsx` | `Deleted` | Legacy Frontend Component (Deprecated) | Replaced by single-page planner / rebuilt UI | Deleted | Yes | **F** | Obsolete multi-step wizard or legacy landing component; verified 0 active imports exist across entire codebase. |
| 102 | `frontend/src/components/landing/FeaturePillars.tsx` | `Deleted` | Legacy Frontend Component (Deprecated) | Replaced by single-page planner / rebuilt UI | Deleted | Yes | **F** | Obsolete multi-step wizard or legacy landing component; verified 0 active imports exist across entire codebase. |
| 103 | `frontend/src/components/landing/FloatingTravelConsole.tsx` | `Deleted` | Legacy Frontend Component (Deprecated) | Replaced by single-page planner / rebuilt UI | Deleted | Yes | **F** | Obsolete multi-step wizard or legacy landing component; verified 0 active imports exist across entire codebase. |
| 104 | `frontend/src/components/landing/HeroHorizon.tsx` | `Deleted` | Legacy Frontend Component (Deprecated) | Replaced by single-page planner / rebuilt UI | Deleted | Yes | **F** | Obsolete multi-step wizard or legacy landing component; verified 0 active imports exist across entire codebase. |
| 105 | `frontend/src/components/landing/HowItWorksFlow.tsx` | `Deleted` | Legacy Frontend Component (Deprecated) | Replaced by single-page planner / rebuilt UI | Deleted | Yes | **F** | Obsolete multi-step wizard or legacy landing component; verified 0 active imports exist across entire codebase. |
| 106 | `frontend/src/components/landing/JourneyStarter.tsx` | `Untracked` | Frontend Landing Page | Lucide icons, design tokens | New | Yes | **B** | Rebuilt truthful landing page components adhering to Antigravity design directives; unit tested, pending browser visual audit. |
| 107 | `frontend/src/components/landing/LandingFooter.tsx` | `Modified` | Frontend Landing Page | Lucide icons, design tokens | Modified | Yes | **B** | Rebuilt truthful landing page components adhering to Antigravity design directives; unit tested, pending browser visual audit. |
| 108 | `frontend/src/components/landing/LandingHeader.tsx` | `Untracked` | Frontend Landing Page | Lucide icons, design tokens | New | Yes | **B** | Rebuilt truthful landing page components adhering to Antigravity design directives; unit tested, pending browser visual audit. |
| 109 | `frontend/src/components/landing/LandingHero.tsx` | `Untracked` | Frontend Landing Page | Lucide icons, design tokens | New | Yes | **B** | Rebuilt truthful landing page components adhering to Antigravity design directives; unit tested, pending browser visual audit. |
| 110 | `frontend/src/components/landing/LandingNavbar.tsx` | `Deleted` | Legacy Frontend Component (Deprecated) | Replaced by single-page planner / rebuilt UI | Deleted | Yes | **F** | Obsolete multi-step wizard or legacy landing component; verified 0 active imports exist across entire codebase. |
| 111 | `frontend/src/components/landing/LandingSections.tsx` | `Untracked` | Frontend Landing Page | Lucide icons, design tokens | New | Yes | **B** | Rebuilt truthful landing page components adhering to Antigravity design directives; unit tested, pending browser visual audit. |
| 112 | `frontend/src/components/landing/RouteIllustration.tsx` | `Untracked` | Frontend Landing Page | Lucide icons, design tokens | New | Yes | **B** | Rebuilt truthful landing page components adhering to Antigravity design directives; unit tested, pending browser visual audit. |
| 113 | `frontend/src/components/landing/ScenicCorridorsGrid.tsx` | `Deleted` | Legacy Frontend Component (Deprecated) | Replaced by single-page planner / rebuilt UI | Deleted | Yes | **F** | Obsolete multi-step wizard or legacy landing component; verified 0 active imports exist across entire codebase. |
| 114 | `frontend/src/components/landing/StatsAndTestimonials.tsx` | `Deleted` | Legacy Frontend Component (Deprecated) | Replaced by single-page planner / rebuilt UI | Deleted | Yes | **F** | Obsolete multi-step wizard or legacy landing component; verified 0 active imports exist across entire codebase. |
| 115 | `frontend/src/components/landing/TierPricingMatrix.tsx` | `Deleted` | Legacy Frontend Component (Deprecated) | Replaced by single-page planner / rebuilt UI | Deleted | Yes | **F** | Obsolete multi-step wizard or legacy landing component; verified 0 active imports exist across entire codebase. |
| 116 | `frontend/src/components/map/LeafletRouteMap.tsx` | `Modified` | Frontend Map Integration | Leaflet, react-leaflet | Modified | Yes | **B** | Leaflet map components for routes and stations; unit tests use mock leaflet instances, pending browser map tile load test. |
| 117 | `frontend/src/components/map/StationLocatorMap.tsx` | `Modified` | Frontend Map Integration | Leaflet, react-leaflet | Modified | Yes | **B** | Leaflet map components for routes and stations; unit tests use mock leaflet instances, pending browser map tile load test. |
| 118 | `frontend/src/components/planner/PlannerParts.tsx` | `Untracked` | Frontend Trip Planning & Itinerary UI | React Query, @safarai/types | New | Yes | **B** | Rebuilt single-page trip planner, conditions form, and itinerary views; unit tested, pending browser verification. |
| 119 | `frontend/src/components/planner/PlannerSummary.tsx` | `Untracked` | Frontend Trip Planning & Itinerary UI | React Query, @safarai/types | New | Yes | **B** | Rebuilt single-page trip planner, conditions form, and itinerary views; unit tested, pending browser verification. |
| 120 | `frontend/src/components/profile/VehicleList.tsx` | `Untracked` | Frontend Dashboard & Account UI | React Query, @safarai/types | New | Yes | **B** | Dashboard cards, battery monitoring panels, and vehicle management UI; unit tested. |
| 121 | `frontend/src/components/route/ChargingPlanCard.tsx` | `Modified` | Frontend Test Suites & Providers | Vitest, React Testing Library | Modified | Yes | **A** | Comprehensive frontend regression and integration test suites enforcing architecture and design compliance. |
| 122 | `frontend/src/components/shared/AppShell.tsx` | `Modified` | Frontend Shared UI Primitives | Tailwind CSS, Lucide icons | Modified | Yes | **A** | AppShell, Navbar, Sidebar, MobileBottomNav, and base UI primitives; thoroughly tested with 100% passing tests. |
| 123 | `frontend/src/components/shared/Brand.tsx` | `Untracked` | Frontend Shared UI Primitives | Tailwind CSS, Lucide icons | New | Yes | **A** | AppShell, Navbar, Sidebar, MobileBottomNav, and base UI primitives; thoroughly tested with 100% passing tests. |
| 124 | `frontend/src/components/shared/ConnectionNotice.tsx` | `Untracked` | Frontend Shared UI Primitives | Tailwind CSS, Lucide icons | New | Yes | **A** | AppShell, Navbar, Sidebar, MobileBottomNav, and base UI primitives; thoroughly tested with 100% passing tests. |
| 125 | `frontend/src/components/shared/MobileBottomNav.tsx` | `Modified` | Frontend Shared UI Primitives | Tailwind CSS, Lucide icons | Modified | Yes | **A** | AppShell, Navbar, Sidebar, MobileBottomNav, and base UI primitives; thoroughly tested with 100% passing tests. |
| 126 | `frontend/src/components/shared/Navbar.tsx` | `Modified` | Frontend Shared UI Primitives | Tailwind CSS, Lucide icons | Modified | Yes | **A** | AppShell, Navbar, Sidebar, MobileBottomNav, and base UI primitives; thoroughly tested with 100% passing tests. |
| 127 | `frontend/src/components/shared/RoleBadge.tsx` | `Deleted` | Legacy Frontend Component (Deprecated) | Replaced by single-page planner / rebuilt UI | Deleted | Yes | **F** | Obsolete multi-step wizard or legacy landing component; verified 0 active imports exist across entire codebase. |
| 128 | `frontend/src/components/shared/Sidebar.tsx` | `Modified` | Frontend Shared UI Primitives | Tailwind CSS, Lucide icons | Modified | Yes | **A** | AppShell, Navbar, Sidebar, MobileBottomNav, and base UI primitives; thoroughly tested with 100% passing tests. |
| 129 | `frontend/src/components/station/StationCard.tsx` | `Modified` | Frontend Test Suites & Providers | Vitest, React Testing Library | Modified | Yes | **A** | Comprehensive frontend regression and integration test suites enforcing architecture and design compliance. |
| 130 | `frontend/src/components/station/StationFilterBar.tsx` | `Modified` | Frontend Test Suites & Providers | Vitest, React Testing Library | Modified | Yes | **A** | Comprehensive frontend regression and integration test suites enforcing architecture and design compliance. |
| 131 | `frontend/src/components/trip/ConditionsForm.tsx` | `Untracked` | Frontend Trip Planning & Itinerary UI | React Query, @safarai/types | New | Yes | **B** | Rebuilt single-page trip planner, conditions form, and itinerary views; unit tested, pending browser verification. |
| 132 | `frontend/src/components/trip/ItinerarySection.tsx` | `Untracked` | Frontend Trip Planning & Itinerary UI | React Query, @safarai/types | New | Yes | **B** | Rebuilt single-page trip planner, conditions form, and itinerary views; unit tested, pending browser verification. |
| 133 | `frontend/src/components/trips/TripHistory.tsx` | `Untracked` | Frontend Trip Planning & Itinerary UI | React Query, @safarai/types | New | Yes | **B** | Rebuilt single-page trip planner, conditions form, and itinerary views; unit tested, pending browser verification. |
| 134 | `frontend/src/components/ui/badge.tsx` | `Untracked` | Frontend Shared UI Primitives | Tailwind CSS, Lucide icons | New | Yes | **A** | AppShell, Navbar, Sidebar, MobileBottomNav, and base UI primitives; thoroughly tested with 100% passing tests. |
| 135 | `frontend/src/components/ui/field.tsx` | `Modified` | Frontend Shared UI Primitives | Tailwind CSS, Lucide icons | Modified | Yes | **A** | AppShell, Navbar, Sidebar, MobileBottomNav, and base UI primitives; thoroughly tested with 100% passing tests. |
| 136 | `frontend/src/components/ui/loading-state.tsx` | `Untracked` | Frontend Shared UI Primitives | Tailwind CSS, Lucide icons | New | Yes | **A** | AppShell, Navbar, Sidebar, MobileBottomNav, and base UI primitives; thoroughly tested with 100% passing tests. |
| 137 | `frontend/src/components/ui/notice.tsx` | `Untracked` | Frontend Shared UI Primitives | Tailwind CSS, Lucide icons | New | Yes | **A** | AppShell, Navbar, Sidebar, MobileBottomNav, and base UI primitives; thoroughly tested with 100% passing tests. |
| 138 | `frontend/src/components/ui/page-header.tsx` | `Modified` | Frontend Shared UI Primitives | Tailwind CSS, Lucide icons | Modified | Yes | **A** | AppShell, Navbar, Sidebar, MobileBottomNav, and base UI primitives; thoroughly tested with 100% passing tests. |
| 139 | `frontend/src/components/wizard/EVParamSelector.tsx` | `Deleted` | Legacy Frontend Component (Deprecated) | Replaced by single-page planner / rebuilt UI | Deleted | Yes | **F** | Obsolete multi-step wizard or legacy landing component; verified 0 active imports exist across entire codebase. |
| 140 | `frontend/src/components/wizard/ModeSelectorCard.tsx` | `Deleted` | Legacy Frontend Component (Deprecated) | Replaced by single-page planner / rebuilt UI | Deleted | Yes | **F** | Obsolete multi-step wizard or legacy landing component; verified 0 active imports exist across entire codebase. |
| 141 | `frontend/src/components/wizard/PlaceSearchField.tsx` | `Modified` | Frontend Test Suites & Providers | Vitest, React Testing Library | Modified | Yes | **A** | Comprehensive frontend regression and integration test suites enforcing architecture and design compliance. |
| 142 | `frontend/src/components/wizard/StepBudgetFood.tsx` | `Deleted` | Legacy Frontend Component (Deprecated) | Replaced by single-page planner / rebuilt UI | Deleted | Yes | **F** | Obsolete multi-step wizard or legacy landing component; verified 0 active imports exist across entire codebase. |
| 143 | `frontend/src/components/wizard/StepDates.tsx` | `Deleted` | Legacy Frontend Component (Deprecated) | Replaced by single-page planner / rebuilt UI | Deleted | Yes | **F** | Obsolete multi-step wizard or legacy landing component; verified 0 active imports exist across entire codebase. |
| 144 | `frontend/src/components/wizard/StepGroupVibe.tsx` | `Deleted` | Legacy Frontend Component (Deprecated) | Replaced by single-page planner / rebuilt UI | Deleted | Yes | **F** | Obsolete multi-step wizard or legacy landing component; verified 0 active imports exist across entire codebase. |
| 145 | `frontend/src/components/wizard/StepRoute.tsx` | `Deleted` | Legacy Frontend Component (Deprecated) | Replaced by single-page planner / rebuilt UI | Deleted | Yes | **F** | Obsolete multi-step wizard or legacy landing component; verified 0 active imports exist across entire codebase. |
| 146 | `frontend/src/components/wizard/TouristParamSelector.tsx` | `Deleted` | Legacy Frontend Component (Deprecated) | Replaced by single-page planner / rebuilt UI | Deleted | Yes | **F** | Obsolete multi-step wizard or legacy landing component; verified 0 active imports exist across entire codebase. |
| 147 | `frontend/src/components/wizard/WizardSummaryCard.tsx` | `Deleted` | Legacy Frontend Component (Deprecated) | Replaced by single-page planner / rebuilt UI | Deleted | Yes | **F** | Obsolete multi-step wizard or legacy landing component; verified 0 active imports exist across entire codebase. |
| 148 | `frontend/src/design-tokens.test.ts` | `Modified` | Frontend Test Suites & Providers | Vitest, React Testing Library | Modified | Yes | **A** | Comprehensive frontend regression and integration test suites enforcing architecture and design compliance. |
| 149 | `frontend/src/lib/account-errors.ts` | `Untracked` | Frontend Core Client & State | @safarai/types, React Query, Socket.IO | New | Yes | **B** | Client services, API error handlers, geocoding helpers, and realtime hooks; 820 tests passing. |
| 150 | `frontend/src/lib/api-client.errors.test.ts` | `Modified` | Frontend Core Client & State | @safarai/types, React Query, Socket.IO | Modified | Yes | **B** | Client services, API error handlers, geocoding helpers, and realtime hooks; 820 tests passing. |
| 151 | `frontend/src/lib/api-client.session.test.ts` | `Untracked` | Frontend Core Client & State | @safarai/types, React Query, Socket.IO | New | Yes | **B** | Client services, API error handlers, geocoding helpers, and realtime hooks; 820 tests passing. |
| 152 | `frontend/src/lib/api-client.ts` | `Modified` | Frontend Core Client & State | @safarai/types, React Query, Socket.IO | Modified | Yes | **B** | Client services, API error handlers, geocoding helpers, and realtime hooks; 820 tests passing. |
| 153 | `frontend/src/lib/auth-routes.test.ts` | `Untracked` | Frontend Core Client & State | @safarai/types, React Query, Socket.IO | New | Yes | **B** | Client services, API error handlers, geocoding helpers, and realtime hooks; 820 tests passing. |
| 154 | `frontend/src/lib/auth-routes.ts` | `Untracked` | Frontend Core Client & State | @safarai/types, React Query, Socket.IO | New | Yes | **B** | Client services, API error handlers, geocoding helpers, and realtime hooks; 820 tests passing. |
| 155 | `frontend/src/lib/auth-validation.ts` | `Untracked` | Frontend Core Client & State | @safarai/types, React Query, Socket.IO | New | Yes | **B** | Client services, API error handlers, geocoding helpers, and realtime hooks; 820 tests passing. |
| 156 | `frontend/src/lib/battery-view.test.ts` | `Untracked` | Frontend Core Client & State | @safarai/types, React Query, Socket.IO | New | Yes | **B** | Client services, API error handlers, geocoding helpers, and realtime hooks; 820 tests passing. |
| 157 | `frontend/src/lib/battery-view.ts` | `Untracked` | Frontend Core Client & State | @safarai/types, React Query, Socket.IO | New | Yes | **B** | Client services, API error handlers, geocoding helpers, and realtime hooks; 820 tests passing. |
| 158 | `frontend/src/lib/connection-notice.ts` | `Untracked` | Frontend Core Client & State | @safarai/types, React Query, Socket.IO | New | Yes | **B** | Client services, API error handlers, geocoding helpers, and realtime hooks; 820 tests passing. |
| 159 | `frontend/src/lib/corridor-sources.test.ts` | `Modified` | Frontend Core Client & State | @safarai/types, React Query, Socket.IO | Modified | Yes | **B** | Client services, API error handlers, geocoding helpers, and realtime hooks; 820 tests passing. |
| 160 | `frontend/src/lib/dashboard.test.ts` | `Modified` | Frontend Core Client & State | @safarai/types, React Query, Socket.IO | Modified | Yes | **B** | Client services, API error handlers, geocoding helpers, and realtime hooks; 820 tests passing. |
| 161 | `frontend/src/lib/dashboard.ts` | `Modified` | Frontend Core Client & State | @safarai/types, React Query, Socket.IO | Modified | Yes | **B** | Client services, API error handlers, geocoding helpers, and realtime hooks; 820 tests passing. |
| 162 | `frontend/src/lib/emergency.sign-in.test.ts` | `Modified` | Frontend Core Client & State | @safarai/types, React Query, Socket.IO | Modified | Yes | **B** | Client services, API error handlers, geocoding helpers, and realtime hooks; 820 tests passing. |
| 163 | `frontend/src/lib/emergency.test.ts` | `Modified` | Frontend Core Client & State | @safarai/types, React Query, Socket.IO | Modified | Yes | **B** | Client services, API error handlers, geocoding helpers, and realtime hooks; 820 tests passing. |
| 164 | `frontend/src/lib/emergency.ts` | `Modified` | Frontend Core Client & State | @safarai/types, React Query, Socket.IO | Modified | Yes | **B** | Client services, API error handlers, geocoding helpers, and realtime hooks; 820 tests passing. |
| 165 | `frontend/src/lib/ev-inputs.test.ts` | `Modified` | Frontend Core Client & State | @safarai/types, React Query, Socket.IO | Modified | Yes | **B** | Client services, API error handlers, geocoding helpers, and realtime hooks; 820 tests passing. |
| 166 | `frontend/src/lib/geocoding.test.ts` | `Modified` | Frontend Core Client & State | @safarai/types, React Query, Socket.IO | Modified | Yes | **B** | Client services, API error handlers, geocoding helpers, and realtime hooks; 820 tests passing. |
| 167 | `frontend/src/lib/geocoding.ts` | `Modified` | Frontend Core Client & State | @safarai/types, React Query, Socket.IO | Modified | Yes | **B** | Client services, API error handlers, geocoding helpers, and realtime hooks; 820 tests passing. |
| 168 | `frontend/src/lib/live-trip.test.ts` | `Modified` | Frontend Core Client & State | @safarai/types, React Query, Socket.IO | Modified | Yes | **B** | Client services, API error handlers, geocoding helpers, and realtime hooks; 820 tests passing. |
| 169 | `frontend/src/lib/live-trip.ts` | `Modified` | Frontend Core Client & State | @safarai/types, React Query, Socket.IO | Modified | Yes | **B** | Client services, API error handlers, geocoding helpers, and realtime hooks; 820 tests passing. |
| 170 | `frontend/src/lib/navigation.ts` | `Modified` | Frontend Core Client & State | @safarai/types, React Query, Socket.IO | Modified | Yes | **B** | Client services, API error handlers, geocoding helpers, and realtime hooks; 820 tests passing. |
| 171 | `frontend/src/lib/profile.test.ts` | `Untracked` | Frontend Core Client & State | @safarai/types, React Query, Socket.IO | New | Yes | **B** | Client services, API error handlers, geocoding helpers, and realtime hooks; 820 tests passing. |
| 172 | `frontend/src/lib/profile.ts` | `Untracked` | Frontend Core Client & State | @safarai/types, React Query, Socket.IO | New | Yes | **B** | Client services, API error handlers, geocoding helpers, and realtime hooks; 820 tests passing. |
| 173 | `frontend/src/lib/query-retry.ts` | `Untracked` | Frontend Core Client & State | @safarai/types, React Query, Socket.IO | New | Yes | **B** | Client services, API error handlers, geocoding helpers, and realtime hooks; 820 tests passing. |
| 174 | `frontend/src/lib/realtime-session.test.ts` | `Untracked` | Frontend Core Client & State | @safarai/types, React Query, Socket.IO | New | Yes | **B** | Client services, API error handlers, geocoding helpers, and realtime hooks; 820 tests passing. |
| 175 | `frontend/src/lib/realtime-session.ts` | `Untracked` | Frontend Core Client & State | @safarai/types, React Query, Socket.IO | New | Yes | **B** | Client services, API error handlers, geocoding helpers, and realtime hooks; 820 tests passing. |
| 176 | `frontend/src/lib/realtime.test.ts` | `Untracked` | Frontend Core Client & State | @safarai/types, React Query, Socket.IO | New | Yes | **B** | Client services, API error handlers, geocoding helpers, and realtime hooks; 820 tests passing. |
| 177 | `frontend/src/lib/realtime.ts` | `Untracked` | Frontend Core Client & State | @safarai/types, React Query, Socket.IO | New | Yes | **B** | Client services, API error handlers, geocoding helpers, and realtime hooks; 820 tests passing. |
| 178 | `frontend/src/lib/station-display.test.ts` | `Untracked` | Frontend Core Client & State | @safarai/types, React Query, Socket.IO | New | Yes | **B** | Client services, API error handlers, geocoding helpers, and realtime hooks; 820 tests passing. |
| 179 | `frontend/src/lib/station-display.ts` | `Untracked` | Frontend Core Client & State | @safarai/types, React Query, Socket.IO | New | Yes | **B** | Client services, API error handlers, geocoding helpers, and realtime hooks; 820 tests passing. |
| 180 | `frontend/src/lib/trip-history.test.ts` | `Untracked` | Frontend Core Client & State | @safarai/types, React Query, Socket.IO | New | Yes | **B** | Client services, API error handlers, geocoding helpers, and realtime hooks; 820 tests passing. |
| 181 | `frontend/src/lib/trip-history.ts` | `Untracked` | Frontend Core Client & State | @safarai/types, React Query, Socket.IO | New | Yes | **B** | Client services, API error handlers, geocoding helpers, and realtime hooks; 820 tests passing. |
| 182 | `frontend/src/lib/trip-navigation.test.ts` | `Modified` | Frontend Core Client & State | @safarai/types, React Query, Socket.IO | Modified | Yes | **B** | Client services, API error handlers, geocoding helpers, and realtime hooks; 820 tests passing. |
| 183 | `frontend/src/lib/trip-navigation.ts` | `Modified` | Frontend Core Client & State | @safarai/types, React Query, Socket.IO | Modified | Yes | **B** | Client services, API error handlers, geocoding helpers, and realtime hooks; 820 tests passing. |
| 184 | `frontend/src/lib/trip-plan.test.ts` | `Untracked` | Frontend Core Client & State | @safarai/types, React Query, Socket.IO | New | Yes | **B** | Client services, API error handlers, geocoding helpers, and realtime hooks; 820 tests passing. |
| 185 | `frontend/src/lib/trip-plan.ts` | `Untracked` | Frontend Core Client & State | @safarai/types, React Query, Socket.IO | New | Yes | **B** | Client services, API error handlers, geocoding helpers, and realtime hooks; 820 tests passing. |
| 186 | `frontend/src/lib/trip-planner-form.test.ts` | `Untracked` | Frontend Core Client & State | @safarai/types, React Query, Socket.IO | New | Yes | **B** | Client services, API error handlers, geocoding helpers, and realtime hooks; 820 tests passing. |
| 187 | `frontend/src/lib/trip-planner-form.ts` | `Untracked` | Frontend Core Client & State | @safarai/types, React Query, Socket.IO | New | Yes | **B** | Client services, API error handlers, geocoding helpers, and realtime hooks; 820 tests passing. |
| 188 | `frontend/src/lib/trip-results.test.ts` | `Untracked` | Frontend Core Client & State | @safarai/types, React Query, Socket.IO | New | Yes | **B** | Client services, API error handlers, geocoding helpers, and realtime hooks; 820 tests passing. |
| 189 | `frontend/src/lib/trip-results.ts` | `Untracked` | Frontend Core Client & State | @safarai/types, React Query, Socket.IO | New | Yes | **B** | Client services, API error handlers, geocoding helpers, and realtime hooks; 820 tests passing. |
| 190 | `frontend/src/lib/trip-session.test.ts` | `Modified` | Frontend Core Client & State | @safarai/types, React Query, Socket.IO | Modified | Yes | **B** | Client services, API error handlers, geocoding helpers, and realtime hooks; 820 tests passing. |
| 191 | `frontend/src/lib/use-geolocation-permission.ts` | `Untracked` | Frontend Core Client & State | @safarai/types, React Query, Socket.IO | New | Yes | **B** | Client services, API error handlers, geocoding helpers, and realtime hooks; 820 tests passing. |
| 192 | `frontend/src/lib/use-stored-plan-session.ts` | `Untracked` | Frontend Core Client & State | @safarai/types, React Query, Socket.IO | New | Yes | **B** | Client services, API error handlers, geocoding helpers, and realtime hooks; 820 tests passing. |
| 193 | `frontend/src/lib/use-trip-room.ts` | `Untracked` | Frontend Core Client & State | @safarai/types, React Query, Socket.IO | New | Yes | **B** | Client services, API error handlers, geocoding helpers, and realtime hooks; 820 tests passing. |
| 194 | `frontend/src/lib/vehicles.test.ts` | `Untracked` | Frontend Core Client & State | @safarai/types, React Query, Socket.IO | New | Yes | **B** | Client services, API error handlers, geocoding helpers, and realtime hooks; 820 tests passing. |
| 195 | `frontend/src/lib/vehicles.ts` | `Untracked` | Frontend Core Client & State | @safarai/types, React Query, Socket.IO | New | Yes | **B** | Client services, API error handlers, geocoding helpers, and realtime hooks; 820 tests passing. |
| 196 | `frontend/src/phase1-truth.test.ts` | `Modified` | Frontend Test Suites & Providers | Vitest, React Testing Library | Modified | Yes | **A** | Comprehensive frontend regression and integration test suites enforcing architecture and design compliance. |
| 197 | `frontend/src/phase10-public.test.ts` | `Untracked` | Frontend Test Suites & Providers | Vitest, React Testing Library | New | Yes | **A** | Comprehensive frontend regression and integration test suites enforcing architecture and design compliance. |
| 198 | `frontend/src/phase9-account.test.ts` | `Untracked` | Frontend Test Suites & Providers | Vitest, React Testing Library | New | Yes | **A** | Comprehensive frontend regression and integration test suites enforcing architecture and design compliance. |
| 199 | `frontend/src/providers/AuthProvider.tsx` | `Modified` | Frontend Test Suites & Providers | Vitest, React Testing Library | Modified | Yes | **A** | Comprehensive frontend regression and integration test suites enforcing architecture and design compliance. |
| 200 | `frontend/src/providers/QueryProvider.tsx` | `Modified` | Frontend Test Suites & Providers | Vitest, React Testing Library | Modified | Yes | **A** | Comprehensive frontend regression and integration test suites enforcing architecture and design compliance. |
| 201 | `frontend/src/providers/SocketProvider.tsx` | `Modified` | Frontend Test Suites & Providers | Vitest, React Testing Library | Modified | Yes | **A** | Comprehensive frontend regression and integration test suites enforcing architecture and design compliance. |
| 202 | `frontend/src/r0-containment.test.ts` | `Modified` | Frontend Test Suites & Providers | Vitest, React Testing Library | Modified | Yes | **A** | Comprehensive frontend regression and integration test suites enforcing architecture and design compliance. |
| 203 | `frontend/src/rebuild-slice1.test.ts` | `Untracked` | Frontend Test Suites & Providers | Vitest, React Testing Library | New | Yes | **A** | Comprehensive frontend regression and integration test suites enforcing architecture and design compliance. |
| 204 | `frontend/src/release-audit.test.ts` | `Modified` | Frontend Test Suites & Providers | Vitest, React Testing Library | Modified | Yes | **A** | Comprehensive frontend regression and integration test suites enforcing architecture and design compliance. |
| 205 | `frontend/src/stations-phase.test.ts` | `Untracked` | Frontend Test Suites & Providers | Vitest, React Testing Library | New | Yes | **A** | Comprehensive frontend regression and integration test suites enforcing architecture and design compliance. |
| 206 | `frontend/src/ui-primitives.test.ts` | `Modified` | Frontend Test Suites & Providers | Vitest, React Testing Library | Modified | Yes | **A** | Comprehensive frontend regression and integration test suites enforcing architecture and design compliance. |
| 207 | `frontend/src/ui-slice1.test.ts` | `Modified` | Frontend Test Suites & Providers | Vitest, React Testing Library | Modified | Yes | **A** | Comprehensive frontend regression and integration test suites enforcing architecture and design compliance. |
| 208 | `frontend/tailwind.config.ts` | `Modified` | Frontend Styling Configuration | Tailwind CSS | Modified | Yes | **A** | Design system tokens and color mapping configuration; verified via design-tokens.test.ts. |
| 209 | `packages/types/src/__tests__/itinerary-dates.test.ts` | `Untracked` | Shared Contracts (@safarai/types) | zod | New | Yes | **A** | Canonical TypeScript interfaces and Zod schemas for LiveTrip, Itinerary, and Stations; 434 tests passing. |
| 210 | `packages/types/src/__tests__/request-list-limits.test.ts` | `Modified` | Shared Contracts (@safarai/types) | zod | Modified | Yes | **A** | Canonical TypeScript interfaces and Zod schemas for LiveTrip, Itinerary, and Stations; 434 tests passing. |
| 211 | `packages/types/src/__tests__/trip-live.test.ts` | `Untracked` | Shared Contracts (@safarai/types) | zod | New | Yes | **A** | Canonical TypeScript interfaces and Zod schemas for LiveTrip, Itinerary, and Stations; 434 tests passing. |
| 212 | `packages/types/src/index.ts` | `Modified` | Shared Contracts (@safarai/types) | zod | Modified | Yes | **A** | Canonical TypeScript interfaces and Zod schemas for LiveTrip, Itinerary, and Stations; 434 tests passing. |
| 213 | `packages/types/src/itinerary/index.ts` | `Modified` | Shared Contracts (@safarai/types) | zod | Modified | Yes | **A** | Canonical TypeScript interfaces and Zod schemas for LiveTrip, Itinerary, and Stations; 434 tests passing. |
| 214 | `packages/types/src/station/index.ts` | `Modified` | Shared Contracts (@safarai/types) | zod | Modified | Yes | **A** | Canonical TypeScript interfaces and Zod schemas for LiveTrip, Itinerary, and Stations; 434 tests passing. |
| 215 | `packages/types/src/trip/index.ts` | `Modified` | Shared Contracts (@safarai/types) | zod | Modified | Yes | **A** | Canonical TypeScript interfaces and Zod schemas for LiveTrip, Itinerary, and Stations; 434 tests passing. |
| 216 | `packages/types/src/trip/live.ts` | `Untracked` | Shared Contracts (@safarai/types) | zod | New | Yes | **A** | Canonical TypeScript interfaces and Zod schemas for LiveTrip, Itinerary, and Stations; 434 tests passing. |
| 217 | `pnpm-lock.yaml` | `Modified` | Monorepo Dependencies | pnpm, all packages | Modified | Yes | **B** | Lockfile reflecting React 19 upgrade; typecheck and builds pass across all workspaces. |

---

## Step 3 — Risky Files Deep-Dive Inspection

### 3.1 `.firecrawl/landing-design-inspiration.json` (Classification E — Sensitive / Local Scratch)
- **Status:** Untracked (`?? .firecrawl/landing-design-inspiration.json`)
- **File Size:** 116 KB (119,425 bytes)
- **Contents:** Scraped JSON payload containing raw DOM nodes, extracted text, and CSS selectors from external travel landing pages captured during design research.
- **Risk Assessment:** High risk of repository bloat and potential intellectual property / scraper data pollution. Contains no proprietary SafarAI application code.
- **Resolution:** **DO NOT COMMIT.** Must be added to `.gitignore` under `# Local research and scrapers`.

### 3.2 `.npmrc` (Classification A — Workspace Configuration)
- **Status:** Untracked (`?? .npmrc`)
- **Contents:**
  ```ini
  strict-peer-dependencies=false
  auto-install-peers=true
  ```
- **Risk Assessment:** Zero risk. Contains no access tokens, auth credentials, or private npm registry URLs. These flags are necessary for pnpm to resolve peer dependencies across the monorepo when upgrading to React 19.
- **Resolution:** Safe to commit in the Root/Dependencies commit slice.

### 3.3 `.gitignore` Assessment
- **Status:** Tracked, unmodified.
- **Risk Assessment:** Currently missing entries for local scraper artifacts (`.firecrawl/`) and local audit dumps.
- **Resolution:** Update `.gitignore` to explicitly ignore `.firecrawl/` prior to staging frontend assets.

### 3.4 `pnpm-lock.yaml` & `frontend/package.json` Lockfile Drift (Classification B)
- **Status:** Modified (` M pnpm-lock.yaml`, ` M frontend/package.json`)
- **Diff Summary:** React and React-DOM upgraded from `^18.3.1` to `^19.0.0` (`react@19.3.1`, `react-dom@19.3.1`, `@types/react@19.3.0`, `@types/react-dom@19.3.0`). All peer dependency linkages in `importers.frontend.dependencies` and transitive packages (`@tanstack/react-query`, `lucide-react`, `react-hook-form`, `recharts`, `react-leaflet`) updated accordingly.
- **Risk Assessment:** Committing `frontend/package.json` without `pnpm-lock.yaml` (or vice versa) would cause CI build failures and non-deterministic dependency resolution.
- **Resolution:** Must be committed **together** in a dedicated dependency upgrade commit.

### 3.5 Inspection of 19 Deleted Frontend Components (Classification F)
The previous agent deleted 19 legacy components from `frontend/src/components/`:
1. `itinerary/DayTimeline.tsx`
2. `itinerary/ItineraryItemCard.tsx`
3. `landing/FeaturePillars.tsx`
4. `landing/FloatingTravelConsole.tsx`
5. `landing/HeroHorizon.tsx`
6. `landing/HowItWorksFlow.tsx`
7. `landing/LandingNavbar.tsx`
8. `landing/ScenicCorridorsGrid.tsx`
9. `landing/StatsAndTestimonials.tsx`
10. `landing/TierPricingMatrix.tsx`
11. `shared/RoleBadge.tsx`
12. `wizard/EVParamSelector.tsx`
13. `wizard/ModeSelectorCard.tsx`
14. `wizard/StepBudgetFood.tsx`
15. `wizard/StepDates.tsx`
16. `wizard/StepGroupVibe.tsx`
17. `wizard/StepRoute.tsx`
18. `wizard/TouristParamSelector.tsx`
19. `wizard/WizardSummaryCard.tsx`

- **Compatibility Audit Findings:**
  - A full codebase search (`git grep`) across `frontend/src`, `backend/src`, and `packages/` confirmed **0 active imports** for these 19 components.
  - The legacy multi-step wizard (`StepRoute`, `StepDates`, `StepBudgetFood`, `EVParamSelector`, `ModeSelectorCard`, etc.) was superseded by the single-page planner `/trips/plan` (`ConditionsForm.tsx`, `PlaceSearchField.tsx`, `PlannerParts.tsx`).
  - Legacy marketing cards (`TierPricingMatrix`, `ScenicCorridorsGrid`, `FeaturePillars`) were superseded by the truthful modern landing components (`JourneyStarter.tsx`, `LandingSections.tsx`, `RouteIllustration.tsx`).
  - `frontend/src/app-shell.test.ts` includes negative regression tests confirming `LandingNavbar` and `RoleBadge` are not rendered.
  - **Conclusion:** Safe to record all 19 deletions.

---

## Step 4 — Architectural Dependency Graph Across Workspaces

The monorepo workspaces exhibit a strict directional dependency topology:

```mermaid
flowchart TD
    subgraph Layer0 [Layer 0: Shared Type Contracts]
        T[packages/types]
        T_LIVE[trip/live.ts - LiveTrip State Machine & Zod Schemas]
        T_ITIN[itinerary/index.ts - Itinerary Contracts]
        T_STATION[station/index.ts - Station Schemas]
    end

    subgraph Layer1 [Layer 1: Database Persistence]
        DB_SCHEMA[backend/prisma/schema.prisma]
        DB_MIG[0003_live_trip/migration.sql]
        DB_ROLL[0003_live_trip.down.sql]
    end

    subgraph Layer2 [Layer 2: Backend Domain & Realtime]
        B_DAY[domain/routing/day-planner.ts]
        B_SVC[services/live-trip.service.ts]
        B_CTRL[controllers/live-trip.controller.ts]
        B_SOCK[realtime/socket.ts]
    end

    subgraph Layer3 [Layer 3: Frontend Client Core]
        F_LIB[frontend/src/lib/live-trip.ts, trip-plan.ts]
        F_HOOKS[frontend/src/lib/use-trip-room.ts, trip-navigation.ts]
        F_TOKENS[frontend/tailwind.config.ts]
        F_UI[frontend/src/components/shared, ui/]
    end

    subgraph Layer4 [Layer 4: Frontend Pages & Features]
        F_LANDING[app/page.tsx - Landing Hero & Starter]
        F_PLAN[app/trips/plan/page.tsx - Single Page Planner]
        F_LIVE[app/trips/[id]/live/page.tsx - Live Trip HUD]
        F_DASH[app/(dashboard)/dashboard, stations, battery, profile]
    end

    T --> DB_SCHEMA
    T --> B_DAY
    T --> B_SVC
    T --> F_LIB
    DB_SCHEMA --> DB_MIG
    DB_MIG --> B_SVC
    B_DAY --> B_SVC
    B_SVC --> B_CTRL
    B_SVC --> B_SOCK
    B_CTRL --> F_LIB
    B_SOCK --> F_HOOKS
    F_LIB --> F_PLAN
    F_LIB --> F_LIVE
    F_HOOKS --> F_LIVE
    F_UI --> F_LANDING
    F_UI --> F_PLAN
    F_UI --> F_LIVE
    F_UI --> F_DASH
```

### Key Dependency Invariants
1. **Types Before Implementation:** Any commit to `backend` or `frontend` that references `LiveTrip` state (`PLANNED`, `ACTIVE`, `PAUSED`, `COMPLETED`, `CANCELLED`) requires `packages/types/src/trip/live.ts` to be present first.
2. **Prisma Before Controllers:** The `LiveTrip` controller and service require Prisma models (`LiveTrip`, `TripTelemetry`, `TripEvent`) to be recognized by Prisma Client.
3. **Frontend Primitives Before Routes:** Next.js page components (`app/page.tsx`, `app/trips/plan/page.tsx`, `app/trips/[id]/live/page.tsx`) depend upon shared UI components (`AppShell`, `QuickSOSButton`, `Brand`, `ConnectionNotice`).

---

## Step 5 — Verification & Testing Matrix

The current verification status across all layers is documented below:

| Workspace / Layer | Test Suite | Executed | Passed | Skipped | Failed | Verification Level | Notes / Gaps |
|---|---|---|---|---|---|---|---|
| **Global Monorepo** | `pnpm typecheck` | 5 packages | 5 | 0 | 0 | **Type-level Complete** | Clean compilation across root, backend, frontend, types, config |
| **Global Monorepo** | `pnpm lint` | 4 packages | 4 | 0 | 0 | **Static Complete** | Zero ESLint errors |
| **`@safarai/types`** | Vitest (`types`) | 434 tests | 434 | 0 | 0 | **Unit Verified** | Covers live trip schemas, list limits, itinerary dates |
| **`@safarai/backend`** | Vitest (`backend`) | 1,365 tests | 1,352 | 13 | 0 | **Unit / Mock Verified** | 13 skipped integration tests require running PostGIS / Docker |
| **`@safarai/frontend`** | Vitest (`frontend`) | 820 tests | 820 | 0 | 0 | **Unit / DOM Verified** | Covers AppShell, design tokens, rebuild slices, page rendering |
| **Routing Engine** | `day-planner.ts` | 13 tests | 13 | 0 | 0 | **Partially Verified (C)** | Algorithm passes standard routes; P0/P1 edge cases pending fix |
| **Live Map Provider** | Ola Maps API | N/A | 0 | 0 | 0 | **Fixture Verified Only** | Offline recorded fixtures used in tests; live HTTP unverified |
| **Browser E2E** | Playwright / Headless | 0 tests | 0 | 0 | 0 | **Not Verified** | Leaflet WebGL canvas & client hydration require browser QA |
| **Database Migration** | `0003_live_trip` | 3 tests | 3 | 0 | 0 | **Syntax Verified Only** | Migration SQL syntax parsed; unapplied to live PostgreSQL |
| **Total Automated** | | **2,619** | **2,606** | **13** | **0** | | |

---

## Step 6 — Known Blockers & Production Risks

### 6.1 Blocker 1: Docker / PostGIS Inaccessibility
- **Impact:** 13 backend integration tests (`api-integration.test.ts`, `migration-0003-live-trip.test.ts`) are currently skipped. Migration `0003_live_trip` has not run against a real database.
- **Risk:** Table constraints, PostGIS spatial queries (`ST_DWithin`, spatial indexing), and foreign keys could fail on a live instance.
- **Action:** Keep migration SQL tested via syntax mocks; execute live migration run once PostgreSQL container is provisioned.

### 6.2 Blocker 2: Live Map Provider Keys & Network Quota
- **Impact:** Unit tests use recorded fixtures for Kolkata–Siliguri, Pune–Nashik, and Mumbai–Pune routes. Live Ola Maps API responses are not tested in automated CI.
- **Risk:** Upstream API contract drift or rate limit exhaustion during live navigation.
- **Action:** Maintain strict fallback to fixture playback in development; configure staging API credentials before launch.

### 6.3 Blocker 3: Trip Planning Day-Planner Algorithm P0/P1 Defects
- **Impact:** Post-takeover audit identified that `backend/src/domain/routing/day-planner.ts` lacks defensive guard rails for:
  1. Empty or single-point coordinate arrays (can cause undefined downstream coordinate access).
  2. Day boundary collisions when route duration does not allow minimum driving distance.
  3. Modulo-based elapsed time calculations causing clock drift across midnight.
- **Risk:** Can produce impossible itineraries for anomalous route inputs.
- **Action:** Classified as `Classification C`. File will be committed with its existing test baseline and immediately targeted in the subsequent Trip Planning Stabilization phase.

### 6.4 Blocker 4: Missing Remote Tracking Branch
- **Impact:** Current branch `feat/ui-foundation` has no upstream tracking branch on GitHub.
- **Risk:** Unpushed commits remain purely local.
- **Action:** Once commits are locally created and verified, set upstream via `git push -u origin feat/ui-foundation` with user authorization.

---

## Step 7 — Recommended Dependency-Aware Commit Sequence

To ensure each commit is atomic, buildable, testable, and logically coherent, the 216 commit-ready files (excluding `.firecrawl/`) are partitioned into **10 progressive commit stages**:

```
Stage 1: Documentation & Audits (29 files)
   ↓
Stage 2: Shared Contracts & Type Schemas (8 files)
   ↓
Stage 3: Database Models & Migration 0003 (4 files)
   ↓
Stage 4: Backend Domain Routing, Controllers & Realtime (34 files)
   ↓
Stage 5: Workspace Dependencies & React 19 Upgrade (3 files)
   ↓
Stage 6: Prune Obsolete Frontend Components (19 deletions)
   ↓
Stage 7: Frontend Core Libraries & Architecture Tests (58 files)
   ↓
Stage 8: Truthful Landing Page Rebuild (15 files)
   ↓
Stage 9: Single-Page Trip Planner, Itinerary & Live HUD (12 files)
   ↓
Stage 10: Dashboard, Stations, Battery & Account Pages (33 files)
```

### Commit Stage 1 — Engineering Documentation & Baseline Audits (29 Files)
- **Commit Message:** `docs(audit): engineering audits, architectural blueprints and baseline reports`
- **Files Included:**
  - `AUDIT/API-INTEGRATION-AUDIT.md`
  - `AUDIT/CHECKPOINT-0-BASELINE.md`
  - `AUDIT/FRONTEND-CONSISTENCY-AUDIT.md`
  - `AUDIT/FRONTEND-REBUILD-PROGRESS.md`
  - `AUDIT/FUNCTIONALITY-AUDIT.md`
  - `AUDIT/LIVE-TRIP-AUDIT.md`
  - `AUDIT/MAP-PROVIDER-AUDIT.md`
  - `AUDIT/OVERHAUL-ROADMAP.md`
  - `AUDIT/PRODUCT-OVERHAUL-BASELINE.md`
  - `AUDIT/PRODUCTION-READINESS-AUDIT.md`
  - `AUDIT/SAFARAI-FULL-PRODUCT-AUDIT.md`
  - `AUDIT/TAKEOVER-REPORT.md`
  - `AUDIT/WORKTREE-RECOVERY-AND-COMMIT-PLAN.md`
  - `DOCS/ARCHITECTURE.md`
  - `DOCS/DATA-SOURCES.md`
  - `DOCS/DESIGN.md`
  - `DOCS/MEMORY.md`
  - `DOCS/PAGES.md`
  - `DOCS/ENGINEERING-DEEP-DIVE.md`
  - `DOCS/ENGINEERING/01-system-architecture.md`
  - `DOCS/ENGINEERING/02-api-contracts.md`
  - `DOCS/ENGINEERING/03-trip-planning.md`
  - `DOCS/ENGINEERING/04-feature-dossiers.md`
  - `DOCS/ENGINEERING/05-failure-and-security.md`
  - `DOCS/ENGINEERING/06-testing-evidence.md`
  - `DOCS/ENGINEERING/07-mvp-and-release.md`
  - `DOCS/ENGINEERING/README.md`
  - `DOCS/PHASE-11-RELEASE-READINESS.md`
  - `DOCS/PHASE-8-VERIFICATION-HANDOFF.md`
- **Why Together:** Pure markdown documentation and architectural records; introduces zero runtime changes or risk of compilation breakage.
- **Pre/Post Verification:** Verify git diff and ensure markdown formatting is clean.

### Commit Stage 2 — Shared Contracts & Type Schemas (8 Files)
- **Commit Message:** `feat(types): live trip schemas, itinerary contracts and list limits`
- **Files Included:**
  - `packages/types/src/index.ts`
  - `packages/types/src/itinerary/index.ts`
  - `packages/types/src/station/index.ts`
  - `packages/types/src/trip/index.ts`
  - `packages/types/src/trip/live.ts`
  - `packages/types/src/__tests__/itinerary-dates.test.ts`
  - `packages/types/src/__tests__/request-list-limits.test.ts`
  - `packages/types/src/__tests__/trip-live.test.ts`
- **Why Together:** Core Zod schemas and TypeScript types defining `LiveTrip`, request limits, and dates. Required by backend and frontend before either can compile.
- **Pre/Post Verification:** `pnpm -r --filter @safarai/types test` (434 tests must pass).

### Commit Stage 3 — Backend Database Schema & Migration 0003 (4 Files)
- **Commit Message:** `feat(backend): live trip schema, migration 0003 and rollback definition`
- **Files Included:**
  - `backend/prisma/schema.prisma`
  - `backend/prisma/migrations/0003_live_trip/migration.sql`
  - `backend/prisma/rollback/0003_live_trip.down.sql`
  - `backend/src/db/migration-0003-live-trip.test.ts`
- **Why Together:** Contains the Prisma schema changes and corresponding raw SQL migration/rollback files for the `LiveTrip` state machine.
- **Pre/Post Verification:** `pnpm -r --filter @safarai/backend test src/db/migration-0003-live-trip.test.ts`.

### Commit Stage 4 — Backend Domain Routing, Controllers & Realtime (34 Files)
- **Commit Message:** `feat(backend): live trip state machine, rate limiting and socket security`
- **Files Included:**
  - `backend/src/controllers/itinerary.controller.ts`
  - `backend/src/controllers/trip.controller.ts`
  - `backend/src/controllers/live-trip.controller.ts`
  - `backend/src/routes/live-trip.routes.test.ts`
  - `backend/src/routes/trip.routes.ts`
  - `backend/src/routes/ev-inputs.test.ts`
  - `backend/src/routes/station.available-filter.test.ts`
  - `backend/src/routes/station.search.test.ts`
  - `backend/src/services/live-trip.service.ts`
  - `backend/src/services/live-trip.service.test.ts`
  - `backend/src/services/ai-planning.service.ts`
  - `backend/src/services/carbon-analytics.service.ts`
  - `backend/src/services/route.service.ts`
  - `backend/src/services/sos.service.ts`
  - `backend/src/services/station.service.ts`
  - `backend/src/services/trip.service.ts`
  - `backend/src/services/weather.service.ts`
  - `backend/src/domain/analytics/carbon-analytics.truth.test.ts`
  - `backend/src/domain/copilot/sos.test.ts`
  - `backend/src/domain/corridor-sources.test.ts`
  - `backend/src/domain/routing/ai-planning.test.ts`
  - `backend/src/domain/routing/day-planner.ts` (Class C)
  - `backend/src/domain/routing/day-planner.test.ts`
  - `backend/src/domain/routing/itinerary-narrative-boundary.ts`
  - `backend/src/domain/routing/itinerary-narrative-boundary.test.ts`
  - `backend/src/domain/routing/safety.test.ts`
  - `backend/src/domain/routing/weather.validation.test.ts`
  - `backend/src/middleware/rate-limit.middleware.ts`
  - `backend/src/realtime/socket.ts`
  - `backend/src/realtime/socket.security.test.ts`
  - `backend/src/repositories/station.mapper.ts`
  - `backend/src/repositories/station.repository.ts`
  - `backend/src/db/seed-safety.ts`
  - `backend/src/api-integration.test.ts`
- **Why Together:** Complete backend API layer implementation adhering to data truthfulness principles and rate limiting.
- **Pre/Post Verification:** `pnpm -r --filter @safarai/backend test` (1,352 tests must pass).

### Commit Stage 5 — Workspace Dependencies & React 19 Upgrade (3 Files)
- **Commit Message:** `chore(deps): upgrade frontend to react 19 and lockfile synchronization`
- **Files Included:**
  - `frontend/package.json`
  - `pnpm-lock.yaml`
  - `.npmrc`
- **Why Together:** Keeps dependency declarations and lockfile snapshots in strict lockstep, ensuring seamless CI builds.
- **Pre/Post Verification:** `pnpm install --frozen-lockfile` & `pnpm typecheck`.

### Commit Stage 6 — Prune Deprecated Multi-Step Wizard & Legacy Components (19 Files)
- **Commit Message:** `refactor(frontend): prune deprecated multi-step wizard and legacy landing components`
- **Files Included (19 Deletions):**
  - `frontend/src/components/itinerary/DayTimeline.tsx`
  - `frontend/src/components/itinerary/ItineraryItemCard.tsx`
  - `frontend/src/components/landing/FeaturePillars.tsx`
  - `frontend/src/components/landing/FloatingTravelConsole.tsx`
  - `frontend/src/components/landing/HeroHorizon.tsx`
  - `frontend/src/components/landing/HowItWorksFlow.tsx`
  - `frontend/src/components/landing/LandingNavbar.tsx`
  - `frontend/src/components/landing/ScenicCorridorsGrid.tsx`
  - `frontend/src/components/landing/StatsAndTestimonials.tsx`
  - `frontend/src/components/landing/TierPricingMatrix.tsx`
  - `frontend/src/components/shared/RoleBadge.tsx`
  - `frontend/src/components/wizard/EVParamSelector.tsx`
  - `frontend/src/components/wizard/ModeSelectorCard.tsx`
  - `frontend/src/components/wizard/StepBudgetFood.tsx`
  - `frontend/src/components/wizard/StepDates.tsx`
  - `frontend/src/components/wizard/StepGroupVibe.tsx`
  - `frontend/src/components/wizard/StepRoute.tsx`
  - `frontend/src/components/wizard/TouristParamSelector.tsx`
  - `frontend/src/components/wizard/WizardSummaryCard.tsx`
- **Why Together:** Removes dead legacy code that was superseded by the single-page trip planner and rebuilt landing UI.
- **Pre/Post Verification:** `pnpm -r --filter @safarai/frontend test src/app-shell.test.ts`.

### Commit Stage 7 — Frontend Core Libraries & Architecture Tests (58 Files)
- **Commit Message:** `feat(frontend): client services, state hooks and architecture test suites`
- **Files Included:**
  - `frontend/src/lib/account-errors.ts`
  - `frontend/src/lib/api-client.ts`
  - `frontend/src/lib/api-client.errors.test.ts`
  - `frontend/src/lib/api-client.session.test.ts`
  - `frontend/src/lib/auth-routes.ts`
  - `frontend/src/lib/auth-routes.test.ts`
  - `frontend/src/lib/auth-validation.ts`
  - `frontend/src/lib/battery-view.ts`
  - `frontend/src/lib/battery-view.test.ts`
  - `frontend/src/lib/connection-notice.ts`
  - `frontend/src/lib/corridor-sources.test.ts`
  - `frontend/src/lib/dashboard.ts`
  - `frontend/src/lib/dashboard.test.ts`
  - `frontend/src/lib/emergency.ts`
  - `frontend/src/lib/emergency.test.ts`
  - `frontend/src/lib/emergency.sign-in.test.ts`
  - `frontend/src/lib/ev-inputs.test.ts`
  - `frontend/src/lib/geocoding.ts`
  - `frontend/src/lib/geocoding.test.ts`
  - `frontend/src/lib/live-trip.ts`
  - `frontend/src/lib/live-trip.test.ts`
  - `frontend/src/lib/navigation.ts`
  - `frontend/src/lib/profile.ts`
  - `frontend/src/lib/profile.test.ts`
  - `frontend/src/lib/query-retry.ts`
  - `frontend/src/lib/realtime.ts`
  - `frontend/src/lib/realtime.test.ts`
  - `frontend/src/lib/realtime-session.ts`
  - `frontend/src/lib/realtime-session.test.ts`
  - `frontend/src/lib/station-display.ts`
  - `frontend/src/lib/station-display.test.ts`
  - `frontend/src/lib/trip-history.ts`
  - `frontend/src/lib/trip-history.test.ts`
  - `frontend/src/lib/trip-navigation.ts`
  - `frontend/src/lib/trip-navigation.test.ts`
  - `frontend/src/lib/trip-plan.ts`
  - `frontend/src/lib/trip-plan.test.ts`
  - `frontend/src/lib/trip-planner-form.ts`
  - `frontend/src/lib/trip-planner-form.test.ts`
  - `frontend/src/lib/trip-results.ts`
  - `frontend/src/lib/trip-results.test.ts`
  - `frontend/src/lib/trip-session.test.ts`
  - `frontend/src/lib/use-geolocation-permission.ts`
  - `frontend/src/lib/use-stored-plan-session.ts`
  - `frontend/src/lib/use-trip-room.ts`
  - `frontend/src/lib/vehicles.ts`
  - `frontend/src/lib/vehicles.test.ts`
  - `frontend/src/providers/AuthProvider.tsx`
  - `frontend/src/providers/QueryProvider.tsx`
  - `frontend/src/providers/SocketProvider.tsx`
  - `frontend/src/app-shell.test.ts`
  - `frontend/src/design-tokens.test.ts`
  - `frontend/src/phase1-truth.test.ts`
  - `frontend/src/phase10-public.test.ts`
  - `frontend/src/phase9-account.test.ts`
  - `frontend/src/r0-containment.test.ts`
  - `frontend/src/rebuild-slice1.test.ts`
  - `frontend/src/release-audit.test.ts`
  - `frontend/src/stations-phase.test.ts`
  - `frontend/src/ui-primitives.test.ts`
  - `frontend/src/ui-slice1.test.ts`
  - `frontend/tailwind.config.ts`
  - `frontend/AGENTS.md`
- **Why Together:** Core frontend API clients, state handling, context providers, and architecture test harnesses.
- **Pre/Post Verification:** `pnpm -r --filter @safarai/frontend test`.

### Commit Stage 8 — Truthful Landing Page Rebuild (15 Files)
- **Commit Message:** `feat(frontend): truthful landing page, journey starter and route illustration`
- **Files Included:**
  - `frontend/src/app/page.tsx`
  - `frontend/src/components/landing/LandingHeader.tsx`
  - `frontend/src/components/landing/LandingHero.tsx`
  - `frontend/src/components/landing/JourneyStarter.tsx`
  - `frontend/src/components/landing/LandingSections.tsx`
  - `frontend/src/components/landing/LandingFooter.tsx`
  - `frontend/src/components/landing/RouteIllustration.tsx`
  - `frontend/src/components/shared/AppShell.tsx`
  - `frontend/src/components/shared/Brand.tsx`
  - `frontend/src/components/shared/ConnectionNotice.tsx`
  - `frontend/src/components/shared/MobileBottomNav.tsx`
  - `frontend/src/components/shared/Navbar.tsx`
  - `frontend/src/components/shared/Sidebar.tsx`
  - `frontend/src/components/copilot/QuickSOSButton.tsx`
  - `frontend/src/components/error/NotFoundView.tsx`
- **Why Together:** Public home page and global shell components rebuilt to remove marketing fluff in accordance with `DOCS/PRD.md`.
- **Pre/Post Verification:** `pnpm -r --filter @safarai/frontend test src/phase10-public.test.ts`.

### Commit Stage 9 — Single-Page Trip Planner, Itinerary & Live HUD (14 Files)
- **Commit Message:** `feat(frontend): single-page trip planner, conditions form and live trip HUD`
- **Files Included:**
  - `frontend/src/app/trips/page.tsx`
  - `frontend/src/app/trips/plan/page.tsx`
  - `frontend/src/app/trips/[id]/layout.tsx`
  - `frontend/src/app/trips/[id]/loading.tsx`
  - `frontend/src/app/trips/[id]/page.tsx`
  - `frontend/src/app/trips/[id]/live/layout.tsx`
  - `frontend/src/app/trips/[id]/live/page.tsx`
  - `frontend/src/components/planner/PlannerParts.tsx`
  - `frontend/src/components/planner/PlannerSummary.tsx`
  - `frontend/src/components/trip/ConditionsForm.tsx`
  - `frontend/src/components/trip/ItinerarySection.tsx`
  - `frontend/src/components/trips/TripHistory.tsx`
  - `frontend/src/components/wizard/PlaceSearchField.tsx`
  - `frontend/src/components/route/ChargingPlanCard.tsx`
- **Why Together:** Implements the core trip planning and live navigation HUD user flows.
- **Pre/Post Verification:** `pnpm -r --filter @safarai/frontend test src/lib/trip-plan.test.ts src/lib/live-trip.test.ts`.

### Commit Stage 10 — Dashboard, Stations, Battery & Account Pages (28 Files)
- **Commit Message:** `feat(frontend): dashboard cards, stations explorer, battery view and profile management`
- **Files Included:**
  - `frontend/src/app/layout.tsx`
  - `frontend/src/app/(auth)/login/page.tsx`
  - `frontend/src/app/(auth)/register/page.tsx`
  - `frontend/src/app/(dashboard)/battery/page.tsx`
  - `frontend/src/app/(dashboard)/dashboard/page.tsx`
  - `frontend/src/app/(dashboard)/profile/layout.tsx`
  - `frontend/src/app/(dashboard)/profile/page.tsx`
  - `frontend/src/app/(dashboard)/sos/page.tsx`
  - `frontend/src/app/(dashboard)/stations/page.tsx`
  - `frontend/src/app/(dashboard)/stations/[id]/page.tsx`
  - `frontend/src/components/account/AccountLoadError.tsx`
  - `frontend/src/components/auth/AuthShell.tsx`
  - `frontend/src/components/auth/RequireAuth.tsx`
  - `frontend/src/components/battery/BatteryPanels.tsx`
  - `frontend/src/components/dashboard/JourneyCard.tsx`
  - `frontend/src/components/dashboard/QuickActions.tsx`
  - `frontend/src/components/dashboard/RecentTrips.tsx`
  - `frontend/src/components/dashboard/VehicleCard.tsx`
  - `frontend/src/components/map/LeafletRouteMap.tsx`
  - `frontend/src/components/map/StationLocatorMap.tsx`
  - `frontend/src/components/profile/VehicleList.tsx`
  - `frontend/src/components/station/StationCard.tsx`
  - `frontend/src/components/station/StationFilterBar.tsx`
  - `frontend/src/components/ui/badge.tsx`
  - `frontend/src/components/ui/field.tsx`
  - `frontend/src/components/ui/loading-state.tsx`
  - `frontend/src/components/ui/notice.tsx`
  - `frontend/src/components/ui/page-header.tsx`
- **Why Together:** Remaining dashboard UI views, authentication pages, station locator map components, and profile management.
- **Pre/Post Verification:** Full monorepo verification: `pnpm typecheck && pnpm test`.

---

## Step 8 — Explicit List of Files That Must Remain Uncommitted

The following files must **never be committed** to git:

1. **`.firecrawl/landing-design-inspiration.json`**
   - Reason: Local scratch research data (116 KB) from external web scraper.
   - Required Action: Add `.firecrawl/` to root `.gitignore`.

2. **`backend/.env` & `frontend/.env`**
   - Reason: Contains local environment variables, JWT secrets, database connection strings, and API keys.
   - Protection: Already ignored in `.gitignore`, must remain strictly uncommitted.

3. **Build Artifacts & Local Caches**
   - `node_modules/`, `.turbo/`, `dist/`, `.next/`, `frontend/tsconfig.tsbuildinfo`, `frontend/next-env.d.ts`.

---

## Developer Verification Checklist Prior to Executing Commits

Before staging and committing each slice, verify the following safety gates:
- [ ] Add `.firecrawl/` to `.gitignore` so local scraping data cannot be accidentally staged.
- [ ] Never use `git add .` or `git add -A`. Always stage explicit file lists.
- [ ] Run `pnpm typecheck` between commit stages to guarantee no inter-workspace compilation breakages.
- [ ] Run `pnpm test` after Commit Stage 4, 7, and 10 to ensure all 2,606 tests pass continuously.
- [ ] Confirm `day-planner.ts` P0/P1 fixes are addressed immediately following Stage 4.
- [ ] Set remote upstream via `git push -u origin feat/ui-foundation` only after explicit user approval.
