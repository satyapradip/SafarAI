# SafarAI — Checkpoint 0: Product / Architecture Baseline

> Historical engineering record. Findings, paths and test results reflect the snapshot below. See the [final release report](FINAL-SAFARAI-MAIN-READY-REPORT.md) for the later release candidate.

**Type:** Read-only baseline and roadmap. No source, config, schema, docs or Git state was modified. Nothing was committed or pushed.
**Date:** 2026-10-27
**Branch / HEAD:** `refactor/trip-plan-contract` @ `627e17c` (the same HEAD as `AUDIT/SAFARAI-FULL-PRODUCT-AUDIT.md`, 2026-10-26)
**Method:** I read the authoritative documents (`CLAUDE.md`, `AGENTS.md`, `DOCS/ARCHITECTURE.md`, `PAGES.md`, `PHASES.md`, `DESIGN.md`, `PRD.md` outline, `RULES.md` outline, `MEMORY.md` DEC-043…055), the 2026-10-26 runtime audit and `PAGES_SPECIFICATION.md`'s status, then traced code statically: `frontend/src/**`, `backend/src/**`, `backend/prisma/schema.prisma`, `packages/types/src/**` and the last build manifest.

> **About runtime evidence.** HEAD has not changed since the 2026-10-26 audit, so its browser and API findings (BUG-001…033) still apply. I did not re-run the app, the tests or the build for this checkpoint. Where this document disagrees with that audit, §1.2 says so.

---

## 1. Executive Summary

### 1.1 The real blockers are below the UI

The audit established that the user-facing app is still the v2 product. Tracing the code shows that the frontend can't be rebuilt correctly yet: four of the most important dependencies are missing **on the backend and in the data model**, not in the UI.

1. **No persisted trip plan exists.**
   - The `Trip` model is a *completed-trip log*. `vehicleId` is required, and `distanceKm`, `energyUsedKwh`, `avgSpeedKmh`, `costIncurred`, `iceCostBaseline` and `co2SavedKg` are all `NOT NULL`. DEC-045 records that it cannot represent `DRAFT`/`PLANNING`/`PLANNED` without fabricated zeros.
   - `POST /itinerary/plan` persists nothing.
   - `GET /trips/:tripId` serves a **24 h Redis cache** keyed by an intent session. Redis isn't running, so it falls back to in-process memory and is lost on restart. Optional auth, no ownership check.
   - The canonical `tripPlanSchema` in `packages/types/src/plan/trip-plan.ts` is **not produced by any endpoint**. Only `routing.service.ts` uses part of it (the route section).
   - **Consequence:** Trip Results, My Trips, Dashboard, Live Trip and a grounded Copilot all depend on a schema migration. That needs your approval (§36 of your brief).
2. **The vehicle model fabricates by default and can't express what the specs require.**
   - Fabricated column defaults: `currentSocPercent @default(80.0)`, `preferredConnector @default(CCS2)`, `baseConsumptionKwhKm @default(0.150)`, `usableCapacityKwh @default(0.0)`.
   - Missing: a supported-connectors list (DEC-052 accepts it only per request), per-property source classification (PAGES §5.5), vehicle type (EV / petrol / diesel) and any way to leave `year` unknown.
   - No create/update/delete API.
3. **No backend place search.**
   - Plan Trip needs origin/destination search through SafarAI (PAGES §5.7).
   - Today the only search is in the browser (Photon/komoot and Ola Places with a `NEXT_PUBLIC_` key).
4. **No profile, preferences, onboarding-completion or emergency-contact storage** (needed by Onboarding, Profile and SOS).

### 1.2 New findings beyond the 2026-10-26 audit

| # | Finding | Evidence | Severity |
|---|---|---|---|
| N-1 | **IDOR: any caller can read any vehicle.** `GET /vehicles/:id` (optional auth) does `findUnique({ id })` with no owner filter. | `controllers/vehicle.controller.ts:27`, `services/vehicle.service.ts:52-55` | P0 |
| N-2 | **IDOR: any caller can read any vehicle's battery health.** `GET /battery/vehicle/:vehicleId` (optional auth) has no owner check. | `routes/battery.routes.ts`, `controllers/battery.controller.ts:9-10` | P0 |
| N-3 | **IDOR: planning with someone else's vehicle.** `POST /routes/plan` with a `vehicleId` loads that vehicle's facts without an owner check. | `services/route.service.ts:46-58` | P1 |
| N-4 | **Two pages resolve to `/`:** `app/page.tsx` (landing) and `app/(dashboard)/page.tsx` (redirect). The build manifest lists both. The redirect is dead or ambiguous. | `.next/app-path-routes-manifest.json` | P2 |
| N-5 | **The refresh cookie is not visible to Next.js routing.** It is scoped `path: '/api/v1/auth'`, `SameSite=Strict`, on the API origin. A Next `proxy` (the v16 name for middleware) on `/dashboard` will never receive it, so a server-side session check isn't possible without a design change. | `controllers/auth.controller.ts:14-17` | Design input |
| N-6 | `express-rate-limit` **is installed but never wired.** The audit said it was absent. Rate limiting is still missing. | `backend/package.json:34`; no import in `src/` | P1 |
| N-7 | **No frontend test runner at all**: no Vitest, Testing Library or Playwright. The "tests pass" gate currently means backend + types only. | `frontend/package.json` | P1 (process) |
| N-8 | `"next": "latest"` **is unpinned** (16.3.8 installed, React 18.3.1). An install can silently change major behaviour. | `frontend/package.json` | P1 |
| N-9 | **No schema validation at the frontend API boundary.** `apiClient<T>` casts any JSON to `T`; there is no `safeParse` in the frontend. | `lib/api-client.ts:141-147` | P1 |
| N-10 | **A default demo password is in the client bundle** as the default parameter of `login()`, not only in the demo helpers. | `providers/AuthProvider.tsx` (`login` signature) | P1 |
| N-11 | `User.role @default(DRIVER)` in the schema. Tokens map DRIVER→TRAVELER (`auth.service.ts:33`). The schema still holds five roles, three of them B2B (ARCH §30). | `schema.prisma` `UserRole`, `User` | P2 |
| N-12 | **The itinerary contract still requires legacy truth-shaped fields:** `safetyScore: number` (required), and `weather.tempC` / `condition` / `rainProbabilityPercent` (required when present). These conflict with PAGES §7.5 (no numeric score) and need a contract revision, not only UI work. | `packages/types/src/itinerary/index.ts` | P1 |
| N-13 | **Maps load tiles directly from `tile.openstreetmap.org`.** It isn't private, but the public OSM tile policy doesn't allow production app traffic. The Leaflet CSS loads from unpkg and fonts load twice (a CSS `@import` plus `next/font`). | `LeafletRouteMap.tsx:324`, `StationLocatorMap.tsx:130`, `layout.tsx`, `globals.css:1` | P2 |
| N-14 | **`/trips/*` pages sit outside the `(dashboard)` layout.** Trip Results, Live and Summary have no shared shell or navigation. | `app/trips/**` | P2 |
| N-15 | **Design-system adoption is near zero.** 118 raw `<button>` vs 18 files using `ui/button`; `ui/card` used by 0 files; 73 arbitrary hex classes; 80 `shadow-neo*`; ~99 emoji in TSX; 12 `aria-label`s; 1 reduced-motion reference; 0 `next/image`; 17 of 20 pages are entirely client components. | grep counts | P2 |

### 1.3 Documentation conflicts you need to resolve before design work

