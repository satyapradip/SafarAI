# SafarAI — Full Product, Feature, UX & Architecture Audit

> Historical engineering record. Findings, paths and test results reflect the snapshot below. See the [final release report](FINAL-SAFARAI-MAIN-READY-REPORT.md) for the later release candidate.

**Type:** Read-only audit. No source, config, docs, schema, env or Git state was modified.
**Date:** 2026-10-26 (IST)
**Branch / HEAD:** `refactor/trip-plan-contract` @ `627e17cbb0bca100d16b0f783cd20d8e28f46aa2` (clean, in sync with origin)
**Method:** Documentation review + code tracing + the running application (your own `pnpm dev`: Next.js on :3000, Express on :5000) driven in a real browser (Playwright), plus direct read-only API calls.

> **Untracked files created by this audit:** this report (`AUDIT/`) and `.playwright-mcp/` (browser snapshots, console logs and 2 screenshots the browser tool saves inside the repo). No tracked file changed. Delete both when you no longer need them.

---

## 0. Executive Summary

**Your concern is confirmed.** The product a user sees today is essentially the **pre-migration (v2) UI**. The backend has been refactored substantially (canonical TripPlan contracts, routing boundary, charging section/notice, AI narrative boundary, DB test isolation). But almost none of that reaches the user, because the frontend still runs legacy pages full of hardcoded, demo and fabricated content.

The headline problems, all verified in the running app:

1. **Safety-critical fabrication in SOS.** "3-Minute SLA Dispatch Guarantee", a named rescue technician and van, and a scripted ETA countdown, **even when the network request fails**. No dispatch provider exists.
2. **Fabricated charging stations.** The station DB is empty, so the Charging Explorer invents 5 branded stations with "4/6 Bays Free" and "Lock 30-Min Slot".
3. **The AI Copilot invents charger and reachability facts.** It told a user with no trip that they could "easily reach your destination without charging". Its system prompt hardcodes one corridor (Mumbai→Pune) for every trip.
4. **The core planning flow is broken end to end:**
   - The wizard's free-text origin/destination does not update coordinates.
   - "Generate" lands on the legacy Route Planner, which **cannot plan any route**: it uses hardcoded demo-seed vehicle IDs, so the backend answers 404.
   - Trip Results never loads a saved trip and re-plans a hardcoded default.
5. **8 of 16 MVP surfaces do not exist:** `/onboarding`, `/trips`, `/chargers`, `/places`, `/weather`, `/ai`, `/profile`, plus the vehicle garage.
6. **No frontend authentication guard and several public API mutations.** The dashboard shows a hardcoded "your data" view to anonymous visitors. The demo login is broken.

What does work: the **backend deterministic planning core** (when called directly with valid inputs):
- real provider routes;
- deterministic energy;
- an honest charging notice (`UNKNOWN`/`FAILED`, never invented stops);
- a deterministic itinerary fallback;
- weather correctly `UNAVAILABLE` with no provider.

Engineering gates are green (typecheck, lint 0 errors, tests 393 + 707/12 skipped).

**Recommendation:**
- Do not continue feature work on legacy pages.
- First remove or contain the fabrication (SOS, stations, Copilot context, dashboard, battery, landing claims).
- Then rebuild the canonical traveler flow on top of the backend that already exists.

---

## 1. Repository Baseline

| Item | Value |
|---|---|
| Branch | `refactor/trip-plan-contract` |
| HEAD | `627e17c chore(frontend): ignore generated Next.js env types` |
| State | Clean; 0 ahead / 0 behind `origin/refactor/trip-plan-contract` |
| Recent commits | `627e17c`, `f202d23` (DB test isolation), `c84079f` (lint), `9a8d3d8` (CI), `bc97f53` (DEC-055), `83495c8`, `3705f51`, `464e0ea`, `3bcd2bb`, `8f8567e` |
| Expected refactor state | Yes. Step 3.3 B1–B6 backend/contract work plus CI stabilization is present. |

### Runtime environment observed

| Component | Observed |
|---|---|
| Frontend | `next dev` 16.3.8 on :3000 (your process, started 01:16) |
| Backend | `tsx watch` on :5000 (your process) |
| Database | `backend/.env` → **shared Neon dev DB (pooled)**. Reachable but slow. `/health` reports it **"unreachable (fallback mode)"** because its probe times out at 1.5 s (false negative). |
| Redis | Not running. Backend silently uses **in-memory fallback**. |
| Docker | CLI present, daemon not running. No local Postgres or Redis. |
| Providers configured | Gemini key set; Ola key set; `OSRM_API_URL` set. **OpenWeather and OpenChargeMap keys absent.** |
| DB content | `charging_stations`: **0 rows**. Demo seed user **not present** (demo login fails). Places come from curated seed files, not the DB. |

### Engineering gates (this HEAD)

| Gate | Result |
|---|---|
| `pnpm lint` | PASS — 0 errors, 4 warnings (`@next/next/no-img-element`) |
| `pnpm typecheck` (root) | **FAIL — environment.** `db:generate` → `EPERM` renaming the Prisma engine DLL, which the running `pnpm dev` backend locks (Windows). |
| `pnpm test` (root) | **FAIL — same environment cause** (`db:generate`). |
| Per-package typecheck (backend/frontend/types) | PASS |
| Backend tests (`vitest run`) | PASS — 707 passed, 12 skipped (DB opt-in) |
| Types tests | PASS — 393 passed |
| `pnpm build` | Not re-run (it would write `.next/` under your running dev server). It **passed on this exact HEAD** in the verification run earlier the same day. |

> Root gates failing while `pnpm dev` runs is a **developer-experience regression introduced by `9a8d3d8`**: the `db:generate` dependency on `typecheck`/`test`/`build`, with Windows file locking (see BUG-025).

---

## 2. Documentation Review

| Document | State | Notes |
|---|---|---|
| `CLAUDE.md` | Current, partly stale | Its "Known blocker" (hardcoded Ola key in `olamaps.ts`) is **already fixed** (`3bbbcea`). The key is still shipped to the browser via `NEXT_PUBLIC_OLA_MAPS_API_KEY` and used for **Places API** calls from the browser. |
| `DOCS/ARCHITECTURE.md` v3 | Authority | The backend is moving toward it. The frontend largely is not. |
| `DOCS/PRD.md`, `DESIGN.md`, `RULES.md`, `PHASES.md` | Authority | Large, coherent; describe a product the UI does not yet resemble. |
| `DOCS/PAGES.md` v1.0.0 | Authority | Exists and is detailed. Its §10 migration table itself lists most canonical routes as "New" (not built). |
| `DOCS/DATA-SOURCES.md` | **Empty (0 bytes)** | Required by `PAGES.md` §6.6 (verified helplines) and the CLAUDE.md authority table. |
| `DOCS/MEMORY.md` | Historical log | DEC-043…055 current. Earlier entries marked historical. Accurate for backend B-steps. |
| `DOCS/MIGRATION-AUDIT.md` | Reference snapshot | Most of its §22 conflicts (fabricated charging, SOS broadcast, auth holes, browser provider calls, B2B roles) are **still visible in the running UI**. |
| `DOCS/PAGES-MIGRATION-REPORT.md` | **Stale** | Says `DOCS/PAGES.md` "remains empty (0 bytes)". It now exists. |
| `DOCS/STATUS_REPORT.md` | Historical, flagged | Banner correctly marks "100% operational / 85/85" claims as unverified. |

**Docs vs running product:** the documentation describes the target. The running app is the legacy v2 product. Where docs and the app disagree, the app follows the legacy `PAGES_SPECIFICATION.md` / v2 behaviour.

---

## 3. Feature Inventory (actual)

### 3.1 Canonical surfaces (`DOCS/PAGES.md` §4) vs reality

| # | Surface | Canonical route | Exists? | What actually serves it |
|---|---|---|---|---|
| 1 | Landing | `/` | Yes (legacy) | v2 landing ("DRIVE BEYOND ALL BOUNDARIES") |
| 2 | Authentication | `/login`, `/register` | Yes (legacy) | Login with "Demo Explorer"; register (not exercised: would write a user) |
| 3 | Onboarding | `/onboarding` | **No (404)** | — |
| 4 | Dashboard | `/dashboard` | Yes (legacy) | 100% hardcoded content |
| 5 | Vehicle | onboarding / plan / profile | **No CRUD** | Fixed catalogs in wizard and planner; backend has only `GET /vehicles`, `GET /vehicles/:id` |
| 6 | My Trips | `/trips` | **No (404)** | — |
| 7 | Plan Trip | `/trips/new` | **No** (`/trips/new` is caught by `/trips/[id]` with id `new`) | Legacy 5-step wizard `/trips/plan` → legacy `/routes/planner` |
| 8 | Trip Results | `/trips/[id]` | Yes (re-plans, never loads a trip) | `/trips/[id]` |
| 9 | Charging Explorer | `/chargers` | **No (404)** | Legacy `/stations` |
| 10 | Charger Details | `/chargers/[id]` | **No (404)** | Legacy `/stations/[id]`, `/stations/[id]/book` |
| 11 | Battery | `/battery` | Yes (legacy) | Fallback/hardcoded data |
| 12 | Places | `/places`, `/places/[id]` | **No (404)** | Corridor list inside planner only |
| 13 | Weather | `/weather` | **No (404)** | Inside itinerary only |
| 14 | Live Trip | `/trips/[id]/live` | Yes (legacy HUD) | Sim/GPS toggle, simulation speeds |
| 15 | AI Copilot | `/ai` + global | Global drawer only; `/ai` **404** | Gemini with hardcoded corridor context |
| 16 | Profile | `/profile` | **No (404)** | — (no backend either) |

