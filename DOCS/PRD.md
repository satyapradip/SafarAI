# SafarAI — Product Requirements Document (PRD)

**Document Version:** 1.0.0  
**Status:** Approved for Implementation Baseline  
**Project Working Title:** SafarAI — EV Journey Intelligence Platform  
**Target Release:** v1.0 (Full Scope Baseline)  
**Location:** `/DOCS/PRD.md`  

---

## 1. Executive Summary & Problem Statement

Electric Vehicle (EV) ownership in modern urban and inter-city corridors faces a fragmented digital experience. Today, an EV driver must navigate between disparate, uncoordinated applications:
1. One app for general navigation (often oblivious to battery consumption curves, terrain elevation, or air conditioning load).
2. Another app to locate charging stations across siloed proprietary networks (frequently showing stale availability or unverified connector types).
3. A vehicle-specific OEM portal to check state-of-charge (SOC) or degradation trends.
4. Spreadsheets or generic expense trackers to quantify cost-per-kilometer and carbon offset against internal combustion engine (ICE) vehicles.
5. Fragmented emergency phone lines or messaging groups when stranded with low battery or at a broken charger.

This fragmentation causes **range anxiety**, **charger queue friction**, **unpredictable battery degradation**, and **operational blindness for commercial fleets**.

### Vision
**SafarAI** is a unified, role-based EV Journey Intelligence Platform that fuses deterministic energy-aware routing, multi-network charging locator with advance slot reservation, battery health diagnostics, carbon/cost trip analytics, and real-time community/emergency support into a single, cohesive, high-performance web platform.

---

## 2. Target Personas & User Roles

SafarAI enforces strict Role-Based Access Control (RBAC) across four primary user personas under a single unified authentication system:

```
+-----------------------------------------------------------------------------------+
|                                  SafarAI Platform                                 |
+--------------------+--------------------+--------------------+--------------------+
|    1. Driver       | 2. Fleet Manager   | 3. Station Admin   |  4. Support Staff  |
| (Individual Owner/ | (Commercial Fleet  | (Charge Point      | (Roadside Assist & |
|  Commuter/Tourer)  |  Operator)         |  Operator / CPO)   |  Emergency Desk)   |
+--------------------+--------------------+--------------------+--------------------+
```

### 2.1 Persona 1: EV Driver (Primary Consumer)
* **Profile:** Daily commuter or inter-city road-tripper driving a personal EV.
* **Goals:** 
  * Plan trips without range anxiety, knowing accurately when and where to charge based on terrain, speed, and real-time battery status.
  * Find guaranteed compatible, operational charging points and reserve slots before arriving.
  * Understand battery health (SOH) and receive actionable tips to prevent premature cell degradation.
  * Track financial savings and CO2 emissions saved compared to petrol/diesel counterparts.
  * Obtain prompt roadside assistance if stranded with zero charge or hardware breakdown.
* **Pain Points:** 
  * Inaccurate range estimators ("Guess-O-Meters") on in-car dashboards that ignore steep uphill gradients or highway drag.
  * Arriving at charging stations to find broken plugs, occupied slots, or incompatible connectors.
  * Confusion over battery degradation drivers (DC fast charging vs. ambient heat).
* **User Stories:**
  * **US-DRV-01:** *As a Driver*, I want to enter an origin, destination, and my current SOC, so that I receive an energy-feasible route with required charging stops calculated automatically.
  * **US-DRV-02:** *As a Driver*, I want to view nearby chargers filtered by my vehicle's connector type (CCS2, Type 2, CHAdeMO) and reserve a 30-minute charging slot, so I never wait in queues.
  * **US-DRV-03:** *As a Driver*, I want to view my battery State of Health (SOH) trend and degradation breakdown, so that I can modify charging habits to prolong battery life.
  * **US-DRV-04:** *As a Driver*, I want to log completed trips and see cost-per-km and CO2 saved vs. petrol vehicles, so that I can validate my EV investment.
  * **US-DRV-05:** *As a Driver*, I want to trigger an emergency SOS with my live location when battery is depleted, so that support staff can dispatch assistance immediately.