| Conflict | Sources | Why it matters |
|---|---|---|
| **Visual direction.** Your brief asks for minimal, premium, editorial, restrained gradients, few borders and few cards. `DESIGN.md` v4 is "Aero-Origami + Neo-Brutalism + Dynamic Glassmorphism" with neo shadows and glass cards. | Brief §11 vs `DESIGN.md` header, §5.2, §5.3; DEC-018 | `DESIGN.md` is the UI authority (CLAUDE.md). Rebuilding to the brief without amending it would violate the authority table. |
| **Motion.** `AGENTS.md` §3 says all transitions take ≥ 0.3 s, with neo-brutalist press feedback and Web Audio cues. `DESIGN.md` §30 sets micro-interactions at 120–180 ms. | `AGENTS.md` §3 vs `DESIGN.md` §30 | `DOCS/` wins, but `AGENTS.md` still instructs agents otherwise. |
| **The Copilot FAB is "ubiquitous across all pages"** in `AGENTS.md` §2. PAGES §6 says no long chat in Live Trip; PAGES §3.1 says no collision with the mobile nav. | `AGENTS.md` §2 vs `PAGES.md` §5.15, §6.2 | It decides where the AI entry lives. |
| **`AGENTS.md` says `DOCS/PAGES.md` "does not exist yet"**, and `PAGES-MIGRATION-REPORT.md` says it is empty. It exists (v1.0.0). | `AGENTS.md` §1 | Stale instruction. |
| **Open decisions in PAGES §10.3:** `/ai` page vs drawer, 5 vs 6 mobile nav items, SOS scope in the MVP, demo mode. | `PAGES.md` §10.3 | They block the app-shell and Live Trip checkpoints. |

---

## 2. A — Current Route Inventory (every route under `frontend/src/app/`)

Statuses are from the 2026-10-26 runtime audit plus code tracing. Actions: **KEEP · MIGRATE · REBUILD · REMOVE · MERGE · DEFER**.

| # | Current surface | Current route | Current file(s) | Backend endpoint(s) used | Canonical contract | Current status | Canonical target (PAGES.md) | Action |
|---|---|---|---|---|---|---|---|---|
| 1 | Root layout | (all) | `app/layout.tsx` | — | — | Global Copilot FAB on every page, including landing, login and Live Trip; Leaflet CSS from CDN | App shell (§3) | **MIGRATE** |
| 2 | Landing | `/` | `app/page.tsx`, `components/landing/*` (9) | Socket `io()` from `FloatingTravelConsole` | None needed (§5.1) | MOCK: guarantees, stats, pricing, testimonial, invented helpline, demo entry | `/` §5.1 | **REBUILD** |
| 3 | Duplicate root redirect | `/` (via route group) | `app/(dashboard)/page.tsx` | — | — | Ambiguous duplicate of `/` (N-4) | — | **REMOVE** |
| 4 | Login | `/login` | `app/(auth)/login/page.tsx` | `POST /auth/login`, `/auth/refresh`, `GET /auth/me` | `auth/index.ts` | PARTIAL: invalid credentials work; demo login broken; "Forgot password?" dead | `/login` §5.2 | **MIGRATE** (keep the auth calls; rebuild the UI; remove demo) |
| 5 | Register | `/register` | `app/(auth)/register/page.tsx` | `POST /auth/register` | `auth/index.ts` | NOT VERIFIED (write avoided) | `/register` §5.2 | **MIGRATE** |
| 6 | Dashboard | `/dashboard` | `(dashboard)/dashboard/page.tsx` (485) | **None** | Needs trips + vehicle | MOCK: 100% static "your data" | `/dashboard` §5.4 | **REBUILD** |
| 7 | Battery | `/battery` | `(dashboard)/battery/page.tsx` + `components/battery/*` | `GET /vehicles` → `[]` → `FALLBACK_*` | `battery/index.ts` (legacy) | MOCK | `/battery` §5.11 | **REBUILD** (after Vehicle) |
| 8 | Route Planner | `/routes/planner` | `(dashboard)/routes/planner/page.tsx` (1,429) | `GET /vehicles`, `GET /trips/intent/:id`, `POST /routes/plan`, `POST /trips`, safety/places corridor; browser Photon/Ola | `RoutePlanResponse` (legacy + canonical `charging`) | BROKEN: demo-seed vehicle IDs → 404 | Function moves to `/trips/new` + `/trips/[id]` | **MERGE**, then **REMOVE** |
| 9 | Charging Explorer (legacy) | `/stations` | `(dashboard)/stations/page.tsx` + `components/station/*` | `GET /stations`, Socket.IO | `ChargingStationDto` (+ `availability`, `provenance`) | MOCK: client-fabricated stations and bays | `/chargers` §5.9 | **REBUILD** as `/chargers`; contain now; redirect later |
| 10 | Charger Details (legacy) | `/stations/[id]` | `(dashboard)/stations/[id]/page.tsx` | `GET /stations/:id` | `ChargingStationDto` | BROKEN: 500 plus a leaked Prisma error and server path | `/chargers/[id]` §5.10 | **REBUILD** as `/chargers/[id]` |
| 11 | Slot booking | `/stations/[id]/book` | `(dashboard)/stations/[id]/book/page.tsx` | `GET /stations/:id`, `/vehicles`, `/stations/:id/slots`, `POST /stations/:id/book` | `bookSlotRequestSchema` | BROKEN, plus "guaranteed" copy; a local hold presented as a reservation | Deferred (§9.1); booking capability shown on Details | **REMOVE** |
| 12 | SOS portal | `/sos` | `(dashboard)/sos/page.tsx` (624) | `POST /sos`, `GET /sos/helplines` (public, in-memory) | `sos/index.ts` (legacy states) | MOCK, **safety-critical**: fabricated dispatch | Live Trip control + profile contacts (§6.6) | **Contain now**, then **MERGE** into Live Trip and Profile, then **REMOVE** |
| 13 | Station admin | `/admin/stations`, `/admin/stations/new` | `(dashboard)/admin/stations/**` | Station admin CRUD (role) | `createStationSchema` | MOCK, public, B2B | Deferred (§9.1) | **REMOVE from traveler build** (DEFER) |
| 14 | Fleet battery | `/fleet/battery` | `(dashboard)/fleet/battery/page.tsx` | `GET /battery/fleet/:id` (role) | `fleet/index.ts` | Public; wrong "session expired" | Deferred (§9.1) | **REMOVE from traveler build** (DEFER) |
| 15 | Plan wizard | `/trips/plan` | `app/trips/plan/page.tsx` + `components/wizard/*` (8) | `POST /trips/intent` (Redis 24 h) | `tripIntentSchema` (legacy) | BROKEN: typed names keep old coordinates | `/trips/new` §5.7 | **REBUILD** as `/trips/new`; redirect `/trips/plan` |
| 16 | Legacy itinerary | `/trips/itinerary` | `app/trips/itinerary/page.tsx` | Redirect → `/trips/active-corridor` | — | Legacy | — | **REMOVE** |
| 17 | Trip Results | `/trips/[id]` | `app/trips/[id]/page.tsx` (482) | `POST /itinerary/plan` ×2, `GET /trips/intent/:id` | `TripItineraryResponse` + `charging`, `chargingNotice`, `planningPolicy`, `energyAssessment` | BROKEN: never loads a trip; re-plans a hardcoded default | `/trips/[id]` §5.8 | **REBUILD** (keep `ChargingPlanCard`) |
| 18 | Live Trip | `/trips/[id]/live` | `app/trips/[id]/live/page.tsx` (795) | `GET /trips/:id` | `TripItineraryResponse` | PARTIAL/MOCK: Sim toggle, unlabelled 85% SOC, fake "Tracking" | `/trips/[id]/live` §5.14, §6 | **REBUILD** (Group D) |
| 19 | Post-trip summary | `/trips/[id]/summary` | `app/trips/[id]/summary/page.tsx` (541) | `GET /trips/:id/summary` | `PostTripSummaryDto` | MOCK: fabricated certificate | Journal is Deferred | **REMOVE** (DEFER the journal) |
| 20 | Error preview | `/404` | `app/404/page.tsx` | — | — | Linked from the sidebar as "Horizon 404 Preview" | — | **REMOVE** the route (keep `not-found.tsx`) |
| 21 | Not found | (fallback) | `app/not-found.tsx`, `components/error/*` | — | — | Works; a heavy 587-line animated scene | Not found | **KEEP**, simplified to the new system |
| 22 | Loading files | various `loading.tsx` | 9 files | — | — | Route-specific skeletons | — | **MIGRATE** to shared skeletons |