### 3.2 Additional real (legacy/deferred) pages

| Route | Status per `PAGES.md` | Observed |
|---|---|---|
| `/routes/planner` | Legacy/Transition | Cannot plan (BUG-005) |
| `/trips/plan` | Legacy/Transition | Wizard (BUG-004, BUG-019) |
| `/trips/itinerary` | Legacy | 307 → `/trips/active-corridor` (re-plans the default trip) |
| `/trips/[id]/summary` | Deferred/Legacy | Fabricated "JOURNEY COMPLETED" certificate (BUG-014) |
| `/stations/[id]/book` | Legacy/Deferred | Unreachable for listed stations ("Station Not Found") |
| `/sos` | Legacy/Transition | Fabricated dispatch (BUG-001) |
| `/fleet/battery` | Deferred (B2B) | Public; "Session expired" for a never-signed-in visitor |
| `/admin/stations`, `/admin/stations/new` | Deferred (B2B) | Public; hardcoded "99.8% uptime" |
| `/404` | Aligned | Works; linked from the main sidebar as "Horizon 404 Preview" |

### 3.3 Backend API inventory (auth requirement)

- **PUBLIC with mutation:**
  - `POST /trips/:tripId/expenses`
  - `DELETE /trips/:tripId/expenses/:expenseId`
  - `POST /sos`
  - `POST /copilot/query`
- **PUBLIC read of others' data:**
  - `GET /trips/:tripId/expenses`
  - `.../settlement`
  - `GET /sos/:id`
- **optional-auth:**
  - routes/plan, routes/calculate
  - itinerary/plan, itinerary/weather
  - places, safety
  - stations (list/detail/slots)
  - trips intent / `:tripId` / summary / **`POST /:tripId/complete`**
  - vehicles
- **AUTH:**
  - `GET/POST /trips`
  - `/auth/me`
  - `/battery/my`
  - `POST /battery/vehicle/:id/logs`
  - bookings
- **AUTH + ROLE (B2B):** station admin CRUD, fleet battery.
- **Missing entirely:** vehicle create/update/delete, profile, preferences, emergency contacts, onboarding.
- **No rate limiting anywhere** (`express-rate-limit` absent).
- **Socket.IO:** no auth middleware; any client can `join_room` / `trip:join` any room.

---

## 4. Running-Application Results by Surface

Legend: **WORKING · PARTIAL · BROKEN · DEAD UI · MOCK/DEMO · BLOCKED · NOT IMPLEMENTED · NOT VERIFIED**

### 4.1 Landing `/` — **MOCK/DEMO (legacy)**

- **Headline:** "DRIVE BEYOND ALL BOUNDARIES" (spec: "Plan the road. Understand the journey.").
- **Guarantee claims:** "Guaranteed Power", "30-minute guaranteed fast charging slot reservations", "Guaranteed Bay Lock", "99.8% Charger Uptime SLA", "< 3 Min SLA" SOS, "8-Year Warranty SOH Engine".
- **Fabricated stats:** "14,200+ / 12,000+ / 12,480+ chargers", "500K+ km", "99.8% SOC accuracy".
- **Fake testimonial:** "Rohan Mehta … Verified Driver".
- **Subscription tiers** ₹0 / ₹499 / ₹3,999 with no payment system.
- **Invented helpline** "📞 24/7 Helpline: 1800-SAFAR-EV" (`tel:18007232738`). An unverified, dialable number on an emergency-themed page.
- **Demo entry points:** "⚡ Demo Explorer" button and "Co-Pilot HUD" → `/trips/demo/live`.
- **Inline "Calculate Route" widget** with a fixed vehicle catalog.
- **Background call:** an unauthenticated `POST /auth/refresh` → 401 on every page load (harmless but noisy).

### 4.2 Authentication — **PARTIAL**

| Test | Result |
|---|---|
| Empty submit | WORKING (native HTML5 `required`) |
| Invalid credentials | WORKING — 401 → "Invalid email or password" |
| "⚡ Explore as Demo Traveler" | **BROKEN** — `POST /auth/login` 401 (demo user not in this DB). Credentials are **hardcoded in the client bundle** (`AuthProvider.tsx:119`). |
| "Forgot password?" | **DEAD UI** (plain text with pointer cursor, no handler) |
| Valid login / logout / refresh rotation / session persistence | **BLOCKED** — no safe credentials; registering would write to the shared Neon DB |
| Protected routes | **FAIL** — no `middleware`/`proxy`, no layout guard. Every page renders anonymously. |
| Register | NOT VERIFIED (write avoided) |
| Role selection | `switchDemoRole` exposes FLEET_MANAGER / STATION_ADMIN / SUPPORT_STAFF in the client (`DEMO_CREDENTIALS`) |

### 4.3 Onboarding — **NOT IMPLEMENTED** (`/onboarding` 404)

### 4.4 Dashboard `/dashboard` — **MOCK/DEMO**

- **Zero data API calls.** Everything is static:
  - "Welcome back, EV Pilot";
  - "SafarAI Intelligence Core is online… charging telemetry … active";
  - vehicle "Nexon EV Max 40.5 kWh • 340 km range", "SOH 96.4%";
  - "Lifetime saved ₹36,400 / 840 kg CO2", "24 trips completed", "3,420 km telemetry";
  - trip cards with "SAFETY SCORE 94/100", "Clear (27°C)";
  - "JIO-BP • 4.2 KM, 60 kW CCS2 bay open now. 30-min guaranteed reservation".
- **Rendered to anonymous visitors.** One card is labelled "ACTIVE DEMO". Everything else is unlabelled.
- **CTAs:**
  - "Launch Live HUD", "View Itinerary" and "ESG Carbon Pass" go to `/trips/demo/*` (broken or fabricated, see below).
  - "Book Charging Slot" goes to `/stations` (fabricated).
  - "Open SOS Portal" goes to `/sos` (fabricated dispatch).

### 4.5 Vehicle — **NOT IMPLEMENTED**

- No add/edit/remove UI or API.
- The wizard offers 4 fixed models with hardcoded ARAI ranges and **no connector field**.
- The planner offers 3 fixed models whose IDs are demo-seed UUIDs.
- `GET /vehicles` (anonymous) → `[]`. The Battery page then falls back to a hardcoded vehicle.

### 4.6 My Trips — **NOT IMPLEMENTED** (`/trips` 404). `GET /trips` requires auth → BLOCKED as an API.

### 4.7 Plan Trip — **BROKEN**

Flow tested: `/trips/plan` (5 steps) → "Generate AI Journey".

| Step | Observation |
|---|---|
| 1 Mode | EV vs Scenic. Copy claims "guaranteed high-speed DC fast-charging bays". |
| 2 Route | **Typing a city changes only the name; coordinates stay** (`StepRoute.tsx:114`). Typed "Mysuru": coordinates remained Goa (15.299, 74.124). No suggestions, no network call. The preset "Panaji" coordinates are the Goa state centroid (~30 km off). "~550 km / 9h 10m" is a static estimate, not a route. |
| 3 Dates | Works. Claims "Weather Tracking Active" (no weather provider configured). |
| 4 Party | Works. |
| 5 Vehicle/Dining | Fixed 4-vehicle catalog, default 90% SOC preselected (assumed vehicle). **No connector input** (so `vehicleInputsConfirmed` can never be true from this flow). Claims "guarantee zero range anxiety" and "guarantees you never stop at an unhygienic … restaurant". |
| Generate | Creates an intent session, then navigates to **`/routes/planner`** (not Trip Results). Planner fetches safety/places for the hardcoded **BKC→Hinjewadi** default first, then for the chosen trip. Then `POST /routes/plan` → **404 "Vehicle with id 11111111-… not found"** → "Route unavailable". |

Invalid-input matrix: missing origin, same origin/destination, invalid location and missing vehicle are **NOT VERIFIED in UI** because the free-text path never reaches the backend with new coordinates.

### 4.8 Routing — **WORKING (backend), BROKEN (UI path)**

Direct API (`POST /itinerary/plan`), real provider routes:

