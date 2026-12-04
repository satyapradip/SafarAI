# SafarAI codebase handoff

**Snapshot** 2026-12-04 · `feat/ui-foundation` · `d041d1251297187616aca1a5b07af46513eab0b1`

SafarAI is a road-trip planner for India with EV and scenic modes. The intended traveler journey runs from account and vehicle setup through routing, energy and charging estimates, places and weather, itinerary, and live trip progress. The current worktree implements substantial parts of that journey. The critical missing pieces are a production charging inventory with trustworthy evidence, full account and vehicle setup, and end-to-end verification against disposable infrastructure.

## Repository baseline

| Item | Observed state |
| --- | --- |
| Git index | 480 paths and zero staged changes |
| Worktree before this handoff | 75 modified, 20 deleted, and 174 untracked paths, for 269 changed entries |
| Default branch recorded locally | `origin/HEAD` points to `origin/main` at `cdd4ea1203d4c4d7ac025bfe2fccbe269b6918e7`. The active branch has 17 commits beyond that cached ref and is missing zero commits from it. The live remote and branch protection were outside this review. |
| Important worktree groups | Frontend rebuild, station ownership and booking corrections, charging data reconciliation and migration `0004`, engineering documentation, and audit reports |
| Inventory | [All 654 tracked and untracked paths at baseline](MASTER-REPOSITORY-FILE-INVENTORY.md) |

The committed progression includes shared planning contracts (`c98f8c7`), routing and elevation (`55e8895`), itinerary narrative controls (`c37bb07`), planning orchestration (`562abc4`), Live Trip schema and service (`7d8573c`, `1cd116d`), SOS copy and behavior (`3e4d642`), and station discovery (`b9f6c7f`). Later uncommitted corrections must be evaluated against the working copy when reading audit reports.

## Where to start in the code

| Layer | What it owns | Entry points |
| --- | --- | --- |
| Monorepo | Node 24, pnpm 11.22.0, Turborepo workspaces and task orchestration | [Root manifest](../package.json), [workspace config](../pnpm-workspace.yaml), [CI](../.github/workflows/ci.yml) |
| Frontend | Next.js 16.4.3 App Router, React 19, Tailwind 3, TanStack Query, Leaflet, Socket.IO client and browser permissions | [Root layout](../frontend/src/app/layout.tsx), [providers](../frontend/src/providers/index.tsx), [navigation](../frontend/src/lib/navigation.ts), [API client](../frontend/src/lib/api-client.ts) |
| Shared contracts | `@safarai/types` carries TypeScript DTOs and Zod schemas for API envelopes, provenance, planning sections, charging, and trip lifecycle | [Package exports](../packages/types/src/index.ts), [planning exports](../packages/types/src/plan/index.ts), [live contract](../packages/types/src/trip/live.ts) |
| Backend | Express 4 under `/api/v1`, request IDs and response envelopes, authorization middleware, controllers, business services, provider adapters, repositories | [Server entry](../backend/src/index.ts), [Express app](../backend/src/app.ts), [route mounts](../backend/src/routes/index.ts), [service API contracts](../DOCS/ENGINEERING/02-api-contracts.md) |
| Data and realtime | PostgreSQL with PostGIS, Prisma, Redis-backed session coordination and short-lived planning data, Socket.IO authenticated room delivery | [Prisma schema](../backend/prisma/schema.prisma), [Redis client](../backend/src/db/redis.ts), [Socket.IO service](../backend/src/realtime/socket.ts), [readiness routes](../backend/src/routes/health.routes.ts) |

## Runtime flows

