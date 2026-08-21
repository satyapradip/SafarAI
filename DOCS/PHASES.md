# SafarAI — Phased Delivery Roadmap

**Document Version:** 1.0.0  
**Status:** Approved for Implementation Baseline  
**Execution Strategy:** Full Scope (4 Roles, 5 Modules) — Strict Incremental Build Order  
**Location:** `/DOCS/PHASES.md`  

---

## 1. Phase Dependency Graph

```mermaid
flowchart TD
    P0["Phase 0: Foundation & Infrastructure\n(Monorepo, Types, DB/PostGIS, Auth/RBAC, Seeders)"]
    
    P1["Phase 1: Route & Range Planning\n(OSRM, Elevation, RangePredictor, Leaflet UI)"]
    P2["Phase 2: Charging Station Locator & Booking\n(PostGIS GiST, OCM, Slot Booking, Live Sockets)"]
    P3["Phase 3: Battery Health & Diagnostics\n(SohEstimator, Telemetry Logs, Charts)"]
    P4["Phase 4: Trip Analytics & Carbon Savings\n(Trip Logger, ICE Benchmarks, CO2 Offsets)"]
    P5["Phase 5: Community & Support (SOS)\n(Reviews, Faults, Real-time SOS Queue, Escalation)"]
    
    P6["Phase 6: Fleet Management Portal\n(Fleet Multi-Vehicle Map, Aggregated ESG Analytics)"]
    P7["Phase 7: Hardening, E2E & Production Polish\n(Security Audit, A11y, Performance, Playwright E2E)"]

    P0 --> P1
    P0 --> P2
    P0 --> P3
    P1 --> P4
    P2 --> P5
    P3 --> P6
    P4 --> P6
    P5 --> P6
    P6 --> P7
```

---

## 2. Granular Phase Specifications

### Phase 0: Foundation, Monorepo Scaffolding, Database & Auth Skeleton
* **Primary Goals:**
  * Initialize Turborepo pnpm monorepo (`/frontend`, `/backend`, `/packages/types`, `/packages/config`, `/DOCS`).
  * Configure strict TypeScript, ESLint, Tailwind CSS, and base dependencies across all workspaces.
  * Setup PostgreSQL with PostGIS extension and initialize Prisma ORM schema with GiST indices.
  * Implement Argon2id password hashing, dual JWT/cookie authentication, Redis denylist, and RBAC middleware.
  * Create deterministic database seed scripts providing 4 demo accounts (Driver, Fleet Manager, Station Admin, Support Staff), sample vehicles, stations, and trips.
* **FR-IDs Satisfied:** `FR-AUTH-01`, `FR-AUTH-02`, `FR-AUTH-03`, `FR-AUTH-04`, `FR-AUTH-05`, `FR-AUTH-06`.
* **Entry Criteria:** Clean workspace, approved governing documents in `/DOCS`.
* **Exit / Acceptance Criteria:**
  * `turbo run build` compiles all packages with zero errors.
  * Automated seed script runs cleanly on PostgreSQL + PostGIS.
  * Login, token refresh, logout (with Redis denylist revocation), and RBAC route protection verified via API integration tests.
  * Seed accounts can log into the Next.js web interface and be redirected to role-appropriate layout shells.
* **Dependencies:** None (initial foundation).

---

### Phase 1: Route & Range Planning Module (End-to-End Driver Experience)
* **Primary Goals:**
  * Build OSRM route geometry and Open-Elevation profile client wrappers in `/backend`.
  * Implement the pure TypeScript deterministic `RangePredictor` domain engine with full mathematical formulas (kinetic drag, uphill gravity loss, downhill regen, HVAC load).
  * Integrate PostGIS corridor station search (`ST_DWithin` on route polyline) to recommend charging stops when projected destination SOC < 15%.
  * Build the interactive Driver Route Planner in `/frontend` with Leaflet map, elevation profile chart, SOC step degradation curve, and charging waypoint cards.