**Canonical routes that do not exist** (404 today): `/onboarding`, `/trips` (list), `/trips/new` (currently caught by `/trips/[id]` with id `new`), `/chargers`, `/chargers/[id]`, `/places`, `/places/[id]`, `/weather`, `/ai`, `/profile`. **Deferred:** `/trips/[id]/journal`, `/expenses`.

---

## 3. B — Current Component Inventory

| Area | Components (lines) | Assessment | Action |
|---|---|---|---|
| `ui/` primitives | `button` (82), `badge` (46), `card` (84, **0 users**), `input`, `progress`, `separator`, `skeleton`, `slider`, `tabs` (123), `skeletons/*` (8 page-specific) | shadcn-style API, but neo-brutal variants, no form-field/label/error primitives, no dialog/sheet/toast, no data-status primitives | **REPLACE** with the new primitive set (§11). Keep `cn()` and the variant API shape. Collapse the 8 skeletons into a few composable ones. |
| `shared/` shell | `Navbar` (123, false "LIVE" badge, socket), `Sidebar` (124, "Horizon 404 Preview", "ESG Carbon Pass"), `MobileBottomNav` (112, legacy items) | Legacy navigation | **REBUILD** as the AppShell / SideNav / BottomNav |
| `shared/` misc | `DemoAccountSwitcher` (134), `RoleBadge` (54), `ErrorBoundary` (77) | Demo and B2B; the error boundary is reusable | **REMOVE** demo/role. **KEEP** ErrorBoundary (refactor to an ErrorState). |
| `landing/` | 9 components (1,473 total) | Legacy claims, pricing, testimonial, hotlinked Unsplash images | **REBUILD** (nothing reusable beyond layout ideas) |
| `wizard/` | `StepRoute` (coordinate bug), `EVParamSelector` (fixed catalog, no connectors), `TouristParamSelector`, `StepDates`, `StepGroupVibe`, `StepBudgetFood`, `ModeSelectorCard`, `WizardSummaryCard` | Bound to the legacy `tripIntentSchema`; assumed vehicle and SOC | **REMOVE** after `/trips/new`. Date and party steps are simple enough to rewrite. |
| `route/` | **`ChargingPlanCard` (353)**: consumes `deriveChargingUiState()` only (DEC-054). `ChargingRecommendationCard` (legacy `ChargingStopRecommendation`), `EnergyBreakdownCard`, `ElevationSocChart`, `CorridorPlacesCard` ("verified", hygiene badges) | `ChargingPlanCard` is the one canonical, contract-correct component | **KEEP** `ChargingPlanCard` (restyle only). **MERGE** `ChargingRecommendationCard` into it. **MIGRATE** the energy and elevation views onto the energy section, labelled estimates. **REBUILD** `CorridorPlacesCard` as `PlaceCard`. |
| `itinerary/` | `DayTimeline` (163), `ItineraryItemCard` (218) | Legacy `DayPlanDto`; the ₹ and "kW DCFC" issues (DEC-055 notes) | **MIGRATE** to `ItineraryTimeline` |
| `map/` | `LeafletRouteMap` (561), `StationLocatorMap` (184), `Dynamic*` (ssr:false wrappers), `MapSkeleton` | Structurally sound (DEC-027). Tiles from public OSM; CSS from CDN | **KEEP + REFACTOR** into `RouteMap` / `ChargerMap` (tile-provider decision; bundle the Leaflet CSS) |
| `station/` | `StationCard` (reads legacy `availableSlots`), `StationFilterBar` | Ignores canonical `availability` | **REBUILD** as `ChargerCard` / `ChargerStatus` |
| `safety/` | `SafetyRadarBadge` (356) | Numeric scores, "verified fraud radar" | **REBUILD** as `SafetyBadge` (advisory levels) |
| `battery/` | `SohCircularGauge`, `SohDegradationChart`, `DegradationBreakdownCards`, `DcfcSimulator`, `AiBatteryCoach` | Charts are reusable only with real history; the simulator and AI coach present unsourced advice | **MIGRATE** the gauge and chart (with unknown states). **REMOVE** `AiBatteryCoach` and `DcfcSimulator` from the MVP (DEFER). |
| `copilot/` | `AIAssistantDrawer` (465), `FloatingCoPilotButton` (138, hardcoded SOC 80, infinite animation, overlaps the nav), `ClaudeInspiredIcon` (75), `CoPilotTurnByTurn` (131), `TelemetryGauge` (258), `QuickSOSButton` (348), `TripExpenseTracker` (584) | Request plumbing is reusable; context and presentation are not | **REBUILD** the drawer and entry. **REMOVE** `ClaudeInspiredIcon` (one Lucide family, DESIGN §6). **MIGRATE** `CoPilotTurnByTurn` and `TelemetryGauge` into Live Trip. **REBUILD** `QuickSOSButton` (press-and-hold, honest states). **DEFER** `TripExpenseTracker` (Expenses deferred; public API). |
| `error/` | `NotFoundView` (307), `LostHorizonScene` (587) | Works, heavy | **KEEP**, simplified |
| `lib/` | `api-client` (148, single-flight refresh: good), `geocoding.ts` (Photon from the browser), `olamaps.ts` (Ola Places from the browser + tile URL helper), `sound-cues` (185), `utils` | Boundary violations in geocoding and Places | **KEEP + REFACTOR** `api-client` (schema validation, error taxonomy). **REMOVE** the browser place search. **KEEP** the tile helper only if the provider permits it. **DEFER** `sound-cues` to Live Trip. |
| `providers/` | `QueryProvider`, `AuthProvider` (demo credentials; duplicated refresh logic), `SocketProvider` (unauthenticated, always connected) | | **KEEP** Query. **MIGRATE** Auth (remove demo; one refresh path via `api-client`; expose a `status` of `loading`/`authenticated`/`anonymous`). **MIGRATE** Socket (auth handshake; connect only where needed, e.g. Live Trip). |

---

## 4. C — Backend API Inventory (`/api/v1`)

Auth legend: **P** public · **O** optional auth · **A** authenticated · **R** role. "Owner" = ownership check present.

