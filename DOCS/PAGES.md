# SafarAI — Page & Route Inventory & UI Architecture

**Document Version:** 2.0.0  
**Status:** Approved for Implementation Baseline  
**Governing Standard:** Antigravity Glassmorphism & Modern UI Component Architecture  
**Application:** `/frontend` (Next.js Latest App Router)  
**Location:** `/DOCS/PAGES.md`  

---

## 1. Route Map & Role Access Matrix Summary

| Route Path | Page Title | Permitted Roles | Design Archetype / Primary UI Widget | Unauthorized Action |
|---|---|---|---|---|
| `/` | Aero-Origami Landing & Explore Hub | Public / All | Hero Horizon + Segmented Floating Bar + 3D Feature Grid + Pricing Matrix | Render landing page with quick role demo switcher |
| `/login` | Sign In & Demo Switchboard | Public / All | Frosted Glass Card + Demo Role Pill Switcher + Zod Form | Redirect to role dashboard if authenticated |
| `/register` | Create Account & EV Setup | Public / All | Multi-step Glass Card + EV Garage Configuration | Redirect to role dashboard if authenticated |
| `/dashboard` | Role Switchboard Console | Authenticated (All) | Role-adaptive Hero HUD + Action Grid + Live Occupancy Feed | Redirect to `/login` |
| `/routes/planner` | Route & Range Energy Engine | `DRIVER`, `FLEET_MANAGER` (Read-only) | Split-Screen Leaflet Map + Elevation Profile Chart + Charging Itinerary | Redirect to `/dashboard` |
| `/stations` | Charging Station Locator & Map | `DRIVER`, `FLEET_MANAGER`, `STATION_ADMIN` | PostGIS Geospatial Map + Multi-Filter Bar + Proximity List | Redirect to `/dashboard` |
| `/stations/[id]` | Station Details & Live Status | `DRIVER`, `FLEET_MANAGER`, `STATION_ADMIN` | Station Hero Photo + Connector Grid + Real-time Pulse | Redirect to `/dashboard` |
| `/stations/[id]/book` | Charging Slot Reservation | `DRIVER` | 30-Min Time Interval Picker + Cost Calculator + Modal Receipt | Redirect / Disable with notice |
| `/battery` | Battery Health & Diagnostics | `DRIVER`, `FLEET_MANAGER` | Radial SOH Gauge + Stress Breakdown + AI Longevity Coaching | Redirect to `/dashboard` |
| `/trips` | Trip History & Carbon Savings | `DRIVER`, `FLEET_MANAGER` | ESG KPI Banner + Petrol Comparison Bar Chart + Export Table | Redirect to `/dashboard` |
| `/community` | Community Reviews & Hub | `DRIVER`, `STATION_ADMIN` (Own) | Verified Review Composer + Fault Report Drawer + Alert Feed | Redirect to `/dashboard` |
| `/sos` | Emergency Roadside SOS | `DRIVER` | High-Impact Pulse Button + GPS Auto-Detect + Live Incident HUD | Redirect to `/dashboard` |
| `/fleet` | Fleet Operations Dashboard | `FLEET_MANAGER` | Multi-Vehicle Live Map + SOC Warning Matrix + ESG Overview | 403 / Redirect to `/dashboard` |
| `/fleet/vehicles` | Fleet Vehicle Telemetry Inventory | `FLEET_MANAGER` | Filterable Data Table + Battery Health Status Badges | 403 / Redirect to `/dashboard` |
| `/admin/stations` | Station Admin Portal | `STATION_ADMIN` | Station Inventory Table + Slot Occupancy Monitor | 403 / Redirect to `/dashboard` |
| `/admin/stations/new` | Register Charging Station | `STATION_ADMIN` | Multi-tab Station Registration Wizard + Geocoding Picker | 403 / Redirect to `/dashboard` |
| `/admin/stations/[id]/edit`| Edit Station Profile & Slots | `STATION_ADMIN` | Connector & Tariff Configuration Deck | 403 / Redirect to `/dashboard` |
| `/support/sos-queue` | Real-time Emergency SOS Dispatch | `SUPPORT_STAFF` | Live Triage Queue + Map Dispatch HUD + Audio Notification | 403 / Redirect to `/dashboard` |
| `/profile` | User Profile & EV Management | Authenticated (All) | EV Garage Cards + Battery Spec Editor + Credentials Deck | Redirect to `/login` |
| `/settings` | System & Notification Settings | Authenticated (All) | Preference Toggles + Real-time Socket Settings | Redirect to `/login` |

