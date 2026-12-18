# SafarAI Master Architecture Migration Audit

> **Historical record.** Findings and proposed work refer to the revision reviewed below. For the current checkout use [the documentation index](README.md) and [current handoff](PHASES.md#current-handoff).


**Date:** 2026-10-07
**Type:** Read-only audit. No files were changed by the audit itself.
**Baseline measured against:** `DOCS/ARCHITECTURE.md` v3.0.0 (master architecture).
**Limits:** Conclusions come from reading code. The test suite, typecheck and apps were not run, and no provider calls were made. Where something could not be verified, it says so. File references reflect the repository at audit time, before the documentation migration.

## 1. Repository Overview

- **Layout:** pnpm + Turborepo monorepo with `frontend/` (Next.js, React 18), `backend/` (Express 4 + Prisma 5 + ioredis + Socket.IO + pino) and `packages/types` (shared types and Zod schemas). `packages/config` holds tsconfig, eslint and prettier presets. There were 252 tracked files, 14 backend test files and zero frontend tests. See `pnpm-workspace.yaml`, `package.json`, `turbo.json`.
- **Infra:** `docker-compose.yml` starts `postgis/postgis:16` and `redis:7`.
- **Stray content:** `.kilo/worktrees/fierce-gem/` is a full duplicate worktree copy, `frontend/.next/` and `backend/dist/` are build output, and `architecture.ms` is a typo-named duplicate of `architecture.md`.
- **Git state at audit time:** `main` had uncommitted changes in 12 application files (`backend/src/services/*`, map components, `frontend/src/lib/olamaps.ts`, `packages/types/src/itinerary/index.ts`) and in `DOCS/`.
- **Self-reported status:** `STATUS_REPORT.md` and `DOCS/MEMORY.md` claimed "Phases 0–6 100% complete, 85/85 tests, zero runtime errors". That does not hold against the code (see §22 and §30).
- **Master baseline:** The master architecture is internally clear on the principles.

## 2. Current Architecture

- **Backend layering:** HTTP → middleware → controllers → services → `domain/` (routing, prediction) → Prisma. The master's `repositories/` and `providers/` layers do not exist. Services call Prisma directly. Provider clients sit in `backend/src/domain/routing/*-client.ts`, so the domain layer imports provider concerns, which violates master §5.
- **Frontend:** Next.js App Router under `frontend/src/app/`, with route groups `(auth)` and `(dashboard)` plus a top-level `trips/` folder. `next` is pinned to `"latest"` in `frontend/package.json:16`, which is an unpinned dependency.
- **Orchestration:** Routing, energy and charging are sequenced in `backend/src/services/route.service.ts` (route → `RangePredictor.simulateRoute` → `CorridorFinder.findChargingStops`). `backend/src/services/ai-planning.service.ts` does a similar job at 904 lines. There is no journey orchestrator.
- **Separation of engines:** Partial. Route fetch, energy simulation and charging search are distinct classes, but the `RouteStepInput` shape (from `range-predictor.ts`) is imported by the routing layer, so routing depends on the energy module's types. Energy needs elevation, and elevation is fetched inside the "routing" provider.

## 3. Current Frontend

- **Stack:** Next.js, Tailwind, Leaflet and react-leaflet, Recharts, socket.io-client, TanStack Query (used in 6 files), `react-hook-form` (declared but used in 0 files).
- **Components:** About 69 across `battery, copilot, error, itinerary, landing, map, route, safety, shared, station, ui, wizard`.
- **Provider boundary breaches:**
  - `frontend/src/lib/olamaps.ts:60,92` calls `api.olamaps.io` autocomplete and geocode directly from the browser. `lib/geocoding.ts:121` uses it.
  - `frontend/src/lib/olamaps.ts:8` has a hardcoded fallback Ola API key literal in client code. The HEAD version of the file does not contain it, so it is an uncommitted secret. **The value is intentionally not reproduced here.** Rotate it if it is real.
  - Tile URLs also hit ArcGIS and CartoDB directly. Tiles are acceptable, but the key exposure is not.
  - `NEXT_PUBLIC_OLA_MAPS_API_KEY` is set in `frontend/.env`.
- **Demo and mock behaviour in client code:**
  - `QuickSOSButton.tsx:113-136` fabricates a mock SOS incident when offline.
  - `(dashboard)/sos/page.tsx:179` generates a random `SOS-xxxxx` id.
  - `trips/[id]/summary/page.tsx:138` generates a random `SAFAR-ESG-…` certificate id.
  - `AuthProvider.tsx:18` carries `DEMO_CREDENTIALS`, and `DemoAccountSwitcher.tsx` exists.
- **State:** Trip state lives in `localStorage` (`safarai_last_active_trip`) across 6+ files. This is not authoritative state (master §21 and §36).
- **API client:** `frontend/src/lib/api-client.ts` is good. It keeps the access token in memory, uses `credentials: 'include'` and implements a single-flight refresh queue. This matches master §29 and is worth keeping.
- **Missing states:** Loading, empty and error states were not exhaustively checked. Several `loading.tsx` files exist, but there is no stale, unknown or provenance UI. The words "stale", "unknown" and "freshness" are not part of any station or availability DTO.

## 4. Current Backend

- **Routes:** Mounted at `/api/v1` in `routes/index.ts`: `auth, health, routes, vehicles, trips, stations, battery, places, safety, itinerary, sos, copilot` plus expenses under `/trips`.
- **Entry point:** `backend/src/app.ts` has helmet, a CORS allowlist with credentials, pino-http, a 1 MB body limit and cookie-parser. `rateLimit` is never used anywhere, although `express-rate-limit` is a dependency.
- **Envelope:** `ApiResponse<T>` is `{success, data, error}`. The master requires `meta: {requestId, timestamp}`. There is no `requestId` or `traceId` in `middleware/error.middleware.ts`.
- **Input validation:** Controllers import Zod and call `safeParse`. The shared types package defines about 50 Zod schemas, so API request contracts are largely shared. `route.controller` and `trip.controller` were not checked line by line.
- **Hardcoded demo trips:** `controllers/trip.controller.ts:196-231` builds a demo itinerary for ids like `demo`, `live` and `active`. It defaults to Mumbai→Pune with hardcoded vehicle values.
- **Jobs and background work:** `bullmq` is a dependency but there is no queue, worker or `jobs/` directory.

## 5. Database / Prisma / PostGIS

- **Prisma:** Implemented (`backend/prisma/schema.prisma`, 245 lines, 9 models).
  - **Models:** `Fleet, User, Vehicle, ChargingStation, ChargingSession, Trip, BatteryHealthLog, StationReview, SosRequest`.
  - **Missing master entities:** `Session, Route, RouteSegment/Step, TripEvent, TripPosition, EnergyEstimate, ChargingProvider, StationConnector, StationAvailability, ChargingReservation, Place, PlaceSource, ItineraryItem, WeatherSnapshot, SafetyAdvisory, EmergencyContact, Expense*, TripJournal, ProviderSyncLog, DataQualityRecord, AIInteraction`.
  - **Trip model:** `Trip` is a post-hoc trip log with NOT NULL `distanceKm`, `energyUsedKwh`, `costIncurred` and so on. It cannot represent a planned trip, a trip state machine, or `DRAFT → PLANNED → ACTIVE`.
- **Migrations:** `backend/prisma/` contains only `schema.prisma`. There is no `migrations/` folder, and the scripts use `prisma db push`. This is not reproducible or reviewable.
- **PostGIS:** Only partly implemented.
  - `schema.prisma` enables the `postgis` extension.
  - There is no `location geography(Point,4326)` column and no GiST index anywhere. `DOCS/MEMORY.md` DEC-011 claimed a trigger-synced `location` column, and the repo contradicts that.
  - `corridor-finder.ts:107-127` runs a parameterized `ST_DWithin` query that builds a geography from the lat/lon columns per row (unindexable) with a hard 1.5 s timeout.
  - On timeout, error or an empty result it silently falls back to returning every `ACTIVE` station in the table (`corridor-finder.ts:139-152`). That can recommend stations hundreds of km away.
  - `station.service.ts:91` does not use PostGIS at all. It loads all stations and filters by Haversine in application memory.
- **Provenance:** There are no source, observedAt, expiresAt, confidence or rawPayloadHash fields on any model.
- **Enum issue:** `UserRole` includes `DRIVER`, `FLEET_MANAGER`, `STATION_ADMIN` and `SUPPORT_STAFF`. The master defines only `TRAVELER`. `auth.service.ts` maps `DRIVER` to `TRAVELER` in code, and `db/prisma.ts` runs a raw `ALTER TYPE … ADD VALUE 'TRAVELER'` at boot, while the schema has no `TRAVELER`. The schema and runtime enum disagree.
- **Seeds:** `db/seed.ts` is 361 lines, plus `seed-places.ts` (465) and `seed-safety.ts` (325). They are not separated from a production path.

## 6. Redis

- **Implemented, but dangerously resilient.** `backend/src/db/redis.ts` is a wrapper that silently falls back to a per-process in-memory `Map` when Redis is unreachable.
- **Auth impact:** The refresh-token denylist (`auth.service.ts:~150-175`) will then work only per process. With two API replicas, token replay protection fails. After a restart it is lost.
- **Production visibility:** `health.controller.ts` reports `'in-memory fallback'`, but there is no production fail-fast.
- **Command surface:** Only `get, set, del, exists`. There is no `SET NX`, no locks and no pub/sub adapter for Socket.IO.
- **Booking:** The master warns that a "local Redis lock is not a real reservation". Current bookings use a Postgres transaction and not Redis. See §11.
- **Cache usage:**
  - Routes are cached 24 h under a 3-decimal geohash key (`cache:route:…`, about 110 m precision) that ignores vehicle, departure time and routing provider. Master §24 suggests 5–30 min.
  - The weather cache is in-memory (`weather.service.ts:34`).
  - Trip intents use Redis with a 24 h TTL.

## 7. Authentication

- **Implemented and reasonably solid:**
  - Argon2id hashing, 15-minute access JWT and 7-day refresh JWT with `jti` rotation.
  - A Redis denylist with replay detection.
  - An `httpOnly`, `sameSite: strict` refresh cookie, `secure` in production (`auth.controller.ts:13-16`).
  - An in-memory access token on the client with a single-flight refresh.
- **Gaps:**
  - No `Session` table, so refresh state is Redis-only and non-durable (see §6).
  - The refresh-replay branch writes `denylist:user_family:{userId}` but nothing ever reads it. The "revoke all sessions" claim is not enforced.
  - Config has default JWT secrets (`config/index.ts:11-12`) and `.env.example` ships them. Nothing fails in production if they are the defaults. `JWT_SECRET` and `JWT_REFRESH_SECRET` are the names used, while the master uses `JWT_ACCESS_SECRET`.
  - Many routes use `optionalAuthenticate` (see §20).
  - There is no login or register rate limiting.

## 8. Vehicle & Battery

- **Vehicle management is not implemented.**
  - There are only two GET routes (`routes/vehicle.routes.ts`): list and by-id. There is no create, update or delete.
  - `getVehicleById` is unauthenticated and has no ownership check, so anyone can read any vehicle. It also silently swallows DB errors and returns hardcoded `DEFAULT_FALLBACK_VEHICLES` (Tata Nexon, `userId: 'default-driver'`) (`vehicle.service.ts:5-60`).
  - For guests or users with no vehicles, `getVehiclesForUser` returns the first 10 vehicles in the DB, which can leak other users' vehicles.
  - There is no vehicle catalog or spec source of truth (curb mass, drag, connector set).
- **SoC:** The model holds a static `currentSocPercent` default of 80. There is no live SoC pipeline. The master requires UI to avoid presenting estimated SoC as live.
- **Battery health:**
  - `domain/prediction/soh-estimator.ts` exists and is 122 lines.
  - `STATUS_REPORT.md` claimed `soh-estimator.test.ts` (6 tests), but no such file exists.
  - `battery.service.ts:56-65` falls back to the first vehicle in the DB when the user has none, so users can see someone else's battery data. `GET /battery/vehicle/:vehicleId` uses `optionalAuthenticate`.

## 9. Routing

- **A real provider chain exists:** `resilient-routing-provider.ts` goes Redis cache → Ola Maps → OSRM (public demo server by default: `https://router.project-osrm.org`) → Open-Elevation → a synthesizer. The Ola client (`ola-maps-client.ts`) is a real integration. It sends `POST` with the API key in the query string.
- **Direct conflict with master §7 and principle 20:** Tier 3 is `TopographicSynthesizer.generateSyntheticRoute()`.
  - It builds a straight line between origin and destination with a sine "curvature" and a 1.25× winding factor, then returns it as a normal route with real-looking distance, duration and geometry.
  - The synthesized route is then cached for 24 h, so a transient outage poisons the cache for a day.
  - `tierUsed` is returned internally but is not surfaced in `RoutePlanResponse` (`route.service.ts`), so the UI cannot tell.
  - There are also synthesized elevations (`synthesizeElevationMeters`), a hardcoded Western Ghats heuristic. If Open-Elevation fails, route energy is computed on fake terrain with no flag.
- **Not implemented:**
  - Alternatives (`FASTEST/CHARGER_SAFE/SCENIC/BALANCED`). The Ola call uses `alternatives=false`.
  - Route persistence and a Route table.
  - Rerouting and off-route detection.
  - A common `RoutingProvider` interface.
- **Step conversion is approximate:** `convertOsrmToRouteSteps` assigns coordinate ranges to steps by even index division (`coordStep = floor(len/steps)`), not by the actual step geometry. Per-step elevation and energy are therefore wrong whenever step lengths vary. This is a correctness bug in deterministic code.
- **Provider response validation:** No Zod. The Ola client uses a hand-typed interface with `as` casts. The same goes for OSRM.
- **Provenance and freshness:** None.

## 10. Energy Engine

- **Implemented and deterministic:** `domain/prediction/range-predictor.ts` (243 lines, 7 tests) models rolling resistance, a speed drag factor, temperature, HVAC, elevation work and regen throttling by SoC. It is the strongest reusable piece.
- **Contradictions with the master:**
  - It has a fixed vehicle mass of 1650 kg (`VEHICLE_BASE_MASS_KG`) rather than per-vehicle mass.
  - The output has no segment energy list, no minimum SoC, no lower/upper bounds, no confidence and no confidence reason. The master (§8) requires these.
  - The reserve is a fixed default of 15% (`DEFAULT_SAFETY_SOC_MARGIN_PERCENT`), though the caller can pass `safetyMarginPercent`. The master wants `minimumArrivalSoc/targetArrivalSoc/chargingTargetSoc` configuration.
  - Ambient temperature comes from the request payload (`RoutePlanRequest.ambientTemperatureC`), not from weather along the route.
  - Charging-time modelling (taper) is described in the README, but no standalone charging calculator was found. It lives inside `corridor-finder.ts` (422 lines).
- **Usable battery default:** `route.service.ts:~14` assumes `usable = capacity * 0.92` when no vehicle is found. A DB failure is silently swallowed (`catch {}`), so plans can run on defaults without the user knowing.
- **Carbon:** `ai-planning.service.ts:79` uses a flat `0.12 kg/km` constant for CO₂ saved.
- **Reachability:** Charger reachability and connector compatibility are computed in `CorridorFinder`. It simulates SOC "replenished to target" at the chosen stop and continues, and it falls back to `Math.max(5, …)` arrival SoC (`corridor-finder.ts:337`). This clamps an infeasible negative arrival SoC up to 5%, which can display an unreachable stop as reachable.

## 11. Charging Platform

This is the largest conflict with the master baseline.

- **Station data is synthetic and mixed with the real path:**
  - `station.service.ts:146-153`: if fewer than 3 DB stations are within the radius, it generates 5 fake stations (Tata Power EZ, Jio-bp pulse, Statiq, Zeon, ChargeZone) at fixed lat/lng offsets from the query point, with hardcoded power, tariff, `availableSlots` and ratings (4.8). This runs for any coordinates anywhere in India.
  - `getStationById` (`:256-283`): any ID that is not a UUID, or that starts with `dyn-` or `synth-`, returns a fabricated station. Unknown IDs fall back to a hardcoded "Expressway Fast Charging Hub" at hardcoded default coordinates.
  - `getStationSlotAvailability` (`:347-381`) returns fake slots (`availableCount: 5`, `isAvailable: true`) for synthetic IDs.
  - `bookSlot` (`:473-495`) returns a `BOOKED` session for a synthetic station with a hardcoded vehicle model name `'Tata Nexon EV Max…'`. This is a fabricated reservation that is never persisted.
  - Real stations also invent data: default rating 4.8 and `totalReviews: 12/18/24` when none exist (`:114,133,306,323`).
- **Discovery, availability and reservation are collapsed:** `ChargingStation.availableSlots` is a single static integer. It is decremented when a booking is made (`bookSlot` step 6) and incremented on cancel. It is not an observation and carries no timestamp.
- **"Reservation" is local only:** `ChargingSession.status = BOOKED` is set inside a Postgres transaction with an overlap count. This is not provider-confirmed, yet the UI and `STATUS_REPORT.md` call it a "guaranteed charging bay". The master (§10, §38) says `CONFIRMED` requires provider confirmation. The transaction also is not serializable, so two concurrent bookings can both pass the overlap `count` check. `ChargingSession.energyDeliveredKwh/totalCost` are written at booking time as estimates, which is a misuse of fields that mean actual delivered values.
- **Provider ingestion:** None. There is no BEE, Open Charge Map, OCPI or operator adapter. `OPEN_CHARGE_MAP_API_KEY` exists in config but is unused (no OCM code was found). Stations come only from `db/seed.ts`.
- **Connector model:** `ConnectorType[]` on the station only (`CCS2, TYPE2, CHADEMO, AC_TYPE1, GB_T`). There is no per-connector power, status or source.
- **Admin CRUD:** `STATION_ADMIN` can create and edit stations through the API. That is a B2B role the master says not to add yet.
- **`SocketService.emitStationOccupancyChanged`:** It emits `availableSlots` derived from local bookings, not a real availability source.

## 12. Places

- **Source is a static seed:** `places.service.ts` loads `HIGHWAY_PLACES_SEED` from `db/seed-places.ts` (465 lines, in-memory). Nothing is in PostgreSQL, so no PostGIS and no provider. A single route (`GET /places/corridor`).
- **Master gap:** There is no `Place` model, no provider ids, no source timestamps, no ratings from a provider and no opening hours. The AI planner talks about "verified" restrooms and dhabas (`ai-planning.service.ts:323,470,837`), which no data verifies.
- **Reusable:** Corridor distance helpers and the test file `places.test.ts`.

## 13. Weather

- **OpenWeather is the real provider:** `weather.service.ts` calls the 3-hourly forecast API with a 4 s timeout, but `OPENWEATHER_API_KEY` is empty in `backend/.env`, so the real path is dormant in this checkout.
- **Conflict:** When the key is missing or the call fails, `generateSeasonalFallback` (`weather.service.ts:~249-305`) returns invented weather from hardcoded lat/lon boxes. For example it returns "Rain, 75%" for lat 18.6–18.8 in the Western Ghats. That is presented as a normal checkpoint and then drives the rain-swap logic in the itinerary. There is no `source` or `isSynthetic` flag.
- **Empty report:** `getEmptyReport` returns `avgTempC: 25` and `overallCondition: 'Clear'` instead of UNKNOWN.
- **Cache:** In-memory per process, with no snapshot persistence.
- **Provider choice:** The master notes the licensing decision on Open-Meteo (non-commercial free tier). Nothing in code is provider-neutral yet.

## 14. Safety

- **Static data:** `safety.service.ts` loads `SAFE_HAVENS_SEED` and `SCAM_ALERTS_SEED` (`db/seed-safety.ts`).
- **Fabricated scores:** The "empirical safety sub-factors" are computed from counts of seed havens: `highwayPatrolScore = 9.2/7.5/5.0`, `lightingScore`, `networkConnectivityScore = 9.0` (hardcoded: "major NH corridors maintain strong 4G/5G"), `avgEmergencyResponseMinutes = 10/16/28`. These numbers have no data source behind them.
- **Conflict:** The levels `EXCELLENT/SAFE/…` are labels the master explicitly forbids (§15: use `LOWER_RISK | MODERATE | ELEVATED | UNKNOWN`, never "safe" without an evidence basis). There is also no source, observedAt, expiry or confidence.
- **Reusable:** Segment-distance geometry and the `NATIONAL_HELPLINES` list. The helpline numbers should be verified against an authoritative source before keeping them.

## 15. AI

- **Two Gemini integrations by raw `fetch`:** `copilot.service.ts` and `ai-planning.service.ts`. There is no AI orchestrator or guardrail layer.
- **Positives:**
  - There is a deterministic heuristic fallback in both, so the core plan can survive an LLM failure.
  - `ai-planning` validates Gemini JSON with `TripItineraryResponseSchema.safeParse` and falls back on failure.
  - The planner receives route and energy facts that are computed deterministically first.
- **Conflicts:**
  - The heuristic planner is the main path in this checkout and embeds claims like "verified clean restrooms", "24/7 security" and "Verified Highway Heritage Resort" (`ai-planning.service.ts:323,470,473`). These are templated text, not facts.
  - The copilot (`copilot.service.ts:~205-330`) builds a prompt from a client-supplied `context`, with no structured fact retrieval and no business-rule validation of the output. No prompt-injection defences were seen.
  - `GEMINI_MODEL` defaults to `gemini-3.5-flash-lite` in `config/index.ts` and `gemini-2.5-flash-lite` in `.env.example`. The copilot tries a fallback list including `gemini-1.5-flash`, a deprecated model. The model name is not verified.
  - The Gemini key is read both from `process.env` and `config`.
  - How the API key is passed to Gemini (URL versus header) was not inspected. There are no AI usage or interaction logs and no per-user AI rate limit.
- **Stale AI behaviour in the plan:** The planner reuses `ChargingStopRecommendation` from the corridor finder, which may contain fabricated stations from the synthesizers (§11).

## 16. Realtime / Socket.IO

- **Implemented:** `backend/src/realtime/socket.ts`.
- **Conflicts and gaps:**
  - There is no socket authentication. Any client can connect, `join_room` any room name (including `sos:support` and `trip:{id}`) and `telemetry:push` to any trip room.
  - Events do not match the master's names. The code uses `telemetry:update`, `trip:low_battery_alert`, `station:occupancy_changed` and `sos:new_request`, while the master uses `trip.position.updated` and similar.
  - There is no Redis adapter, so it will not scale horizontally.
  - Telemetry is broadcast but not persisted (`TripPosition` does not exist), so REST cannot recover state after reconnect, which contradicts the master's "REST is authoritative".
  - `SocketProvider.tsx` exists on the frontend.

## 17. Current UI Pages

Routes exist for: `/` (landing), `/login`, `/register`, `/dashboard`, `/battery`, `/fleet/battery`, `/routes/planner`, `/sos`, `/stations`, `/stations/[id]`, `/stations/[id]/book`, `/admin/stations`, `/admin/stations/new`, `/trips/plan`, `/trips/itinerary`, `/trips/[id]`, `/trips/[id]/live`, `/trips/[id]/summary`, `404`.

- **Missing from the master's core routes:** `/trips` (list), `/trips/:id/journal`, `/profile`.
- **Out of scope for the master:** `/fleet/battery` and `/admin/stations*` (B2B roles).
- **Spec docs:** At audit time `DOCS/PAGES.md` was empty. The older `PAGES_SPECIFICATION.md` (18 KB) was referenced by `AGENTS.md` as the "mandatory blueprint" and by `.agents/rules/pages-specification.md`. See `DOCS/PAGES-MIGRATION-REPORT.md` for the conflicts between the page specs.
- **Live Trip UI:** `trips/[id]/live/page.tsx` exists. There is no `watchPosition`, only `getCurrentPosition` in `sos/page.tsx` and `stations/page.tsx`. So the live HUD does not appear to follow a real GPS stream.

## 18. Provider Integrations

| Provider | Where | Real or mocked |
|---|---|---|
| Ola Maps routing | `ola-maps-client.ts` | Real call, key set in `backend/.env` |
| OSRM (public demo server) | `osrm-client.ts` | Real, but the demo server is not production-grade and has usage limits |
| Open-Elevation | `elevation-client.ts` | Real, public instance, no SLA |
| OpenWeather | `weather.service.ts` | Real code, key empty here. Falls back to invented weather |
| Gemini | `copilot.service.ts`, `ai-planning.service.ts` | Real call, key set in `backend/.env`. Heuristic fallback |
| Ola autocomplete and geocode | `frontend/src/lib/olamaps.ts` | Real, called from the browser with a public key |
| Open Charge Map | config only | Not implemented |
| BEE, OCPI, CPO APIs | none | Not implemented |
| Places provider | none | Seed data only |
| SOS dispatch provider | none | None (see §20) |

All provider clients lack Zod validation, retries with backoff and jitter, circuit breakers, metrics, provenance and normalized internal types.

## 19. Testing

- **Counts:** 14 backend files, about 86 `it()` cases by grep. `STATUS_REPORT.md` said 85 and listed `soh-estimator.test.ts` and some `services/*.test.ts` paths that do not exist. The tests actually live under `domain/**`. They were not run, so pass status is unverified.
- **Frontend, CI and coverage:** 0 frontend tests, no `.github/` directory (no CI), no coverage config.
- **Missing important tests:**
  - A Postgres/PostGIS and Redis integration suite. `api-integration.test.ts` has 19 cases, and whether it needs a live DB was not verified.
  - Provider contract and fixture tests with malformed payloads.
  - Booking concurrency.
  - IDOR and authorization.
  - Refresh-token replay across processes.
  - The synthetic-fallback behaviour (these are presumably tested as features, so the tests would need inverting).
  - Energy accuracy against recorded real drives.
  - Socket auth.
  - Prompt injection.
  - Frontend loading, empty, error and stale states.
- **Positive:** Pure-domain tests exist for the range predictor, corridor finder, trip intent, weather and ola client, which is a good base.

## 20. Security

- **High:**
  - **IDOR / missing authorization:**
    - `GET /vehicles/:id`, `GET /battery/vehicle/:vehicleId` and `GET /trips/:tripId` use no auth or optional auth.
    - `POST /battery/vehicle/:vehicleId/logs` requires a token but no ownership check was seen.
    - `trip.service.createTrip` accepts any `vehicleId` and increments that vehicle's odometer without verifying ownership.
    - `route.service` loads any `vehicleId`.
  - **SOS unauthenticated:** `routes/sos.routes.ts` has no auth. `POST /sos` and `GET /sos/:id` are open, and `incidentStore` is an in-process `Map` (not durable, lost on restart). `SosRequest` exists in Prisma but is unused by `sos.service.ts`. The service does not dispatch to any external provider, yet it returns `status: 'BROADCAST'` with no provider confirmation, which breaks master §20 and §52.
  - **Socket.IO unauthenticated** (see §16).
  - **No rate limiting anywhere,** including on login and on the costly Gemini endpoints.
  - **Secrets:** Default JWT secrets in code and `.env.example`; a hardcoded Ola key in an uncommitted client file (§3). `backend/.env` and `frontend/.env` are git-ignored and not tracked, which is good. The Ola and Gemini keys are set in them, so they exist on disk locally.
- **Medium:** The Ola API key is placed in the URL query string and could be logged by a proxy. Trip and itinerary ids are not owner-scoped. CORS is a single configured origin, which is fine. CSP is disabled outside production. There is no CSRF handling for the cookie-based refresh route, though `sameSite: strict` mitigates it. The `$executeRawUnsafe` in `db/prisma.ts` uses a static string, so it is not an injection risk.

## 21. Observability

- Structured logging with pino and pino-http exists. Request logging serializes only method and URL.
- Missing: request/trace ids, per-provider latency and success metrics, error codes on `ApiResponse`, any metrics endpoint, a data-quality audit and Sentry or APM. Health reports Redis as `in-memory fallback` but not provider health.
- `console.error` is used in config validation at startup.

## 22. Architecture Conflicts

Mapped to the master's invariants:

1. **Fabricated charging data in the production path** (§11): fake stations, fake availability, fake bookings. Violates principles 4, 5 and 14.
2. **Synthetic route geometry presented as a real route and cached for 24 h** (§9). Violates principle 20.
3. **Synthetic elevation and weather with no flag** (§9, §13). Violates principles 4 and 16.
4. **Fabricated safety scores and "SAFE/EXCELLENT" labels** (§14).
5. **SOS claims a broadcast that nothing dispatches or persists** (§20).
6. **No provenance anywhere** (principle 16).
7. **Reservation semantics:** local `BOOKED` is shown as a guaranteed bay (principles 13, 14).
8. **Frontend calls a provider directly** (Ola autocomplete and geocode) and exposes a key (principle 9).
9. **Provider layer sits in `domain/`, Redis silently degrades to memory, and provider responses are not Zod-validated** (principle 10).
10. **Realtime is not recoverable through REST, and sockets are unauthenticated** (principles 11 and 12).
11. **Role model:** B2B roles (`FLEET_MANAGER`, `STATION_ADMIN`, `SUPPORT_STAFF`) exist in schema, routes and UI.
12. **Doc and status conflicts:** `STATUS_REPORT.md`, `DOCS/MEMORY.md` and `AGENTS.md` asserted "100% complete" and mandated `PAGES_SPECIFICATION.md` as ground truth, which competes with the new baseline. (Addressed in the documentation migration; see `DOCS/PAGES-MIGRATION-REPORT.md`.)

## 23. Missing Features

Against the master:

- Vehicle CRUD and a spec catalog.
- Provider-backed charging ingestion with per-connector and availability models.
- A real charging reservation capability (this may be impossible without an operator or OCPI partner and should be `NONE`/`UNKNOWN`).
- Planned-trip model and trip state machine.
- Route and step persistence, alternatives and rerouting.
- Weather snapshots.
- A durable SOS pipeline with provider status.
- Live GPS stream, route matching and off-route detection.
- Trip journal and reviews.
- BullMQ jobs, Zod-validated adapters, circuit breakers.
- Request ids and metrics.
- Rate limits.
- Prisma migrations and PostGIS `geography` columns with GiST indexes.
- Offline caching.
- Frontend stale, unknown and provenance UI.
- CI.
- An AI orchestrator with guardrails.

## 24. Existing Code Worth Reusing

- `packages/types` Zod contracts and the ApiResponse envelope. Extend them rather than replace them.
- `domain/prediction/range-predictor.ts` and its tests. Keep the physics and add per-vehicle mass, segment output and confidence bounds.
- `domain/prediction/soh-estimator.ts` (needs tests).
- `auth.service.ts`, `auth.controller.ts` and `frontend/src/lib/api-client.ts`, which implement the master's auth pattern well once Redis is made mandatory.
- `domain/routing/ola-maps-client.ts` (including `decodePolyline` and its tests), `osrm-client.ts` and `elevation-client.ts` as starting points for adapters.
- The Gemini JSON-plus-Zod pattern in `ai-planning.service.ts`, and its heuristic fallback concept.
- Prisma plus parameterized `ST_DWithin` in `corridor-finder.ts`, as the seed of a real PostGIS repository.
- The Postgres transaction pattern in `bookSlot`, if bookings become an internal "hold" concept.
- Frontend UI shell, design components, map components (with the key issue fixed), battery charts and the Web Audio cues in `lib/sound-cues.ts`.
- `docker-compose.yml` (PostGIS image), `pino` setup, the `config/index.ts` Zod env schema (once defaults are removed).

## 25. Code That Requires Refactoring

- `services/station.service.ts` (855 lines): remove synthesis and fabricated defaults, split search, availability and booking.
- `domain/routing/resilient-routing-provider.ts` and `topographic-synthesizer.ts`: drop the Tier 3 geometry fallback. Fix step-to-geometry mapping. Don't cache failures.
- `services/route.service.ts`: stop swallowing DB errors, enforce vehicle ownership, return provenance.
- `domain/routing/corridor-finder.ts`: remove the "all ACTIVE stations" fallback, the `max(5, …)` SoC clamp and the 1.5 s timeout race, and use a real indexed geography column.
- `services/weather.service.ts`, `safety.service.ts`, `places.service.ts`: replace seed-as-truth with UNKNOWN states or provider adapters.
- `services/sos.service.ts` plus the SOS controller: persist to `SosRequest`, require auth, use the master's states.
- `services/vehicle.service.ts`, `battery.service.ts`: ownership checks, remove fallback vehicles.
- `services/ai-planning.service.ts` (904 lines) and `copilot.service.ts` (502): extract an AI orchestrator and remove unverifiable claims from templates.
- `db/redis.ts`: fail fast in production, add `SET NX`, and use a Redis adapter for sockets.
- `realtime/socket.ts`: auth middleware, room authorization, event naming.
- `controllers/trip.controller.ts`: remove the demo-trip IDs.
- `frontend/src/lib/olamaps.ts`: remove the hardcoded key, route autocomplete and geocode through the backend.

## 26. MVP Blockers

1. Charging data is fabricated and there are no real provider adapters.
2. No planned-trip model or state machine.
3. No vehicle CRUD or per-vehicle energy inputs, plus IDORs.
4. Synthetic route, elevation and weather fallbacks look like real data.
5. No GPS-driven live trip, and socket and SOS paths are unauthenticated.
6. No migrations, and no `geography` columns or GiST index.
7. No provenance, rate limits or observability.

## 27. Recommended Migration Order

This follows master §50 but starts with stopping the lies:

1. **Quarantine fabrication:** feature-flag all synthetic and demo paths behind `ALLOW_DEMO_DATA` (off in production) and make responses carry `source`/`isSynthetic`.
2. **Foundation:** pin dependencies, remove the hardcoded key and default secrets, add CI, create baseline Prisma migrations (replace `db push`), and require Redis in production.
3. **Schema evolution:** add `Trip` planning fields, `Route`, `Session`, provenance columns, and `location geography` plus GiST. Keep old models until replacements land.
4. **Auth and ownership pass:** vehicle CRUD, ownership checks on every protected resource, rate limits, `requestId` in the envelope.
5. **Routing adapter:** a `RoutingProvider` interface with Zod-validated Ola/OSRM adapters, an explicit failure instead of a synthesized route, and route persistence.
6. **Energy engine:** per-vehicle inputs, segment output, bounds and confidence. Fix step geometry mapping.
7. **Charging ingestion:** OCM first (a key slot already exists), then BEE/OCPI as data access allows. Station, Connector and Availability tables with UNKNOWN as the default.
8. **Charging planner** and PostGIS search.
9. **Places, weather and safety** provider-backed with UNKNOWN states.
10. **AI orchestrator** consuming only structured facts.
11. **Live trip,** then Socket.IO auth, then SOS, expenses and journal.
12. **Observability, load and pilot validation.**

## 28. Recommended First Implementation Task

**Quarantine fabricated data behind an explicit flag and surface `source`/`isSynthetic` on the affected DTOs.** Specifically, gate `generateDynamicRegionalStations`, the `dyn-`/`synth-` branches in `station.service.ts`, `TopographicSynthesizer` use in `resilient-routing-provider.ts`, `generateSeasonalFallback` and the demo-trip IDs in `trip.controller.ts`. In production they would return empty results or an explicit failure. It is additive, touches no schema, changes no working real-data path, and makes the existing tests show which behaviours are fabricated.

## 29. Documents Missing From Repository

Evaluated at audit time against the nine named docs:

- **Present and non-empty:** `DOCS/MEMORY.md` (9 KB). It contained stale "100% complete" claims and a DEC-011 that the schema contradicts.
- **Present but empty (0 bytes):** `DOCS/PAGES.md` and `DOCS/DATA-SOURCES.md`.
- **Missing under the requested names:** `DOCS/PRD.md`, `DOCS/ARCHITECTURE.md`, `DOCS/DESIGN.md`, `DOCS/PHASES.md`, `DOCS/RULES.md`. At audit time they were absent from the working tree and replaced by untracked `SAFARAI_*.md` files. (Resolved by the documentation migration.)
- **Not yet created:** a `CLAUDE.md` at the repo root. Only `frontend/CLAUDE.md` existed (11 bytes). (Resolved by the documentation migration.)
- **Older docs found:** `architecture.md`, `architecture.ms` (typo duplicate), `PAGES_SPECIFICATION.md`, `STATUS_REPORT.md` (root and `DOCS/`), `README.md`, `AGENTS.md`, `frontend/AGENTS.md` and `.agents/rules/*`. `README.md` and `PAGES_SPECIFICATION.md` were not read in full.
- **Still to write:** `DATA-SOURCES.md` has no content, and the master's claims about provider facts (BEE guidelines, OCPI Booking, Open-Meteo terms) were not verified.

## 30. Risks

- **Trust and safety risk (highest):** The UI can present a fake charger, a fake booking or a fake "broadcast" SOS as real. Any real user relying on these during a trip is at risk.
- **Data leakage:** Open vehicle and battery routes and fallback "first vehicle in DB" logic expose other users' data.
- **Silent degradation:** Redis, PostGIS, DB and provider failures all fall back quietly, so errors surface as plausible wrong answers rather than failures.
- **Doc drift:** Status docs claimed 100% completion and zero errors, which would mislead anyone, including AI agents, who read them. `AGENTS.md` made `PAGES_SPECIFICATION.md` authoritative, which conflicts with the new master baseline.
- **Cost and quota:** Public OSRM and Open-Elevation instances, with no rate limits or quotas on Gemini and Ola.
- **Uncommitted work:** A large working tree with deletions and rewrites. Commit or branch it before the migration starts, so migration work can be reviewed separately.
- **Unverified items:** Tests, typecheck and the app were not run, so the 85/86 test counts and "zero TS errors" are unconfirmed.

## CURRENT_STATE

- **MVP implemented:** about 30–35% by feature surface, but only about 15–20% that meets the master's "real data, UNKNOWN when unknown" bar. Auth, the energy physics, the UI shell, Ola/OSRM routing, expenses and the AI fallback pattern exist. Charging data, provenance, vehicle management, live trip, durable SOS and trip planning state do not meet it.
- **Biggest 5 blockers:**
  1. Fabricated charging stations, availability and bookings, with no provider ingestion.
  2. Synthetic route, elevation and weather fallbacks served as real, and cached.
  3. No planned-trip model, vehicle CRUD or provenance fields, and no Prisma migrations or PostGIS `geography` columns.
  4. Authorization holes: open vehicle, battery and SOS routes, an unauthenticated socket, no rate limits.
  5. No GPS-driven live trip or durable SOS pipeline.
- **Safest first implementation task:** Feature-flag and label the fabricated and demo paths (§28), with no schema change and no deletions.
