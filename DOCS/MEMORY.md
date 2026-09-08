# SafarAI — Persistent Project Memory

**Last Updated:** 2026-09-04  
**Project Phase:** Phase 0, 1 & 2 Completed | Phase 3 (Dual Intelligence Domain Services) Active  
**Platform Scope:** Consumer-First Dual-Engine Journey Platform (`SafarAI`)  
**Location:** `/DOCS/MEMORY.md`  

---

## 1. Decisions Log

* **[2026-08-21] DEC-001 (Architecture):** Adopted pnpm workspace monorepo with Turborepo (`/frontend`, `/backend`, `/packages/types`, `/packages/config`, `/DOCS`) to enforce strict type-safe boundaries and parallel build caching.
* **[2026-08-21] DEC-002 (Language Standard):** Standardized on 100% TypeScript with `strict: true` across all packages; zero JavaScript files and zero untyped `any` allowances.
* **[2026-08-21] DEC-003 (Database & Spatial Indexing):** Selected PostgreSQL 16 with PostGIS extension enabled, storing coordinates as `geography(Point, 4326)` with GiST spatial indices for high-performance sub-50ms radius queries.
* **[2026-08-21] DEC-004 (ORM Layer):** Selected Prisma ORM for relational queries, combined with `$queryRaw` parameterized SQL for PostGIS native functions (`ST_DWithin`, `ST_Distance`).
* **[2026-08-21] DEC-005 (Prediction Engine Design):** Implemented `RangePredictor` and `SohEstimator` as pure-TypeScript deterministic mathematical engines inside `backend/src/domain/prediction/` with 100% transparent, explainable physics formulas.
* **[2026-08-21] DEC-006 (Authentication & Token Security):** Implemented dual-token architecture: 15-minute in-memory JWT access token and 7-day httpOnly Secure SameSite=Strict refresh token rotated with Redis denylist invalidation.
* **[2026-08-21] DEC-011 (Dual-Coordinate PostGIS Pattern):** Stored explicit `latitude` / `longitude` float columns synchronized via trigger to `location geography(Point, 4326)` to eliminate Prisma WKB binary parsing issues while preserving native PostGIS GiST index performance.
* **[2026-08-21] DEC-012 (3-Tier Resilient Routing Provider):** Created fallback pipeline (Redis $\rightarrow$ OSRM/Open-Elevation $\rightarrow$ Topographic Synthesizer) to prevent 500 errors during API rate limits and enable 100% offline development.
* **[2026-08-24] DEC-018 (Design System & UI Architecture):** Adopted Aero-Origami, Neo-Brutalist & Glassmorphic Travel visual identity with high-contrast borders (`border-2 border-slate-900`), tactile drop shadows (`shadow-neo-lg`), and frosted glass panels (`backdrop-blur-xl`).
* **[2026-08-24] DEC-019 (Charging Station Locator & Slot Reservation):** Implemented PostGIS spatial radius calculations, multi-criteria connector/power filtering, 30-minute interval visual availability grid, atomic transactional booking prevention of double reservations, and Socket.io real-time occupancy broadcast.
* **[2026-08-24] DEC-020 (Predictive Battery Health & SOH Degradation Analytics):** Implemented deterministic electrochemical battery aging models (cycle aging, DC fast-charging stress, thermal exposure, calendar dwell), Recharts 8-year warranty degradation forecast (vs 70% threshold), and personalized AI preservation coaching.
* **[2026-09-03] DEC-022 (Consumer-First Strategic Pivot & Role De-cluttering):** Deprecated premature B2B back-office role selectors (`DRIVER`, `FLEET_MANAGER`, `STATION_ADMIN`, `SUPPORT_STAFF`) from the consumer login and registration screens. Unified traveler experience under a single `TRAVELER` persona, deferring commercial fleet and CPO admin to an isolated `/enterprise` module in future phases.
* **[2026-09-03] DEC-023 (Dual-Journey Engine Architecture):** Restructured platform around two complementary travel modes: (1) `⚡ Electric Odyssey (EV)` with physics range engine, elevation profiles, and corridor charging stops, and (2) `🚗 Scenic Explorer (Petrol / Tourist)` with authentic highway food, verified stays, and scenic routing.
* **[2026-09-03] DEC-024 (Dynamic Weather-Aware Itinerary Reordering):** Engineered weather forecasting integration to automatically detect rain or extreme heat along the travel corridor and dynamically swap outdoor visits with indoor cultural/café activities.
* **[2026-09-03] DEC-025 (Women Safety & Local Scam Radar):** Established localized safety index scoring and real-time advisory alerts for tourist scams (e.g. unmetered taxi touts, fake detour booths) to protect solo and women travelers.
* **[2026-09-03] DEC-026 (Universal 5-Step Trip Intent Wizard):** Replaced fragmented search bars with an animated 5-step wizard capturing origin/destination, multi-day dates, group dynamics, budget tier, food/interests, and vehicle parameters.
* **[2026-09-03] DEC-027 (SSR Dynamic Encapsulation & Hydration Guarantee):** Enforced dynamic SSR encapsulation (`ssr: false` + loading skeleton) for all Leaflet and interactive map widgets, guaranteeing zero hydration mismatch errors.
* **[2026-09-03] DEC-028 (Shared Live-Trip Co-Pilot HUD):** Consolidated in-trip utilities into a single high-contrast in-car HUD featuring turn-by-turn navigation, radial SOC/speed gauges, multilingual AI assistant, one-tap emergency SOS, and shared trip expense splitting.
* **[2026-09-04] DEC-029 (Continuous Living Memory & Documentation Protocol):** Established mandatory protocol requiring that after every completed or semi-completed task, `/DOCS/MEMORY.md` and `/DOCS/PHASES.md` are immediately synchronized with current state, deliverables verified, and next atomic actions to prevent project drift.
* **[2026-09-04] DEC-030 (Frontend & Backend Zero-Diagnostic Gate):** Resolved all workspace diagnostics across frontend and backend. Frontend now passes full Turbopack `next build` (14/14 routes) and `tsc --noEmit` with 0 errors. Backend health check hardened with 1.5s timeout race against Prisma query for swift in-memory fallback, achieving 32/32 passing tests.
* **[2026-09-04] DEC-031 (Micro-Task Execution & Map Click Architecture):** Defined 4 atomic micro-tasks for Sub-Phase 3A.3 (Map Click-to-Select, Ola Maps Provider Adapter, PostGIS Corridor Station Optimizer with BMS Taper, and Automated Zero-Error Verification Gate) ensuring zero regressions before unlocking Sub-Phase 3B.
* **[2026-09-05] DEC-032 (Leaflet Lifecycle & Container Initialization Defense):** Resolved React-Leaflet "Map container is already initialized" console error across `LeafletRouteMap` and `StationLocatorMap`. Configured `next.config.mjs` with `reactStrictMode: false` to eliminate React 18 dev-mode double-mount collisions, assigned unique stable container IDs and `key` props to `<MapContainer>`, and added unmount cleanup clearing `_leaflet_id` on container DOM nodes.
* **[2026-09-05] DEC-033 (Ola Maps Routing Adapter & Polyline Decoder):** Implemented `OlaMapsClient` in `backend/src/domain/routing/ola-maps-client.ts` as Tier 1 routing provider before OSRM. Decodes Google/Ola encoded polylines, standardizes turn-by-turn steps, and handles zero-API-key and timeout conditions seamlessly (37/37 backend tests pass).
* **[2026-09-05] DEC-034 (Live Browser Parameter Verification & Zero-Error Gate):** Verified full Route Planner parameters in live browser test (`http://localhost:3000/routes/planner`). Validated corridor presets, EV model selection (Tata Nexon EV -> Hyundai Ioniq 5), starting SOC slider (35%), extreme ambient temperature (45°C), AC active load, passenger & cargo payload (425 kg), interactive map pin selection (`Pick Start` / `Pick Destination`), elevation climb chart, and granular physical energy breakdown. Verified 0 console errors and 0 map container initialization conflicts. Captured video recording (`test_route_parameters_1788552300028.webp`) and 7 validation screenshots.
* **[2026-09-08] DEC-035 (PostGIS Polyline Buffer & Non-Linear BMS Charging Taper Integration):** Implemented `CorridorFinder` with parameterized PostGIS `ST_DWithin` spatial buffer query along the route polyline with 1.5s timeout race against in-memory Haversine fallback. Implemented two-stage non-linear BMS charging taper curve (bulk phase up to 60%, 1.35x taper penalty from 60% to 80%, and +5 min handshake overhead) and dynamic multi-stop insertion whenever arrival SOC drops below 15%. All 45/45 backend test suites pass with 0 TypeScript errors.
* **[2026-09-09] DEC-036 (Dynamic Location Search, Autocomplete & Navigation De-cluttering):** Resolved static UI limitation in `/routes/planner` by introducing a dynamic Origin & Destination search bar with autocomplete suggestions for 18+ major Indian hubs, a one-tap swap button, and compact quick corridor pills. Cleaned up dead sidebar links (`/community` and `/trips`) and enforced Priority 1 Mobile-First zero-tolerance standards (verified in live browser at 390px with 0 errors).