---

## 2. Granular Page Specifications & Shadcn/UI Component Breakdown

### 2.1 Public & Landing Horizon

#### 0. Landing Page — Intelligent EV Travel Hub
* **Route Path:** `/` (`src/app/page.tsx`)
* **Purpose:** High-impact landing page showcasing SafarAI's aero-origami travel aesthetic, deterministic range engine, guaranteed slot booking, and ESG impact.
* **Design & UI Layout:**
  1. **Top Navigation Header:**
     * Left: 3D Origami Paper Plane emblem + `TRAVEL / SAFARAI` brand typography.
     * Center: Pill-shaped navigation links with smooth underline indicator (`Home`, `Route Planner`, `Chargers`, `Pricing`, `About Us`).
     * Right: Pill `Sign In` button (`variant="outline"`, rounded-full) with user avatar icon.
  2. **Hero Horizon Section:**
     * Sky Blue gradient backdrop (`#0a84ff` $\rightarrow$ `#0066cc` $\rightarrow$ `#0284c7`) with subtle cloud mist and 3D origami monument wireframes.
     * Bold display header: **"TRAVEL AROUND THE WORLD — EMPOWERED BY CLEAN ENERGY"**.
     * Script subheader: *"Explore. Charge. Discover."*
     * Call to action: "Explore Corridors" button with paper-plane trajectory arrow.
  3. **Floating Segmented Travel & EV Console (Shadcn Tabs + SegmentedInputGroup):**
     * Overlapping floating card with rounded-t-2xl tabs:
       * ⚡ `Route Planner` (Origin, Destination, Battery %, Date/Time, "Calculate Route" button).
       * 🔌 `Find Chargers` (Location, Connector Type, Min kW, "Search Hubs" button).
       * 🔋 `Battery Health` (Vehicle Model, Current SOH Scan).
       * 🚨 `Emergency SOS` (One-tap roadside emergency boost).
  4. **4-Pillar 3D Embossed Feature Highlights:**
     * 4-column responsive grid featuring embossed 3D icon tiles:
       * **Deterministic Range Physics** (3D Origami Speedometer)
       * **Guaranteed Slot Reservation** (3D Origami Shield & Check)
       * **24/7 Roadside SOS Dispatch** (3D Origami Headset & Beacon)
       * **ESG & Carbon Savings Engine** (3D Origami Earth & Leaf)
  5. **Curated EV Scenic Corridors & Popular Packages Grid:**
     * 4-column card grid with landscape photos, elevation gain pills, charging stop badges, price/energy estimates, and circular action buttons (`->`).
  6. **Tabbed Tier Pricing Matrix (Driver, Fleet, CPO):**
     * Integrated sky-blue header card with 4-tier comparison (`Starter`, `Driver Pro [Most Popular]`, `Commercial Fleet`, `Enterprise CPO`).
     * Checklist items with custom emerald checkmarks and "Select Plan" pill action triggers.
  7. **"How SafarAI Works" 4-Step Interactive Pipeline:**
     * 4-step horizontal pipeline with dashed trajectory vectors and 3D origami numbered icons.
  8. **Live Stats & Social Proof Testimonial Strip:**
     * Azure blue counter (`500K+ km`, `12K+ Chargers`, `99.8% Accuracy`, `24/7 Grid`) + Testimonial card with 3D origami heart emblem and 5-star rating.