* **FR-IDs Satisfied:** `FR-ROUTE-01`, `FR-ROUTE-02`, `FR-ROUTE-03`, `FR-ROUTE-04`, `FR-ROUTE-05`, `FR-ROUTE-06`, `FR-ROUTE-07`.
* **Entry Criteria:** Phase 0 complete; demo vehicles and stations seeded.
* **Exit / Acceptance Criteria:**
  * `RangePredictor` unit tests pass with 100% code coverage across all boundary conditions.
  * Entering origin/destination in UI returns route geometry, step-by-step SOC degradation, and automatically inserted charging stops when destination is out of range.
  * UI displays interactive elevation graph synchronized with route distance.
* **Dependencies:** Phase 0.

---

### Phase 2: Charging Station Locator & Slot Reservation (Driver + Station Admin)
* **Primary Goals:**
  * Implement PostGIS spatial radius searches (`ST_DWithin`, `ST_Distance`) with GiST index support in `/backend`.
  * Support multi-criteria filtering (connector types: CCS2, Type 2, CHAdeMO; power kW; tariff; availability).
  * Implement atomic 30-minute charging slot reservation endpoint with database transactions preventing double-booking.
  * Setup Socket.io real-time broadcast of live occupancy changes to connected clients.
  * Build Station Admin portal allowing CPOs to manage station profiles, connector capacity, and operational status.
* **FR-IDs Satisfied:** `FR-STATION-01`, `FR-STATION-02`, `FR-STATION-03`, `FR-STATION-04`, `FR-STATION-05`, `FR-STATION-06`, `FR-STATION-07`.
* **Entry Criteria:** Phase 0 complete.
* **Exit / Acceptance Criteria:**
  * Spatial station search responds in `< 50ms` for 50km radius.
  * Driver can book a slot; concurrent booking attempts for the same slot atomicity tested.
  * Station Admin status toggle (e.g. Active -> Maintenance) immediately updates Driver map via Socket.io push.
* **Dependencies:** Phase 0.

---

### Phase 3: Battery Health & Diagnostics Module (Driver Focus)
* **Primary Goals:**
  * Implement the deterministic `SohEstimator` domain engine calculating SOH degradation from cycle count, DC fast charging frequency, and ambient temperature exposure.
  * Create `BatteryHealthLog` time-series ingestion and querying APIs.
  * Build actionable recommendation engine outputting plain-language battery longevity tips.
  * Implement BullMQ background job for periodic SOH trend recomputation.
  * Build interactive Battery Health Dashboard in `/frontend` with SOH gauge, degradation trendline charts, and diagnostic tip cards.
* **FR-IDs Satisfied:** `FR-BATTERY-01`, `FR-BATTERY-02`, `FR-BATTERY-03`, `FR-BATTERY-04`, `FR-BATTERY-05`.
* **Entry Criteria:** Phase 0 complete.
* **Exit / Acceptance Criteria:**
  * `SohEstimator` unit tests pass with 100% coverage verifying thermal and fast-charge penalty math.
  * Dashboard displays historical SOH curves vs. ideal baseline degradation.
  * BullMQ worker recomputes health logs reliably.
* **Dependencies:** Phase 0.

---

### Phase 4: Trip Analytics & Carbon Offset Module (Driver Focus)
* **Primary Goals:**
  * Implement trip logging service recording route distance, energy consumed (kWh), trip cost, and CO2 offset.
  * Implement formula comparing EV running costs and emissions against configurable ICE benchmarks (petrol/diesel).
  * Build comprehensive Trip Analytics Dashboard in `/frontend` with weekly/monthly charts, cost-per-km metrics, cumulative trees-saved equivalent, and CSV data export.
* **FR-IDs Satisfied:** `FR-TRIP-01`, `FR-TRIP-02`, `FR-TRIP-03`, `FR-TRIP-04`, `FR-TRIP-05`.
* **Entry Criteria:** Phase 1 complete (requires trip/route calculation data model).
* **Exit / Acceptance Criteria:**
  * Trip logging automatically calculates accurate ICE baseline cost and CO2 savings.
  * Analytics dashboard renders responsive charts with time-range filtering (7D, 30D, 1Y, All-time).
  * CSV export downloads correctly formatted trip expense reports.
