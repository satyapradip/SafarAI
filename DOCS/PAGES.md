# SafarAI — Page & Route Inventory

**Document Version:** 1.0.0  
**Status:** Approved for Implementation Baseline  
**Application:** `/frontend` (Next.js 14+ App Router)  
**Location:** `/DOCS/PAGES.md`  

---

## 1. Route Map & Role Access Matrix Summary

| Route Path | Page Title | Permitted Roles | Unauthorized Action |
|---|---|---|---|
| `/login` | Sign In | Public / All | Redirect to role dashboard if authenticated |
| `/register` | Create Account | Public / All | Redirect to role dashboard if authenticated |
| `/dashboard` | Role Switchboard Landing | Authenticated (All) | Redirect to `/login` |
| `/routes/planner` | Route & Range Planner | `DRIVER`, `FLEET_MANAGER` (Read-only) | Redirect to `/dashboard` |
| `/stations` | Charging Station Locator & Map | `DRIVER`, `FLEET_MANAGER`, `STATION_ADMIN` | Redirect to `/dashboard` |
| `/stations/[id]` | Station Details & Live Status | `DRIVER`, `FLEET_MANAGER`, `STATION_ADMIN` | Redirect to `/dashboard` |
| `/stations/[id]/book` | Charging Slot Reservation | `DRIVER` | Redirect / Disable with notice |
| `/battery` | Battery Health & Diagnostics | `DRIVER`, `FLEET_MANAGER` | Redirect to `/dashboard` |
| `/trips` | Trip History & Carbon Savings | `DRIVER`, `FLEET_MANAGER` | Redirect to `/dashboard` |
| `/community` | Community Reviews & Hub | `DRIVER`, `STATION_ADMIN` (Reviews of own) | Redirect to `/dashboard` |
| `/sos` | Emergency Roadside SOS | `DRIVER` | Redirect to `/dashboard` |
| `/fleet` | Fleet Operations Dashboard | `FLEET_MANAGER` | 403 / Redirect to `/dashboard` |
| `/fleet/vehicles` | Fleet Vehicle Inventory & Telemetry | `FLEET_MANAGER` | 403 / Redirect to `/dashboard` |
| `/admin/stations` | Station Admin Portal | `STATION_ADMIN` | 403 / Redirect to `/dashboard` |
| `/admin/stations/new` | Register Charging Station | `STATION_ADMIN` | 403 / Redirect to `/dashboard` |
| `/admin/stations/[id]/edit`| Edit Station Profile & Slots | `STATION_ADMIN` | 403 / Redirect to `/dashboard` |
| `/support/sos-queue` | Real-time Emergency SOS Dispatch | `SUPPORT_STAFF` | 403 / Redirect to `/dashboard` |
| `/profile` | User Profile & EV Management | Authenticated (All) | Redirect to `/login` |
| `/settings` | System & Notification Settings | Authenticated (All) | Redirect to `/login` |

---

## 2. Granular Page Specifications

### 2.1 Authentication Group `(auth)`

#### 1. Login Page
* **Route Path:** `/login` (`src/app/(auth)/login/page.tsx`)
* **Purpose:** Authenticate users across all 4 roles via email/password and establish dual-token session.
* **Key Components/Widgets:**
  * Quick-select Demo Role Login Switcher (Driver, Fleet Manager, Station Admin, Support Staff).
  * Email & Password Form (`react-hook-form` + Zod).
  * "Remember Me" toggle and "Forgot Password" link.
* **API Endpoints Called:**
  * `POST /api/v1/auth/login`
* **Access Control:** Public. If already authenticated, redirects to `/dashboard`.

#### 2. Registration Page
* **Route Path:** `/register` (`src/app/(auth)/register/page.tsx`)
* **Purpose:** Register new driver, station administrator, or fleet manager accounts.
* **Key Components/Widgets:**
  * Account Details Form (Name, Email, Password, Role selector).
  * Optional initial EV profile configuration (Make, Model, Battery Capacity kWh).
* **API Endpoints Called:**
  * `POST /api/v1/auth/register`
* **Access Control:** Public.

---

### 2.2 Driver & General Operational Group `(dashboard)`

#### 3. Switchboard Dashboard
* **Route Path:** `/dashboard` (`src/app/(dashboard)/page.tsx`)
* **Purpose:** Smart landing dashboard that automatically redirects or renders specialized widgets based on the active user's role.
* **Key Components/Widgets:**
  * Role-specific KPI metrics (e.g. Current SOC and recent trips for Driver; Fleet utilization for Fleet Manager; Station occupancy for Admin; Active SOS count for Support Staff).
  * Quick Action cards (Plan Route, Find Charger, SOS, Fleet Overview).
* **API Endpoints Called:**
  * `GET /api/v1/auth/me`
  * `GET /api/v1/vehicles` (Driver)
  * `GET /api/v1/fleet/overview` (Fleet Manager)
  * `GET /api/v1/sos/active` (Support Staff)
* **Access Control:** All authenticated roles.