* **Key Shadcn Components Used:** `Tabs`, `Button`, `Input`, `Card`, `Badge`, `Select`, `Slider`, `Tooltip`, `Separator`.
* **Access Control:** Public.

---

### 2.2 Authentication Group `(auth)`

#### 1. Login Page
* **Route Path:** `/login` (`src/app/(auth)/login/page.tsx`)
* **Purpose:** Authenticate users across all 4 roles via email/password and establish dual-token session.
* **Design & UI Layout:**
  * Centered glassmorphic card (`backdrop-blur-xl bg-white/80 dark:bg-slate-900/80 rounded-3xl shadow-soft-float p-8 border border-white/60`).
  * 3D origami emblem at top.
  * **Quick-Select Demo Role Switcher:** 4 pill buttons (`Driver`, `Fleet Manager`, `Station Admin`, `Support Staff`) for instant 1-click credential prefill.
  * Form fields (`Email`, `Password`) with inner icon adornments.
  * "Remember Me" checkbox and "Forgot Password" link.
  * Primary submit button with azure sky gradient and hover glow.
* **Key Shadcn Components Used:** `Card`, `Button`, `Input`, `Badge`, `Separator`.
* **API Endpoints Called:** `POST /api/v1/auth/login`.
* **Access Control:** Public.

#### 2. Registration Page
* **Route Path:** `/register` (`src/app/(auth)/register/page.tsx`)
* **Purpose:** Register new driver, station administrator, or fleet manager accounts.
* **Design & UI Layout:**
  * Two-column split glass card: Left column highlights EV journey perks; Right column contains registration form.
  * Role selection tabs (`Driver`, `Fleet Manager`, `Station Operator`).
  * Optional initial EV Garage configuration (Make, Model, Battery Capacity in kWh, Preferred Connector).
* **Key Shadcn Components Used:** `Card`, `Button`, `Input`, `Tabs`, `Select`, `Badge`.
* **API Endpoints Called:** `POST /api/v1/auth/register`.
* **Access Control:** Public.

---

### 2.3 Driver & General Operational Group `(dashboard)`

#### 3. Switchboard Dashboard
* **Route Path:** `/dashboard` (`src/app/(dashboard)/page.tsx`)
* **Purpose:** Smart landing dashboard that automatically renders specialized telemetry widgets based on the active user's role.
* **Design & UI Layout:**
  * **Hero Greeting Banner:** Sky gradient card with 3D origami paper plane, personalized greeting, and live vehicle SOC summary badge.
  * **Role-Specific KPI Strip (4 Embossed Metric Cards):**
    * *Driver:* Current SOC %, Est. Remaining Range (km), Monthly CO2 Saved (kg), Active Reservations.
    * *Fleet Manager:* Active Fleet Count, Low SOC Warnings (<20%), Active En-Route Trips, Total Daily kWh.
    * *Station Admin:* Active Charging Bays, Today's Revenue, Average Dwell Time, Pending Fault Reports.
    * *Support Staff:* Active SOS Queue, Average Response Time (<3 min), En-Route Responders, Resolved Today.
  * **Floating Quick Action Console:** Direct access to Route Planner, Nearby Chargers, SOS Dispatch, and Battery Scan.
  * **Live Activity Feed:** Real-time Socket.io events stream (e.g. "Station A2 Occupied", "SOS Dispatched", "Slot Reserved").
* **Key Shadcn Components Used:** `Card`, `Button`, `Badge`, `Progress`, `Tabs`, `Separator`, `Tooltip`.
* **API Endpoints Called:** `GET /api/v1/auth/me`, `GET /api/v1/vehicles`, `GET /api/v1/fleet/overview`, `GET /api/v1/sos/active`.
* **Access Control:** All authenticated roles.