| Method / Path | Auth | Owner | Data source | Contract | Status / issue | Frontend consumer |
|---|---|---|---|---|---|---|
| `POST /auth/register` | P | — | DB | `auth` | OK; no rate limit | `/register` |
| `POST /auth/login` | P | — | DB | `auth` | OK; **no rate limit** | `AuthProvider` |
| `POST /auth/refresh` | cookie | — | DB `Session` | `auth` | OK (rotation; cookie path `/api/v1/auth`) | `api-client`, `AuthProvider` |
| `POST /auth/logout` | cookie | — | DB | — | OK | `AuthProvider` |
| `GET /auth/me` | A | self | DB | `UserDto` | OK | `AuthProvider` |
| `GET /health` | P | — | — | — | Always `UP`; false "unreachable" DB (BUG-016) | — |
| `POST /routes/calculate` | O | — | Ola → OSRM | **canonical route section** | WORKING (DEC-048) | none |
| `POST /routes/plan` | O | **No** (N-3) | Routing + energy + stations | `RoutePlanResponse` (legacy) + canonical `charging`, `planningPolicy`, `energyAssessment` | Works with explicit facts | `/routes/planner` |
| `GET /vehicles` | O | user filter | DB | `vehicleSchema` | `[]` when anonymous | planner, battery, book |
| `GET /vehicles/:id` | O | **No** (N-1) | DB | `vehicleSchema` | IDOR | — |
| *(missing)* vehicle create/update/delete | — | — | — | — | **Not implemented** | — |
| `POST /trips/intent`, `GET /trips/intent/:id` | O | No | Redis 24 h (memory fallback) | `tripIntentSchema` (legacy) | Ephemeral session, not a trip | wizard, planner, results |
| `GET /trips/:tripId` | O | **No** | Redis cache / intent re-plan / demo (gated) / 404 | `TripItineraryResponse` | Not a persisted trip (§1.1) | Live Trip |
| `POST /trips` | A | self | DB `Trip` (completed log) | `createTripSchema` | Legacy log only; writes `COMPLETED` (DEC-045) | planner "save" |
| `GET /trips` | A | self | DB | `TripDto` | Lists logs, not plans | none |
| `POST /trips/:id/complete` | O | **No** | DB | analytics | Mutation without auth | — |
| `GET /trips/:id/summary` | O | **No** | DB / query params | `PostTripSummaryDto` | Fabricated certificate fields (BUG-014) | `/summary` |
| `GET|POST /trips/:id/expenses`, `/settlement`, `DELETE …/:expenseId` | **P** | **No** | in-memory | `expense` | IDOR, public mutation (BUG-007) | `TripExpenseTracker` |
| `POST /itinerary/plan` | O | — | Routing + energy + charging + places seed + weather + Gemini | `TripItineraryResponse` + canonical charging fields | Core works; **persists nothing**; BUG-009; AI silently unused (BUG-020) | `/trips/[id]` |
| `GET /itinerary/weather` | O | — | OpenWeather (key absent) | weather | Honest `UNAVAILABLE` | none |
| `GET /places/corridor` | O | — | `db/seed-places.ts` | `CorridorPlaceDto` (DEC-053 strict runtime) | Curated, unsourced ratings (BUG-030) | planner |
| `GET /safety/corridor` | O | — | `db/seed-safety.ts` | `CorridorSafetyReportDto` (numeric) | Numeric scores without a source (BUG-013) | planner |
| `GET /stations` | O | — | DB (0 rows) | `ChargingStationDto` | Honest `[]` | `/stations` |
| `GET /stations/:id` | O | — | DB | `ChargingStationDto` | No UUID validation → 500 + leak (BUG-021) | `/stations/[id]` |
| `GET /stations/:id/slots`, `POST /stations/:id/book`, `GET /stations/bookings/my`, `DELETE /stations/bookings/:id` | O / A | self | DB `ChargingSession` | booking | Local hold presented as a booking (ARCH §10, §38) | `/book` |
| `GET /stations/admin/mine`, `POST|PUT|PATCH /stations…` | R `STATION_ADMIN` | — | DB | station admin | B2B, deferred | `/admin/*` |
| `GET /battery/my` | A | self | DB + estimator | `battery` | OK in principle | none |
| `GET /battery/vehicle/:id` | O | **No** (N-2) | DB + estimator | `battery` | IDOR | — |
| `POST /battery/vehicle/:id/logs` | A | **verify** | DB | `battery` | Ownership not traced | — |
| `GET /battery/fleet/:fleetId` | R `FLEET_MANAGER` | — | DB | `fleet` | B2B, deferred | `/fleet/battery` |
| `POST /sos`, `GET /sos/:id` | **P** | **No** | in-memory `Map`, `BROADCAST` | `sos` (legacy states) | No provider; public | `/sos`, `QuickSOSButton` |
| `GET /sos/helplines` | P | — | hardcoded | `EmergencyHelplineDto` | Real numbers; sources undocumented (`DATA-SOURCES.md` empty) | `/sos` |
| `POST /copilot/query`, `GET /copilot/context` | **P** | — | Gemini + **hardcoded corridor** | `copilot` | Hallucination by design (BUG-003); unmetered | drawer |
| *(missing)* place search / geocoding | — | — | — | — | **Not implemented** | — |
| *(missing)* profile / preferences / onboarding / emergency contacts | — | — | — | — | **Not implemented** | — |
| *(missing)* trip lifecycle (start / pause / complete for a plan) | — | — | — | — | **Not implemented** | — |
| Socket.IO `join_room`, `trip:join` | **none** | **No** | memory | — | Any client joins any room | `SocketProvider`, stations, landing |

**Cross-cutting:**
- No rate limiting (N-6).
- `optionalAuthenticate` silently ignores invalid tokens.
- `requireRole` throws 401 for a forbidden role; it should be 403.
- The error middleware leaks raw ORM messages (BUG-021).

---

## 5. D — Shared Contract Inventory (`packages/types/src`)