| Trip | Mode | Distance | Duration | Result |
|---|---|---|---|---|
| Mumbai → Pune | EV | 141.28 km | 140 min | OK, 75 maneuvers, GeoJSON geometry |
| Bengaluru → Mysuru | EV | — | — | OK |
| Bengaluru → Panaji | EV (2 days) | 590.72 km | 542 min | OK, 57 maneuvers |
| Delhi → Jaipur | EV | — | — | OK |
| Mumbai → Pune | PETROL | 141.28 km | 140 min | OK |
| **Mumbai BKC → Pune Hinjewadi** | **EV** | — | — | **400 every time:** `Invalid energy input: steps.59.durationMinutes (must be greater than 0 when the step has distance)` |
| Mumbai BKC → Pune Hinjewadi | PETROL | — | — | OK |

Distances and durations are plausible and provider-derived. No fabricated geometry was observed. When the route is unavailable, Live Trip says so honestly. The BKC→Hinjewadi failure is BUG-009 (segment rounding).

### 4.9 Energy / SOC — **PARTIAL**

- **Deterministic `netEnergyKwh`** (26.97 kWh Mumbai→Pune, 92.7 kWh Bengaluru→Goa), with `energyAssessment.terrain: MODELLED`.
- **Fails hard** on zero-duration segments (BUG-009).
- **15% reserve:** in the planner it appears as a slider default/scale (aligned with `83495c8`). The wizard copy states it as a rule ("reserves a minimum 15% safety SoC buffer upon reaching any charger").
- **Arrival SOC / reserve breach:** not surfaced in any working UI path. NOT VERIFIED in UI.

### 4.10 Charging — **WORKING (backend honesty), MOCK (UI)**

- **Backend, vehicle inputs not confirmed:**
  - Bengaluru→Goa: `charging.status READY`, `outcome COMPATIBILITY_UNKNOWN`, `candidates []`, `chargingNotice.vehicleInputsConfirmed false`. **No fabricated stops.** Correct.
  - Mumbai→Pune: `status FAILED`, `CHARGER_DATA_UNAVAILABLE` (slow DB). Honest.
- **Vehicle inputs confirmed:** **BLOCKED.**
  - The wizard has no connector input.
  - The planner has a connector picker, but always 404s on vehicle ID.
  - The DB has 0 stations, so no real stop can ever be produced.
- **UI:**
  - The Charging Explorer and dashboard fabricate stations and availability (BUG-002).
  - The Copilot fabricates a charger (BUG-003).

### 4.11 Trip Results `/trips/[id]` — **BROKEN**

- **Never loads a persisted trip** (`GET /trips/:tripId` is unused). It re-plans from URL params → `localStorage` → hardcoded BKC→Hinjewadi default.
- `/trips/demo`, `/trips/new` and any unknown ID all plan the default trip and fail with BUG-009.
- **Each load fires `POST /itinerary/plan` twice.**
- Refresh/direct URL → a new plan each time (not stable).
- Sections (cards, timeline, map): **NOT VERIFIED in UI**, because every reachable variant failed.

### 4.12 AI Itinerary — **PARTIAL**

- **AI never ran:** across 7 plans, `generatedBy.source` was always **`DETERMINISTIC`**, although `GEMINI_API_KEY` is set and `synthesizeWithGemini` is called (`ai-planning.service.ts:278`). The cause is not visible (backend logs are in your terminal). **NOT VERIFIED.**
- **Deterministic fallback:** WORKING (core plan returned without AI).
- **Not verifiable at runtime:** the boundary guards (charging-claim detector, timeSlot validation, place grounding), because no AI output was produced. Unit tests cover them (part of the 707).
- **Itinerary quality:**
  - Bengaluru→Goa day 1 shows a single "Highway drive 09:00–10:00" for a ~9 h drive, plus a 1 h gap after the 07:30 departure.
  - Places are curated seed entries.

### 4.13 Places — **CURATED / UNSOURCED**

- `GET /places/corridor` returns seed records with unsourced figures:
  - e.g. "Ahilya by the Sea" rating 4.9, 1,950 reviews, cleanlinessScore 5;
  - "MTR 1924 … 4.8 (11,400)".
- Stock Unsplash photos, "VERIFIED" badges and "Clean Washrooms 4.0+" filters. No source or freshness.
- Corridor matching is coarse: the Bengaluru→Goa trip used a "Pune - Goa" corridor hotel.

### 4.14 Weather — **WORKING (honest UNKNOWN)**

- `GET /itinerary/weather` → `{status: UNAVAILABLE, reason: PROVIDER_UNAVAILABLE}`, and itinerary `weatherOverview: "Weather data unavailable"`. Correct per `PAGES.md` §7.4.
- Contradicted by the UI: dashboard "Clear (27°C)", wizard "Weather Tracking Active".
- **`/weather` page: NOT IMPLEMENTED.**

### 4.15 Safety — **MOCK**

- `GET /safety/corridor` returns `overallSafetyScore` (56, 68, 93), `safetyLevel`, `nightTravelSafe: false`, and per-factor scores (`lightingScore 6.2`, `highwayPatrolScore 5`…). These are computed from seed factors and clamped to 20–100 (`safety.service.ts:73`). No source or observation time.
- The planner shows "SAFETY SCORE 68/100", "Women Safety & Scam Radar", and "Empirical safety evaluation, 24/7 safe havens & verified fraud radar".

### 4.16 Live Trip `/trips/[id]/live` — **PARTIAL / MOCK**

- **Honest parts:** `GET /trips/demo` → 404 (`DEMO_MODE` off), and the UI says "Route unavailable … no navigation is shown".
- **Still displayed:**
  - **"🎮 Sim / 🛰️ GPS" toggle** and 1x–10x simulation speeds;
  - an unlabelled **"85% STATE OF CHARGE ~218 km range"**;
  - "100 cruising speed";
  - "📍 19.0657°N, 72.8688°E **Tracking**" (the hardcoded default, not a GPS fix).
- **Not verified:** realtime/socket and reconnect (NOT VERIFIED); start/complete trip (write avoided; `POST /trips/:id/complete` can write).

### 4.17 AI Copilot — **BROKEN (hallucination by design)**

- **Genuinely connected to Gemini:** `POST /copilot/query` 200 in ~1.5 s.
- **Fabricated context:** the **system prompt hardcodes Mumbai→Pune corridor "highlights"**, including "Lonavala Food Mall (Tata Power 60kW DC Fast Charging Hub)", for every trip. It computes range from a hardcoded 40.5 kWh pack and assumes 88 km/h (`copilot.service.ts:179–190`).
- **Observed answers:**
  - API: "Your next DC fast charger is at the Lonavala Food Mall … Tata Power 60kW hub … you will comfortably reach it" (`actionType: REROUTE_CHARGER`). The DB has 0 stations.
  - UI drawer with no trip: "With your battery at 80% providing about 206 km … **you can easily reach your destination without charging** … upcoming Bhor Ghat ascent."
- **The drawer** shows "Origin Hub → Destination Hub • SOC 80% • Route Context Active" with no trip (SOC 80 hardcoded in `FloatingCoPilotButton`).
- **The endpoint is public** (unmetered Gemini spend).
- **`/ai` page:** NOT IMPLEMENTED.

### 4.18 Profile / Settings — **NOT IMPLEMENTED** (`/profile` 404; no backend).

### 4.19 Charging Explorer `/stations` — **MOCK (production fabrication)**

- The API returns `[]` (empty table). The page substitutes `getDynamicFallback()`: 5 stations (Tata Power EZ, Jio-bp pulse, Statiq, Zeon, ChargeZone).
- Each fabricated card shows "4 / 6 Bays Free", power, tariff, "4.8 (28)" rating and "Lock 30-Min Slot".
- **Header claims:** "LIVE POSTGIS SPATIAL RADAR & SOCKET.IO STREAM", "20 Known Free Bays", "guaranteed 30-minute slot locks and real-time bay availability".
- **Hidden demo tag:** the records carry `provenance.sourceName: DEMO_FIXTURE_NOT_REAL_DATA` and `availability.state: UNKNOWN`, but **the UI ignores the canonical availability** and renders legacy `availableSlots`. No demo label is shown.
- **Not tested:** filters/sort work on fabricated data only; NOT VERIFIED against real data.

### 4.20 Charger Details `/stations/[id]` — **BROKEN**

- **Fabricated IDs crash it:** `GET /stations/dyn-station-1-…` → **500**, and the UI renders the raw Prisma error including the server path `E:\SafarAI\backend\src\repositories\station.repository.ts:43`.
- **Booking is a dead end:** `/stations/[id]/book` → "Station Not Found". Every "Lock 30-Min Slot" button leads here.

### 4.21 Battery `/battery` — **MOCK**

- `GET /vehicles` → `[]`, so the page uses `FALLBACK_VEHICLES` / `FALLBACK_BATTERY_DATA`.
- **Presented as real:** "Real-time electrochemical SOH diagnostics", "96.4% CURRENT SOH", "~248,000 km remaining", "18 Sessions", "Longevity score 9.6/10", "Export Health Audit".
- No unknown/insufficient-history state reached.

### 4.22 SOS `/sos` — **MOCK, SAFETY-CRITICAL**

