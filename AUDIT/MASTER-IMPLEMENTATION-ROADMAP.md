# SafarAI implementation roadmap

**Basis** 2026-12-04 Phase 1 source review against the `feat/ui-foundation` worktree. The reports record several fixes that exist only in the working copy. Review and isolate each implementation slice before release. [Feature matrix](MASTER-FEATURE-VERIFICATION-MATRIX.md) · [Release gap report](MASTER-RELEASE-GAP-REPORT.md)

| Order | Slice | Priority | Depends on |
| --- | --- | --- | --- |
| R1 | Account cache isolation and session deployment | P1 | None |
| R2 | Disposable database, migration and realtime gate | P0 | Review pending schema, repository and Live Trip prerequisites |
| R3 | Local-hold capacity and mutation safety | P0 if local holds are exposed | Product capacity policy; R2 for acceptance |
| R4 | Sourced charging inventory and planner trust | P0 | Approved inventory/license; R2; R3 if provider sync can affect local holds |
| R5 | Traveler setup, durable trips and core journey | P1 | R1; R2 for persistence acceptance; R4 for EV end-to-end acceptance |
| R6 | External context, provider resilience and deployment | P1 | Approved provider boundaries, R2 and R4 |
| R7 | Controlled browser pilot and release gate | P1 | R1–R6 as applicable to launch scope |

R1 can run independently. R2 establishes evidence for the backend slices. A source/license decision can run in parallel with both. Local holds, operator reservations, detailed expenses, journal, fleet dashboards, durable notifications, and offline navigation have independent scope decisions.

## R1. Account cache isolation and session deployment

- Objective and files. Centralize private-query ownership and session cleanup in `frontend/src/providers/AuthProvider.tsx`, `frontend/src/providers/QueryProvider.tsx`, `frontend/src/lib/api-client.ts`, and `frontend/src/lib/live-trip.ts`. Audit private query and mutation entry points in profile, history, dashboard and Live Trip. Check `backend/src/controllers/auth.controller.ts` for the deployment cookie contract.
- Prerequisites and acceptance. Establish a same-site web/API configuration. An account change retires the old private query generation, stale responses cannot populate the new session, and shared public data remains usable. An ended session forgets private socket rooms.
- Tests and infrastructure. Extend `api-client.session.test.ts` and `realtime-session.test.ts` with late results and identity changes. Add browser coverage with two disposable users, expired access, cookie refresh, and network interruption.
- Regression risk. An overbroad cache reset can disrupt guest planning or double-fetch public data. A late mutation or room callback can reintroduce old private state.

## R2. Disposable database, migration and realtime gate

- Objective and files. Prove forward and rollback migration behavior, spatial search and live state with `backend/prisma/migrations/`, `backend/prisma/rollback/`, `backend/src/db/target-guard.ts`, `backend/src/api-integration.test.ts`, `backend/src/repositories/station.repository.integration.test.ts`, and `backend/src/services/live-trip.service.ts`.
- Prerequisites and acceptance. Use the documented guarded disposable PostgreSQL 16/PostGIS 3.4 target and a disposable Redis instance. Review the working-copy migration `0004` and schema alignment. Measure clean and upgrade runs, run approved rollback/reapply checks, prove spatial filters and unique constraints, and exercise authoritative versioned Live Trip and latest-location deletion. Confirm Redis failure/recovery and authenticated socket delivery.
- Tests and infrastructure. Follow the [Live Trip runbook](../DOCS/PHASE-8-VERIFICATION-HANDOFF.md) and [PostGIS runbook](SLICE-2.5.28B-OFFLINE-MIGRATION-INTEGRITY-AND-DEFERRED-VALIDATION.md). Use multiple DB clients for transactions and multiple socket clients for joined and denied rooms. Capture applied migration IDs and exact test results.
- Regression risk. The target guard must protect non-disposable databases. Soft station reconciliation and active-trip constraints need seeded conflict and clean rollback fixtures.

## R3. Local-hold capacity and retry safety

- Objective and files. Enforce the approved capacity contract in `backend/src/services/station.service.ts`, `backend/src/repositories/station.repository.ts`, `backend/src/services/station.booking-concurrency.test.ts`, and the guarded station repository integration suite. If the public contract changes, update `packages/types/src/station/index.ts` and the station booking page.
- Prerequisites and acceptance. Confirm how reductions and station deactivation affect existing holds. Recommended behavior rejects reductions beneath the peak retained occupancy calculated over half-open intervals. Use the existing parent lock and transaction client before writing capacity or availability. Existing bookings are preserved, failures roll back related changes, and local holds retain an unconfirmed operator state.
- Tests and infrastructure. Add offline tests for adjacent, nested, disjoint and simultaneous boundaries. On R2 PostgreSQL use concurrent clients for final-slot contention, book versus capacity decrease, two reductions, booking versus deactivation, cancellation races, rejected rollback and retry after an ambiguous outcome.
- Regression risk. Counting all intersections as simultaneous can reject valid operations. Mixed time zones or post-commit emit failure can disagree with database state. Verify local holds independently from physical bay availability.