### 2.2 Persona 2: Fleet Manager (Commercial Operator)
* **Profile:** Logistics, corporate cab, or delivery fleet supervisor managing 10–500+ electric vehicles and drivers.
* **Goals:**
  * Monitor fleet-wide real-time battery levels, location footprints, and active trips on a single operational dashboard.
  * Prevent vehicle breakdowns caused by depleted SOC or neglected battery health.
  * Audit aggregated energy costs, charging expenditure, and corporate ESG carbon reduction metrics.
* **Pain Points:**
  * Lack of centralized visibility into driver charging behavior and vehicle battery health.
  * Unplanned vehicle downtime due to poor route planning or unexpected battery degradation.
* **User Stories:**
  * **US-FLT-01:** *As a Fleet Manager*, I want a centralized dashboard showing all fleet vehicles, their current SOC, and active route status, so that I can ensure uninterrupted operations.
  * **US-FLT-02:** *As a Fleet Manager*, I want to view aggregate carbon offset and total kWh consumption reports across custom date ranges, so that I can submit corporate ESG compliance audits.
  * **US-FLT-03:** *As a Fleet Manager*, I want to receive proactive alerts when any fleet vehicle's SOH drops below 80% or exhibits excessive high-temperature DC fast-charging cycles, so I can schedule maintenance.
  * **US-FLT-04:** *As a Fleet Manager*, I want to view active SOS emergency incidents raised by my fleet drivers, so I can coordinate rapid vehicle recovery.

### 2.3 Persona 3: Charging Station Administrator (CPO / Operator)
* **Profile:** Charge Point Operator (CPO) or station manager responsible for one or more physical charging locations.
* **Goals:**
  * Maintain up-to-date station profiles, connector configurations, tariff rates, and operational statuses (active, maintenance, offline).
  * Manage booking slots, monitor real-time charger occupancy, and optimize utilization rates.
  * Review community fault reports and feedback to quickly resolve broken hardware.
* **Pain Points:**
  * High customer frustration when drivers arrive at broken chargers without prior notice.
  * Suboptimal station utilization due to uncoordinated drive-ins vs. no-show bookings.
* **User Stories:**
  * **US-ADM-01:** *As a Station Admin*, I want to register and configure charging station locations, connector types (CCS2, CHAdeMO, Type 2, AC), tariffs per kWh, and total slot capacities, so drivers find accurate listings.
  * **US-ADM-02:** *As a Station Admin*, I want to view and update real-time charger occupancy and slot reservations, so that double-booking is prevented.
  * **US-ADM-03:** *As a Station Admin*, I want to receive instant notifications when drivers report faulty hardware or submit reviews, so my maintenance team can rectify faults quickly.
  * **US-ADM-04:** *As a Station Admin*, I want to toggle station operational status (Active, Maintenance, Offline) with immediate real-time broadcast to all drivers planning routes.

### 2.4 Persona 4: Roadside Assistance / Support Staff
* **Profile:** Emergency response team member handling driver SOS dispatches, vehicle breakdowns, and support tickets.
* **Goals:**
  * View an incoming real-time queue of emergency SOS requests ordered by urgency and timestamp.
  * Review driver location, remaining battery SOC, vehicle model, and contact details in one click.
  * Claim, triage, update status (Assigned, En Route, Resolved), and log resolution notes for every incident.
* **Pain Points:**
  * Inaccurate or vague verbal location descriptions from stranded drivers in distress.
  * Lack of context regarding whether the stranded vehicle needs a mobile DC fast-charging boost or a flatbed tow.
