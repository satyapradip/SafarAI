# SafarAI — Page & Route Inventory & UI Architecture

**Document Version:** 2.0.0 (Consumer-First Dual-Journey Architecture)  
**Status:** Approved Page Inventory  
**Governing Standard:** Antigravity Glassmorphism & Neo-Brutalist Travel Component Architecture  
**Application:** `/frontend` (Next.js Latest App Router)  
**Location:** `/DOCS/PAGES.md`  

---

## 1. Consumer Route Map & Navigation Architecture

All routes are centered around the consumer traveler experience, with seamless dual-mode support for both EV and Scenic/Petrol roadtrippers:

| Route Path | Page Title | Primary UI Archetype / Key Widgets | Access Level |
| :--- | :--- | :--- | :--- |
| `/` | Aero-Origami Travel Horizon | Sky Gradient Hero + Dual-Mode Wizard Teaser + 3D Feature Grid | Public / All |
| `/login` | Consumer Sign In & Demo Access | Frosted Glass Card + 1-Click "Demo Explorer" Button + Zod Form | Public / Guest |
| `/register` | Create Traveler Account | Modern Onboarding Card + Dietary & Garage Preferences | Public / Guest |
| `/trips/plan` | Universal Trip Intent Wizard | 5-Step Animated Wizard + Dual-Mode Selector + Place Geocoding | Authenticated |
| `/routes/planner` | Route Planner & Corridor HUD | Dynamic Search Autocomplete + 3D Elevation Graph + Dynamic SOC Curve + Fast-Charger Recommendations + Corridor Places + Safety Radar | Authenticated |
| `/dashboard` | Traveler Cockpit & Horizon | Unified Roadtrip Cockpit + Active Journey Stats + Quick Actions | Authenticated |
| `/trips` | My Travel Journeys | Card Grid of Upcoming, Active, and Completed Trips | Authenticated |
| `/trips/[id]` | Multi-Day Interactive Itinerary | Day-by-Day Timeline + SSR-Safe Map + Weather Swaps + Scam Badges | Authenticated |
| `/trips/[id]/live`| Live In-Car Co-Pilot HUD | High-Contrast HUD + Turn-by-Turn Nav + Radial SOC Gauge + Voice AI | Authenticated |
| `/trips/[id]/journal`| Trip Memory Story & Journal | Shareable Story Card + Carbon Savings Benchmark + Review Hub | Authenticated |
| `/stations` | Charging Station Locator & Map | PostGIS Geospatial Radius Map + Fast Bay Filters + Proximity Feed | Authenticated |
| `/stations/[id]` | Station Profile & Live Occupancy | Connector Availability Pulse + Tariff Info + Instant Slot Booking | Authenticated |
| `/battery` | Battery Health & Diagnostics | Radial SoH Gauge + Fast-Charge Degradation Curve + AI Coaching | Authenticated (EV) |
| `/profile` | Traveler Profile & Garage | EV Vehicle Specs / Petrol Mileage + Dietary & Vibe Preferences | Authenticated |

---

## 2. Granular Page Specifications & Component Layouts

### 2.1 Public & Onboarding Horizon

#### 1. Landing Page — Intelligent Travel Hub
* **Route Path:** `/` (`src/app/page.tsx`)
* **Purpose:** Showcase SafarAI's dual-engine travel capabilities, physics precision, and curated tourism highlights.
* **Component Breakdown:**
  * `<LandingNavbar />`: Aero-origami brand logo, navigation links (`Plan Trip`, `EV Corridors`, `Chargers`, `Battery Health`), and "Sign In" pill button.
  * `<HeroHorizon />`: High-contrast display typography: *"TRAVEL BEYOND LIMITS — POWERED BY AI & CLEAN ENERGY"*.
  * `<FloatingTravelConsole />`: Realigned dual-mode teaser allowing visitors to immediately select `⚡ EV Roadtrip` or `🚗 Scenic Tourist` and enter origin/destination to launch the planner.
  * `<FeaturePillars />`: 4-pillar grid highlighting:
    1. Physics-Backed Range Engine
    2. Dynamic Weather-Aware Itineraries
    3. Women Safety & Tourist Scam Radar
    4. Guaranteed Fast-Charging Slot Reservations
  * `<ScenicCorridorsGrid />`: Popular scenic packages (e.g. *Mumbai-Goa Coastal Corridor*, *Delhi-Jaipur Heritage Circuit*, *Bangalore-Ooty Western Ghats Climb*).

#### 2. Consumer Login & 1-Click Demo Explorer
* **Route Path:** `/login` (`src/app/(auth)/login/page.tsx`)
* **Purpose:** Frictionless traveler login with zero enterprise role confusion.
* **Key Widgets:**
  * Frosted glass card with `backdrop-blur-xl`.
  * **⚡ 1-Click Demo Explorer Button:** Instantly authenticates first-time visitors into a fully seeded demo account with active itineraries and vehicle garage.
  * Standard Email & Password inputs with real-time Zod validation.

---

### 2.2 The Core Journey Experience

#### 3. Universal Trip Intent Wizard
* **Route Path:** `/trips/plan` (`src/app/trips/plan/page.tsx`)
* **Purpose:** The central entry point for generating personalized road trips.
* **5-Step Interactive Pipeline:**
  * **Mode Select:** Visual toggle between `⚡ Electric Odyssey` and `🚗 Scenic Explorer`.
  * **Step 1 (Route):** Origin & Destination geocoding search with distance and estimated drive time.
  * **Step 2 (Dates):** Calendar selector for departure date and trip duration (1–7 days).
  * **Step 3 (Group & Vibe):** Party size (Solo, Couple, Family, Friends) + Travel Vibe (Heritage, Nature, Food, Adventure).
  * **Step 4 (Budget & Food):** Budget bracket (Backpacker, Balanced, Luxury) + Food tastes (Pure Veg, Local Highway Food, Fine Dining).
  * **Step 5 (Vehicle Specs):** EV battery specs or petrol car efficiency parameters.