| Module | Role | Status | Use in the rebuild |
|---|---|---|---|
| `plan/status.ts` | `planSection()`, section statuses (`READY`, `STALE`, `FAILED`, `UNAVAILABLE`, `REQUESTED`, `CALCULATING`…), issue codes, dependencies, `sourcedValue`, `InputSourceEnum` | **Canonical** | Basis for every section-state UI |
| `plan/trip-plan.ts` (823) | `tripPlanIntentSchema`, `tripPlanRequestSchema`, `evVehicleSnapshotSchema`, `planningPolicySchema` + `resolvePlanningPolicy`, `tripPlanSchema`, `tripPlanProgressSchema`, `derivePlanCompleteness` | **Canonical, not yet served** | The target request and response for Plan Trip and Trip Results. The backend must produce it (§1.1). |
| `plan/route-result.ts`, `plan/energy.ts`, `plan/charging.ts` (415), `plan/itinerary.ts`, `plan/context.ts` (places/weather/`SafetyRiskLevel` advisories), `plan/currency.ts` | Section payloads | **Canonical** | Route, energy, charging, places, weather and safety cards |
| `plan/charging-ui-state.ts` (353) | `deriveChargingUiState()`: the only charging UI model (DEC-054) | **Canonical** | Required by every charging UI |
| `itinerary/index.ts` + `charging-notice.ts` + `charging-display.ts` | `TripItineraryResponse` (legacy shape + canonical `charging`, `chargingNotice`, `planningPolicy`, `energyAssessment`) | **Transitional** (carries `safetyScore: number`, N-12) | Consumed until the persisted `TripPlan` exists, then deprecated |
| `route/index.ts` (331), `route/planner-request.ts` | `RoutePlanResponse`, `routePlanRequestSchema` (legacy, `@deprecated` per DEC-047) | **Legacy** | Do not build new UI on it |
| `trip/index.ts` | `createTripSchema`, `tripSchema` / `TripDto` (completed log), `tripIntentSchema`, enums (`TripMode`, `BudgetTier`, `DietaryPreference`, `TripInterest`, `GroupType`), `waypointSchema` | **Mixed**: enums reusable; DTOs legacy | Reuse the enums; replace the trip DTOs with persisted-plan DTOs |
| `trip/state.ts` | `TripStatus` + `canTransitionTripStatus` (ARCH §37) | **Canonical** | Trip lifecycle |
| `vehicle/index.ts` | `vehicleSchema` (mirrors the legacy DB, no sources or connector list) | **Legacy** | Replace with Vehicle v2 (§1.1) |
| `user/index.ts`, `auth/index.ts` | User, session, auth DTOs | Usable | Profile extends it |
| `station/index.ts` | `ChargingStationDto` (+ canonical `availability`, `provenance`, and still the derived legacy `availableSlots`) | **Transitional** | UI must read `availability` + `provenance` only |
| `provenance/index.ts` | `provenanceSchema`, `factSchema`, `knownOrUnknown`, `evaluateFreshness`, `FactUnavailableReason` | **Canonical** | Basis for the `DataStatus` / freshness UI |
| `weather/index.ts` | `weatherSnapshotSchema` | Canonical-ish | Weather page |
| `safety/index.ts` | `SafetyLevel = EXCELLENT|SAFE|MODERATE|CAUTION`, factor scores | **Legacy** (contradicts PAGES §7.5) | Replace with `plan/context` advisories |
| `place/`, `tourism/` | `placeSchema`, `HighwayPlaceSchema` (seed-facing, DEC-053) | Mixed | Places pages |
| `copilot/index.ts` | Query/response, `actionType` | Legacy | Revise for grounded fact cards |
| `sos/index.ts` | Legacy SOS states (`OPEN`/`ASSIGNED`/…) | **Legacy** (ARCH §20 states differ) | Replace before SOS work |
| `battery/`, `analytics/`, `expense/`, `fleet/`, `community/` | Legacy and B2B | Legacy / deferred | Battery only, reworked |
| `api.ts` | `ApiResponse`, `ApiErrorResponse` envelope | Canonical | Frontend validation wraps it |
| `enums.ts` | `ConnectorType`, `UserRole` (5 roles), … | Mixed | Keep `ConnectorType` |

**Contract discipline gap:** the frontend imports these types but never validates against them (N-9). Every new data hook should `safeParse` the envelope plus a payload schema, and map failures to an explicit `CONTRACT_ERROR` UI state.

---

## 6. E — Feature-to-Backend Mapping (with gaps)

| Feature (journey order) | Needs from backend | Exists? | Gap to close first | Can the UI be honest today? |
|---|---|---|---|---|
| Landing | nothing | — | — | **Yes**: build now |
| Authentication | register, login, refresh, logout, me, rate limit | Mostly | Rate limit; a guard strategy (N-5); 403 vs 401 | **Yes** |
| Onboarding | profile/preferences store; vehicle create; an onboarding-complete flag | **No** | Schema + API | No (needs R3) |
| Vehicle | CRUD + ownership; v2 fields with sources; connectors; vehicle type | **No** (read-only, IDOR) | Schema + API + IDOR fix | No |
| Dashboard | trips list (plans), active trip, vehicle | Partial (logs only) | Persisted plans; vehicle | Only empty states until R3/R4 |
| Plan Trip | place search; canonical plan request; persisted result id; real stage progress | **No** search, no persistence | Search adapter; persisted plan; BUG-009 | No |
| Route | geometry, distance, duration, maneuvers, provider + time | **Yes** (`/routes/calculate`, inside the itinerary) | Expose it inside the persisted plan | After persistence |
| Energy / SOC | deterministic energy section, policy, assessment | **Yes** | BUG-009; reach the UI | After persistence |
| Charging | canonical `charging` + `deriveChargingUiState` | **Yes** (honest) | Station data is empty (no OCM key; ingestion is Phase 5) | Yes: will mostly show `COMPATIBILITY_UNKNOWN`, `CHARGER_DATA_UNAVAILABLE` or none found |
| Charging Explorer / Details | station list/detail with availability + provenance; UUID validation | Yes (0 rows) | Ingestion (data platform); sanitized errors | **Yes**: honest empty state |
| Battery | vehicle + SOC source; SOH history | Partial | Vehicle v2; SOH stays UNKNOWN without history | After Vehicle |
| Places | sourced places with provenance | Curated seed | `DATA-SOURCES.md` decision; omit unsourced ratings | Partly (as labelled curated) |
| Weather | provider forecast with time and source | Adapter yes, **key absent** | Configure a key (decision) | **Yes**: honest "Weather unavailable" |
| Safety | advisory levels with source | Numeric seed scores | Contract + service change (N-12, BUG-013) | Only as UNKNOWN until reworked |
| Trip Results | persisted plan by id, owner-only | **No** | Persistence | No |
| Live Trip | persisted trip; lifecycle transitions; GPS (client); authenticated realtime | **No** lifecycle; sockets open | Lifecycle API; socket auth | No |
| AI Copilot | plan-grounded context; auth; rate limit; fact cards | Endpoint exists; context fabricated | Remove hardcoded context; read a persisted plan | Only "no trip context" answers until R4 |
| SOS | helplines from a documented source; contacts; honest states | Helplines hardcoded; public in-memory incidents | `DATA-SOURCES.md`; contacts schema; auth | Helplines-only: yes after containment |
| History / Profile | profile API, trips list | **No** | Schema + API | No |

---

## 7. F — Legacy / Demo Surface Mapping

| Location | Content | Class | Action / checkpoint |
|---|---|---|---|
| `(dashboard)/sos/page.tsx`, `copilot/QuickSOSButton.tsx`, landing/footer phone numbers | Technician, van, ETA countdown, invented incident ID on failure, "3-min SLA", invented 1800 numbers | **PRODUCTION RISK (safety)** | CP-1 |
| `(dashboard)/stations/page.tsx` (`FALLBACK_STATIONS`, `getDynamicFallback`) | Branded stations, bays, tariffs, ratings, "Lock 30-Min Slot" | **PRODUCTION RISK** | CP-2 |
| `backend/services/copilot.service.ts` prompt; `FloatingCoPilotButton` SOC 80 | Hardcoded corridor, charger, 40.5 kWh, 88 km/h | **PRODUCTION RISK** | CP-3 |
| `(dashboard)/dashboard/page.tsx` | Vehicle, SOH, savings, trips, weather, guaranteed bay | **PRODUCTION RISK** | CP-4 (contain), CP-21 (rebuild) |
| `(dashboard)/battery/page.tsx` `FALLBACK_*` | Vehicle and SOH dataset | **PRODUCTION RISK** | CP-4 |
| `trips/[id]/summary` + summary endpoint | Completion certificate, elevation, regen | **PRODUCTION RISK** | CP-4 (remove route) |
| `trips/[id]/live` | Sim toggle, 85% SOC, default "Tracking" position | **PRODUCTION RISK** | CP-4 (contain), Group D |
| `trips/[id]/page.tsx` default BKC→Hinjewadi | Re-plans a default trip | **PRODUCTION RISK** | CP-19 |
| `routes/planner` `DEFAULT_VEHICLES` (seed UUIDs) | Breaks planning | **PRODUCTION RISK** | MERGE/REMOVE after CP-18 |
| Landing components, `LandingNavbar`, login demo card, `DemoAccountSwitcher` | Guarantees, stats, pricing, testimonial, demo entry | **PRODUCTION RISK** | CP-4 (copy), CP-12 (rebuild) |
| `AuthProvider` `DEMO_CREDENTIALS`, default password, `switchDemoRole` | Demo login, B2B roles | **PRODUCTION RISK** | CP-11 |
| `wizard/StepRoute` presets | 4 corridors (one wrong coordinate) | EXPLICIT DEMO (unlabelled) | Removed with the wizard |
| `backend/services/safety.service.ts` + `seed-safety.ts` | Numeric scores | **PRODUCTION RISK** | Group C safety checkpoint |
| `backend/db/seed-places.ts` | Curated places, unsourced ratings | UNKNOWN provenance | Group C places checkpoint |
| `backend/services/sos.service.ts` helplines | Real national numbers, undocumented source | Needs `DATA-SOURCES.md` | CP-1 |
| `backend/controllers/trip.controller.ts` demo trips | Gated by `DEMO_MODE` (off) | EXPLICIT DEMO (correctly gated) | Keep gated or remove (decision) |
| `backend/db/seed.demo.ts` | Demo users and vehicles | Dev-only seed | Keep dev-only (decision) |
| `Sidebar` "Horizon 404 Preview", "ESG Carbon Pass"; `Navbar` "LIVE" badge | Legacy navigation and false indicator | Legacy | CP-10 |
| `(dashboard)/admin/*`, `fleet/battery` | B2B with hardcoded metrics | Deferred | CP-10 (remove from the traveler build) |