1. **Identity and session.** Login and registration call the auth routes. The browser keeps the access token in memory. An HttpOnly refresh cookie rotates on refresh, and the browser shares one in-flight refresh operation. The backend applies role and resource checks. Refresh needs same-site web and API deployment with the current cookie policy. Some queries are scoped by account, and profile sign-out explicitly removes some account and dashboard queries. The global logout path does not clear the entire shared query cache, and live-trip query keys are not account-scoped. [AuthProvider](../frontend/src/providers/AuthProvider.tsx) · [QueryProvider](../frontend/src/providers/QueryProvider.tsx) · [profile](../frontend/src/app/(dashboard)/profile/page.tsx) · [auth routes](../backend/src/routes/auth.routes.ts)
2. **Guest or signed-in trip planning.** `/trips/plan` posts a shared-schema trip intent to `/trips/intent`. The backend keeps the intent for 24 hours and enforces ownership on signed-in intents. `/trips/[id]` reads the intent. EV planning calls `/routes/plan` with driving conditions, and route-only calculation uses `/routes/calculate`. The backend validates provider geometry, obtains elevation, calculates EV energy and state of charge, then evaluates charging need and stop candidates. Start eligibility comes from the result and its uncertainty. [Planner](../frontend/src/app/trips/plan/page.tsx) · [results](../frontend/src/app/trips/[id]/page.tsx) · [intent access](../backend/src/services/trip-access.service.ts) · [route service](../backend/src/services/route.service.ts)
3. **Itinerary.** The traveler requests `/itinerary/plan` from the results page. `AiPlanningService` builds the itinerary from deterministic inputs, places stops by route position and drive time, and attaches weather where available. Gemini may contribute narrative when configured. The service validates the output and retains the deterministic plan if AI fails. AI has no authority over route geometry, distance, ETA, energy, charging, or operational claims. [Itinerary controller](../backend/src/controllers/itinerary.controller.ts) · [planning service](../backend/src/services/ai-planning.service.ts) · [day planner](../backend/src/domain/routing/day-planner.ts) · [narrative boundary](../backend/src/domain/routing/itinerary-narrative-boundary.ts)
4. **Charging directory and holds.** Station list and details read normalized database records. Location search uses PostGIS, and charging recommendations consider corridor position, evidence, reachability and compatibility. A signed-in user can create a local hold for an owned vehicle through the booking API. The booking transaction takes a station-row lock before checking overlapping holds and writing the session. A local hold gives no operator confirmation or live occupancy evidence. [Station routes](../backend/src/routes/station.routes.ts) · [station service](../backend/src/services/station.service.ts) · [station repository](../backend/src/repositories/station.repository.ts) · [corridor finder](../backend/src/domain/routing/corridor-finder.ts)
5. **Live Trip and history.** A signed-in user can create a persisted `PLANNED` trip from an eligible intent, then activate, pause, resume, complete, or cancel it through versioned REST mutations. Device location sharing is opt-in. The service keeps only the latest acceptable fix and clears location on terminal transitions. Socket.IO rooms authorize membership and deliver committed state changes. `/trips` reads account-scoped trip rows and links unfinished journeys to their live view. Plan results still use intent IDs, so a saved trip UUID does not open an itinerary. [Trip routes](../backend/src/routes/trip.routes.ts) · [Live Trip service](../backend/src/services/live-trip.service.ts) · [live page](../frontend/src/app/trips/[id]/live/page.tsx) · [history](../frontend/src/lib/trip-history.ts)

## Data model and migrations

| Migration | Key responsibilities | Worktree evidence |
| --- | --- | --- |
| `0001_phase1_foundation` | PostGIS, users, sessions, fleets, vehicles, trips, routes, places, charging stations and connectors, availability observations, charging sessions, battery logs, reviews, and SOS model. Includes spatial GiST indexes and station source identity. | Tracked SQL. Earlier runs are recorded in `DOCS/DATA-SOURCES.md`. |
| `0002_trip_status` | Adds trip status for the saved log and lifecycle model. | Tracked SQL. |
| `0003_live_trip` | Nullable unfinished-trip metrics, source intent identity, lifecycle version and timestamps, location validity, and one active or paused trip per user. | Committed SQL and rollback. Live DB, realtime and browser verification still lack current evidence. |
| `0004_provider_sync_quarantine` | Provider scans, station reconciliation, source identity and quarantine deduplication, with SQL constraints for consistency. | Untracked SQL and rollback at baseline, alongside working-copy schema changes and offline tests. Real PostGIS migration and concurrency evidence are outstanding. |

The Prisma schema has 16 current models. The SQL migrations encode spatial indexes and partial constraints that require inspection alongside the model declarations. Redis is the short-lived state layer. Expenses and SOS incident records still use process memory, and post-trip summaries rely on a process-local cache despite storing some trip fields in PostgreSQL. [Schema](../backend/prisma/schema.prisma) · [migration directory](../backend/prisma/migrations) · [Live Trip verification](../DOCS/PHASE-8-VERIFICATION-HANDOFF.md) · [migration 0004 verification](SLICE-2.5.28B-OFFLINE-MIGRATION-INTEGRITY-AND-DEFERRED-VALIDATION.md)

## Provider boundaries

