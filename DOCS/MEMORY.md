# SafarAI — Persistent Project Memory

**Last Updated:** 2026-10-07 (migration notice added; decisions below otherwise unchanged)  
**Project Phase:** HISTORICAL / UNVERIFIED — previously recorded as "Phase 0 through Phase 6 Completed". Current baseline: migration audit + `DOCS/PHASES.md`.  
**Platform Scope:** Consumer-First Dual-Engine Journey Platform (`SafarAI`)  
**Location:** `/DOCS/MEMORY.md`  

> **MIGRATION NOTICE (2026-10-07):** `DOCS/ARCHITECTURE.md` v3.0.0 is now the architectural authority. This file is a historical decision log. Entries marked SUPERSEDED, PARTIALLY SUPERSEDED or UNVERIFIED conflict with, or could not be confirmed against, the master architecture and the migration audit. Original text is preserved. "Phase completed", "100%" and test-count statements in sections 2 and 3 are historical and UNVERIFIED; they are not the current implementation baseline. The migration history and audit findings are recorded in `DOCS/MIGRATION-AUDIT.md` (reference only; it does not change any decision below).

---

## 1. Decisions Log

* **[2026-08-21] DEC-001 (Architecture):** Adopted pnpm workspace monorepo with Turborepo (`/frontend`, `/backend`, `/packages/types`, `/packages/config`, `/DOCS`) to enforce strict type-safe boundaries and parallel build caching.
* **[2026-08-21] DEC-002 (Language Standard):** Standardized on 100% TypeScript with `strict: true` across all packages; zero JavaScript files and zero untyped `any` allowances.
* **[2026-08-21] DEC-003 (Database & Spatial Indexing):** Selected PostgreSQL 16 with PostGIS extension enabled, storing coordinates as `geography(Point, 4326)` with GiST spatial indices for high-performance sub-50ms radius queries. **[PARTIALLY SUPERSEDED 2026-10-07]** The `geography(Point,4326)` + GiST intent is retained by `ARCHITECTURE.md` §21, but the "sub-50ms" claim is superseded (§21: do not promise a universal fixed latency). Migration audit found no `location` column or GiST index in `backend/prisma/schema.prisma`, so the implementation claim is UNVERIFIED.
* **[2026-08-21] DEC-004 (ORM Layer):** Selected Prisma ORM for relational queries, combined with `$queryRaw` parameterized SQL for PostGIS native functions (`ST_DWithin`, `ST_Distance`).
* **[2026-08-21] DEC-005 (Prediction Engine Design):** Implemented `RangePredictor` and `SohEstimator` as pure-TypeScript deterministic mathematical engines inside `backend/src/domain/prediction/` with 100% transparent, explainable physics formulas.
* **[2026-08-21] DEC-006 (Authentication & Token Security):** Implemented dual-token architecture: 15-minute in-memory JWT access token and 7-day httpOnly Secure SameSite=Strict refresh token rotated with Redis denylist invalidation.
* **[2026-08-21] DEC-011 (Dual-Coordinate PostGIS Pattern):** Stored explicit `latitude` / `longitude` float columns synchronized via trigger to `location geography(Point, 4326)` to eliminate Prisma WKB binary parsing issues while preserving native PostGIS GiST index performance. **[UNVERIFIED 2026-10-07]** Migration audit found no `location geography` column, trigger or GiST index in the repository. `ARCHITECTURE.md` §21 now defines the target pattern.
* **[2026-08-21] DEC-012 (3-Tier Resilient Routing Provider):** Created fallback pipeline (Redis $\rightarrow$ OSRM/Open-Elevation $\rightarrow$ Topographic Synthesizer) to prevent 500 errors during API rate limits and enable 100% offline development. **[SUPERSEDED 2026-10-07 by `ARCHITECTURE.md` §7]** The Topographic Synthesizer tier produces fabricated route geometry/elevation and must not be served as real navigation data. Redis cache, primary provider and planning-fallback tiers are retained in principle; failures must surface as explicit errors or UNKNOWN. "100% offline development" must come from clearly isolated demo fixtures, not production fallbacks.
* **[2026-08-24] DEC-018 (Design System & UI Architecture):** Adopted Aero-Origami, Neo-Brutalist & Glassmorphic Travel visual identity with high-contrast borders (`border-2 border-slate-900`), tactile drop shadows (`shadow-neo-lg`), and frosted glass panels (`backdrop-blur-xl`).
* **[2026-08-24] DEC-019 (Charging Station Locator & Slot Reservation):** Implemented PostGIS spatial radius calculations, multi-criteria connector/power filtering, 30-minute interval visual availability grid, atomic transactional booking prevention of double reservations, and Socket.io real-time occupancy broadcast. **[PARTIALLY SUPERSEDED 2026-10-07 by `ARCHITECTURE.md` §10, §38]** Atomic local booking is an internal hold, not a provider-confirmed reservation. Station discovery, availability and reservation are separate concepts; `CONFIRMED` requires provider confirmation. Socket occupancy events must derive from real availability observations with freshness metadata.
* **[2026-08-24] DEC-020 (Predictive Battery Health & SOH Degradation Analytics):** Implemented deterministic electrochemical battery aging models (cycle aging, DC fast-charging stress, thermal exposure, calendar dwell), Recharts 8-year warranty degradation forecast (vs 70% threshold), and personalized AI preservation coaching.
* **[2026-09-03] DEC-022 (Consumer-First Strategic Pivot & Role De-cluttering):** Deprecated premature B2B back-office role selectors from consumer onboarding. Unified traveler experience under a single `TRAVELER` persona. **[RETAINED 2026-10-07]** Consistent with `ARCHITECTURE.md` §30 (single `TRAVELER` role; no B2B roles until required). Existing B2B roles/pages in code are migration debt.
* **[2026-09-03] DEC-023 (Dual-Journey Engine Architecture):** Restructured platform around two complementary travel modes: (1) `⚡ Electric Odyssey (EV)` and (2) `🚗 Scenic Explorer (Petrol / Tourist)`.
* **[2026-09-03] DEC-024 (Dynamic Weather-Aware Itinerary Reordering):** Engineered weather forecasting integration to automatically detect rain or extreme heat along the corridor and dynamically swap outdoor visits with indoor cultural/café activities. **[PARTIALLY SUPERSEDED 2026-10-07]** Weather-aware reordering is retained (`ARCHITECTURE.md` §14: weather influences ordering, not route authority). Seasonal/synthesized weather fallback is superseded: missing weather must be UNKNOWN.
* **[2026-09-03] DEC-025 (Women Safety & Local Scam Radar):** Established localized safety index scoring and real-time advisory alerts for tourist scams to protect solo and women travelers. **[PARTIALLY SUPERSEDED 2026-10-07 by `ARCHITECTURE.md` §15]** Safety is advisory and uses `LOWER_RISK | MODERATE | ELEVATED | UNKNOWN` with source, observedAt, confidence and expiry. Hardcoded sub-scores and `SAFE`/`EXCELLENT` labels without an evidence basis are superseded.
* **[2026-09-03] DEC-026 (Universal 5-Step Trip Intent Wizard):** Replaced fragmented search bars with an animated 5-step wizard capturing origin/destination, dates, group, budget, food, and vehicle parameters.
* **[2026-09-03] DEC-027 (SSR Dynamic Encapsulation & Hydration Guarantee):** Enforced dynamic SSR encapsulation (`ssr: false` + loading skeleton) for all Leaflet and interactive map widgets, guaranteeing zero hydration mismatch errors.
* **[2026-09-03] DEC-028 (Shared Live-Trip Co-Pilot HUD):** Consolidated in-trip utilities into a single high-contrast in-car HUD featuring turn-by-turn navigation, radial SOC/speed gauges, multilingual AI assistant, one-tap emergency SOS, and shared trip expense splitting.
* **[2026-09-17] DEC-039 (API Client Double-Unwrapping & Envelope Transparency):** Refactored `frontend/src/lib/api-client.ts` to detect the `{ success, data }` response envelope and transparently return domain entities directly, fixing data consumption across Stations, Battery, Fleet, and Admin dashboards. **[RETAINED 2026-10-07]** Envelope handling stays; the envelope must gain `meta: {requestId, timestamp}` per `ARCHITECTURE.md` §22.
* **[2026-09-17] DEC-040 (Backend Trip Itinerary Endpoint & Live HUD Wiring):** Implemented `GET /api/v1/trips/:tripId` supporting cached Redis intent sessions, demo trips, and database records. Wired Live HUD (`/trips/[id]/live`) directly to this endpoint. **[PARTIALLY SUPERSEDED 2026-10-07]** Demo-trip fallbacks (`demo`, `live`, `active`, hardcoded Mumbai-Pune defaults) must be isolated from production (`ARCHITECTURE.md` §2 principle 6; `RULES.md`).
* **[2026-09-17] DEC-041 (Emergency SOS Backend Dispatch & Dynamic Helplines):** Connected `/sos` portal to live `POST /api/v1/sos` and `GET /api/v1/sos/helplines` endpoints, replacing simulated ticket timeouts with real dispatch lifecycle and color-coded national helpline cards. **[SUPERSEDED / UNVERIFIED 2026-10-07 by `ARCHITECTURE.md` §20]** Migration audit found SOS incidents held in an in-process `Map` with no external dispatch provider and a `BROADCAST` status. SOS states are `CREATED | DISPATCHING | NOTIFIED | ACKNOWLEDGED | FAILED | CANCELLED`; dispatch must never be claimed without provider confirmation.