---

## 8. G — Decision for Every Major Page

| Page | Decision | Reason |
|---|---|---|
| App shell / navigation | **REBUILD** | Legacy navigation, false indicators, no auth gate, `/trips/*` outside the shell, FAB overlap |
| Landing `/` | **REBUILD** | Every section carries prohibited claims; no backend dependency, so it can be done early |
| Login / Register | **MIGRATE** (logic kept, UI rebuilt) | The auth flow is structurally sound; demo removal, states and redirect-back are missing |
| Onboarding | **NEW** | Doesn't exist; blocked on profile and vehicle storage |
| Vehicle (garage) | **NEW** | Doesn't exist; blocked on Vehicle v2 schema + CRUD |
| Dashboard | **REBUILD** | 100% static |
| Plan Trip `/trips/new` | **REBUILD** (replaces `/trips/plan` + `/routes/planner`) | Wizard bound to a legacy, broken contract |
| Trip Results `/trips/[id]` | **REBUILD** (keep `ChargingPlanCard`, migrate the timeline and map) | Wrong data source; never loads a trip |
| My Trips `/trips` | **NEW** | Doesn't exist |
| Charging Explorer `/chargers` | **REBUILD** (from `/stations`) | Fabrication; ignores canonical availability |
| Charger Details `/chargers/[id]` | **REBUILD** (from `/stations/[id]`) | 500 + leak; legacy fields |
| Slot booking | **REMOVE** | Deferred; local hold ≠ reservation |
| Battery | **REBUILD** | Fallback dataset; needs the vehicle source model |
| Places | **NEW** | Doesn't exist; data provenance decision needed |
| Weather | **NEW** | Doesn't exist; honest UNAVAILABLE now |
| Safety | **REBUILD** (as advisory cards inside Trip Results; no standalone page in PAGES) | Numeric scores |
| SOS `/sos` | **Contain → MERGE** into Live Trip + Profile → **REMOVE** | Safety-critical fabrication |
| Live Trip | **REBUILD** | Simulation and unlabelled values; needs lifecycle + GPS model |
| AI Copilot (drawer + `/ai`) | **REBUILD** | Fabricated context |
| Profile | **NEW** | Doesn't exist |
| Post-trip summary | **REMOVE** (journal **DEFER**) | Fabricated certificate |
| Admin / Fleet | **REMOVE from traveler build** (**DEFER**) | B2B out of MVP scope |
| `/404` route, `(dashboard)/page.tsx`, `/trips/itinerary` | **REMOVE** | Dead or duplicate |
| `not-found.tsx` | **KEEP** (simplify) | Works |

---

## 9. H — Dependency Graph

```text
                    ┌──────────────────────────────────────────────┐
 R0 CONTAINMENT     │ CP-1 SOS honesty   CP-2 stations   CP-3 copilot │  (no dependencies; deletions)
                    │ CP-4 dashboard/battery/live/summary/landing   │
                    └──────────────────────────────────────────────┘
                                         │
 R1 BACKEND SECURITY   CP-5 authz + ownership (N-1..N-3, expenses, SOS, copilot, trip complete)
                       CP-6 rate limits + error sanitization + 403
                       CP-7 socket auth + room authorization
                                         │
 R2 FRONTEND FOUNDATION CP-8 test infra + pin Next ──► CP-9 validated API client + UI state taxonomy
                       DESIGN.md amendment (decision) ──► CP-10 tokens + primitives + AppShell + auth gate
                                         │                  │
                                         │             CP-11 Auth UI   CP-12 Landing
                                         ▼
 R3 DATA MODEL (GATE)  CP-13 schema proposal (Vehicle v2, TripPlan persistence, Profile/prefs/contacts)
                         │  ► approval ◄
                         ├─► CP-14 Vehicle migration + CRUD API ──► CP-16 Onboarding + Garage UI
                         ├─► CP-15 Profile / preferences API ──────► CP-16, CP-26 Profile
                         └─► CP-18 Trip plan persistence API ◄── CP-17 BUG-009 fix
                                         │                   ◄── CP-17b backend place search
                                         ▼
 R4 CORE JOURNEY       CP-19 Plan Trip /trips/new ──► CP-20 Trip Results /trips/[id] ──► CP-21 My Trips + Dashboard
                                         │
 R5 INTELLIGENCE       CP-22 Chargers + Details (honest empty; ingestion is separate)
                       CP-23 Battery (needs CP-14)   CP-24 Weather (needs CP-18)   CP-25 Places + Safety (contract rework)
                                         │
 R6 ACTIVE JOURNEY     CP-27 trip lifecycle API (needs CP-18, CP-7) ──► CP-28 Live Trip (+ SOS control)
                       CP-29 Copilot grounded on the persisted plan + /ai (needs CP-18, CP-3)
                                         │
 R7 SECONDARY / CLEANUP CP-26 Profile (+ emergency contacts)   CP-30 legacy route redirects/removal
                       CP-31 E2E critical journey   CP-32 production hardening items (health, tiles, Redis)
```

**Critical path:** CP-13 approval → CP-14 / CP-18 → CP-19 → CP-20. Everything in the core journey waits on the data-model gate. R0–R2 can proceed in parallel with preparing CP-13.

---

## 10. I — Implementation Roadmap (small checkpoints)

Each checkpoint follows: **Scope · Files · Reason · Implementation · Tests · Validation · Known limitations → STOP for approval → commit.** Commit messages are proposals.

### R0 — Containment (stop presenting fabricated facts; mostly deletions)