---

## 2. Current Project State & Execution Status

| Sub-Phase | Description | Status | Verification & Deliverables |
| :--- | :--- | :--- | :--- |
| **Phase 0** | Monorepo Foundation, DB/PostGIS, Types & Seeders | **COMPLETED** | Turborepo, Prisma schema, PostGIS GiST index, RangePredictor math unit tests passing |
| **Sub-Phase 1A** | Clean Consumer Auth Backend (Single TRAVELER Identity) | **COMPLETED** | `TRAVELER` enum added, registerRequestSchema defaults to TRAVELER, seed updated |
| **Sub-Phase 1B** | Sleek Consumer Login & 1-Click Demo Explorer | **COMPLETED** | B2B role switchers removed, 1-Click Demo Explorer card active, responsive registration |
| **Sub-Phase 2A** | Common Trip Setup Wizard UI (Origin, Dates, Group, Budget) | **COMPLETED** | 5-step animated wizard form with place geocoding, corridor quick-picks & LocalStorage sync |
| **Sub-Phase 2B** | Mode Parameter Selectors (EV Specs vs Petrol/Scenic) | **COMPLETED** | Visual toggle between Electric Odyssey & Scenic Explorer, EV battery specs & petrol mileage, trip intent session cache |
* **[2026-09-09] DEC-037 (Tourism, Food & Stays Discovery Engine & Strict Dietary Guarantees):** Implemented the Tourism, Food & Stays Discovery Service (`places.service.ts`, `seed-places.ts`, `CorridorPlacesCard.tsx`) providing authentic highway dhabas, verified family restaurants, iconic scenic viewpoints, and heritage stays along travel corridors. Features Haversine cross-track corridor proximity (15-25 km buffer), sequential origin-to-destination ordering, strict `PURE_VEG` and `JAIN_FRIENDLY` dietary filtering, on-site EV charger detection, and verified 4.0+ clean washroom guarantees. All 52/52 backend tests pass with 0 errors.
* **[2026-09-09] DEC-038 (Women Safety & Local Scam Radar Integration):** Implemented the Women Safety & Local Scam Radar Service (`safety.service.ts`, `seed-safety.ts`, `SafetyRadarBadge.tsx`). Calculates empirical corridor safety indices (0-100), lighting scores, patrol frequency, and 24/7 emergency response times. Integrates verified 24/7 safe-haven networks (CCTV monitored toll plazas, highway police posts), contextual real-time highway fraud alerts (puncture extortion on ghats, fake FASTag booths), and 1-tap instant national emergency dialers (112, 1091 Women Helpline, 1033 NHAI). All 57/57 backend tests pass with 0 errors.