#### 4. Route & Range Planner
* **Route Path:** `/routes/planner` (`src/app/(dashboard)/routes/planner/page.tsx`)
* **Purpose:** Energy-aware routing engine computing terrain elevation, speed drag, SOC degradation curve, and inserting optimal charging stops.
* **Key Components/Widgets:**
  * Origin/Destination geocoding search input.
  * Vehicle selector & Current SOC slider (10%–100%).
  * Weather / HVAC load toggle (AC on/off, ambient temp).
  * Interactive Leaflet Map with route polyline and color-coded elevation gradient.
  * Synchronized Elevation Profile & SOC Degradation Area Chart (Recharts).
  * Recommended Charging Stop Cards with detour distance and charging time estimates.
  * "Start Trip" / "Save Trip Plan" action buttons.
* **API Endpoints Called:**
  * `GET /api/v1/vehicles`
  * `POST /api/v1/routes/plan`
  * `POST /api/v1/trips`
* **Access Control:** `DRIVER` (Full), `FLEET_MANAGER` (Read-only simulation). Unauthorized roles redirected to `/dashboard`.

#### 5. Charging Station Locator & Map
* **Route Path:** `/stations` (`src/app/(dashboard)/stations/page.tsx`)
* **Purpose:** Interactive geospatial discovery of multi-network charging stations with real-time occupancy.
* **Key Components/Widgets:**
  * Fullscreen Leaflet Map with GiST spatial query viewport bounds search.
  * Multi-criteria Filter Bar: Connector standard (CCS2, Type 2, CHAdeMO), Min Power (kW), Tariff slider, Available slots only.
  * Split-screen Station List View sorted by proximity / detour.
  * Station Status Badges (Active, Busy, Maintenance).
  * Real-time Socket.io occupancy indicator pulse.
* **API Endpoints Called:**
  * `GET /api/v1/stations` (with spatial lat/lng/radius params)
* **Access Control:** `DRIVER`, `FLEET_MANAGER`, `STATION_ADMIN`.

#### 6. Station Details & Slot Reservation
* **Route Path:** `/stations/[id]` & `/stations/[id]/book` (`src/app/(dashboard)/stations/[id]/page.tsx`, `src/app/(dashboard)/stations/[id]/book/page.tsx`)
* **Purpose:** Inspect detailed station specifications, live connector availability, reviews, and reserve a 30-minute charging slot.
* **Key Components/Widgets:**
  * Station header with photo, network name, address, and live status.
  * Connector list with max power output (kW) and real-time bay occupancy.
  * Slot Time Picker (30-minute atomic intervals).
  * Tariff & Estimated Cost calculator.
  * Community review list and star rating summary.
  * "Confirm Reservation" button with instant modal receipt.
* **API Endpoints Called:**
  * `GET /api/v1/stations/:id`
  * `POST /api/v1/stations/:id/book`
  * `GET /api/v1/stations/:id/reviews`
* **Access Control:** Details open to all; booking restricted to `DRIVER`.

#### 7. Battery Health & Diagnostics
* **Route Path:** `/battery` (`src/app/(dashboard)/battery/page.tsx`)
* **Purpose:** Analyze EV battery State of Health (SOH), degradation stress drivers, and actionable longevity advice.
* **Key Components/Widgets:**
  * Radial SOH Gauge (% vs. nominal factory capacity).
  * Stress Factor Breakdown (DC Fast Charge %, High Temp Exposure hrs, Deep Discharges).
  * Historical SOH Degradation Curve vs. Ideal Baseline (Recharts).
  * Actionable Longevity Tips generated by `SohEstimator`.
  * Manual/Simulated Telemetry Log Ingestion Modal.
* **API Endpoints Called:**
  * `GET /api/v1/vehicles`
  * `GET /api/v1/battery/:vehicleId`
  * `POST /api/v1/battery/:vehicleId/log`
* **Access Control:** `DRIVER`, `FLEET_MANAGER`.

#### 8. Trip History & Carbon Savings Analytics
* **Route Path:** `/trips` (`src/app/(dashboard)/trips/page.tsx`)
* **Purpose:** Log completed trips and visualize financial savings and ESG carbon offset metrics.
* **Key Components/Widgets:**
  * Aggregate KPI Cards: Total Distance (km), Net Energy (kWh), Total Cost ($/₹), Total CO2 Avoided (kg), Trees Equivalent.
  * Cost-per-km vs. Petrol/Diesel Baseline Comparison Bar Chart.
  * Weekly & Monthly Efficiency Trends (Wh/km).
  * Filterable Trip Log Table with origin, destination, distance, duration, and energy.
  * "Export CSV / JSON" button for corporate expense reporting.
* **API Endpoints Called:**
  * `GET /api/v1/trips`
  * `GET /api/v1/trips/analytics`
* **Access Control:** `DRIVER`, `FLEET_MANAGER`.

#### 9. Community Reviews & Fault Reporting Hub
* **Route Path:** `/community` (`src/app/(dashboard)/community/page.tsx`)
* **Purpose:** Read community reviews, post ratings, and report faulty charging hardware.
* **Key Components/Widgets:**
  * Station Review Composer with 1–5 star rating and amenity tags.
  * Fault Report Submission Form (Connector broken, Screen offline, Cable damaged).
  * Community Feed of verified charging sessions and maintenance alerts.