#### 4. Route & Range Planner
* **Route Path:** `/routes/planner` (`src/app/(dashboard)/routes/planner/page.tsx`)
* **Purpose:** Deterministic energy-aware routing engine computing terrain elevation, aerodynamic speed drag, HVAC load, SOC degradation curve, and inserting optimal charging stops.
* **Design & UI Layout:**
  * **Top Segmented Search Deck:** Origin, Destination, Vehicle Garage Selector, Starting SOC Slider (10%–100%), AC/Climate Toggle, and "Optimize Energy Route" button.
  * **Split-Screen Layout (50/50 Desktop):**
    * **Left Interactive Leaflet Map:** Custom road network polyline colored dynamically by elevation slope (Green = Flat/Regen downhill, Amber = Moderate incline, Red = Steep mountain climb) with custom pulsing charger waypoints.
    * **Right Telemetry & Analytics Console:**
      * Synchronized Elevation Profile vs. Battery SOC Degradation Area Chart (Recharts) with tooltip hover synchronization.
      * Itinerary Itinerary Cards: Turn-by-turn charging stop recommendations (Station Name, Power kW, Detour Distance km, Recommended Charge Duration, Est. Cost).
      * Summary Metrics Card: Total Distance, Total Travel Time, Total Net kWh, End-of-Trip SOC %.
      * Action Bar: "Start Navigation", "Reserve All Charging Slots", "Export PDF Trip Itinerary".
* **Key Shadcn Components Used:** `Card`, `Button`, `Input`, `Slider`, `Select`, `Badge`, `Tooltip`, `Accordion`, `Dialog`.
* **API Endpoints Called:** `GET /api/v1/vehicles`, `POST /api/v1/routes/plan`, `POST /api/v1/trips`.
* **Access Control:** `DRIVER` (Full), `FLEET_MANAGER` (Read-only simulation).

#### 5. Charging Station Locator & Map
* **Route Path:** `/stations` (`src/app/(dashboard)/stations/page.tsx`)
* **Purpose:** Interactive geospatial discovery of multi-network charging stations with real-time occupancy.
* **Design & UI Layout:**
  * **Top Filter Pill Bar:** Connector Standard filter (`CCS2`, `Type 2`, `CHAdeMO`, `GB/T`), Min Power Slider (`22 kW` to `350 kW`), Availability toggle (`Available Bays Only`), Tariff range slider.
  * **Split-Screen View (Map 60% / Sidebar 40%):**
    * **Leaflet Spatial Map:** PostGIS GiST viewport radius search, custom SVG cluster markers, live bay occupancy ring.
    * **Station List Cards (Scrollable Feed):** Station photo, operator logo, distance/detour pill, live connector availability pill (`3 of 4 Bays Free` with pulsing green dot), tariff per kWh, and direct "Reserve Slot" action button.
* **Key Shadcn Components Used:** `Card`, `Button`, `Input`, `Badge`, `Slider`, `Sheet`, `Select`, `Tooltip`.
* **API Endpoints Called:** `GET /api/v1/stations` (spatial bounding box params).
* **Access Control:** `DRIVER`, `FLEET_MANAGER`, `STATION_ADMIN`.

#### 6. Station Details & Slot Reservation
* **Route Path:** `/stations/[id]` & `/stations/[id]/book` (`src/app/(dashboard)/stations/[id]/page.tsx`, `src/app/(dashboard)/stations/[id]/book/page.tsx`)
* **Purpose:** Inspect detailed station specifications, live connector availability, reviews, and reserve a guaranteed 30-minute charging slot.
* **Design & UI Layout:**
  * **Station Hero Header:** High-res image banner, operator badge, verified certification tag, full address, and live operational status indicator.
  * **Connector Bay Grid:** Visual connector cards displaying plug standard (CCS2/Type 2), max power kW, voltage, live bay status (Free/Busy), and price per kWh.
  * **Slot Time Interval Picker (30-min Atomic Segments):** Interactive visual time grid showing available vs reserved slots with 1-click booking selection.
  * **Tariff & Cost Estimator:** Real-time dynamic cost calculator based on vehicle battery capacity and target SOC.
  * **Community Reviews & Star Rating Summary:** Driver reviews, verified photos, and amenity tags (Café, Restrooms, 24/7 Security, Wi-Fi).
  * **Reservation Confirmation Modal (Shadcn Dialog):** Instant animated booking pass with QR code, navigation handoff button (Google Maps / Apple Maps / SafarAI In-App), and calendar sync.