---

## 2. Project State & Execution Status (HISTORICAL — UNVERIFIED, superseded by migration audit)

| Sub-Phase | Description | Status | Verification & Deliverables |
| :--- | :--- | :---: | :--- |
| **Phase 0** | Monorepo Foundation, DB/PostGIS, Types & Seeders | **COMPLETED** | Turborepo, Prisma schema, PostGIS GiST index, RangePredictor math unit tests passing |
| **Sub-Phase 1A** | Clean Consumer Auth Backend (Single TRAVELER Identity) | **COMPLETED** | `TRAVELER` enum added, registerRequestSchema defaults to TRAVELER, seed updated |
| **Sub-Phase 1B** | Sleek Consumer Login & 1-Click Demo Explorer | **COMPLETED** | B2B role switchers removed, 1-Click Demo Explorer card active, responsive registration |
| **Sub-Phase 2A** | Common Trip Setup Wizard UI (Origin, Dates, Group, Budget) | **COMPLETED** | 5-step animated wizard form with place geocoding, corridor quick-picks & LocalStorage sync |
| **Sub-Phase 2B** | Mode Parameter Selectors (EV Specs vs Petrol/Scenic) | **COMPLETED** | Visual toggle between Electric Odyssey & Scenic Explorer, EV battery specs & petrol mileage, trip intent session cache |
| **Sub-Phase 3A** | EV Physics Engine & Corridor Charging Optimizer | **COMPLETED** | PostGIS buffer queries, BMS two-stage charging taper, and multi-stop insertion (45/45 tests pass). |
| **Sub-Phase 3B** | Tourism, Food & Stays Discovery Service | **COMPLETED** | Highway dhabas, verified hotels, scenic stops (`places.service.ts`, `seed-places.ts`, 52/52 tests pass). |
| **Sub-Phase 3C** | Women Safety & Local Tourist Scam Radar | **COMPLETED** | Safety index score, safe havens, scam alerts, emergency dialers (`safety.service.ts`, 57/57 tests pass). |
| **Sub-Phase 4A** | AI Prompt Orchestration & Weather Dynamic Swaps | **COMPLETED** | Gemini 2.5 Flash Lite synthesis with OpenWeather rain-swap reordering (`ai-planning.service.ts`, 68/68 tests pass). |
| **Sub-Phase 4B** | Multi-Day Interactive Itinerary UI | **COMPLETED** | Timeline schedule cards synchronized with Leaflet route map (`/trips/[id]`, `DayTimeline.tsx`). |
| **Sub-Phase 5A** | Live Navigation & Real-time Telemetry HUD | **COMPLETED** | In-car high-contrast HUD with radial SOC/speed gauges, Web Audio cues (`/trips/[id]/live`). |
| **Sub-Phase 5B** | Multilingual AI Travel Assistant & 1-Tap SOS | **COMPLETED** | Voice/chat travel assistant and emergency GPS dispatch (`AIAssistantDrawer.tsx`, `QuickSOSButton.tsx`, `/sos`). |
| **Sub-Phase 5C** | Smart Expense Tracker & Bill Splitter | **COMPLETED** | Trip expense logging and multi-traveler split math (`TripExpenseTracker.tsx`, `expense.service.ts`). |
| **Sub-Phase 6A** | Carbon Offset & Cost Savings Benchmark | **COMPLETED** | Financial savings vs petrol and CO2 avoided badges (`CarbonBenchmarkCard.tsx`, `carbon-analytics.service.ts`). |
| **Sub-Phase 6B** | Photo Memory Story Journal & AI Feedback | **COMPLETED** | Full-page summary and shareable "Green Traveler Certificate" (`/trips/[id]/summary`). |
| **Integration Gate** | End-to-End API Unwrapping & Live Route/SOS Wiring | **COMPLETED** | Frontend & Backend compile with 0 errors (`npx tsc --noEmit`), 85/85 tests pass. |

---

## 3. Diagnostic & Verification Baseline (HISTORICAL — UNVERIFIED; not re-run in the migration audit)

* **Backend Test Suite:** 85 / 85 passing tests (100% pass rate).
* **TypeScript Compilation:** `npx tsc --noEmit` exits with 0 errors on both `frontend` and `backend`.
* **API Unwrapping:** All dashboard views (`/stations`, `/stations/[id]`, `/stations/[id]/book`, `/battery`, `/fleet/battery`, `/admin/stations`, `/sos`) consume live database responses directly.
