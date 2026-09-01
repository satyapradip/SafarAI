# SafarAI — Persistent Project Memory

**Last Updated:** 2026-08-24  
**Project Phase:** Phase 3 Completed (Predictive Battery Health SOH) | Phase 4 (Trip Tracking & Carbon Analytics) Ready to Execute  
**Platform Scope:** Full Scope Baseline (4 Roles, 5 Modules)  
**Location:** `/DOCS/MEMORY.md`  

---

## 1. Decisions Log

* **[2026-08-21] DEC-001 (Architecture):** Adopted pnpm workspace monorepo with Turborepo (`/frontend`, `/backend`, `/packages/types`, `/packages/config`, `/DOCS`) to enforce strict type-safe boundaries and parallel build caching.
* **[2026-08-21] DEC-002 (Language Standard):** Standardized on 100% TypeScript with `strict: true` across all packages; zero JavaScript files and zero untyped `any` allowances.
* **[2026-08-21] DEC-003 (Database & Spatial Indexing):** Selected PostgreSQL 16 with PostGIS extension enabled, storing coordinates as `geography(Point, 4326)` with GiST spatial indices for high-performance sub-50ms radius queries.
* **[2026-08-21] DEC-004 (ORM Layer):** Selected Prisma ORM for relational queries, combined with `$queryRaw` parameterized SQL for PostGIS native functions (`ST_DWithin`, `ST_Distance`).
* **[2026-08-21] DEC-005 (Prediction Engine Design):** Implemented `RangePredictor` and `SohEstimator` as pure-TypeScript deterministic mathematical engines inside the Express API domain layer (`backend/src/domain/prediction/`) with 100% transparent, explainable formulas.
* **[2026-08-21] DEC-006 (Authentication & Token Security):** Implemented dual-token architecture: 15-minute in-memory JWT access token containing role claims and 7-day httpOnly Secure SameSite=Strict refresh token rotated with Redis denylist invalidation.
* **[2026-08-21] DEC-007 (Real-time Layer):** Implemented Socket.io server in Express API to push live charger occupancy changes and emergency SOS updates, triggering TanStack Query cache invalidations on the client.
* **[2026-08-21] DEC-008 (Async Jobs):** Implemented BullMQ on Redis for periodic SOH trend recomputation and 5-minute SOS escalation timers.
* **[2026-08-21] DEC-009 (Frontend Architecture):** Next.js Latest App Router in `/frontend`, Tailwind CSS, Leaflet for OpenStreetMap rendering, and TanStack Query for server state management.
* **[2026-08-21] DEC-010 (Folder Structure Realignment):** Grouped all governing documents into `/DOCS` and organized application roots directly as `/frontend` (Next.js) and `/backend` (Express API) per user direction.
* **[2026-08-21] DEC-011 (Dual-Coordinate PostGIS Pattern):** Stored explicit `latitude` / `longitude` float columns synchronized via trigger to `location geography(Point, 4326)` to eliminate Prisma WKB binary parsing issues while preserving native PostGIS GiST index performance.
* **[2026-08-21] DEC-012 (3-Tier Resilient Routing Provider):** Created fallback pipeline (Redis $\rightarrow$ OSRM/Open-Elevation $\rightarrow$ Topographic Synthesizer) to prevent 500 errors during API rate limits and enable 100% offline development/demos.
* **[2026-08-21] DEC-013 (Prediction Physics Hardening):** Integrated temperature electrochemical resistance multiplier and high-SOC regenerative braking throttling curves into `RangePredictor`.
* **[2026-08-21] DEC-014 (Concurrent Booking Locks):** Enforced PostgreSQL `REPEATABLE READ` row-level locks on station slot bookings to prevent race conditions.
* **[2026-08-21] DEC-015 (Token Refresh Single-Flight Queue):** Built frontend interceptor queue for `401 Unauthorized` responses to eliminate concurrent token refresh race conditions.
* **[2026-08-21] DEC-016 (Leaflet SSR Dynamic Encapsulation):** Enforced `next/dynamic` with `ssr: false` and dedicated loading skeletons for all Leaflet map views.
* **[2026-08-21] DEC-017 (Database Hosting):** Adopted Neon Serverless PostgreSQL with PostGIS extension for managed cloud database hosting and seamless branch-based scaling.
* **[2026-08-24] DEC-018 (Design System & UI Architecture):** Adopted the Aero-Origami & Neo-Glassmorphic Travel Intelligence visual identity, centered on Shadcn/UI primitives, floating segmented travel consoles, 3D embossed feature cards, and sky-gradient horizons documented in `/DOCS/DESIGN.md` and `/DOCS/PAGES.md`.
* **[2026-08-24] DEC-019 (Charging Station Locator & Atomic Slot Reservation Engine):** Implemented PostGIS spatial radius calculations, multi-criteria connector/power filtering, 30-minute interval visual availability grid, atomic transactional booking prevention of double reservations, Socket.io real-time occupancy broadcast, and CPO Station Admin fleet management console.
* **[2026-08-24] DEC-020 (Predictive Battery Health & SOH Degradation Analytics):** Implemented deterministic electrochemical battery aging models (cycle aging, DC fast-charging stress, thermal exposure, calendar dwell), Recharts 8-year warranty degradation forecast (vs 70% threshold), personalized AI preservation coaching, interactive DCFC lifestyle simulator, and Fleet Manager multi-vehicle SOH ranking matrix.
* **[2026-09-01] DEC-021 (Next.js Latest & Antigravity Design System):** Upgraded Next.js to latest App Router release across the project and integrated the Antigravity UI & Motion Design Expert system with spatial depth, weightless floating cards, and OpenStreetMap watermark-free tile layers.