* **Key Shadcn Components Used:** `Card`, `Button`, `Badge`, `Dialog`, `Progress`, `Separator`, `Tooltip`.
* **API Endpoints Called:** `GET /api/v1/stations/:id`, `POST /api/v1/stations/:id/book`, `GET /api/v1/stations/:id/reviews`.
* **Access Control:** Details open to all; booking restricted to `DRIVER`.

#### 7. Battery Health & Diagnostics
* **Route Path:** `/battery` (`src/app/(dashboard)/battery/page.tsx`)
* **Purpose:** Analyze EV battery State of Health (SOH), degradation stress drivers, and actionable longevity advice.
* **Design & UI Layout:**
  * **Centerpiece Radial SOH Gauge:** Circular SVG gauge displaying real-time State of Health % relative to factory original capacity with color transition (Green $>90\%$, Emerald $80-90\%$, Amber $<80\%$).
  * **Stress Factor Breakdown HUD (3 Embossed Cards):**
    * DC Fast Charge Percentage (e.g. `34%` of total energy from DCFC).
    * High-Temperature Thermal Exposure hours ($>38^\circ\text{C}$).
    * Deep Discharge Cycles ($<10\%$ SOC events).
  * **Historical SOH Degradation Curve (Recharts):** Visual graph comparing actual vehicle battery trajectory against theoretical ideal baseline over odometer distance.
  * **AI Longevity Coaching Deck:** Tailored, actionable bullet recommendations generated by `SohEstimator` (e.g., *"Set home charging limit to 80% for daily commutes to gain +2.4 years of cell longevity"*).
* **Key Shadcn Components Used:** `Card`, `Button`, `Progress`, `Badge`, `Tooltip`, `Dialog`.
* **API Endpoints Called:** `GET /api/v1/vehicles`, `GET /api/v1/battery/:vehicleId`, `POST /api/v1/battery/:vehicleId/log`.
* **Access Control:** `DRIVER`, `FLEET_MANAGER`.

#### 8. Trip History & Carbon Savings Analytics
* **Route Path:** `/trips` (`src/app/(dashboard)/trips/page.tsx`)
* **Purpose:** Log completed trips and visualize financial savings and ESG carbon offset metrics.
* **Design & UI Layout:**
  * **Hero ESG Impact Banner:** Sky gradient glass banner displaying:
    * Total Clean km Driven
    * Total CO2 Avoided (kg)
    * Trees Planted Equivalent
    * Net Financial Fuel Savings ($/₹ vs Petrol Baseline)
  * **Comparison Bar Chart:** Cost-per-km breakdown (EV Electricity vs Diesel vs Petrol).
  * **Efficiency Trend Chart:** Wh/km consumption curves over weekly/monthly intervals.
  * **Filterable Trip Log Table (Shadcn Table):** Columns for Date, Route Name, Distance (km), Duration, Total Energy (kWh), Charging Stops, Cost, and ESG Certificate download button.
  * **Export Trigger:** One-click CSV and formatted PDF corporate expense report generation.
* **Key Shadcn Components Used:** `Card`, `Button`, `Table`, `Badge`, `Select`, `Tooltip`.
* **API Endpoints Called:** `GET /api/v1/trips`, `GET /api/v1/trips/analytics`.
* **Access Control:** `DRIVER`, `FLEET_MANAGER`.

#### 9. Community Reviews & Fault Reporting Hub
* **Route Path:** `/community` (`src/app/(dashboard)/community/page.tsx`)
* **Purpose:** Read community reviews, post ratings, and report faulty charging hardware.
* **Design & UI Layout:**
  * **Community Feed:** Verified driver check-ins, charging speed reports, and amenities ratings.
  * **Review Composer Modal:** 5-star rating selector, tag pills (Clean Area, Fast Wi-Fi, Food Court), photo upload, and text review.
  * **Fault Reporting Drawer:** Issue type dropdown (`Connector Broken`, `Screen Offline`, `Payment Terminal Failed`, `ICEd - ICE Car Blocking Bay`), description, and photo submission.