* **User Stories:**
  * **US-SUP-01:** *As Support Staff*, I want to receive instant real-time audio-visual notifications of new SOS requests, so I can respond within target SLA (< 3 minutes).
  * **US-SUP-02:** *As Support Staff*, I want to view the stranded driver's exact coordinates on an interactive map alongside their vehicle model and battery issue type, so I dispatch the appropriate recovery unit.
  * **US-SUP-03:** *As Support Staff*, I want to update the SOS ticket status from Open to Assigned to Resolved, keeping the driver informed via real-time UI updates.

---

## 3. Functional Requirements by Module

### Module 1: Authentication, Authorization & User Profile (`FR-AUTH`)
* **FR-AUTH-01:** The system shall support user registration and authentication with email and password, hashing passwords using Argon2id with cryptographically secure salt.
* **FR-AUTH-02:** The system shall enforce role-based access control with four immutable system roles: `driver`, `fleet_manager`, `station_admin`, and `support_staff`.
* **FR-AUTH-03:** The system shall issue a short-lived (15-minute) signed JWT access token containing user identity and role claim in memory, and a long-lived (7-day) cryptographically random refresh token stored in an `httpOnly`, `Secure`, `SameSite=Strict` cookie.
* **FR-AUTH-04:** The system shall rotate refresh tokens on every refresh cycle and invalidate prior tokens via a Redis-backed denylist to prevent replay attacks.
* **FR-AUTH-05:** The system shall allow users to register and manage multiple EV profiles (vehicle model, battery capacity in kWh, preferred connector types, baseline consumption rate in kWh/km).
* **FR-AUTH-06:** The system shall associate Fleet Managers with a `Fleet` entity and restrict their data queries strictly to vehicles and drivers belonging to that fleet.

### Module 2: Route & Range Planning (`FR-ROUTE`)
* **FR-ROUTE-01:** The system shall accept origin and destination coordinates (or geocoded addresses), current vehicle SOC (%), battery usable capacity (kWh), ambient temperature, and passenger/payload weight.
* **FR-ROUTE-02:** The system shall fetch turn-by-turn routing geometry, step distances, and travel durations from OSRM (Open Source Routing Machine).
* **FR-ROUTE-03:** The system shall sample elevation profiles along the route polyline via the Open-Elevation API to calculate cumulative elevation gain and loss.
* **FR-ROUTE-04:** The system shall execute the deterministic `RangePredictor` domain engine to calculate total energy consumption (kWh) and projected SOC at destination, factoring in base consumption, kinetic drag (speed profile), elevation gain/loss (+9.81 m/s² gravitational potential energy adjustment with regenerative braking efficiency), and auxiliary HVAC load.
* **FR-ROUTE-05:** If the projected destination SOC is below the user-configured safety reserve buffer (default: 15%), the system shall identify optimal charging stops along the route corridor using PostGIS `ST_DWithin` and `ST_Distance` spatial queries.
* **FR-ROUTE-06:** The system shall rank candidate charging stops by detour penalty distance (km), charging speed (kW), connector compatibility, and live slot availability.
* **FR-ROUTE-07:** The system shall render the planned route, elevation chart, estimated SOC curve across distance, and inserted charging waypoints on an interactive Leaflet map.

### Module 3: Charging Station Locator & Slot Booking (`FR-STATION`)
* **FR-STATION-01:** The system shall aggregate charging stations stored in PostgreSQL with PostGIS `geography(Point, 4326)` columns, backed by Open Charge Map seeded data and administrative entries.
* **FR-STATION-02:** The system shall support spatial radius searches (`ST_DWithin`) around user coordinates or map bounding boxes, with sub-100ms response times backed by spatial GiST indexing.
* **FR-STATION-03:** The system shall allow filtering stations by connector type (`CCS2`, `Type2`, `CHAdeMO`, `AC`), minimum power output (kW), network provider, tariff price range, and active slot availability.
* **FR-STATION-04:** The system shall allow drivers to book a specific 30-minute or 60-minute charging slot for a designated vehicle at a selected station.
* **FR-STATION-05:** The system shall maintain atomic slot reservations, preventing overbooking using database transactions with isolation level guarantees.
* **FR-STATION-06:** The system shall broadcast live charger occupancy changes and slot status transitions (`booked`, `active`, `completed`, `cancelled`) to all connected clients via Socket.io.
* **FR-STATION-07:** Station Admins shall be authorized to create, edit, activate, or place their assigned stations under maintenance, with real-time propagation across the platform.

