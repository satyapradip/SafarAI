# Feature dossiers

This document preserves earlier feature analysis. See the [engineering index](README.md) for current behavior and feature evidence.

This audit was a source review on 2026-11-07, plus the recorded evidence in `AUDIT/FRONTEND-REBUILD-PROGRESS.md` and
`DOCS/PHASE-11-RELEASE-READINESS.md`. Only trip planning was changed. **Findings below were not retested in a browser
in this session.** Older reports such as `AUDIT/SAFARAI-FULL-PRODUCT-AUDIT.md` (2026-10-26) predate the rebuild, and
many of their bugs have since been fixed.

## Authentication and sessions

- **Purpose:** register, sign in, stay signed in, sign out.
- **Code:** `app/(auth)/*`, `providers/AuthProvider.tsx`, `lib/api-client.ts`, `auth.routes.ts`, `auth.service.ts`, models `User`, `Session`.
- **Flow:** short-lived access token plus a rotating refresh token in an httpOnly cookie (`SameSite=Strict`, path `/api/v1/auth`). The client refreshes through one shared request.
- **Failure handling:** login and register are rate limited; replaying a refresh token revokes all sessions; Socket.IO honours revocation.
- **Known issues:** access tokens stay valid up to 15 minutes after logout. **Web and API must share a registrable domain** or every refresh fails. Rate limits are per process.
- **Evidence:** real backend QA (2026-11-01) and HTTP tests in `auth.security.test.ts`.

## Landing and guest planning

- **Code:** `app/page.tsx`, `components/landing/*`, `lib/place-selection.ts`.
- **Flow:** a guest enters from and to, then continues in the planner. Places must be chosen from search results.
- **Known issues:** Ola browser credential must be rotated (`CLAUDE.md` blocker). Photon fallback pending a map decision.
- **Evidence:** real backend QA for guest planning; simulated for later landing changes.

## Dashboard

- **Code:** `app/(dashboard)/dashboard`, `lib/dashboard.ts`.
- **Reads:** `GET /vehicles`, `GET /trips`, `GET /battery/vehicle/:id`, `GET /trips/intent/:id`.
- **Known issues:** with no vehicle-creation path, a real user's vehicle and battery sections stay empty. Duplicate requests across pages (separate query keys).
- **Evidence:** real backend QA (DEC-063).

## Routing and distance

- **Code:** `routing.service.ts`, `providers/routing/*`, `domain/routing/resilient-routing-provider.ts`.
- **Flow:** fresh cache → Ola Maps → OSRM → explicit error. Each adapter validates with Zod. No synthetic route exists.
- **Evidence:** **real Ola Maps calls on 2026-11-07.** OSRM fallback mocked.
- **Status:** working. Ola steps carry no road name.

## EV energy and charging

- **Code:** `domain/prediction/range-predictor.ts`, `domain/routing/charging-section.ts`, `corridor-finder.ts`, `connector-compatibility.ts`.
- **Flow:** usable capacity is rated capacity times a labelled assumption; consumption is the traveler's or a labelled estimate. Charging is `READY`, `FAILED` or `UNAVAILABLE`, never invented.
- **P1 defect (found this session):** Open-Elevation returned 503 on all 3 real runs. Terrain is then not modelled, so charging is `UNAVAILABLE` with requirement `UNKNOWN` **even on a 572 km trip with a 40.5 kWh battery**, where a stop is clearly needed. This is honest but makes the core EV answer depend on a free service. Three calls in one session do not establish how often it fails, so measure that first. Options: a contracted elevation provider (approval), retries, or reporting "needed on any plausible terrain" when even a flat estimate falls below the reserve (a DEC-054 policy change).
- **Other:** `VEHICLE_BASE_MASS_KG` is a single constant for all vehicles.

## Charging stations