| CP | Scope | Main files | Tests | Proposed commit |
|---|---|---|---|---|
| CP-1 | Remove the SOS dispatch simulation, SLA, technician/van/ETA and invented incident IDs. Show helplines with source labels and honest submission states (`CREATED` / `FAILED`, "no dispatch provider is configured"). Remove invented 1800 numbers everywhere. Start `DOCS/DATA-SOURCES.md` with the helpline sources. | `sos/page.tsx`, `QuickSOSButton.tsx`, landing footer/navbar, `sos.service.ts` (copy and states only) | Backend unit (no dispatch claim); the frontend has no runner yet, so manual browser verification is recorded | `fix(safety): remove fabricated emergency dispatch claims` |
| CP-2 | Delete the client station fallbacks. Render canonical `availability` + `provenance`. Add the PAGES §7.7 empty state. UUID-validate `/stations/:id` (→ 404). | `stations/page.tsx`, `StationCard.tsx`, `station.controller.ts` | Backend integration (invalid id → 404, no leak) | `fix(charging): remove unverified station fallbacks` |
| CP-3 | Remove the hardcoded corridor, charger, pack and speed from the Copilot prompt. Without plan context, answer "I don't have trip data for that". Stop passing SOC 80. | `copilot.service.ts`, `FloatingCoPilotButton.tsx`, `AIAssistantDrawer.tsx` | Backend unit: prompt contains no corridor facts; no-context reply | `fix(copilot): remove fabricated trip context` |
| CP-4 | Strip "your data" from Dashboard and Battery (empty placeholders until the rebuild). Remove the Sim toggle and unlabelled SOC/position from Live. Remove the `/trips/[id]/summary` route. Remove landing guarantees, stats, pricing and testimonial. | dashboard, battery, live, summary, `components/landing/*` | Build + lint; manual check | `fix(ui): remove fabricated user and trip data` |

### R1 — Backend security

| CP | Scope | Proposed commit |
|---|---|---|
| CP-5 | Ownership on `GET /vehicles/:id`, `GET /battery/vehicle/:id`, `POST /battery/…/logs`, `POST /routes/plan` with `vehicleId`, `GET /trips/:id`, `/complete`, `/summary`. `authenticate` on expenses, SOS and Copilot. Tests for cross-user access → 404/403. | `fix(auth): enforce ownership on protected resources` |
| CP-6 | Wire `express-rate-limit` (auth, copilot, planning, sos). Sanitize 5xx messages. `requireRole` → 403. | `fix(security): add rate limits and sanitize server errors` |
| CP-7 | Socket.IO handshake auth + room authorization (trip owner only). | `fix(realtime): authenticate socket connections` |

### R2 — Frontend foundation

| CP | Scope | Proposed commit |
|---|---|---|
| CP-8 | Add Vitest + Testing Library (unit/component) and Playwright (E2E) to `frontend`. Wire them into `turbo test`. Pin `next` to the installed version. **New dev dependencies; needs approval.** | `chore(frontend): add test tooling and pin Next.js` |
| CP-9 | `api-client`: typed endpoint helpers that `safeParse` the envelope plus payload; an error taxonomy (`UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`, `VALIDATION`, `UNAVAILABLE`, `CONTRACT_ERROR`, `NETWORK`, `RATE_LIMITED`); one refresh path; `AuthProvider` status model; remove demo credentials and the default password. | `refactor(api): validate API responses at the frontend boundary` |
| CP-10 | `DESIGN.md` amendment first (decision). Tokens, primitives (§11), `(app)` route group with AppShell / SideNav / BottomNav, a client-side auth gate (`loading` → skeleton; `anonymous` → `/login?next=`), the Copilot entry placement, and removing `/404`, `(dashboard)/page.tsx`, admin, fleet and demo navigation. | `feat(ui): establish canonical SafarAI application shell` |
| CP-11 | Login / Register rebuild: states, redirect-back, session-expired, rate-limited, logout. | `feat(auth): rebuild sign-in and registration` |
| CP-12 | Landing rebuild per PAGES §5.1 / DESIGN §10 (illustrative values labelled). | `feat(ui): rebuild landing page` |

### R3 — Data model (approval gate: §36 of your brief)

| CP | Scope | Proposed commit |
|---|---|---|
| CP-13 | **Proposal only:** prove the current models are insufficient (§1.1), inspect `0001`/`0002`, then design:<br>(a) **Vehicle v2:** nullable facts, supported connectors, per-property source, vehicle type, no fabricated defaults, plus a data migration for existing rows.<br>(b) **Trip v2 / TripPlan persistence:** the plan snapshot as validated JSON plus lifecycle status. Completed metrics become nullable. Decide whether the legacy log rows are kept.<br>(c) **TravelerProfile:** travel party, interests, onboarding-completed, emergency contacts.<br>Test plan included. **Wait for approval.** | `docs(architecture): propose vehicle, trip plan and profile models` |
| CP-14 | Vehicle v2 migration + CRUD API + ownership + tests (isolated test DB). | `feat(vehicles): persist traveler vehicles with provenance` |
| CP-15 | Profile / preferences / onboarding API + tests. | `feat(profile): add traveler profile and preferences` |
| CP-16 | Onboarding (3 steps) + Garage UI (inside Profile and the Plan step). | `feat(ui): build onboarding and vehicle garage` |

### R4 — Core journey

| CP | Scope | Proposed commit |
|---|---|---|
| CP-17 | BUG-009: zero-duration segments; map provider artefacts to non-400. | `fix(planning): handle zero-duration route segments` |
| CP-17b | Backend place-search adapter (timeout, retry, Zod, provenance). Remove the browser Photon/Ola Places calls. | `feat(places): add backend place search` |
| CP-18 | `POST /trips` (plan + persist a canonical `TripPlan` → id), owner-only `GET /trips/:id` from the DB, `GET /trips` list. The intent-session cache becomes legacy. | `feat(planning): persist canonical trip plans` |
| CP-19 | `/trips/new` (Intent → Vehicle → Preferences → Generate). Progress reflects the request lifecycle only; it never fakes stages. Redirect `/trips/plan`. | `feat(ui): rebuild trip planning experience` |
| CP-20 | `/trips/[id]` renders the persisted plan: section states, route, energy (estimates labelled), `ChargingPlanCard`, weather/safety UNKNOWN, itinerary, not-found. | `feat(ui): rebuild trip results experience` |
| CP-21 | `/trips` (My Trips) + Dashboard rebuild from real data with empty states. | `feat(ui): build my trips and dashboard` |

### R5 — Journey intelligence · R6 — Active journey · R7 — Secondary

| CP | Scope |
|---|---|
| CP-22 | `/chargers`, `/chargers/[id]` (honest empty; booking capability display; redirect `/stations`). Station **ingestion** is a separate data-platform decision (OCM key absent). |
| CP-23 | Battery on Vehicle v2 (SOC with source; SOH UNKNOWN without history). |
| CP-24 | `/weather` (trip-scoped; UNAVAILABLE until a provider key is configured). |
| CP-25 | Places (`/places`, `/places/[id]`, provenance-labelled curated data) and the safety contract rework to advisory levels (removes `safetyScore`, N-12). |
| CP-26 | Profile (details, vehicles, preferences, emergency contacts, logout; unavailable sections hidden). |
| CP-27 | Trip lifecycle API (start / pause / complete, `canTransitionTripStatus`, ownership). |
| CP-28 | Live Trip rebuild (GPS model and states, no simulation in production, SOS press-and-hold with honest states). |
| CP-29 | Copilot grounded on the persisted plan + `/ai` + fact cards. |
| CP-30 | Legacy route redirects and removal (`/stations*`, `/routes/planner`, `/trips/plan`, `/sos`). |
| CP-31 | Playwright critical journey: Auth → Onboarding → Vehicle → Plan → Results → Charging → Live (against an isolated database). |
| CP-32 | Hardening: health `DEGRADED`, tile provider, Redis required in production, `CLAUDE.md` / `AGENTS.md` / `PAGES-MIGRATION-REPORT.md` drift. |

---

## 11. J — Design-System Migration Plan

### 11.1 Decision needed first

`DESIGN.md` must be amended before CP-10, because it is the authority and your brief changes its direction. Proposed amendment (v4.1, recorded as a DEC entry; DEC-018 marked PARTIALLY SUPERSEDED):