### Module 4: Battery Health & Diagnostics (`FR-BATTERY`)
* **FR-BATTERY-01:** The system shall maintain historical telemetry logs (`BatteryHealthLog`) recording timestamped State of Health (SOH %), cumulative DC fast-charge count, total charge cycles, average operating temperature (°C), and depth-of-discharge (DoD) history.
* **FR-BATTERY-02:** The system shall execute the deterministic `SohEstimator` domain engine to calculate SOH degradation trends, weighting high-C-rate fast charging, thermal stress (>35°C exposure), and extreme SOC dwell time (prolonged dwell at 100% or <10%).
* **FR-BATTERY-03:** The system shall generate transparent, explainable recommendations (e.g. "Limit DC fast charging to <30% of total sessions to reduce annual capacity fade by ~1.8%").
* **FR-BATTERY-04:** The system shall present historical SOH degradation curves alongside ideal baseline reference degradation curves using interactive time-series charts.
* **FR-BATTERY-05:** The system shall run background BullMQ workers to periodically recompute weekly battery health aggregates and trigger degradation alerts when SOH drops below threshold marks (85%, 80%, 75%).

### Module 5: Trip Analytics & Carbon Savings (`FR-TRIP`)
* **FR-TRIP-01:** The system shall record completed trip logs containing start/end coordinates, total distance (km), duration (minutes), net energy consumed (kWh), total charging cost, and calculated carbon offset (kg CO2).
* **FR-TRIP-02:** The system shall compute financial savings by comparing actual electricity charging costs against equivalent internal combustion engine (ICE) fuel consumption baselines (configurable petrol/diesel mileage and local fuel price parameters).
* **FR-TRIP-03:** The system shall compute net CO2 emissions saved using regional electric grid emission intensity factors (gCO2/kWh) compared against standard ICE emissions (e.g., 145 gCO2/km for petrol vehicles).
* **FR-TRIP-04:** The system shall generate interactive analytics dashboards displaying weekly/monthly distance trends, average efficiency (Wh/km), cost-per-kilometer, and total lifetime trees-equivalent offset.
* **FR-TRIP-05:** The system shall support CSV and JSON export of trip and expense logs for corporate reimbursement and tax compliance.

### Module 6: Community, Reviews & Emergency SOS (`FR-COMMUNITY`)
* **FR-COMMUNITY-01:** The system shall allow drivers who have completed a charging session to submit 1–5 star ratings, descriptive reviews, and specific hardware tags (e.g., "Clean restrooms", "Fast WiFi", "Cable length short").
* **FR-COMMUNITY-02:** The system shall allow drivers to submit faulty charger reports (e.g., "Connector 2 latch broken", "Screen unresponsive"), immediately flagging the station for Station Admin review.
* **FR-COMMUNITY-03:** The system shall provide an Emergency SOS flow allowing drivers to trigger an emergency dispatch request with GPS coordinates, vehicle model, issue category (`battery_depleted`, `charger_unreachable`, `mechanical_breakdown`, `other`), and custom notes.
* **FR-COMMUNITY-04:** The system shall immediately push incoming SOS requests to the Support Staff real-time dashboard via dedicated Socket.io rooms.
* **FR-COMMUNITY-05:** Support Staff shall be able to assign tickets to themselves, update dispatch status (`open` -> `assigned` -> `en_route` -> `resolved`), add operational logs, and communicate resolution status back to the driver in real-time.
* **FR-COMMUNITY-06:** The system shall enforce automated BullMQ escalation timers: if an SOS request remains unassigned for > 5 minutes, priority escalation notifications are emitted.