* **Key Shadcn Components Used:** `Card`, `Button`, `Input`, `Dialog`, `Sheet`, `Badge`, `Separator`.
* **API Endpoints Called:** `GET /api/v1/stations`, `POST /api/v1/stations/:id/reviews`.
* **Access Control:** `DRIVER`, `STATION_ADMIN`.

#### 10. Emergency Roadside Assistance (SOS)
* **Route Path:** `/sos` (`src/app/(dashboard)/sos/page.tsx`)
* **Purpose:** One-tap emergency dispatch workflow for stranded drivers with low battery or breakdown.
* **Design & UI Layout:**
  * **High-Impact Emergency Button:** Pulsing crimson/coral circular button with inner glow (`animate-pulse shadow-[0_0_50px_rgba(239,68,68,0.4)]`).
  * **GPS Auto-Lock Banner:** Live latitude/longitude coordinate lock with accuracy radius indicator.
  * **Incident Categorization Selector (4 Pill Cards):**
    * 🪫 `Battery Completely Depleted`
    * 🔌 `Charger Unreachable / Broken`
    * 🚗 `Vehicle Mechanical Breakdown`
    * ❓ `Other Roadside Emergency`
  * **Live Dispatch Tracking HUD (Socket.io Connected):**
    * 4-Stage Status Stepper: `TICKET CREATED` $\rightarrow$ `ASSIGNED TO DISPATCHER` $\rightarrow$ `RESCUE UNIT EN ROUTE` $\rightarrow$ `ASSISTANCE COMPLETED`.
    * Responder Card: Name, mobile unit vehicle, phone call button, and live ETA countdown.
* **Key Shadcn Components Used:** `Card`, `Button`, `Badge`, `Progress`, `Dialog`, `Tooltip`.
* **API Endpoints Called:** `POST /api/v1/sos`, `GET /api/v1/sos/:id`.
* **Access Control:** `DRIVER`.

---

### 2.4 Role-Specific Portals

#### 11. Fleet Management Operations & Multi-Vehicle Map
* **Route Path:** `/fleet` & `/fleet/vehicles` (`src/app/(dashboard)/fleet/page.tsx`, `src/app/(dashboard)/fleet/vehicles/page.tsx`)
* **Purpose:** Centralized operational oversight of commercial EV fleets, real-time vehicle SOC tracking, and ESG compliance auditing.
* **Design & UI Layout:**
  * **Fleet Telemetry Overview (4 Glass Cards):** Active Fleet Total, Critical SOC Alerts ($<20\%$), Currently Charging Count, Aggregate Distance (km).
  * **Fullscreen Multi-Vehicle PostGIS Map:** Real-time vehicle location pins color-coded by battery level (Green $>50\%$, Amber $20-50\%$, Red $<20\%$) with driver popups and active destination polylines.
  * **Fleet Vehicle Inventory Table:** Vehicle Model, VIN, Assigned Driver, Real-time SOC %, Current Speed, SOH %, Last Charged, Actions (Dispatch, View History).
  * **Corporate ESG Audit Drawer:** Aggregated carbon avoidance reports for corporate sustainability compliance.
* **Key Shadcn Components Used:** `Card`, `Button`, `Table`, `Badge`, `Sheet`, `Select`, `Tooltip`.
* **API Endpoints Called:** `GET /api/v1/fleet/overview`, `GET /api/v1/fleet/vehicles`.
* **Access Control:** Restricted strictly to `FLEET_MANAGER`.