| Integration | What the current source does | Open evidence or decision |
| --- | --- | --- |
| Ola Maps routing | The runtime factory uses the Ola adapter and a Redis route cache. OSRM adapter code exists and the current factory excludes it. Route failure produces an explicit unavailable result. | Earlier live routing evidence exists. This snapshot used source review and no live calls. |
| Ola Places, Photon and map tiles | Place search attempts browser-side Ola or Photon requests. Leaflet basemaps use OpenStreetMap/CARTO tiles. These are distinct from backend routing and corridor place facts. | Resolve provider boundaries and check key rotation and browser credential configuration. The hardcoded credential finding in `CLAUDE.md` is historical and rotation status remains unconfirmed. |
| Open-Elevation | Fetches route elevation samples, validates coverage and sample quality, and propagates uncertainty into EV planning when coverage is inadequate. | Earlier audits report outages. Fresh provider evidence remains needed. |
| Open Charge Map | Adapter, licensing, reconciliation, and quarantine repository are present. Source reference checks found no runtime caller wiring them into ingestion. | Authoritative feed, attribution, sync scheduling, station access, connector trust, and production provenance. Default trusted sources are empty and the default station access verifier returns `UNVERIFIED`. |
| Corridor places and safety | Service and endpoint shapes exist. Controllers surface unavailability when the capability is unsupported, and seeded claims are isolated by demo policy. | A production-backed source and provenance policy. |
| OpenWeather | Optional backend forecast integration with a short-lived cache. Itinerary attaches forecast information when supported. | Live configuration, date coverage and degraded behavior in the deployed environment. |
| Gemini | Backend itinerary narrative and separate Copilot query service. The browser uses Web Speech for recognition and playback when supported. | Current model and credentials, privacy and reliability verification for the Copilot path, plus browser voice testing. |

[Routing factory](../backend/src/services/routing.service.ts) · [elevation client](../backend/src/domain/routing/elevation-client.ts) · [OCM adapter](../backend/src/providers/charging/ocm.adapter.ts) · [sync repository](../backend/src/repositories/provider-sync.repository.ts) · [weather service](../backend/src/services/weather.service.ts) · [data sources](../DOCS/DATA-SOURCES.md)

## Product surfaces and implementation gaps

There are 21 `page.tsx` files in the current working copy.

| Surface | Current paths and status |
| --- | --- |
| Public and account | `/`, `/login`, `/register`, `/dashboard`, `/profile`, `/404`. Profile is read-only. Vehicle reads exist, and onboarding and garage editing are missing. |
| Planning and trip history | `/trips`, `/trips/plan`, `/trips/[id]`. Guest planning exists and account history lists persisted trips. Saved UUIDs and Redis intent IDs have separate paths through the system. History lacks pagination. |
| Live and post-trip | `/trips/[id]/live`, `/trips/[id]/summary`, `/trips/itinerary`. Live Trip implements lifecycle and opt-in GPS. Full driving guidance and recovery need separate verification. The summary page shows an unavailable state and the journal route is missing. |
| Charging and operator tools | `/stations`, `/stations/[id]`, `/stations/[id]/book`, `/admin/stations`, `/admin/stations/new`. Discovery and admin API paths exist. The book page exists without an entry from station list or detail, and PostgreSQL transaction evidence remains pending. |
| Battery and emergency | `/battery`, `/fleet/battery`, `/sos`. Battery logs have an API writer and no corresponding traveler UI. SOS offers a user-initiated calling flow and can save a process-local incident record. Dispatch remains `NOT_CONNECTED`. |
| Legacy planning | `/routes/planner` remains addressable and outside primary navigation. |
| Copilot | Root layout mounts the floating assistant. Live Trip uses its own driving surface and the global floating control returns `null` there. This is a specific divergence from the blanket placement wording in `AGENTS.md`. No dedicated `/ai` page exists. |
| Other gaps | No standalone `/places`, `/places/[id]`, `/weather`, onboarding, journal or expenses page. The expense tracker and expense API exist with incomplete UI and persistence. Station reviews are represented in the schema. No runtime review flow, reliable offline planner, or charging sync scheduler was established in this review. |

[Page inventory](../DOCS/PAGES.md) · [legacy page spec](../PAGES_SPECIFICATION.md) · [frontend feature matrix](MASTER-FEATURE-VERIFICATION-MATRIX.md) · [global Copilot](../frontend/src/components/copilot/FloatingCoPilotButton.tsx)

## Earlier audit findings checked against the current source