### Module 7: Fleet Management Portal (`FR-FLEET`)
* **FR-FLEET-01:** Fleet Managers shall access a dedicated overview dashboard displaying total active vehicles, aggregated fleet SOC distribution, vehicles currently charging, and active SOS alerts.
* **FR-FLEET-02:** The system shall render a multi-vehicle live map view showing all fleet vehicles with color-coded SOC status badges.
* **FR-FLEET-03:** Fleet Managers shall access aggregated fleet analytics: total fleet distance traveled, fleet average energy efficiency (kWh/100km), total fleet charging expenditure, and cumulative fleet CO2 emissions avoided.
* **FR-FLEET-04:** Fleet Managers shall view individual vehicle detail drawers containing SOH degradation history, assigned driver logs, and scheduled charging reservations.

---

## 4. Non-Functional Requirements (NFRs)

### 4.1 Security & Authentication
* **NFR-SEC-01 (RBAC Integrity):** Every backend REST endpoint and WebSocket namespace must validate JWT role permissions. URL manipulation or parameter tampering must yield `403 Forbidden`.
* **NFR-SEC-02 (Credential Hardening):** Passwords stored via Argon2id (memory cost: 64MB, time cost: 3 iterations, parallelism: 1). Plaintext passwords must never appear in logs or error traces.
* **NFR-SEC-03 (Token Storage & Rotation):** Refresh tokens stored exclusively in `httpOnly`, `Secure`, `SameSite=Strict` cookies. Refresh token reuse triggers complete session revocation for that user.
* **NFR-SEC-04 (API Hardening):** Implement HTTP security headers via `helmet`, CORS restricted to trusted origin, body payload limits (1MB), and Redis-backed rate limiting (`express-rate-limit` with 100 req/min for authenticated endpoints, 10 req/min for auth login).

### 4.2 Performance & Responsiveness
* **NFR-PERF-01 (Spatial Query Latency):** PostGIS radius queries for charging stations within 25 km must execute in `< 50ms` database query time using GiST indexing.
* **NFR-PERF-02 (API Response Time):** 95th percentile API response time for cached and operational routes shall be `< 150ms`.
* **NFR-PERF-03 (Real-time Broadcast Latency):** Socket.io event dispatch to client UI rendering latency must be `< 200ms` under normal network conditions.
* **NFR-PERF-04 (Frontend Performance):** Next.js client bundle initial Core Web Vitals targets: Largest Contentful Paint (LCP) `< 2.0s`, First Input Delay (FID) `< 100ms`, Cumulative Layout Shift (CLS) `< 0.1`.

### 4.3 Scalability & Resilience
* **NFR-SCA-01 (Stateless API):** The Express API backend must remain strictly stateless, delegating session revocation to Redis and persistence to PostgreSQL.
* **NFR-SCA-02 (External API Resilience):** External API calls (OSRM, Open-Elevation, Open Charge Map) must be wrapped in timeout handlers (5s max), exponential backoff retries, and Redis caching layers to prevent third-party rate-limit exhaustion.

### 4.4 Accessibility & UX
* **NFR-ACC-01 (WCAG 2.1 AA):** High-contrast color palettes for light and dark modes, keyboard navigability across all forms and modals, explicit ARIA labels on map controls and telemetry charts.
* **NFR-ACC-02 (Responsive Form Factors):** Responsive web layout tailored for desktop dispatchers (Fleet/Admin/Support) down to mobile browsers (360px viewport width) for in-car driver operation.

### 4.5 Data Privacy & Sensitive Telemetry
* **NFR-PRIV-01 (Telemetry & Location Protection):** Precise driver GPS coordinates, real-time location histories, and battery telemetry are classified as sensitive personal data. Coordinates are accessible only by the owning Driver, their assigned Fleet Manager (if commercial), or assigned Support Staff during an active SOS incident.
* **NFR-PRIV-02 (Auditability):** Support staff SOS ticket access and location inspections must create an immutable audit log timestamp.