- **Page copy:** "3-Minute SLA Dispatch Guarantee", "dedicated mobile EV charging rescue fleet … on standby", "Call Hotline: **1800-SAFAR-AI**", "DISPATCH EMERGENCY RESCUE VAN (3-MIN SLA)".
- **On dispatch (code-verified; not pressed):**
  - The UI shows technician "Vikram Joshi (Senior EV Rescue Specialist)" and van "MH 14 EV 9901".
  - It moves OPEN → ASSIGNED → EN_ROUTE with ETA 12 → 10 → 7 min via `setTimeout`.
  - **On network failure it invents an incident ID** (`SOS-<random>`) and runs the same countdown (`sos/page.tsx:178–195`).
  - The backend stores the incident in an in-memory `Map` with status `BROADCAST`. No provider; lost on restart.
- **Helplines:** 112/1033/108/1091 are real national numbers but hardcoded. `DATA-SOURCES.md` is empty.

### 4.23 Post-trip Summary `/trips/[id]/summary` — **MOCK**

- "JOURNEY COMPLETED" for a never-driven trip.
- A random **"SAFARAI OFFICIAL VERIFICATION CERTIFICATE … SAFAR-ESG-…"** with "GROVE GUARDIAN CERTIFIED".
- Hardcoded "Western Ghats +640 m / −580 m", "Regen +4.4 kWh", and vehicle "Tata Curvv.ev 55kWh".
- Computed from query params (`distanceKm=164` default).

### 4.24 Deferred B2B — **reachable, MOCK**

- `/admin/stations`: public. "UPTIME & HEALTH 99.8% Zero Fault Alerts" with 0 stations.
- `/fleet/battery`: public. "Session expired. Please sign in again." for a visitor who never signed in.

---

## 5. UI / UX Audit

### 5.1 Visual (desktop 1440 and mobile 390 inspected)

- **Legacy v2 design throughout:**
  - neo-brutal shadows mixed with glass;
  - all-caps marketing kickers ("MISSION CONTROL QUICK ACTIONS", "IN-CABIN DRIVING");
  - emoji-heavy headings;
  - dense marketing copy inside the app.
- **Excessive superlatives and jargon** in-product: "Deterministic Chemistry", "Anode SEI layer intact", "Odyssey Engine", "Electric Odyssey", "Mission Control".
- **Inconsistent terminology:**
  - Plan Trip / Trip Setup Wizard / Plan Multi-Day Trip / Route & Range Planner;
  - Chargers / Stations / Charging Station Locator;
  - Co-Pilot HUD / Live Co-Pilot HUD / Launch Live HUD.
- **Weak hierarchy on the Dashboard:** four equal-weight "quick action" cards, and every card claims something positive.
- **Header shows a green "LIVE" badge** while signed out.

### 5.2 Interaction

- **Dead or broken UI:**
  - "Forgot password?" is dead.
  - Every "Lock 30-Min Slot" leads to "Station Not Found".
  - "Demo Explorer" fails.
- **Wizard free-text** silently keeps old coordinates.
- **Copilot FAB:**
  - Animates continuously, so it is never "stable". Respect for `prefers-reduced-motion` was not verified.
  - **Overlaps the mobile bottom nav** (FAB y 708–764, nav from y 759), contrary to `PAGES.md` §3.1 / §11.10.
- **Mobile bottom nav:** legacy Home / Planner / Stations / Battery / SOS. The canonical set is Home / Trips / Map / AI / Profile. Touch targets 63 px (OK). No horizontal overflow at 390 px.
- **Sidebar** includes "Horizon 404 Preview" (a link to the error page) and "ESG Carbon Pass".
- **Raw backend errors shown to users:** the Prisma message and server path on Charger Details; the energy-validation message on Trip Results.
- **Missing states:**
  - no distinct offline or stale states anywhere;
  - loading states are skeletons only;
  - no retry on Trip Results error, only "Return to Route Planner".

### 5.3 Product

- **The UI contradicts the backend's honesty:**
  - The backend says weather `UNAVAILABLE`, charging `UNKNOWN` and demo trips off.
  - The UI says "Clear 27°C", "bay open now", "Weather Tracking Active", and shows demo trips as user data.
- **The new canonical charging UI** (`8f8567e`, `3705f51`) is unreachable in practice, because every path into Trip Results fails first.
- **Duplicated patterns:** three separate trip-planning entry points (landing widget, wizard, planner), each with its own vehicle catalog.

---

## 6. Frontend ↔ Backend Contract Audit

| Feature | UI → Client → Endpoint → Service → Data | Defect |
|---|---|---|
| Plan (wizard) | StepRoute → `POST /trips/intent` → session (memory) → planner → `POST /routes/plan` → `route.service` → `prisma.vehicle.findUnique` | Free-text never geocoded; **hardcoded demo vehicle IDs → 404**; planner pre-fetches the default trip's safety/places |
| Trip Results | `/trips/[id]` → `POST /itinerary/plan` (×2) | Never calls `GET /trips/:tripId`; hardcoded default origin/dest |
| Stations | `/stations` → `GET /stations` → `listStations` → Prisma | Empty/error → **client-side fabricated stations**; UI reads legacy `availableSlots`, ignores canonical `availability` |
| Station detail | `GET /stations/:id` | No ID validation → 500; raw Prisma error rendered |
| Battery | `GET /vehicles` → `[]` → hardcoded fallback | No empty state |
| Dashboard | none | Entirely static |
| SOS | `POST /sos` → in-memory Map | UI fabricates dispatch lifecycle; public endpoint |
| Copilot | Drawer → `POST /copilot/query` → Gemini | Hardcoded corridor context and SOC; reachability decided by the LLM |
| Expenses | Drawer → `/trips/:id/expenses` (public) | IDOR: anyone can read/add/delete any trip's expenses (in-memory) |
| Geocoding | Planner → **browser → Photon (komoot) / Ola Places (key in URL)** | Violates "no browser calls to providers" |
| Health | `GET /health` | 1.5 s probe → false "unreachable"; always `status: UP` |
| Backend features without UI | canonical `chargingNotice`/`charging` section, `planningPolicy`, `energyAssessment`, `GET /trips/:tripId`, weather `UNAVAILABLE` contract | Built, not consumed by a working page |

---

## 7. Mock / Fake Data Classification

| Location | Content | Class |
|---|---|---|
| `frontend/src/app/(dashboard)/stations/page.tsx` (`FALLBACK_STATIONS`, `getDynamicFallback`) | Branded stations, bays free, tariffs, ratings | **PRODUCTION RISK** |
| `frontend/src/app/(dashboard)/sos/page.tsx` | Technician, van, ETA lifecycle, random incident ID | **PRODUCTION RISK (safety)** |
| `backend/src/services/copilot.service.ts` system prompt | Mumbai→Pune highlights incl. charger; 40.5 kWh; 88 km/h | **PRODUCTION RISK** |
| `frontend/src/app/(dashboard)/dashboard/page.tsx` | Vehicle, SOH, savings, trips, safety score, weather, charger | **PRODUCTION RISK** |
| `frontend/src/app/(dashboard)/battery/page.tsx` (`FALLBACK_*`) | Vehicle + full SOH dataset | **PRODUCTION RISK** |
| `frontend/src/app/(dashboard)/routes/planner/page.tsx` `DEFAULT_VEHICLES` | Demo-seed UUIDs | **PRODUCTION RISK** (breaks planning) |
| `frontend/src/app/trips/[id]/page.tsx` fallback origin/dest | BKC → Hinjewadi | **PRODUCTION RISK** |
| `frontend/src/app/trips/[id]/summary/page.tsx` + summary endpoint | Completion certificate, elevation/regen | **PRODUCTION RISK** |
| `frontend/src/app/trips/[id]/live/page.tsx` | Sim toggle, 85% SOC, default position | **PRODUCTION RISK** |
| `frontend/src/components/wizard/StepRoute.tsx` presets | 4 corridors (one wrong coordinate) | EXPLICIT DEMO (unlabelled) |
| Landing components, login demo card, `LandingNavbar`, `DemoAccountSwitcher` | Marketing stats, testimonial, guarantees, demo access | **PRODUCTION RISK** |
| `frontend/src/providers/AuthProvider.tsx` `DEMO_CREDENTIALS` + demo password | Client-bundled demo login (B2B roles) | **PRODUCTION RISK** |
| `backend/src/services/safety.service.ts` | Seed factors → numeric score | **PRODUCTION RISK** |
| `backend/src/db/seed-places.ts` / places service | Curated places with unsourced ratings/cleanliness | UNKNOWN provenance (curated) |
| `backend/src/services/sos.service.ts` helplines | Real national numbers, unsourced | SAFE-ish, needs `DATA-SOURCES.md` |
| `backend/src/controllers/trip.controller.ts` demo trips | Gated by `DEMO_MODE` (off) | EXPLICIT DEMO (correctly gated) |
| `backend/src/domain/routing/topographic-synthesizer.ts` | Terrain heuristic | EXPLICIT (labelled `terrain: MODELLED`) |
| `*.test.ts`, `__fixtures__` | Test data | SAFE TEST DATA |

---