- **Keep from v4:**
  - semantic colour roles (Azure = action/route, Cyan = live, Emerald = verified/sufficient, Amber = caution, Crimson = critical);
  - the typography families and scale (§4), with tabular numerals for telemetry;
  - the radius scale (§5.1);
  - the provenance UI (§8), map language (§7), states copy (§28), responsive system (§29), motion system (§30), accessibility (§31) and the "planning can be beautiful, driving must be obvious" rule.
- **Change:**
  - neo-brutal hard shadows and `border-2 border-slate-900` are removed from default surfaces;
  - depth comes from one or two soft elevation levels and tonal surfaces;
  - glass is limited to overlays above the map;
  - gradients only in marketing hero areas;
  - no emoji in controls;
  - fewer cards: content sits on the page surface, and a card is used only for a self-contained object (a charger, a trip, a stop).
- **Supersede in `AGENTS.md` §3:** the ≥ 0.3 s transitions and neo-brutalist press rules (they conflict with DESIGN §30).

### 11.2 What stays

- Tailwind 3 setup, `cn()` (`clsx` + `tailwind-merge`), Lucide icons.
- The Azure palette (it already matches DESIGN §3.1).
- The shadcn-style CSS-variable structure in `globals.css` (it becomes the token layer).
- The `Button` variant API shape and the `Skeleton` base.
- The Leaflet `ssr:false` wrappers, `ChargingPlanCard`'s logic, `ErrorBoundary`.

### 11.3 What is replaced

- The palette sprawl (`beige`, `sand`, `sky`, `electric`, `dark`, `charcoal`, `brand` alongside `azure`) becomes **semantic tokens**: `surface` / `surface-raised` / `surface-sunken`, `text-primary` / `secondary` / `tertiary`, `border-subtle`, `accent`, `status-{success,warning,danger,unknown,info}`, `live`.
- 80 `shadow-neo*` uses become `elevation-1` and `elevation-2`.
- `glass-*` utilities become one `overlay` surface.
- 73 arbitrary hex classes are removed.
- The page-specific skeletons (8) become composable `Skeleton` patterns.
- Fonts: one `next/font` loader (Inter + display + mono). Remove the CSS `@import` and the "Caveat" script font.
- Leaflet CSS is bundled locally; Unsplash hotlinks become self-hosted, licensed images via `next/image`, used only in marketing and editorial areas.

### 11.4 New shared primitives (DESIGN §32 mapped to what is missing)

| Group | Primitives |
|---|---|
| **Layout** | `AppShell`, `SideNav`, `BottomNav`, `PageHeader` (title, back, actions), `Section`, `SplitView` (map + content), `DrivingLayout` |
| **Actions** | `Button` (primary, secondary, ghost, danger; sizes with 48 px mobile minimum), `IconButton` (required `aria-label`), `LinkButton` |
| **Forms** | `Field` (label + hint + error with `aria-describedby`, `aria-live` errors), `Input`, `SearchInput` / `PlaceSearch` (combobox, backend-backed), `Select`, `SegmentedControl`, `Stepper`, `Slider` |
| **Overlays** | `Dialog`, `Sheet` / `BottomSheet`, `Drawer`, `Toast`, `Tooltip` (recommend Radix primitives for focus management; **new dependency, approval needed**) |
| **Data trust** | `DataStatus` (live / updated N min ago / estimated / stale / unknown / unavailable / conflicting + source), `StatusBadge` (UNKNOWN visually distinct from AVAILABLE, never colour-only), `Metric` (tabular value + unit + qualifier), `SourceNote` |
| **States** | `LoadingState` / `Skeleton`, `EmptyState`, `ErrorState` (retry), `UnavailableState`, `UnauthorizedState`, `NotFoundState`, `OfflineBanner`, `SectionState` (renders any `planSection` status) |
| **Domain** | `RouteMap`, `RouteSummary`, `EnergyCard` / `SOCGauge`, `ChargingPlan` (existing), `ChargerCard`, `ChargerStatus`, `PlaceCard`, `WeatherStrip`, `SafetyBadge`, `ItineraryTimeline`, `TripCard`, `VehicleCard`, `AIMessage` + fact cards, `LiveHUD`, `SOSButton` (press-and-hold) |

### 11.5 How the minimal language is applied consistently

1. **One idea per screen region.** Each page has one primary action. Secondary actions are ghost or text.
2. **Hierarchy by type and space, not borders.** Headings on the display scale; an 8-pt spacing scale; dividers only between list rows.
3. **Colour is semantic only.** Neutral by default. Status colour appears only with a status label. Nothing is green unless a source says it is good.
4. **Unknown is a designed state.** A neutral tone, a dashed or outlined indicator, plain wording ("Availability isn't reported by the source"). Never greyed-out "broken".
5. **Imagery is editorial only.** Landing, empty states and place photos when sourced. Never on maps, chargers or facts.
6. **Motion follows DESIGN §30.** Short micro-interactions, a drawer slide, route reveal, all respecting `prefers-reduced-motion`. No infinite animation (it fixes the FAB).
7. **Enforcement.** Lint rules or review checklists: no raw hex, no `shadow-neo`, no raw `<button>` outside primitives. A Playwright visual pass at 390 / 768 / 1280 / 1536 for each rebuilt page (DESIGN §34).

---

## 12. Decisions Needed From You (before CP-1)

| # | Decision | My recommendation |
|---|---|---|
| D-1 | Order: containment (R0) before the foundation (R2)? | **Yes.** R0 is small deletions that remove the safety-critical and fabricated content now. |
| D-2 | Amend `DESIGN.md` to the minimal/premium direction (§11.1) and supersede `AGENTS.md` §3? | **Yes**, as a docs checkpoint before CP-10. |
| D-3 | Mobile navigation: 5 items (Home, Trips, Map, AI, Profile) with Plan as a prominent action, or 6? | **5 items**, with Plan as the primary action on Home and Trips (DESIGN §9). |
| D-4 | `/ai` as a full page plus a global entry? | **Yes**. One assistant, two presentations; no FAB on landing, auth or Live Trip. |
| D-5 | SOS in the MVP = helplines + emergency contacts + honest states only, until a dispatch provider exists? | **Yes.** |
| D-6 | Demo mode: remove from the frontend entirely; keep backend `DEMO_MODE` and `seed.demo.ts` dev-only? | **Yes.** |
| D-7 | Approve preparing the CP-13 schema proposal (no migration is applied without a second approval)? | **Yes.** It is the critical path. |
| D-8 | New frontend dev dependencies (Vitest, Testing Library, Playwright) and Radix primitives? | **Yes**, each pinned. |
| D-9 | Charger ingestion (OCM key) and a weather key: in scope now, or accept honest empty/unavailable states? | Accept honest states now. Ingestion is its own data-platform phase. |
| D-10 | E2E database: local Docker Postgres + PostGIS (the daemon is not running today) or a separate disposable Neon branch? | Local Docker, so tests never touch the shared dev database. |

---

## 13. Limits of This Baseline

- No runtime re-verification (HEAD unchanged since the 2026-10-26 audit; its limits in §14 still apply: authenticated flows, writes, sockets and mobile layouts beyond the Dashboard are NOT VERIFIED).
- `PRD.md` and `RULES.md` were read by outline and the sections cited above, not line by line.
- Ownership for `POST /battery/vehicle/:id/logs` was not traced (marked "verify").
- No tests, typecheck, lint or build were run for this checkpoint (no code changed).