---

## 5. Scope Boundaries (v1 Release)

### In Scope (Mandatory Baseline)
* All 4 User Roles (`driver`, `fleet_manager`, `station_admin`, `support_staff`) with complete RBAC enforcement.
* All 5 Core Modules:
  1. Route & Range Planning (OSRM, Open-Elevation, deterministic `RangePredictor`, PostGIS charging stop insertion).
  2. Charging Station Locator (PostGIS spatial queries, connector filters, 30-min slot booking, live Socket.io occupancy push).
  3. Battery Health & Diagnostics (deterministic `SohEstimator`, thermal/fast-charge weighting, degradation curve charting).
  4. Trip Analytics & Carbon Offset (efficiency metrics, ICE fuel benchmark comparisons, CO2 savings, CSV export).
  5. Community & Support (reviews, fault reporting, real-time SOS workflow with support queue).
* Fleet Manager multi-vehicle monitoring and aggregate ESG reporting.
* Pure TypeScript deterministic prediction engine in backend domain layer.
* Monorepo architecture (`/frontend`, `/backend`, `/packages/types`, `/packages/config`, `/DOCS`) with Turborepo.
* Seeded demo datasets covering all 4 roles and realistic geographic hubs.

### Explicitly Out of Scope for v1
* Real credit card / payment gateway processing (charging reservations simulate tariff calculation and ledger records without live Stripe/Razorpay gateway).
* Physical in-vehicle OBD-II Bluetooth/CAN-bus hardware polling (telemetry is simulated/inputted via platform interfaces and seed generators).
* Native mobile application store builds (iOS/Android IPA/APK); the web app is built with 100% mobile-responsive Web standards.
* Real Machine Learning model training pipelines (Python microservices/PyTorch/TensorFlow are replaced with the deterministic, explainable TypeScript domain formula engine).

---

## 6. Measurable Success Metrics

| Module | Metric | Target SLA / Threshold |
|---|---|---|
| **Route & Range Planning** | Route computation + energy estimation time | `< 1.2 seconds` end-to-end |
| **Route & Range Planning** | Estimation formula explainability | 100% transparent coefficients documented |
| **Charging Station Locator** | Spatial radius search latency (50km radius) | `< 60ms` |
| **Charging Station Locator** | Slot double-booking rate | `0.0%` (strictly enforced via DB transactions) |
| **Real-time Layer** | Live occupancy & SOS socket broadcast latency | `< 150ms` |
| **Battery Health** | SOH degradation formula correlation | Consistent non-linear degradation matching thermal & fast-charge weights |
| **Community & SOS** | Emergency SOS notification dispatch to support queue | `< 500ms` |
| **System Reliability** | Test suite code coverage on prediction engine | `100%` unit test coverage on core math |

---

## 7. Domain Glossary

* **SOC (State of Charge):** The real-time remaining battery capacity expressed as a percentage (0% to 100%) of usable capacity.
* **SOH (State of Health):** The current maximum battery capacity compared to its nominal original factory capacity, expressed as a percentage (typically starting at 100% and degrading toward 70–80% over lifetime).
* **C-Rate:** Measure of the rate at which a battery is charged or discharged relative to its maximum capacity (e.g., 1C charges the entire battery in 1 hour; 3C fast charging charges it in 20 minutes).
* **DoD (Depth of Discharge):** The percentage of battery capacity that has been discharged relative to the overall capacity.
* **PostGIS / GiST:** PostgreSQL spatial database extension using Generalized Search Trees for sub-millisecond geographic geometry and geography searches.
* **OSRM (Open Source Routing Machine):** High-performance routing engine providing shortest and fastest path routing graphs on OpenStreetMap data.
* **OCM (Open Charge Map):** Open, global registry of electric vehicle charging locations.
* **RBAC (Role-Based Access Control):** Security architecture restricting system access to authorized users based on defined organisational roles.