* **Dependencies:** Phase 0, Phase 1.

---

### Phase 5: Community, Reviews & Emergency SOS (Driver + Support Staff)
* **Primary Goals:**
  * Implement 1–5 star station review submission and faulty-charger reporting system.
  * Build real-time Emergency SOS dispatch workflow with GPS coordinate capture, vehicle model, and issue categorisation.
  * Create Support Staff dedicated real-time SOS incident dashboard with instant audio-visual alerts over Socket.io.
  * Implement SOS ticket lifecycle (`open` -> `assigned` -> `en_route` -> `resolved`) and resolution logging.
  * Configure BullMQ escalation timers for unassigned SOS requests exceeding 5 minutes.
* **FR-IDs Satisfied:** `FR-COMMUNITY-01`, `FR-COMMUNITY-02`, `FR-COMMUNITY-03`, `FR-COMMUNITY-04`, `FR-COMMUNITY-05`, `FR-COMMUNITY-06`.
* **Entry Criteria:** Phase 0 and Phase 2 complete.
* **Exit / Acceptance Criteria:**
  * Submitting an SOS request as a Driver instantly appears in the Support Staff queue without browser refresh.
  * Support Staff claiming and resolving tickets updates driver's UI in real-time.
  * BullMQ escalation worker triggers notification if ticket is unassigned after 5 minutes.
* **Dependencies:** Phase 0, Phase 2.

---

### Phase 6: Fleet Management Portal (Fleet Manager Role)
* **Primary Goals:**
  * Build Fleet Manager overview dashboard aggregating fleet-wide metrics (total vehicles, active routes, average SOC, charging vehicles).
  * Implement multi-vehicle live map view with color-coded battery status markers.
  * Build Fleet Aggregate Analytics view for corporate ESG reporting (total kWh consumed, cumulative CO2 avoided, charging expenses).
  * Implement fleet vehicle detail view displaying individual vehicle SOH health history, assigned driver logs, and charging schedules.
* **FR-IDs Satisfied:** `FR-FLEET-01`, `FR-FLEET-02`, `FR-FLEET-03`, `FR-FLEET-04`.
* **Entry Criteria:** Phases 1, 2, 3, 4, 5 complete.
* **Exit / Acceptance Criteria:**
  * Fleet Manager cannot see vehicles outside their assigned `fleet_id`.
  * Live map shows all fleet vehicles with real-time SOC badges.
  * Aggregate ESG report matches sum of individual vehicle trip logs.
* **Dependencies:** Phases 0, 1, 2, 3, 4, 5.

---

### Phase 7: System Hardening, Security, E2E Testing & Deployment Polish
* **Primary Goals:**
  * Execute comprehensive security review (OWASP Top 10, JWT rotation, rate limiting, SQL injection defense in raw PostGIS queries).
  * Conduct accessibility audit (WCAG 2.1 AA compliance, keyboard navigation, contrast ratios).
  * Implement Playwright End-to-End smoke test suite covering core workflows for all 4 roles.
  * Optimize bundle size, lazy-load heavy components (Leaflet maps, Recharts), and verify sub-2s initial load times.
  * Finalize deployment configurations (Vercel, Render/Railway, Docker Compose).
* **FR-IDs Satisfied:** All NFRs (`NFR-SEC-01` to `NFR-SEC-04`, `NFR-PERF-01` to `NFR-PERF-04`, `NFR-ACC-01`, `NFR-PRIV-01`).
* **Entry Criteria:** Phases 0 through 6 fully completed.
* **Exit / Acceptance Criteria:**
  * All Playwright E2E tests pass in headless CI pipeline.
  * Production builds compile with zero warnings or errors.
  * Final Walkthrough document and deployment guide verified.
* **Dependencies:** Phases 0 through 6.

---

## 3. Strict Execution Protocol
1. Implementation MUST proceed strictly phase by phase.
2. A phase cannot be marked complete until all exit criteria are verified.
3. `/DOCS/MEMORY.md` must be updated at the start and end of every phase.