* **API Endpoints Called:**
  * `GET /api/v1/stations`
  * `POST /api/v1/stations/:id/reviews`
* **Access Control:** `DRIVER`, `STATION_ADMIN`.

#### 10. Emergency Roadside Assistance (SOS)
* **Route Path:** `/sos` (`src/app/(dashboard)/sos/page.tsx`)
* **Purpose:** One-tap emergency dispatch workflow for stranded drivers with low battery or breakdown.
* **Key Components/Widgets:**
  * High-visibility Emergency Trigger Button with GPS coordinate auto-detection.
  * Issue Categorization Selector (`Battery Depleted`, `Charger Unreachable`, `Breakdown`, `Other`).
  * Live Ticket Status Tracker (`OPEN` -> `ASSIGNED` -> `EN_ROUTE` -> `RESOLVED`) connected to Socket.io.
  * Support Staff contact card and estimated arrival countdown.
  * Direct Call / Support Chat trigger.
* **API Endpoints Called:**
  * `POST /api/v1/sos`
  * `GET /api/v1/sos/:id`
* **Access Control:** `DRIVER`.

---

### 2.3 Role-Specific Portals

#### 11. Fleet Management Operations & Multi-Vehicle Map
* **Route Path:** `/fleet` & `/fleet/vehicles` (`src/app/(dashboard)/fleet/page.tsx`, `src/app/(dashboard)/fleet/vehicles/page.tsx`)
* **Purpose:** Centralized operational oversight of commercial EV fleets, real-time vehicle SOC tracking, and ESG compliance auditing.
* **Key Components/Widgets:**
  * Fleet Overview KPIs: Total Active EVs, Low Battery (<20%) Warnings, Currently Charging Count, Aggregate Distance.
  * Multi-Vehicle Live PostGIS Map with color-coded vehicle pins (Green: >50%, Amber: 20-50%, Red: <20%).
  * Fleet Vehicle Telemetry Table with driver assignments, current SOC, odometer, and SOH.
  * Corporate ESG Carbon Reduction Summary Card.
* **API Endpoints Called:**
  * `GET /api/v1/fleet/overview`
  * `GET /api/v1/fleet/vehicles`
* **Access Control:** Restricted strictly to `FLEET_MANAGER`. Unauthorized roles receive `403` and redirect.

#### 12. Charging Station Administrator Portal
* **Route Path:** `/admin/stations`, `/admin/stations/new`, `/admin/stations/[id]/edit` (`src/app/(dashboard)/admin/stations/...`)
* **Purpose:** Charge Point Operators (CPOs) manage their charging infrastructure, bay availability, and pricing.
* **Key Components/Widgets:**
  * Station Inventory Table with operational status toggles (Active / Maintenance / Offline).
  * Station Creation & Editing Form (Geographic coordinates, connector types, peak kW, tariff per kWh, total slot bays).
  * Real-time Slot Occupancy Monitor.
  * Fault Reports & Customer Feedback Review Drawer.
* **API Endpoints Called:**
  * `GET /api/v1/stations` (filtered to admin's stations)
  * `POST /api/v1/stations`
  * `PUT /api/v1/stations/:id`
  * `GET /api/v1/stations/:id/reviews`
* **Access Control:** Restricted strictly to `STATION_ADMIN`.

#### 13. Support Staff Emergency SOS Queue
* **Route Path:** `/support/sos-queue` (`src/app/(dashboard)/support/sos-queue/page.tsx`)
* **Purpose:** Real-time emergency desk dispatch console for triage and resolution of stranded driver incidents.
* **Key Components/Widgets:**
  * Live Incident Queue with real-time Socket.io push and audio alert toggle.
  * Incident Card: Driver name, phone number, vehicle model, battery SOC at incident, and issue type.
  * Interactive Dispatch Map displaying driver's exact coordinates.
  * "Claim Ticket", "Mark En Route", and "Resolve Ticket" workflow controls.
  * Incident Resolution Log & Dispatch Notes textarea.
* **API Endpoints Called:**
  * `GET /api/v1/sos/active`
  * `PATCH /api/v1/sos/:id/status`
* **Access Control:** Restricted strictly to `SUPPORT_STAFF`.

---

### 2.4 Shared Profile & Settings

#### 14. Profile & Vehicle Management
* **Route Path:** `/profile` (`src/app/(dashboard)/profile/page.tsx`)
* **Purpose:** Manage personal user details and registered electric vehicle garage.
* **Key Components/Widgets:**
  * User profile details (Name, Email, Role badge, Fleet affiliation).
  * EV Garage Management (Add vehicle, set default vehicle, edit battery capacity kWh, preferred connectors).
* **API Endpoints Called:**
  * `GET /api/v1/auth/me`
  * `GET /api/v1/vehicles`
  * `POST /api/v1/vehicles`
  * `DELETE /api/v1/vehicles/:id`
* **Access Control:** All authenticated roles.