* **Action:** Submits to `/api/v1/trips/intent`, caches session ID, and redirects to `/routes/planner?intentSession={sessionId}`.

#### 3b. Route Planner & Corridor HUD
* **Route Path:** `/routes/planner` (`src/app/(dashboard)/routes/planner/page.tsx`)
* **Purpose:** Physics-backed route simulation, elevation profile breakdown, charging stop optimizer, curated corridor discovery, and women safety radar.
* **Key Capabilities & Widgets:**
  * **Dynamic Search Autocomplete & Quick Presets:** City search bar with real-time suggestion dropdown and compact corridor preset pills (Mumbai-Pune, Delhi-Agra, Bengaluru-Mysuru, Pune-Goa).
  * **Interactive Route Canvas:** Dynamic SSR-safe Leaflet interactive polyline with click-to-pick coordinates, waypoints, and candidate charging stops.
  * **Elevation & SoC Profile:** Synchronized dual-axis Recharts graph comparing terrain altitude (meters) against battery depletion curve (%).
  * **Energy Breakdown:** Dynamic physics consumption split (Rolling resistance, Aerodynamic drag, Gravitational potential elevation work, HVAC cabin demand, and Regenerative recovery).
  * **Corridor Charging Stop Optimizer:** Automatically inserts verified DC fast-chargers along the highway when arrival SoC drops below 15%, calculating charging dwell time via two-stage BMS non-linear taper curves.
  * **Highway Dhabas, Viewpoints & Stays (`<CorridorPlacesCard />`):** Curated POIs within 15–25 km highway buffer with category tabs (`All`, `Dhabas`, `Stays`, `Viewpoints`), strict pure-veg / Jain filtering, clean washroom ratings, and 1-tap addition as waypoints.
  * **Women Safety & Local Scam Radar (`<SafetyRadarBadge />`):** Empirical corridor safety index (0–100), 24/7 safe havens list, 1-tap emergency dialers (`112`, `1091`, `1033`), and documented real-world highway scam alerts with prevention tips.

#### 4. Multi-Day Interactive Itinerary & Route Explorer
* **Route Path:** `/trips/[id]` (`src/app/trips/[id]/page.tsx`)
* **Purpose:** Traveler's primary trip planning and review canvas.
* **Layout Structure:**
  * **Left Column (Timeline & Schedule):** Day tabs (`Day 1`, `Day 2`, `Day 3`). Chronological cards showing:
    * Departure times, scenic driving stretches, and highway dhaba stops.
    * Weather advisory pill (`☀️ Clear Skies` or `🌧️ Afternoon Rain — Visit Indoor Museum`).
    * Safety & Scam advisory pill (`🛡️ Safe Haven Verified` or `⚠️ Beware Unmetered Taxi Touts`).
    * Mandatory charging stop cards with reserved bay status (if EV mode).
  * **Right Column (Dynamic Route Map):** SSR-safe Leaflet map rendering full route geometry, color-coded elevation gradient, waypoints, charging pins, and restaurant locations.

#### 5. Live In-Car Co-Pilot HUD
* **Route Path:** `/trips/[id]/live` (`src/app/trips/[id]/live/page.tsx`)
* **Purpose:** High-contrast, hands-free in-trip companion.
* **Key Widgets:**
  * Oversized turn-by-turn instruction banner with distance countdown.
  * Dual circular gauges: Vehicle Speed (km/h) and Real-Time Remaining Battery SOC (%).
  * **Multilingual AI Assistant Drawer:** Push-to-talk voice assistant answering travel questions in English, Hindi, and regional languages.
  * **Quick Emergency SOS Button:** 3-second tactile hold button broadcasting live GPS coordinates to local emergency contacts and roadside assistance.
  * **Integrated Expense Splitter:** 1-tap logging for highway tolls, charging bills, and meal checks.

#### 6. Trip Memory Story & Journal
* **Route Path:** `/trips/[id]/journal` (`src/app/trips/[id]/journal/page.tsx`)
* **Purpose:** Post-trip celebration, carbon impact validation, and feedback loop.
* **Key Widgets:**
  * **Carbon & Financial Savings Badge:** Visual benchmark showing exact rupees saved and kilograms of CO2 avoided.
  * **Visual Story Card:** Downloadable image card summarizing route, distance, stops, and memories for social sharing.
  * **Station & Food Feedback Composer:** Quick 1-to-5 star rating for visited stops to continuously refine SafarAI's AI recommendation engine.

---

### 2.3 EV Specialized Modules (Prosumer Value)

#### 7. Charging Station Locator & 30-Minute Slot Booking
* **Route Path:** `/stations` and `/stations/[id]`
* **Purpose:** Explore over 14,000+ verified charging hubs with real-time bay occupancy.
* **Key Widgets:**
  * PostGIS spatial map with proximity pins.
  * Filter pills for connector type (`CCS2`, `Type 2`, `CHAdeMO`) and minimum power (`50 kW+`, `120 kW+`).
  * 30-minute interval visual availability grid with guaranteed slot reservation.

#### 8. Battery Health & SOH Diagnostics
* **Route Path:** `/battery` (`src/app/(dashboard)/battery/page.tsx`)
* **Purpose:** Explainable electrochemical battery aging analysis for personal EV owners.
* **Key Widgets:**
  * Radial State of Health (SoH) meter.
  * 8-Year degradation forecast curve against factory warranty threshold (70%).
  * Personalized AI preservation tips (e.g. optimal AC charging limits, heat mitigation).