## R4. Charging ingestion and trusted stop planning

- Objective and files. Connect a reviewed provider adapter to lifecycle-aware sync using `backend/src/providers/charging/ocm.adapter.ts`, `backend/src/domain/charging/reconciliation.ts`, `backend/src/domain/charging/quarantine.ts`, `backend/src/repositories/provider-sync.repository.ts`, and the source and access policy inputs to `backend/src/domain/routing/corridor-finder.ts`. Add a minimal worker or scheduled entry point after the deployment model is selected.
- Prerequisites and acceptance. Use a legitimately accessible source with documented licensing and attribution, plus evidence for connectors and traveler access. One bounded sync records provenance, handles conflicting/duplicate records, rejects incomplete scans for absence-based reconciliation, and distinguishes stale observations. Runtime reports do not imply live availability or reservations without provider evidence.
- Tests and infrastructure. Extend OCM, reconciliation, quarantine, and repository suites. Verify real PostgreSQL partial-index contention, repeatable ingest, restart/resume and authority precedence on a disposable snapshot. Run a controlled provider preflight with approved credentials. Validate an actual EV journey with reachable compatible stops and unknown states.
- Regression risk. Low-confidence records can displace trusted inventory, incomplete scans can incorrectly deactivate stations, and a directory record can be mistaken for live availability. Test production and demo policies separately.

## R5. Minimal traveler setup and durable saved trips

- Objective and files. Define owner-only profile and garage contracts in `packages/types/src/user/index.ts`, `packages/types/src/vehicle/index.ts` and the existing auth/vehicle service and route modules. Connect setup in `frontend/src/app/(dashboard)/profile/page.tsx` and the approved onboarding surface. Add durable owned trip detail and atomic completion through `backend/src/controllers/trip.controller.ts`, `backend/src/services/trip.service.ts`, `backend/src/repositories/trip.repository.ts`, and `frontend/src/app/trips/page.tsx`.
- Prerequisites and acceptance. Reconcile canonical routes and optional fields against `DOCS/PAGES.md`, the master PRD and design docs. A traveler can save verified inputs, reuse them in a route estimate, open their saved live trip and see completion facts after restart. Guest route planning and own-resource boundaries remain usable.
- Tests and infrastructure. Add contract and HTTP tests for owner checks, unsupported fields, existing vehicles and rollback. Use R2 verification for optimistic updates and partial failures. Run register, vehicle setup, plan, start, complete and history in a browser with a test account.
- Regression risk. Preexisting vehicles may contain defaults without provenance. Saved trip UUIDs and expiring intent IDs need separate lookup behavior and stable links.

## R6. External context, privacy and deployment reliability

- Objective and files. Address provider boundary, coordinate validation, weather caching and external degradation through `frontend/src/lib/olamaps.ts`, `frontend/src/lib/geocoding.ts`, `backend/src/services/routing.service.ts`, `backend/src/domain/routing/elevation-client.ts`, `backend/src/services/weather.service.ts`, and shared coordinates in itinerary, tourism and safety contracts. Review SOS incident persistence, `backend/src/middleware/rate-limit.middleware.ts`, `backend/src/realtime/socket.ts`, and `backend/src/index.ts` as separately testable changes.
- Prerequisites and acceptance. Resolve legitimate provider accounts, privacy policies, authorized key handling, source provenance and pilot replica count. Enforce shared coordinate bounds and bounded provider latency. Keep meaningful route and weather degradation states. Preserve user-initiated SOS calls and publish a clear decision on incident persistence. Verify readiness, rollout and recovery for the chosen deployment.
- Tests and infrastructure. Add blank and out-of-range contract cases, bounded timeout and response validation tests, client key/same-site checks, then staging provider tests for a representative route and forecast date. Run replica, restart, quota and graceful-shutdown tests if the pilot uses multiple processes. Validate provider outage behavior in browsers.
- Regression risk. Proxy latency, attribution changes, retention mistakes and retries can affect user experience and privacy. Keep public tile attribution and correct consent behavior.

## R7. Browser pilot and release acceptance

- Objective and files. Drive release acceptance with the current route inventory, `frontend/src/app/`, `frontend/src/components/shared/AppShell.tsx`, the page/design authorities and `.github/workflows/ci.yml`. Keep optional features unavailable or deferred unless their own gates pass.
- Prerequisites and acceptance. Build frontend and backend in a suitable environment. Run critical journeys with real disposable services and approved credentials. Verify loading, errors, no data, offline behavior, GPS permissions, touch targets, keyboard focus, and reduced motion across mobile, tablet and desktop. Confirm backup restore, deployment rollback and an owner-reviewed data and operational checklist.
- Tests and infrastructure. Establish repeatable browser QA with fixtures for two users, both travel modes, known and unknown charging, and SOS without dispatch. Track test results for actual supported routes and mobile/tablet/desktop viewports. Gather rollout health/readiness and recovery evidence.
- Regression risk. Most frontend checks currently inspect source or pure logic. A green offline suite cannot expose browser integration, responsive rendering or CORS/cookie problems.