---

## 2. Current Project State & Execution Status

| Sub-Phase | Description | Status | Verification & Deliverables |
| :--- | :--- | :--- | :--- |
| **Phase 0** | Monorepo Foundation, DB/PostGIS, Types & Seeders | **COMPLETED** | Turborepo, Prisma schema, PostGIS GiST index, RangePredictor math unit tests passing |
| **Sub-Phase 1A** | Clean Consumer Auth Backend (Single TRAVELER Identity) | **COMPLETED** | `TRAVELER` enum added, registerRequestSchema defaults to TRAVELER, seed updated |
| **Sub-Phase 1B** | Sleek Consumer Login & 1-Click Demo Explorer | **COMPLETED** | B2B role switchers removed, 1-Click Demo Explorer card active, responsive registration |
| **Sub-Phase 2A** | Common Trip Setup Wizard UI (Origin, Dates, Group, Budget) | **COMPLETED** | 5-step animated wizard form with place geocoding, corridor quick-picks & LocalStorage sync |
| **Sub-Phase 2B** | Mode Parameter Selectors (EV Specs vs Petrol/Scenic) | **COMPLETED** | Visual toggle between Electric Odyssey & Scenic Explorer, EV battery specs & petrol mileage, trip intent session cache |
| **Sub-Phase 3A** | EV Physics Engine & Corridor Charging Optimizer | **COMPLETED** | • **3A.1 (Physics Math & Route Simulation):** `COMPLETED`.<br>• **3A.2 (Intent Session Bridge):** `COMPLETED`.<br>• **3A.3.1 (Map Click-to-Select):** `COMPLETED`.<br>• **3A.3.2 (Ola Maps Routing Adapter):** `COMPLETED`.<br>• **3A.3.3 (PostGIS Corridor Station Query & BMS Taper):** `COMPLETED` (45/45 tests pass). |
| **Sub-Phase 3B** | Tourism, Food & Stays Discovery Service | **COMPLETED** | Curated highway dhabas, verified hotels, scenic stops (`places.service.ts`, `seed-places.ts`, `CorridorPlacesCard.tsx`, 52/52 tests pass). |
| **Sub-Phase 3C** | Women Safety & Local Tourist Scam Radar | **COMPLETED** | Safety index score, safe havens, scam alerts, emergency dialers (`safety.service.ts`, `seed-safety.ts`, `SafetyRadarBadge.tsx`, 57/57 tests pass). |
| **Sub-Phase 4A** | AI Prompt Orchestration & Weather Dynamic Swaps | **ACTIVE NEXT** | LLM prompt synthesis with OpenWeather rain reordering (`ai-planning.service.ts`, `weather.service.ts`) |
| **Sub-Phase 4B** | Multi-Day Interactive Itinerary UI | Pending | Timeline schedule cards synchronized with Leaflet route map (`/trips/[id]`, `DayTimeline.tsx`) |
| **Sub-Phase 5A** | Live Navigation & Real-time Telemetry HUD | Pending | In-car high-contrast HUD with radial SOC and speed meters (`/trips/[id]/live`) |
| **Sub-Phase 5B** | Multilingual AI Travel Assistant & 1-Tap SOS | Pending | Voice/chat travel assistant and emergency GPS dispatch (`AIAssistantDrawer.tsx`, `QuickSOSButton.tsx`) |
| **Sub-Phase 5C** | Smart Expense Tracker & Bill Splitter | Pending | Trip expense logging and multi-traveler split math (`TripExpenseTracker.tsx`, `expense.service.ts`) |
| **Sub-Phase 6A** | Carbon Offset & Cost Savings Benchmark | Pending | Financial savings vs petrol and CO2 avoided badges (`CarbonBenchmarkCard.tsx`) |
| **Sub-Phase 6B** | Photo Memory Story Journal & AI Feedback | Pending | Shareable trip memory card and station review loop (`/trips/[id]/journal`) |

---

## 3. Next Immediate Actions (Sub-Phase 4A: AI Prompt Orchestration & Weather-Aware Reordering)

1. **Micro-Task 4A.1 (OpenWeather Service & Dynamic Weather Cache):**
   * Implement weather forecast provider with 5-day corridor forecast, rain probability calculation, and Redis/in-memory caching.
2. **Micro-Task 4A.2 (AI Itinerary Generator & Prompt Orchestrator):**
   * Build LLM prompt engine that takes route geometry, charging stops, curated dhabas/places, safety factors, and weather forecasts to synthesize day-by-day JSON itineraries.
   * Implement automatic rain-swap logic (swaps outdoor viewpoints for indoor museums/cafés if rain probability $> 60\%$).
3. **Micro-Task 4A.3 (Automated Zero-Error Verification Gate):**
   * Add vitest suites for weather cache and prompt synthesis with 100% test coverage.