| Finding | Current evidence |
| --- | --- |
| Duplicate root route | Corrected in the working copy by removal of `(dashboard)/page.tsx`. The root-route source guard passed in this snapshot. |
| Station admin ownership | Both update methods now enforce exact owner identity in the working copy. The station admin regression tests exist. |
| Booking race and cancellation | Booking and station edits take the same parent-row lock. Cancellation uses a conditional atomic update. Existing mock tests cover call ordering and update outcomes. Actual database concurrency remains unverified. |
| Capacity reductions | `updateStation()` can append a smaller `totalSlots` without checking overlapping `BOOKED` or `ACTIVE` holds. The Slice 3C invariant is absent in current source. |
| Account cache isolation | Session generation prevents a stale refresh from restoring an ended session. Account cache cleanup is partial and separate from that behavior. |
| Saved detail and persistence | General trip detail reads intents. Live state has its own endpoint and persisted model. Post-trip summary UI and process-local state limitations remain. |

[Earlier release gap report](MASTER-RELEASE-GAP-REPORT.md) · [root correction](PHASE-A-SLICE-2-ROOT-ROUTE-COLLISION-CORRECTION.md) · [booking correction](PHASE-A-SLICE-3A-BOOKING-CONCURRENCY-CORRECTION.md) · [capacity audit](PHASE-A-SLICE-3B-CAPACITY-INVARIANT-AUDIT.md)

## Document authority and open decisions

- Start with [CLAUDE.md](../CLAUDE.md) and the domain authorities [architecture](../DOCS/ARCHITECTURE.md), [product requirements](../DOCS/PRD.md), [phase order](../DOCS/PHASES.md), [design](../DOCS/DESIGN.md), and [engineering rules](../DOCS/RULES.md). Preserve unknown data, deterministic ownership of planning facts, versioned REST authority over realtime updates, and honest charging and SOS states.
- [DOCS/PAGES.md](../DOCS/PAGES.md) exists and distinguishes canonical paths from deployed transition paths. References to its absence in older instructions and the [migration report](../DOCS/PAGES-MIGRATION-REPORT.md) are stale. Canonical `/trips/new` and `/chargers` differ from the live code’s `/trips/plan` and `/stations`. Route and feature scope decisions remain separate from reading the current app.
- Design v5 uses Outfit, Inter, JetBrains Mono, semantic tokens, restrained shadows and reduced motion. Its current rules supersede the older glass and neo-brutalist styling guidance. [Design spec](../DOCS/DESIGN.md) · [implemented tokens](../frontend/src/styles/tokens.css)
- Use [DEC history](../DOCS/MEMORY.md), [engineering dossiers](../DOCS/ENGINEERING/README.md), and [release readiness notes](../DOCS/PHASE-11-RELEASE-READINESS.md) as evidence by revision. Audit slice numbers and frontend rebuild phases differ from the phase numbering in the master roadmap. Root README claims about guaranteed holds, offline routing and verified safety are historical claims pending documentation reconciliation.
- Outstanding product decisions include which legacy or operator surfaces ship, which sources qualify as trusted charging evidence, what the SOS record flow should promise, and which missing traveler capabilities define the first release. Infrastructure evidence needs a disposable PostgreSQL 16 + PostGIS 3.4 and Redis environment, the migration/rollback checks, real booking concurrency, and browser journeys against the running services.

## Validation evidence for this snapshot

The local toolchain reported Node `v24.14.1` and pnpm `11.22.0` via `pnpm.cmd`. `git -c core.safecrlf=false diff --check` exited successfully against the existing tracked diff. The worktree contains 138 `*.test.ts` or `*.test.tsx` files across the backend, frontend and shared contracts. CI defines install, production build, type checking, linting and tests. Root scripts expose `pnpm build`, `pnpm typecheck`, `pnpm lint`, `pnpm test` and `pnpm format:check`.

| Command | Observed result |
| --- | --- |
| `pnpm.cmd --filter @safarai/types exec vitest run src/__tests__/trip-plan.test.ts src/__tests__/trip-state.test.ts src/__tests__/charging-plan.test.ts --maxWorkers=1 --minWorkers=1` | 3 files, 146 tests passed |
| `pnpm.cmd --filter @safarai/frontend exec vitest run src/root-route-collision.test.ts src/lib/trip-viability.test.ts src/lib/trip-history.test.ts src/lib/api-client.session.test.ts --maxWorkers=1 --minWorkers=1` | 4 files, 42 tests passed |

This was a context and source review with targeted offline tests. Current backend tests, complete quality gates, production builds, real databases, external credentials, provider availability, and end-to-end browser behavior remain outside this validation. This snapshot documents a production **no-go** based on the missing infrastructure evidence and unresolved product paths. It does not reproduce the full Phase 1 verification matrix or its historical test counts.