- **Code:** `app/(dashboard)/stations/*`, `station.service.ts`, `station.repository.ts`, `station.mapper.ts`.
- **Flow:** search by location (PostGIS) or name; details with provenance and connectors.
- **P0 blocker for release:** **no real station source is integrated.** `OPEN_CHARGE_MAP_API_KEY` exists in config with no adapter. Without sourced rows, an EV trip that needs charging can never receive a stop.
- **Evidence:** the query rewrite (DEC-067) is unit tested but **has never run on a database**.

## Live Trip and realtime

- **Code:** `app/trips/[id]/live`, `live-trip.service.ts`, `live-trip.controller.ts`, `realtime/socket.ts`, `lib/use-trip-room.ts`, migration `0003_live_trip`.
- **Flow:** one live trip per plan (`source_intent_id` unique). Transitions need `expectedVersion`. REST is authoritative; sockets prompt a reload. Location is opt-in, latest fix only, deleted on end.
- **Blocker:** migration not applied anywhere. No database, concurrency, rollback or live-socket run. Procedure in `DOCS/PHASE-8-VERIFICATION-HANDOFF.md`.
- **Limits:** live battery is UNKNOWN (no telemetry). The page has no map (DEC-066).

## SOS

- **Code:** `app/(dashboard)/sos`, `sos.service.ts`, `sos.routes.ts`, `lib/emergency.ts`.
- **Behaviour:** calling 112 or NHAI 1033 is a user-initiated `tel:` link. A signed-in user can save a record; dispatch is always `NOT_CONNECTED`, and the UI says nobody is notified.
- **P1 defect:** incidents live in a process-memory `Map`, so a restart loses them, even though a `SosRequest` model exists. Persisting needs a field mapping and an approved migration plan.
- **Evidence:** source review, simulated UI, HTTP ownership tests. `POST /sos` was never run against a running backend.

## Vehicles

- **Code:** `components/profile/*`, `vehicle.routes.ts`, `vehicle.service.ts`.
- **P1 gap:** read-only. **No endpoint or UI creates a vehicle**, so real users have none and enter details by hand each trip. This is a missing workflow, so adding it needs owner scope approval.
- **Provenance:** the model's SOC, consumption and usable capacity defaults cannot be told from real values, so they are never used for planning.

## Battery

- **Code:** `app/(dashboard)/battery`, `battery.service.ts`, `lib/battery-view.ts`.
- **Gap:** `POST /battery/vehicle/:id/logs` has no UI, and vehicles cannot be created, so health is always Unknown for real users.
- **Recommendation:** keep it honest, and remove it from primary navigation until logs can be recorded, or defer.

## Trip history

- **Code:** `app/trips/page.tsx`, `components/trips/TripHistory.tsx`, `lib/trip-history.ts`.
- **Gap:** `GET /trips` has no pagination, though the repository supports `skip` and `take` (P2). Depends on Live Trip for data.

## Profile

- **Code:** `app/(dashboard)/profile`, `lib/profile.ts`. Read-only: no profile edit or account deletion. Evidence: simulated UI.

## Copilot

- **Code:** `copilot.service.ts`, `components/copilot/*`.
- **Behaviour:** Gemini with a deterministic fallback. Places and safety records are demo-only, and answers say the data is not live.
- **Status:** limited value in production without places data. Owner to decide whether it ships in the MVP.

## Expenses and post-trip summary

- **Code:** `expense.service.ts`, `carbon-analytics.service.ts`, `TripExpenseTracker.tsx`.
- **Issue:** process memory only, so data is lost on restart. Recommend deferring from the MVP.

## Legacy route planner

- **Code:** `app/(dashboard)/routes/planner/page.tsx` (1,447 lines).
- **Issue:** reachable by URL. Hardcoded Mumbai-to-Pune preset and assumed conditions, and it overwrites the plan stored by `/trips/plan` (Phase 11 §7).
- **Recommendation:** retire it: redirect first, delete later. Guard tests read this file, so it needs its own change.