---

## 2. Open Questions & User Guidance Items

* *None currently unresolved.* All architectural enhancements have been integrated.

---

## 3. Domain Glossary

* **SOC (State of Charge):** Real-time remaining battery charge level expressed as a percentage (0% to 100%).
* **SOH (State of Health):** Maximum usable capacity of an EV battery relative to its factory specification (0% to 100%).
* **C-Rate:** Rate of battery charging/discharging relative to total capacity (e.g. 1C = 1 hour full charge).
* **DoD (Depth of Discharge):** Percentage of total battery capacity discharged in a cycle.
* **GiST (Generalized Search Tree):** PostgreSQL index structure powering sub-millisecond geographic spatial searches.
* **WKB (Well-Known Binary):** PostGIS binary representation of geometric/geographic points.
* **OSRM (Open Source Routing Machine):** Engine for computing shortest/fastest road network routes.
* **OCM (Open Charge Map):** Open global registry of EV charging station locations.
* **RBAC (Role-Based Access Control):** Security model enforcing permissions across `DRIVER`, `FLEET_MANAGER`, `STATION_ADMIN`, and `SUPPORT_STAFF`.

---

## 4. Conventions Quick-Reference

* **Type Safety:** `strict: true`, no `any`, no unchecked `!`.
* **Validation:** All request/response contracts validated with Zod in `packages/types`.
* **Error Handling:** Services throw `AppError` subclasses (`NotFoundError`, `UnauthorizedError`, `ForbiddenError`, `ValidationError`).
* **Logging:** Structured JSON logs via `pino` with child context loggers.
* **Database Schema:** Tables and columns are `snake_case` in SQL, mapped to `camelCase` in TypeScript via Prisma.
* **Testing:** 100% unit test coverage required on `backend/src/domain/prediction/` calculations before feature sign-off.
* **Human-in-the-Loop Rule:** Stop and ask before adding new third-party libraries or altering architectural boundaries.

---

## 5. Current Project State

| Phase | Description | Status | Blockers / Notes |
|---|---|---|---|
| **Phase 0** | Foundation, Monorepo Scaffolding, DB/PostGIS, Auth/RBAC, Seeders | **COMPLETED** | Monorepo scaffolding, types, Prisma schema, auth service, frontend shell verified |
| **Phase 1** | Route & Range Planning Module (End-to-End Driver) | **COMPLETED** | 3-tier routing provider, PostGIS corridor search, RangePredictor, Leaflet map, Recharts sync |
| **Phase 2** | Charging Station Locator & Slot Reservation | **READY / NEXT ACTION** | Spatial queries (`ST_DWithin`, `ST_Distance`), atomic slot booking, Socket.io occupancy |
| **Phase 3** | Battery Health & Diagnostics Module | Pending | Depends on Phase 0 |
| **Phase 4** | Trip Analytics & Carbon Offset Module | Pending | Depends on Phase 0, Phase 1 |
| **Phase 5** | Community, Reviews & Emergency SOS Queue | Pending | Depends on Phase 0, Phase 2 |
| **Phase 6** | Fleet Management Portal | Pending | Depends on Phases 0–5 |
| **Phase 7** | System Hardening, E2E Testing & Deployment Polish | Pending | Depends on Phases 0–6 |

---

## 6. Next Immediate Action
Proceed to **Phase 2** (Charging Station Locator & Slot Reservation):
1. Build PostGIS spatial station search repository & service (`backend/src/repositories/station.repository.ts`, `backend/src/services/station.service.ts`).
2. Implement atomic 30-minute charging slot reservation endpoint with `REPEATABLE READ` transactional locking preventing double-booking (`POST /api/v1/stations/:id/book`).
3. Connect real-time Socket.io station occupancy broadcast.
4. Build interactive Charging Station Locator map and Slot Reservation UI in `/stations` and `/stations/[id]/book`.