#### 12. Charging Station Administrator Portal
* **Route Path:** `/admin/stations`, `/admin/stations/new`, `/admin/stations/[id]/edit` (`src/app/(dashboard)/admin/stations/...`)
* **Purpose:** Charge Point Operators (CPOs) manage their charging infrastructure, bay availability, and pricing.
* **Design & UI Layout:**
  * **Station Inventory Grid:** Station name, location, total bays, operational status toggle (`Active`, `Maintenance`, `Offline`), live occupancy percentage.
  * **Station Configuration Wizard:** Multi-step form with map coordinate pin, connector type setup (CCS2, Type 2, CHAdeMO), peak power output (kW), tariff rates ($/kWh or ₹/kWh), and slot capacities.
  * **Live Slot Occupancy Monitor:** Visual bay grid displaying active charging sessions, energy delivered (kWh), and session timers.
  * **Hardware Fault Triage Deck:** Community reports queue with "Acknowledge", "Dispatch Maintenance", and "Resolve" actions.
* **Key Shadcn Components Used:** `Card`, `Button`, `Input`, `Table`, `Tabs`, `Badge`, `Dialog`.
* **API Endpoints Called:** `GET /api/v1/stations`, `POST /api/v1/stations`, `PUT /api/v1/stations/:id`.
* **Access Control:** Restricted strictly to `STATION_ADMIN`.

#### 13. Support Staff Emergency SOS Queue
* **Route Path:** `/support/sos-queue` (`src/app/(dashboard)/support/sos-queue/page.tsx`)
* **Purpose:** Real-time emergency desk dispatch console for triage and resolution of stranded driver incidents.
* **Design & UI Layout:**
  * **Live Triage Incident Queue:** Real-time list of incoming SOS requests ordered by urgency and elapsed time with audible chime toggle.
  * **Incident Inspector Card:** Stranded driver profile, contact number, EV make/model, initial SOC at incident, and issue category.
  * **Interactive Dispatch Map:** Visual pinpoint of stranded driver coordinates, nearby mobile charging units, and recovery route polyline.
  * **Workflow Action Deck:** One-click buttons to `Claim Ticket`, `Assign Mobile Unit`, `Mark En Route`, and `Resolve Ticket` with resolution notes modal.
* **Key Shadcn Components Used:** `Card`, `Button`, `Badge`, `Table`, `Dialog`, `Sheet`.
* **API Endpoints Called:** `GET /api/v1/sos/active`, `PATCH /api/v1/sos/:id/status`.
* **Access Control:** Restricted strictly to `SUPPORT_STAFF`.

---

### 2.5 Shared Profile & Settings

#### 14. Profile & Vehicle Management
* **Route Path:** `/profile` (`src/app/(dashboard)/profile/page.tsx`)
* **Purpose:** Manage personal user details and registered electric vehicle garage.
* **Design & UI Layout:**
  * **User Profile Card:** User name, email, role badge, organization affiliation.
  * **EV Garage Deck:** Registered vehicles grid with make, model, battery capacity (kWh), preferred connector badges, and "Add New EV" modal wizard.
* **Key Shadcn Components Used:** `Card`, `Button`, `Input`, `Badge`, `Dialog`, `Select`.
* **API Endpoints Called:** `GET /api/v1/auth/me`, `GET /api/v1/vehicles`, `POST /api/v1/vehicles`, `DELETE /api/v1/vehicles/:id`.
* **Access Control:** All authenticated roles.

#### 15. System & Notification Settings
* **Route Path:** `/settings` (`src/app/(dashboard)/settings/page.tsx`)
* **Purpose:** Configure notification preferences, theme settings, and telemetry units.
* **Design & UI Layout:**
  * **Theme Switcher:** Aero Sky Light Mode / Midnight Telemetry Dark Mode.
  * **Unit Preferences:** Metric (km, kWh/100km, °C) vs Imperial (mi, mi/kWh, °F).
  * **Real-time Alert Toggles:** Push notifications for slot reservations, low-SOC threshold alerts, and community maintenance warnings.
* **Key Shadcn Components Used:** `Card`, `Button`, `Badge`, `Separator`.
* **Access Control:** All authenticated roles.