## 8. Architecture Compliance (current docs only)

| Rule (source) | Status | Evidence |
|---|---|---|
| Unknown stays UNKNOWN (CLAUDE #1, ARCH §2, PAGES §7–8) | **VIOLATED (UI)** / OK (backend) | Fabricated stations, SOS, dashboard, battery, safety scores; backend weather/charging honest |
| AI does not own deterministic truth (CLAUDE #2, ARCH §16) | **VIOLATED (Copilot)** / OK (itinerary boundary) | Copilot asserts reachability and charger facts |
| Core planning works without the LLM (CLAUDE #2) | OK (backend) / **BROKEN (UI)** | Deterministic itinerary returned; UI flow fails for non-AI reasons |
| Providers via backend adapters; no browser provider calls (CLAUDE #3, PAGES §11.4) | **VIOLATED** | Photon + Ola Places from the browser |
| No fabricated geometry (CLAUDE #4) | OK | Route unavailable shown honestly |
| REST/DB authoritative over realtime (CLAUDE #5) | NOT VERIFIED | Sockets unauthenticated; HUD state local |
| Local lock is not a reservation (CLAUDE #6, PAGES §7.3) | **VIOLATED (copy)** | "Guaranteed", "Lock 30-Min Slot", "bay locked" |
| Ownership on every protected resource (ARCH §30) | **VIOLATED** | Public expenses/SOS; no frontend guard; optional-auth trip complete |
| Rate limits (ARCH §32) | **MISSING** | none |
| Health reflects degradation (ARCH §33–34) | **VIOLATED** | "UP" with DB "unreachable" |
| Traveler-only roles; B2B deferred (ARCH §30, PAGES §9) | **VIOLATED** | B2B pages public; demo role switcher |
| Canonical pages and navigation (PAGES §2–5) | **NOT IMPLEMENTED** | 8 canonical routes 404; legacy nav |
| Four states per page (PAGES §11.1) | **PARTIAL** | No stale/offline states; raw errors |
| No simulated GPS in production (PAGES §6.3) | **VIOLATED** | Sim toggle in HUD |
| No fabricated emergency confirmations (PAGES §6.6) | **VIOLATED** | SOS dispatch theatre |
| No numeric safety score without a source (PAGES §7.5) | **VIOLATED** | 56/68/93/94 scores |
| Data sources documented (DATA-SOURCES.md) | **MISSING** | 0-byte file |

---

## 9. Feature Matrix

| Feature | UI | Backend | API Connected | Actually Tested | Works | Partial | Broken | Mock | Priority |
|---|---|---|---|---|---|---|---|---|---|
| Landing | Yes (legacy) | n/a | n/a | Yes | | | | **Yes** | P1 |
| Login (invalid creds) | Yes | Yes | Yes | Yes | **Yes** | | | | — |
| Demo login | Yes | Yes | Yes | Yes | | | **Yes** | Yes | P1 |
| Register / logout / session | Yes | Yes | Yes | No (BLOCKED) | | | | | P1 |
| Route guard | No | n/a | n/a | Yes | | | **Yes** | | P0 |
| Onboarding | No | No | No | Yes (404) | | | | | P1 |
| Dashboard | Yes | No | **No** | Yes | | | | **Yes** | P1 |
| Vehicle CRUD | No | No | No | Yes | | | | | P1 |
| My Trips | No | Partial (auth) | No | Yes (404) | | | | | P1 |
| Plan Trip wizard | Yes | Yes | Partial | Yes | | | **Yes** | Partial | P0 |
| Route Planner | Yes | Yes | Yes | Yes | | | **Yes** | | P0 |
| Routing (backend) | — | Yes | — | Yes (API) | **Yes** | | | | — |
| Energy/SOC | Partial | Yes | Yes | Yes (API) | | **Yes** | (BUG-009) | | P1 |
| Charging planner | Unreachable | Yes | Yes | Yes (API) | Honest | **Yes** | | | P1 |
| Trip Results | Yes | Yes | Wrong source | Yes | | | **Yes** | | P0 |
| AI itinerary | n/a | Yes | Yes | Yes (API) | Fallback | **Yes** | | | P2 |
| Places | Inside planner | Seed | Yes | Yes | | Yes | | Curated | P2 |
| Weather | Contradictory | Yes | Yes | Yes | Backend | **Yes** | | UI | P2 |
| Safety | Yes | Seed | Yes | Yes | | | | **Yes** | P1 |
| Live Trip | Yes | Partial | Yes | Partial | | **Yes** | | Sim | P2 |
| AI Copilot | Drawer | Yes | Yes | Yes | | | **Yes** | Context | P0 |
| Profile | No | No | No | Yes (404) | | | | | P1 |
| Charging Explorer | Yes | Yes (empty) | Yes | Yes | | | | **Yes** | P0 |
| Charger Details | Yes | Yes | Yes | Yes | | | **Yes** | | P1 |
| Slot booking | Yes | Yes | Yes | Partial | | | **Yes** | | P2 |
| Battery | Yes | Partial | Yes | Yes | | | | **Yes** | P1 |
| SOS | Yes | In-memory | Yes | Code + UI (not pressed) | | | | **Yes** | **P0** |
| Post-trip summary | Yes | Yes | Yes | Yes | | | | **Yes** | P1 |
| Expenses | Drawer | In-memory, public | Yes | API | | Partial | | | P1 (authz) |
| Admin / Fleet (deferred) | Yes | Yes | Yes | Yes | | | | Yes | P2 |
| Health endpoint | n/a | Yes | Yes | Yes | | | **Yes** | | P2 |

---

## 10. Failure Matrix

| Feature | Happy Path | Loading | Error | Empty | Refresh | Direct URL | Mobile | Result |
|---|---|---|---|---|---|---|---|---|
| Landing | Renders | n/a | n/a | n/a | OK | OK | Not inspected | MOCK |
| Login | Invalid creds OK; demo FAIL | Button state | OK (message) | Native required | OK | OK | Not inspected | PARTIAL |
| Dashboard | Static content | n/a | n/a | **No empty state** | Same static | Public (no guard) | Renders; FAB overlaps nav | MOCK |
| Plan wizard | **FAIL** (coords / 404) | Generate → navigates | "Route unavailable" | n/a | State persists (localStorage) | OK | Not inspected | BROKEN |
| Route Planner | **FAIL** (vehicle 404) | — | "Route unavailable" (raw msg) | — | — | OK | Not inspected | BROKEN |
| Trip Results | **FAIL** (default trip, BUG-009) | Skeleton | Raw validation msg | n/a | Re-plans | Any id → default | Not inspected | BROKEN |
| Charging Explorer | Fabricated list | Skeleton | Falls back to fabricated | **Fabricated instead of empty** | Same | OK | Not inspected | MOCK |
| Charger Details | **FAIL** 500 | — | Raw Prisma error | — | Same | 500 | Not inspected | BROKEN |
| Battery | Fallback data | — | Falls back | **No empty state** | Same | OK | Not inspected | MOCK |
| Live Trip | Route unavailable (honest) | — | Honest | n/a | Same | Demo 404 | Not inspected | PARTIAL |
| Copilot | Answers (hallucinated) | Thinking state | NOT VERIFIED | Suggested prompts | n/a | n/a | FAB overlaps nav | BROKEN |
| SOS | NOT PRESSED (fabricated by code) | Locating state | Fabricates on failure | n/a | — | OK | Not inspected | MOCK |
| Summary | Fabricated | — | — | — | Same | OK | Not inspected | MOCK |
| Weather (API) | UNAVAILABLE (correct) | — | — | — | — | — | — | WORKING |
| Places (API) | Curated list | — | — | NOT VERIFIED | — | — | — | PARTIAL |

---

## 11. Bug Register

> Severity: **P0** critical/security/data-integrity/core failure · **P1** major functionality or architecture violation · **P2** important partial failure / major UX · **P3** minor.

### BUG-001 — SOS fabricates an emergency dispatch
- **Severity:** P0
- **Feature / Page:** SOS / `/sos` (also Live Trip SOS, Landing, Dashboard)
- **Steps to reproduce:** Open `/sos` and read the page. Code path: `frontend/src/app/(dashboard)/sos/page.tsx:155–195`.
- **Expected:** Show official helplines. Show only real dispatch state. Never claim help is coming without provider confirmation (`PAGES.md` §6.6).
- **Actual:**
  - "3-Minute SLA Dispatch Guarantee", "rescue fleet on standby", "Call Hotline: 1800-SAFAR-AI".
  - After dispatch: named technician and van, scripted OPEN→ASSIGNED→EN_ROUTE with ETA 12→10→7.
  - On network failure: a random `SOS-xxxxxx` ID with the same countdown.
  - Backend: in-memory `BROADCAST`, no provider.
- **Evidence:** Page text captured; code lines above; `backend/src/services/sos.service.ts:40,83`.
- **Likely root cause:** Legacy v2 feature never migrated.
- **Architecture impact:** Violates ARCH §20, PAGES §6.6, CLAUDE #1.
- **UX impact:** A stranded user believes help is en route.
- **Recommended fix:** Immediately remove the dispatch simulation and SLA/hotline copy. Show only verified helplines (record them in `DATA-SOURCES.md`). Persist incidents with honest states.

### BUG-002 — Charging Explorer fabricates stations and availability
- **Severity:** P0
- **Feature / Page:** Charging Explorer / `/stations`; Dashboard charger card
- **Steps to reproduce:** Open `/stations` while `GET /stations` returns `[]` (current DB).
- **Expected:** Empty state "No compatible charger was found…" (PAGES §7.7). Never synthesize stations (PAGES §5.9).
- **Actual:**
  - 5 invented branded stations, "4/6 Bays Free", tariffs, ratings, "Lock 30-Min Slot".
  - Header "LIVE POSTGIS … SOCKET.IO STREAM", "20 Known Free Bays".
- **Evidence:** `stations/page.tsx:14–30, 120–240` (`FALLBACK_STATIONS`, `getDynamicFallback`, `.catch(() => dynamicFallback)`).
- **Likely root cause:** The legacy fallback was kept; the canonical `availability` field is ignored by the UI.
- **Architecture impact:** Violates CLAUDE #1/#6, ARCH §10, RULES §5.
- **UX impact:** Drivers may route to non-existent chargers.
- **Recommended fix:** Delete the client fallbacks. Render canonical `availability`/`provenance`. Add empty, outage and unknown states.

### BUG-003 — AI Copilot asserts fabricated charger and reachability facts
- **Severity:** P0
- **Feature / Page:** AI Copilot / global drawer, `POST /copilot/query`
- **Steps to reproduce:**
  1. Open the drawer on `/dashboard`.
  2. Click "Range to Destination".
  3. Or POST a query about the next charger.
- **Expected:** Answer only from validated structured facts; "I don't have current data" otherwise (PAGES §5.15).
- **Actual:**
  - "you can easily reach your destination without charging" (no trip).
  - "next DC fast charger … Lonavala Food Mall … Tata Power 60kW" (DB has 0 stations), with `actionType: REROUTE_CHARGER`.
- **Evidence:**
  - `backend/src/services/copilot.service.ts:179–190`: a hardcoded corridor in the system prompt, a hardcoded 40.5 kWh range formula and a default speed of 88 km/h.
  - `FloatingCoPilotButton` passes `currentSocPercent={80}`.
- **Likely root cause:** Legacy prompt template.
- **Architecture impact:** Violates CLAUDE #2, ARCH §2/§16, RULES §4.
- **UX impact:** Safety-relevant hallucinations.
- **Recommended fix:** Remove the hardcoded context. Feed only trip/plan facts from the backend. Return cards for facts; refuse reachability answers without a plan. Require auth and rate-limit.

### BUG-004 — Plan wizard keeps old coordinates when the user types a new place
- **Severity:** P0 (data integrity)
- **Feature / Page:** Plan Trip / `/trips/plan` step 2
- **Steps to reproduce:**
  1. Step 2: replace the Destination with "Mysuru".
  2. Observe "Lat: 15.299, Lng: 74.124" unchanged.
  3. Continue and generate.
- **Expected:** Backend geocoding with explicit selection, or a validation error.
- **Actual:** The name changes; the coordinates stay (`StepRoute.tsx:114–125`). No suggestions, no request. The trip would be planned to the previous coordinates under the new name.
- **Evidence:** Browser evaluation of the input and coordinates.
- **Likely root cause:** The free-text handler updates only `name`.
- **Architecture impact:** Route facts no longer match the user's intent.
- **UX impact:** Silent wrong-destination plans.
- **Recommended fix:** Backend place search, with required selection before continuing.

### BUG-005 — Route Planner cannot plan any route (hardcoded demo vehicle IDs)
- **Severity:** P0 (core flow)
- **Feature / Page:** Route Planner `/routes/planner` (and wizard "Generate")
- **Steps to reproduce:** Complete the wizard → "Generate AI Journey".
- **Expected:** A plan using the user's vehicle facts, or explicit vehicle facts.
- **Actual:** `POST /routes/plan` → **404 "Vehicle with id 11111111-1111-1111-1111-111111111111 not found"** → "Route unavailable".
- **Evidence:** Network log; `routes/planner/page.tsx:176` (`DEFAULT_VEHICLES` = demo seed UUIDs `1111…`, `2222…`, `3333…`); `route.service.ts:46–58`.
- **Likely root cause:** The planner depends on `seed.demo.ts` rows that don't exist in this DB.
- **Architecture impact:** Violates PAGES §5.5 ("no fallback to a default vehicle").
- **UX impact:** No user can plan through the main flow.
- **Recommended fix:** Send explicit vehicle facts (as `itinerary/plan` does) or require a real garage vehicle. Remove the seed IDs from the client.

### BUG-006 — No frontend route protection; private-looking pages render to anyone
- **Severity:** P0 (security/trust)
- **Feature / Page:** All protected surfaces
- **Steps to reproduce:** While signed out, open `/dashboard`, `/battery`, `/admin/stations`, `/fleet/battery`.
- **Expected:** Redirect to `/login` (PAGES §3.3).
- **Actual:** Full pages render. The dashboard greets "Welcome back, EV Pilot" with hardcoded "your" data.
- **Evidence:** No `middleware.ts`/`proxy.ts`; no guard in `(dashboard)/layout.tsx`.
- **Likely root cause:** Never implemented.
- **Architecture impact:** ARCH §29–30.
- **UX impact:** Confusing and misleading.
- **Recommended fix:** Add an auth gate (Next 16 proxy/middleware or layout) plus redirect-back.

### BUG-007 — Public API mutations and unauthenticated realtime (IDOR)
- **Severity:** P0 (security)
- **Feature:** Expenses, SOS, Copilot, Socket.IO, trip completion
- **Steps to reproduce:** `GET /api/v1/trips/any-trip-id/expenses` → 200 without auth. The routes file shows `POST`/`DELETE` are also public.
- **Expected:** Ownership checks on every protected resource (ARCH §30); rate limits (ARCH §32).
- **Actual:**
  - Expenses CRUD public for any `tripId`.
  - `POST/GET /sos` public.
  - `POST /copilot/query` public (Gemini cost).
  - `POST /trips/:id/complete` optional-auth.
  - Socket `join_room` / `trip:join` with no auth.
  - No rate limiting.
- **Evidence:** `backend/src/routes/*.routes.ts`; `backend/src/realtime/socket.ts:20–50`.
- **Recommended fix:** `authenticate` + ownership on these routes; socket auth middleware with room authorization; rate limits.

### BUG-008 — Invented emergency and marketing claims in production UI
- **Severity:** P0 (emergency number) / P1 (claims)
- **Feature / Page:** Landing, Login, Dashboard, Wizard, Admin
- **Actual:**
  - Dialable "1800-SAFAR-EV" (`tel:18007232738`) and "1800-SAFAR-AI".
  - "Guaranteed" slots and SLAs; "99.8% uptime"; "14,200+ chargers".
  - A fake testimonial; subscription prices without payments.
- **Expected:** PAGES §5.1 / §7.3 / §8 / ARCH §52 ("What SafarAI must never claim").
- **Recommended fix:** Replace the landing with the spec. Remove the numbers, guarantees, testimonial and pricing. Never show an unverified phone number.

### BUG-009 — EV plans fail for routes containing a very short segment
- **Severity:** P1
- **Feature:** Energy / Trip planning (`POST /itinerary/plan`, EV)
- **Steps to reproduce:** EV plan Mumbai BKC (19.0657, 72.8688) → Pune Hinjewadi (18.5913, 73.7389). Deterministic 400 every time; PETROL succeeds.
- **Expected:** A plan (sub-second segments merged or handled).
- **Actual:** `400 BAD_REQUEST: Invalid energy input: steps.59.durationMinutes (must be greater than 0 when the step has distance)`.
- **Likely root cause:** `resilient-routing-provider.ts:64` rounds `durationMinutes` to 0.01 while distance keeps 3 decimals. A sub-0.3 s segment becomes `0`, and `range-predictor.ts:118` rejects the whole input.
- **Architecture impact:** A provider-adapter artefact fails the deterministic engine. It is also reported as a client error (400) instead of a server-side failure.
- **UX impact:** Some real EV trips cannot be planned at all, including the default trip on `/trips/[id]`.
- **Recommended fix:** Merge or drop zero-duration segments before the energy engine, or round consistently. Map to a 5xx/partial-result, not 400.

### BUG-010 — Trip Results never loads a saved trip; any ID plans a hardcoded default
- **Severity:** P1
- **Feature / Page:** Trip Results `/trips/[id]`; `/trips/new` collision; `/trips/itinerary` → `/trips/active-corridor`
- **Steps to reproduce:** Open `/trips/new`, `/trips/demo` or `/trips/anything`.
- **Expected:** Load the persisted trip (`GET /trips/:tripId`), or a not-found state.
- **Actual:** Re-plans from URL params → `localStorage` → hardcoded BKC→Hinjewadi (`trips/[id]/page.tsx:68–69`). Fires `itinerary/plan` twice. Refresh re-plans.
- **Recommended fix:** Persist plans; load by ID; add a not-found state; add a real `/trips/new` route.

### BUG-011 — Dashboard is entirely hardcoded
- **Severity:** P1
- **Page:** `/dashboard`
- **Actual:** No data requests. A fixed vehicle, SOH, savings, 24 trips, safety scores, weather, and an "open bay, guaranteed reservation".
- **Expected:** PAGES §5.4 ("Hardcoded sample vehicles, trips or chargers must never appear as the user's data").
- **Recommended fix:** Build from trips/vehicle APIs, with empty states.

### BUG-012 — Battery page presents fallback data as the user's battery
- **Severity:** P1
- **Page:** `/battery`
- **Actual:** `GET /vehicles` → `[]` → `FALLBACK_VEHICLES`/`FALLBACK_BATTERY_DATA` shown as "real-time" diagnostics.
- **Expected:** Empty / insufficient-history states (PAGES §5.11).
- **Recommended fix:** Remove the fallbacks; label estimates.

### BUG-013 — Numeric safety scores and "night travel safe" without a source
- **Severity:** P1
- **Feature:** Safety (`/safety/corridor`, itinerary `safetyScore`, planner radar, dashboard)
- **Actual:** Scores 56/68/93/94 derived from seed factors and clamped (`safety.service.ts:73–88`); "Empirical … verified fraud radar".
- **Expected:** PAGES §7.5 (`LOWER_RISK`/`MODERATE`/`ELEVATED`/`UNKNOWN` with source; no numeric score without a documented source).
- **Recommended fix:** Return `UNKNOWN` until a sourced provider exists.

### BUG-014 — Post-trip "completed" certificate for a trip never driven
- **Severity:** P1
- **Page:** `/trips/[id]/summary`
- **Actual:** "JOURNEY COMPLETED", a random "OFFICIAL VERIFICATION CERTIFICATE SAFAR-ESG-…", hardcoded elevation/regen, inconsistent vehicle.
- **Expected:** PAGES §8 ("Randomly generated identifiers or certificates must not be shown as real records").
- **Recommended fix:** Show only for completed trips with recorded data; drop the certificate.

### BUG-015 — Demo login broken; demo credentials and B2B role switcher in the client bundle
- **Severity:** P1
- **Page:** Landing navbar, `/login`
- **Actual:** 401 for the demo account (not seeded). The email and password are hardcoded in `AuthProvider.tsx` (`loginAsDemoTraveler`). `DEMO_CREDENTIALS` lists FLEET_MANAGER / STATION_ADMIN / SUPPORT_STAFF.
- **Expected:** PAGES §8 / §10.1 (no demo access in production; open decision for dev-only).
- **Recommended fix:** Remove from production builds; if kept, gate behind a non-production flag with an isolated seeded user.

### BUG-016 — Health endpoint misreports and never degrades
- **Severity:** P2
- **Feature:** `GET /health`
- **Actual:**
  - The DB probe times out at 1.5 s, so it reports "unreachable (fallback mode)" while queries succeed in 0.7–4 s.
  - `status` is always `UP`.
  - Redis silently runs in memory.
- **Expected:** ARCH §33–34 (degraded must be visible; Redis required in production).
- **Recommended fix:** A realistic timeout; a `DEGRADED` status; fail fast without Redis in production.

### BUG-017 — Browser calls geocoding/places providers directly with a public key
- **Severity:** P1
- **Feature:** Route Planner search (`lib/geocoding.ts:141` Photon/Komoot; `lib/olamaps.ts:96,128` Ola Places)
- **Expected:** All place search through the SafarAI backend (ARCH §45, PAGES §5.7, §11.4).
- **Actual:** Direct browser `fetch` to `photon.komoot.io` and `api.olamaps.io` with `NEXT_PUBLIC_OLA_MAPS_API_KEY` in the URL. (The previous hardcoded fallback key is gone.)
- **Recommended fix:** A backend place-search adapter. Keep only tile access client-side, if the provider permits it.

### BUG-018 — Canonical MVP surfaces missing
- **Severity:** P1
- **Pages:** `/onboarding`, `/trips`, `/chargers`, `/chargers/[id]`, `/places`, `/places/[id]`, `/weather`, `/ai`, `/profile` (404).
- **Backend:** No vehicle CRUD, profile, preferences or emergency contacts.
- **Recommended fix:** Build per `PAGES.md` §5 in `PHASES.md` order.

### BUG-019 — Wizard cannot produce confirmed EV charging; assumed vehicle and SOC
- **Severity:** P1
- **Page:** `/trips/plan` step 5
- **Actual:** No connector input. A fixed 4-model catalog. 90% SOC and Nexon preselected. Copy guarantees "zero range anxiety" and hygiene.
- **Expected:** PAGES §5.7 step 2; DEC-049 (connector compatibility UNKNOWN unless given).
- **Recommended fix:** Vehicle step bound to the garage, with connectors, a confirmable SOC and source labels.

### BUG-020 — AI itinerary silently never used
- **Severity:** P2
- **Feature:** `itinerary/plan`
- **Actual:** 7/7 plans `generatedBy.source: DETERMINISTIC` with a key configured. The cause is not visible to the client.
- **Expected:** Visible AI status (`PAGES.md` §5.15 "AI unavailable" state); logs/metrics.
- **Recommended fix:** Surface AI status in the response/UI; investigate (model name `GEMINI_MODEL`, validation rejection or provider error) from the backend logs.

### BUG-021 — Charger Details leaks a raw ORM error and server path; no ID validation
- **Severity:** P1 (information disclosure)
- **Page:** `/stations/[id]`
- **Actual:** 500 with the Prisma invocation text and `E:\SafarAI\backend\src\repositories\station.repository.ts:43` rendered to the user.
- **Recommended fix:** Validate the UUID → 404. Sanitize 5xx messages in the error middleware and in the UI.

### BUG-022 — "Estimated cost" excludes energy/fuel
- **Severity:** P2
- **Feature:** itinerary `totalEstimatedCost`
- **Actual:** Meals + stays by budget tier only (`ai-planning.service.ts:634, 718`). EV and PETROL show the same ₹900 for Mumbai→Pune.
- **Recommended fix:** Separate energy/fuel cost (deterministic) from discretionary spend, and label each.

### BUG-023 — Live Trip shows simulation controls and unlabelled default values
- **Severity:** P1
- **Page:** `/trips/[id]/live`
- **Actual:** "🎮 Sim" toggle, 1x–10x speed, "85% SOC ~218 km", "Tracking" at the hardcoded default coordinates with no GPS fix.
- **Expected:** PAGES §6.3 / §6.7.
- **Recommended fix:** Dev-only simulation; GPS-acquiring and last-known states; SOC with its source.

### BUG-024 — Landing page is the legacy v2 page
- **Severity:** P1
- **Page:** `/`
- **Actual:** Legacy headline, sections, guarantees, stats, pricing, testimonial, demo button. See BUG-008.
- **Recommended fix:** Rebuild per PAGES §5.1 / DESIGN §10.

### BUG-025 — Root `typecheck`/`test`/`build` fail on Windows while `pnpm dev` runs
- **Severity:** P2 (DX)
- **Steps to reproduce:** With `pnpm dev` running, run `pnpm typecheck` → `@safarai/backend#db:generate` → `EPERM … query_engine-windows.dll.node`.
- **Likely root cause:** `9a8d3d8` made `typecheck`/`test`/`build` depend on `db:generate`. Prisma can't replace the engine DLL the running backend holds.
- **Recommended fix:** Make generation conditional (skip when the client is current), or document that dev must be stopped first. Do not change CI.

### BUG-026 — Copilot FAB overlaps the mobile bottom navigation; constant animation
- **Severity:** P2
- **Page:** All, at 390 px
- **Actual:** FAB y 708–764 vs nav y 759–844. The button is never "stable" (continuous animation).
- **Expected:** PAGES §3.1, §11.10; DESIGN §30 (reduced motion).

### BUG-027 — Legacy navigation and false "LIVE" indicator
- **Severity:** P2
- **Actual:** Sidebar "Horizon 404 Preview", "ESG Carbon Pass"; header "LIVE" badge while signed out; bottom nav Home/Planner/Stations/Battery/SOS.
- **Expected:** PAGES §3.1.

### BUG-028 — "Forgot password?" is dead UI
- **Severity:** P3
- **Page:** `/login`
- **Recommended fix:** Implement it, or hide it (only implemented methods may be shown, PAGES §5.2).

### BUG-029 — Deferred B2B pages public with hardcoded metrics and wrong messages
- **Severity:** P2
- **Pages:** `/admin/stations` ("99.8% Zero Fault Alerts" with 0 stations), `/fleet/battery` ("Session expired" for an anonymous visitor).
- **Recommended fix:** Hide them from production per PAGES §9.

### BUG-030 — Places carry unsourced ratings, cleanliness and "Verified" badges
- **Severity:** P2
- **Feature:** `/places/corridor`, planner place cards.
- **Recommended fix:** Provenance per place; omit unsourced ratings and hygiene claims (PAGES §5.12).

### BUG-031 — Duplicate and wasted planning requests
- **Severity:** P3
- **Actual:**
  - `itinerary/plan` fires twice per Trip Results load. In dev this may be React Strict Mode; verify in a production build.
  - The planner fetches safety and places for the hardcoded default trip before the real one.

### BUG-032 — Wizard preset coordinates wrong; static estimates
- **Severity:** P3
- **Actual:** "Panaji, Goa" uses 15.2993, 74.124 (state centroid, ~30 km off). "~550 km • 9h 10m" is static.

### BUG-033 — Documentation drift
- **Severity:** P2
- **Actual:**
  - `DATA-SOURCES.md` is empty.
  - `PAGES-MIGRATION-REPORT.md` says `PAGES.md` is empty.
  - `CLAUDE.md` "Known blocker" is already resolved.
  - Nothing documents that the user-facing app is still the v2 UI.

---

## 12. Final Product Score

| Dimension | Score |
|---|---|
| Overall Product Health | **2.5 / 10** |
| Frontend Health | **2 / 10** |
| Backend Health | **6 / 10** |
| API/Contract Health | **4 / 10** |
| Architecture Compliance | **3 / 10** (backend ≈ 6, frontend ≈ 1) |
| UX Quality | **3 / 10** |
| Feature Completeness | **2.5 / 10** |
| Production Readiness | **1 / 10** |

### What works?
- **Backend deterministic planning core:**
  - real provider routes (distance/duration/maneuvers/geometry);
  - deterministic energy;
  - an honest charging section and notice (`UNKNOWN`/`FAILED`, no invented stops);
  - a deterministic itinerary fallback without AI;
  - weather `UNAVAILABLE` when there is no provider;
  - demo trips correctly gated by `DEMO_MODE`;
  - "Route unavailable" shown honestly in Live Trip.
- **Login error handling** for invalid credentials.
- **Engineering hygiene:** typecheck, lint (0 errors), 1,100 passing tests, DB-isolated tests, CI green.

### What is broken?
- **Planning:** the end-to-end planning flow (wizard coordinates, planner vehicle 404, Trip Results default/re-plan, EV short-segment failure).
- **Other features:** demo login, charger details (500), booking flow, the Copilot (hallucinations), and the health endpoint.

### What is fake/mock?
- **The main traveler screens:** Dashboard, Battery and Landing.
- **Charging and safety:** charging stations/availability (client), safety scores, places ratings/cleanliness.
- **Trip pages:** SOS dispatch, post-trip certificate, Live Trip SOC/position/simulation.
- **The Copilot's corridor context.**

### What is disconnected?
- **Built in the backend, no working page:**
  - the canonical charging UI (built, but unreachable because Trip Results fails first);
  - `GET /trips/:tripId` (unused);
  - `planningPolicy` / `energyAssessment` (not surfaced in a working page).
- **Built in the UI, no backend:** vehicle garage, profile, onboarding, My Trips.

### What is outdated?
- **The entire frontend:** v2 landing, 5-step wizard, legacy routes (`/stations`, `/routes/planner`, `/trips/plan`), legacy navigation, legacy design language and copy.
- **Status docs:** `PAGES-MIGRATION-REPORT.md` and the `CLAUDE.md` blocker note.

### What violates the architecture?
- **Fabrication and AI:** fabrication in the UI (#1), the Copilot owning facts (#2), browser provider calls (#3), "local lock" copy as reservation (#6).
- **Security:** missing ownership/auth and rate limits, health not reflecting degradation.
- **Product scope:** B2B surfaces exposed, simulated GPS, numeric safety scores, fabricated emergency confirmation.

### What should be fixed first?
1. **Stop the lies:**
   - SOS dispatch theatre and invented hotlines;
   - client-fabricated stations;
   - the Copilot hardcoded context;
   - dashboard/battery hardcoded "user data";
   - landing guarantees and stats.
2. **Close the security holes:** public expenses/SOS/copilot/socket, frontend auth gate, raw error leakage.
3. **Restore one working planning path:** geocoded inputs → explicit vehicle facts → `itinerary/plan` → persisted trip → Trip Results by ID. Fix BUG-009.

### What should NOT be touched yet?
- The backend deterministic core: routing boundary, energy engine, charging planner/notice, AI narrative boundary, the canonical TripPlan contracts in `packages/types`. Only targeted bug fixes (BUG-009).
- Prisma schema and migrations.
- CI configuration and test isolation.
- Deferred surfaces (journal, expenses page, fleet, admin): hide them; do not build them.

### If this exact version were released today, what would fail first?
A user would hit fabricated data immediately: a dashboard that isn't theirs, chargers that don't exist, guaranteed slots that lead to "Station Not Found". The first attempt to plan a trip fails ("Vehicle … not found"). The most dangerous failure would be an **SOS in a real emergency**, which shows a technician and ETA while nobody is dispatched, and a Copilot telling a driver they can reach their destination without charging.

---

## 13. Prioritized Roadmap (recommendation only; nothing implemented)

**P0 — Critical correctness/security (containment, small, mostly deletions)**
1. **SOS:** remove simulated dispatch, SLA and hotlines; verified helplines only; record sources in `DATA-SOURCES.md` (BUG-001, BUG-008).
2. **Charging Explorer:**
   - remove client station fallbacks;
   - render canonical availability/provenance;
   - real empty state (BUG-002).
3. **Copilot:** remove the hardcoded corridor/SOC/range context; facts only from plan data; auth + rate limit (BUG-003, BUG-007).
4. **Security:**
   - frontend auth gate;
   - auth + ownership on expenses/SOS/trip-complete;
   - socket auth;
   - rate limits;
   - sanitize 5xx messages (BUG-006, BUG-007, BUG-021).
5. **Remove "your data" fabrication** from Dashboard and Battery, plus the landing claims (BUG-008, BUG-011, BUG-012, BUG-024 minimum: copy and claims).

**P1 — Trip planning / charging correctness (backend contract fixes)**
6. Fix BUG-009 (segment rounding); map provider/data failures to non-400.
7. One canonical planning path: backend place search (BUG-004, BUG-017) → explicit vehicle facts incl. connectors (BUG-005, BUG-019) → persisted trip → `/trips/[id]` loads by ID (BUG-010).
8. Safety → `UNKNOWN` levels without numeric scores (BUG-013). Cost split energy vs spend (BUG-022).

**P1 — Core product surfaces**
9. Vehicle garage (API + UI), My Trips (`/trips`), Profile, Onboarding, per `PAGES.md` §5 and `PHASES.md` Phase 2 (BUG-018).
10. Canonical `/chargers` and `/chargers/[id]` on the real (currently empty) station platform. Station ingestion (OCM key absent) is a data-platform prerequisite.

**P2 — Live Trip / realtime**
11. Remove Sim from production; GPS model and states; REST-authoritative recovery; authenticated sockets (BUG-023).

**P2 — Major UX redesign**
12. Replace the legacy shell, navigation and landing with `DESIGN.md`; mobile nav and FAB placement; four states on every page; provenance UI (BUG-026, BUG-027, BUG-029).

**P2 — AI / Copilot**
13. Make AI itinerary status visible and diagnose the silent fallback (BUG-020); `/ai` page; structured fact cards.

**P3 — Visual polish / cleanup**
14. Dead UI (BUG-028), preset coordinates (BUG-032), duplicate requests (BUG-031), doc drift (BUG-033), the root-gate DX issue (BUG-025).

---

## 14. Coverage and Limits (honest)

| Area | Status |
|---|---|
| Authenticated flows (valid login, logout, refresh rotation, My Trips, save trip, bookings, `/auth/me`) | **BLOCKED** — demo user absent; registering would write to the shared Neon DB |
| Register, save trip, booking, SOS submit, admin create station, trip complete | **NOT VERIFIED — writes deliberately avoided** (SOS behaviour verified from code) |
| Realtime sockets, reconnect, live GPS | **NOT VERIFIED** |
| Successful AI itinerary output and its runtime guards | **NOT VERIFIED** (AI never produced output; guards covered by unit tests only) |
| Offline/stale behaviour | **NOT VERIFIED** (no offline mode implemented) |
| Mobile layout | Inspected on Dashboard only (390 px); other pages NOT VERIFIED on mobile |
| `pnpm build` | Not re-run (would disturb your running dev server); passed on this HEAD earlier the same day |

**Evidence locations (untracked, outside the tracked tree):**
- `.playwright-mcp/`: page snapshots, console logs, `audit-dashboard-desktop.png`, `audit-dashboard-mobile.png`.
- Session scratchpad `audit/`: API response captures, gate logs.

**REPORT WRITTEN AS AN UNTRACKED FILE** (`AUDIT/SAFARAI-FULL-PRODUCT-AUDIT.md`). No tracked project state was modified. Nothing was committed or pushed.
