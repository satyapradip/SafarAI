# SafarAI — Phased Delivery Roadmap & Sub-Chunk Execution Plan

**Document Version:** 2.1.0 (Ultra-Granular Zero-Complexity Strategy)  
**Status:** Approved Implementation Roadmap (Phase 0, 1 & 2 Completed | Phase 3 Active)  
**Execution Strategy:** Consumer-First Dual-Engine Build Order (Smallest Atomic Sub-Phases)  
**Living Memory Protocol:** Update `/DOCS/MEMORY.md` and `/DOCS/PHASES.md` after EVERY completed or semi-completed task.  
**Location:** `/DOCS/PHASES.md`  

---

## 1. Master Phase Dependency Map

```mermaid
flowchart TD
    P0["Phase 0: Infrastructure & Core Engine Baseline (Complete)"]
    
    subgraph Phase1 ["Phase 1: Consumer Auth & Onboarding Clean-up"]
        P1A["1A: Clean Consumer Auth Backend (Single TRAVELER Identity)"]
        P1B["1B: Sleek Glassmorphic Consumer Login & 1-Click Demo Explorer"]
        P1A --> P1B
    end

    subgraph Phase2 ["Phase 2: Universal Dual-Mode Trip Intent Wizard"]
        P2A["2A: Common Trip Setup Wizard UI (Origin, Dates, Group, Budget, Food)"]
        P2B["2B: Mode-Specific Parameter Selectors (EV Specs vs Petrol/Scenic)"]
        P2A --> P2B
    end

    subgraph Phase3 ["Phase 3: Dual Intelligence Domain Services"]
        P3A["3A: EV Physics Engine & Corridor Charging Optimizer"]
        P3B["3B: Tourism, Food & Stays Discovery Service"]
        P3C["3C: Women Safety & Local Scam Radar"]
        P3A --> P3B --> P3C
    end

    subgraph Phase4 ["Phase 4: Unified AI Planning & Itinerary Engine"]
        P4A["4A: AI Prompt Orchestration & Weather-Aware Dynamic Reordering"]
        P4B["4B: Interactive Multi-Day Itinerary UI with Leaflet Route HUD"]
        P4A --> P4B
    end

    subgraph Phase5 ["Phase 5: Shared Live-Trip Companion (Co-Pilot HUD)"]
        P5A["5A: Live Navigation & Real-time Telemetry HUD"]
        P5B["5B: Multilingual AI Travel Assistant & 1-Tap SOS Dispatch"]
        P5C["5C: Smart Expense Tracker & Bill Splitter"]
        P5A --> P5B --> P5C
    end

    subgraph Phase6 ["Phase 6: Post-Trip Memory & Carbon Analytics"]
        P6A["6A: Carbon Offset & Cost Savings Benchmark"]
        P6B["6B: Interactive Photo Memory Journal & Feedback Loop"]
        P6A --> P6B
    end

    P0 --> P1A
    P1B --> P2A
    P2B --> P3A
    P3C --> P4A
    P4B --> P5A
    P5C --> P6A
```

---

## 2. Granular Sub-Phase Specifications

---

### Phase 1: Consumer Auth & Onboarding Clean-Up

#### Sub-Phase 1A: Clean Consumer Auth Backend & Schema Migration
* **Objective:** Streamline the authentication service and database to treat every incoming consumer as a `TRAVELER` by default. Strip B2B role requirements from registration and token generation.
* **What You Will Achieve After Completion:**
  * Clean, lightning-fast registration and login APIs without needing role selection.
  * Standard JWT payload containing `{ id, email, name, role: 'TRAVELER' }`.
* **Exact Deliverables:**
  * `packages/types/src/auth/index.ts` (Cleaned `registerRequestSchema` and `UserDto`).
  * `backend/src/services/auth.service.ts` (Default role assignment, zero fleet dependency).
  * `backend/src/controllers/auth.controller.ts` (Cookie-safe refresh tokens).
* **Multiple Verification Methods:**
  * **Test 1 (Automated):** Run `pnpm --filter @safarai/backend test auth` verifying 201 Created without providing role.
  * **Test 2 (API Curl):** `curl -X POST http://localhost:4000/api/v1/auth/register -H "Content-Type: application/json" -d '{"name":"Explorer","email":"traveler@safarai.io","password":"Password123"}'` returns `{ success: true, data: { user: { role: "TRAVELER" } } }`.
  * **Test 3 (Token Validation):** Decode JWT access token and verify zero undefined claims.
  * **Test 4 (Zero-Error Check):** Verify TypeScript compiler outputs 0 warnings.

#### Sub-Phase 1B: Sleek Glassmorphic Consumer Login & 1-Click Demo Explorer
* **Objective:** Remove the 4-role switcher (`DRIVER`, `FLEET_MANAGER`, `STATION_ADMIN`, `SUPPORT_STAFF`) from the login and register pages. Provide a stunning consumer login card with a "1-Click Demo Explorer" button.
* **What You Will Achieve After Completion:**
  * A welcoming, modern consumer login screen that looks like a high-end travel product.
  * Instant 1-click access for anyone testing the platform.
* **Exact Deliverables:**
  * `frontend/src/app/(auth)/login/page.tsx` (Redesigned with glassmorphic cards and demo explorer button).
  * `frontend/src/app/(auth)/register/page.tsx` (Traveler onboarding form).
  * `frontend/src/providers/AuthProvider.tsx` (Updated demo credentials for instant traveler access).
* **Multiple Verification Methods:**
  * **Test 1 (Visual Check):** Visit `http://localhost:3000/login`; verify role buttons are replaced by clean traveler branding.
  * **Test 2 (1-Click Action):** Click "⚡ Explore as Demo Traveler"; verify instant login and smooth redirect to `/dashboard`.
  * **Test 3 (Mobile Responsiveness):** Test on simulated iPhone 14 screen (390px width); verify zero horizontal scroll.
  * **Test 4 (Console Errors):** Open browser DevTools; ensure zero React hydration or key warnings.

---

### Phase 2: Universal Dual-Mode Trip Intent Wizard

#### Sub-Phase 2A: Common Trip Setup Wizard UI (Origin, Dates, Group, Budget, Food)
* **Objective:** Replace fragmented landing page inputs with a guided 5-step travel intent wizard capturing the core trip foundation.
* **What You Will Achieve After Completion:**
  * An intuitive, beautiful step-by-step wizard where travelers enter:
    1. Origin & Destination with instant geocoding autocomplete.
    2. Travel Dates & Duration (Single-day or multi-day trip calendar).
    3. Group Dynamics (Solo, Couple, Family, Friends).
    4. Budget Bracket (Backpacker, Balanced, Luxury).
    5. Dietary & Travel Vibe (Pure Veg, Local Cuisine, Nature, Heritage).
* **Exact Deliverables:**
  * `frontend/src/components/wizard/CommonTripSetup.tsx` (Interactive step-by-step form).
  * `packages/types/src/trip/index.ts` (Zod schemas for `TripIntentRequest`).
  * `frontend/src/app/trips/plan/page.tsx` (Wizard page shell).
* **Multiple Verification Methods:**
  * **Test 1 (Automated):** Zod schema validation tests with valid/invalid budgets and dates.
  * **Test 2 (UI Interaction):** Step through Steps 1 to 5; verify smooth animated transitions between steps.
  * **Test 3 (State Persistence):** Refresh page mid-wizard; verify state is preserved in local storage.
  * **Test 4 (Accessibility):** Verify all input elements have keyboard focus rings and `aria-labels`.

#### Sub-Phase 2B: Mode-Specific Parameter Selectors (EV Specs vs Petrol/Scenic)
* **Objective:** Add the prominent Mode Switcher (`⚡ Electric Odyssey` vs `🚗 Scenic Explorer`) and render mode-specific parameters.
* **What You Will Achieve After Completion:**
  * If EV is selected: Shows vehicle picker (Nexon EV, ZS EV, Ioniq 5), Starting SOC slider (0–100%), and AC comfort toggle.
  * If Petrol/Tourist is selected: Shows vehicle fuel type, preferred pace, and scenic corridor toggles (coastal vs expressways).
* **Exact Deliverables:**
  * `frontend/src/components/wizard/EVParamSelector.tsx` (Battery & car specs).
  * `frontend/src/components/wizard/TouristParamSelector.tsx` (Scenic & pace specs).
  * `frontend/src/components/wizard/ModeSelectorCard.tsx` (High-contrast visual toggle).
* **Multiple Verification Methods:**
  * **Test 1 (State Switching):** Toggle between EV and Petrol; verify correct parameter cards animate into view.
  * **Test 2 (Boundary Validation):** Attempt to set SOC to 105% or -5%; verify slider clamps within 0–100%.
  * **Test 3 (Mobile Touch):** Test slider drag interaction on mobile touch screen simulation.
  * **Test 4 (Payload Generation):** Inspect generated JSON payload; verify it matches `TripPlanRequestDto`.

---

### Phase 3: Dual Intelligence Domain Services

#### Sub-Phase 3A: EV Physics Engine & Corridor Charging Optimizer (ACTIVE / IN-PROGRESS)
* **Objective:** Wire the deterministic `RangePredictor` physics engine to calculate energy consumption along the route, hydrate wizard intent sessions into the route planner HUD, and automatically insert required DC fast-charging corridor stops when SOC falls below 15%.
* **Granular Sub-Chunk Breakdown:**
  * **Sub-Phase 3A.1 — Core Physics Math & Route Simulation (`COMPLETED`):**
    * Physics calculation for aerodynamic drag ($F_{drag} = \frac{1}{2} \rho C_d A v^2$), rolling resistance, gravitational work ($m \cdot g \cdot \Delta h$), and HVAC cabin consumption.
    * Segment-by-segment waypoint energy and SoC degradation in `backend/src/domain/prediction/range-predictor.ts`.
    * Unit test suite verifying mathematical correctness.
  * **Sub-Phase 3A.2 — Wizard Intent Session Hydration into Planner (`COMPLETED`):**
    * Enabled `frontend/src/app/(dashboard)/routes/planner/page.tsx` to read `?intentSession={sessionId}` query parameter within React `<Suspense>`.
    * Hydrated cached session via `GET /api/v1/trips/intent/:sessionId` and auto-populated origin, destination, vehicle battery specs, AC settings, and target arrival SoC.
    * Added active Neo-Brutalist session banner and automatic calculation trigger, establishing a seamless bridge from Wizard submission to Route simulation.
  * **Sub-Phase 3A.3 — PostGIS Corridor Station Optimizer & Charging Stops (`ACTIVE / IN-PROGRESS`):**
    * **Micro-Task 3A.3.1 (Interactive Map Click-to-Select Origin/Destination):** `COMPLETED`
      * Added Leaflet click event handler (`useMapEvents`) in `frontend/src/components/map/LeafletRouteMap.tsx` and wired through `DynamicRouteMap.tsx` into `/routes/planner/page.tsx`.
      * Rendered a floating interactive pin placement toolbar ("Pick Start on Map" & "Pick Destination on Map") with active crosshair mode and live corridor start/end display.
    * **Micro-Task 3A.3.2 (Ola Maps Routing Provider Adapter):** `COMPLETED`
      * Built `backend/src/domain/routing/ola-maps-client.ts` with pure TypeScript polyline decoding, standardized step extraction, resilient timeout handling, and fallback in `ResilientRoutingProvider`. All 38 backend unit tests pass with 100% coverage.
    * **Micro-Task 3A.3.3 (PostGIS Corridor Station Query & BMS Taper Stop Insertion):** `ACTIVE NEXT`
      * Enhance `backend/src/domain/routing/corridor-finder.ts` and `backend/src/services/route.service.ts` to query active PostGIS charging stations along the route polyline buffer using `ST_DWithin`.
      * Automatically insert candidate DC fast-charging stops (CCS2 connector match) when projected arrival SOC falls below safety margin (15%).
      * Compute charging duration to 80% factoring in non-linear BMS charging taper curve (1.1x penalty above 60% SOC) and tariff cost in ₹.
    * **Micro-Task 3A.3.4 (Zero-Error Verification & Test Gate):**
      * Add corridor stop insertion tests in `backend/src/api-integration.test.ts`.
      * Execute `tsc --noEmit` on frontend and `vitest run` on backend to guarantee zero regressions.
      * Live browser verification completed across all parameters (presets, EV models, SOC sliders, extreme ambient weather, AC, payload, map pin picking). Zero console errors.
* **Exact Deliverables:**
  * `frontend/src/components/map/LeafletRouteMap.tsx` (Click-to-set origin/dest).
  * `backend/src/domain/routing/ola-maps-client.ts` (Ola Maps routing provider).
  * `backend/src/domain/routing/corridor-finder.ts` (PostGIS spatial corridor query & BMS taper stop selection).
  * `backend/src/services/route.service.ts` (Integrated route planning & charging insertion).
* **Multiple Verification Methods:**
  * **Test 1 (Unit Test):** Run `pnpm --filter @safarai/backend test range-predictor` (100% pass across drag, elevation, HVAC).
  * **Test 2 (Session Hydration Test):** Complete wizard in `/trips/plan`, verify redirection to `/routes/planner?intentSession=...`, and verify inputs pre-fill automatically.
  * **Test 3 (Corridor Stop API):** Query a 300km route with 40 kWh battery; verify at least 1 fast-charge stop is automatically inserted.
  * **Test 4 (Map Click Interaction):** Click map on Mumbai then Pune; verify origin/destination coordinates populate instantly in the form.
  * **Test 5 (Zero-Error Gate):** Frontend `tsc --noEmit` and backend `vitest run` must pass with 0 errors.

#### Sub-Phase 3B: Tourism, Food & Stays Discovery Service
* **Objective:** Implement the recommendation service for authentic local highway food (Dhabas, specialty eateries), verified hotels, and scenic viewpoints along the route.
* **What You Will Achieve After Completion:**
  * Curated lists of hygienic food stops, authentic cuisine highlights, and partner hotels synchronized with travel times.
* **Exact Deliverables:**
  * `backend/src/services/places.service.ts` (POI filtering by travel corridor).
  * `backend/src/db/seed-places.ts` (Seed data with curated dining, stays, and scenic viewpoints).
  * `packages/types/src/tourism/index.ts` (Place DTOs and filters).
* **Multiple Verification Methods:**
  * **Test 1 (API Test):** `GET /api/v1/places/corridor?originLat=19.07&originLng=72.87&destLat=18.52&destLng=73.85&category=FOOD` returns curated restaurants.
  * **Test 2 (Dietary Filter):** Query with `dietary=VEG_ONLY`; verify non-veg restaurants are strictly excluded.
  * **Test 3 (Rating Filter):** Verify all returned places have a rating $\ge 4.0$.
  * **Test 4 (Empty Fallback):** Query an unseeded rural corridor; verify fallback to nearest verified highway rest stop.

#### Sub-Phase 3C: Women Safety & Local Scam Radar
* **Objective:** Build the Safety & Scam advisory engine providing safety corridor scores, verified safe-haven stops, and real-time tourist scam warnings.
* **What You Will Achieve After Completion:**
  * Peace of mind for women and solo travelers with visual safety indicators and actionable scam alerts (e.g. taxi tout warnings, unmetered auto cautions).
* **Exact Deliverables:**
  * `backend/src/services/safety.service.ts` (Safety score calculator and scam alert lookup).
  * `backend/src/routes/safety.routes.ts` (Safety endpoints).
  * `frontend/src/components/safety/SafetyRadarBadge.tsx` (Visual warning badge with advice).
* **Multiple Verification Methods:**
  * **Test 1 (API Test):** `GET /api/v1/safety/advisories?routeId=mumbai-goa` returns scam alerts for known tourist traps.
  * **Test 2 (Safety Rating Calculation):** Verify safety rating factors in lighting, patrol frequency, and distance to nearest police station.
  * **Test 3 (UI Rendering):** Render `SafetyRadarBadge` in storybook or demo page; verify distinct colors for INFO, WARNING, and DANGER.
  * **Test 4 (Zero-Error Check):** Ensure null or undefined safety scores safely default to "Rating Pending" with no crashes.

---

### Phase 4: Unified AI Planning & Multi-Day Itinerary Engine

#### Sub-Phase 4A: AI Prompt Orchestration & Weather-Aware Dynamic Reordering
* **Objective:** Create the Unified AI Planning Engine that takes route geometry, charging stops, curated places, weather forecasts, and synthesizes a day-by-day itinerary.
* **What You Will Achieve After Completion:**
  * AI-generated personalized multi-day trip schedules that automatically swap outdoor visits with indoor activities if rain is forecasted.
* **Exact Deliverables:**
  * `backend/src/services/ai-planning.service.ts` (LLM prompt synthesis and JSON parser).
  * `backend/src/services/weather.service.ts` (OpenWeather 5-day forecast client with caching).
* **Multiple Verification Methods:**
  * **Test 1 (Weather Swap Unit Test):** Provide outdoor trek with 85% rain chance in afternoon; verify AI swaps it to morning or recommends indoor museum.
  * **Test 2 (JSON Schema Adherence):** Validate 50 consecutive LLM outputs against `ItineraryResponseSchema` with 0 schema violations.
  * **Test 3 (Fallback Mode):** Disconnect internet/mock LLM timeout; verify rule-based fallback itinerary generates without failure.
  * **Test 4 (Response Time):** Ensure total itinerary generation returns in `< 2.5s`.

#### Sub-Phase 4B: Interactive Multi-Day Itinerary UI with Leaflet Route HUD
* **Objective:** Build the traveler-facing multi-day itinerary page with day tabs, collapsible time blocks, interactive map markers, and elevation profile synchronization.
* **What You Will Achieve After Completion:**
  * A world-class visual itinerary where travelers can explore Day 1, Day 2, see stops on the map, view charging stops, and drag to customize.
* **Exact Deliverables:**
  * `frontend/src/app/trips/[id]/page.tsx` (Multi-day itinerary view).
  * `frontend/src/components/itinerary/DayTimeline.tsx` (Animated time-slot cards).
  * `frontend/src/components/itinerary/ItineraryItemCard.tsx` (Card showing photo, price, weather, and scam notes).
* **Multiple Verification Methods:**
  * **Test 1 (Day Tab Switching):** Click "Day 2"; verify map pan/zooms to Day 2 stops.
  * **Test 2 (Marker Click Sync):** Click a restaurant card; verify corresponding map pin bounces and opens tooltip.
  * **Test 3 (SSR Safety):** Hard-refresh the page; verify zero Leaflet SSR hydration errors.
  * **Test 4 (Lighthouse Performance):** Run Google Lighthouse audit; verify Performance $\ge 90$ and CLS $< 0.05$.

---

### Phase 5: Shared Live-Trip Companion (Co-Pilot HUD)

#### Sub-Phase 5A: Live Navigation & Real-Time Telemetry HUD
* **Objective:** Implement the active in-trip dashboard displaying live turn-by-turn guidance, remaining distance, speed, and real-time SOC curve.
* **What You Will Achieve After Completion:**
  * An in-car HUD feel that guides travelers smoothly throughout their journey.
* **Exact Deliverables:**
  * `frontend/src/app/trips/[id]/live/page.tsx` (Live HUD screen).
  * `frontend/src/components/copilot/TelemetryGauge.tsx` (Animated speed & SOC radial meters).
* **Multiple Verification Methods:**
  * **Test 1 (Simulation Mode):** Run simulated GPS track; verify vehicle marker moves smoothly along polyline.
  * **Test 2 (Low Battery Warning):** Force SOC $< 15\%$; verify HUD flashes amber warning and auto-highlights nearest charger.
  * **Test 3 (Dark Mode / High Contrast):** Test night-driving high-contrast UI mode.
  * **Test 4 (Reconnection Test):** Kill network connection and reconnect; verify Socket.io reconnects with zero state loss.

#### Sub-Phase 5B: Multilingual AI Travel Assistant & 1-Tap SOS Dispatch
* **Objective:** Implement conversational AI chat/voice assistance for on-the-road questions, paired with an emergency SOS button broadcasting live coordinates.
* **What You Will Achieve After Completion:**
  * Traveler can ask *"Where is the nearest clean toilet?"* or trigger instant SOS during a breakdown or medical emergency.
* **Exact Deliverables:**
  * `frontend/src/components/copilot/AIAssistantDrawer.tsx` (Chat and voice UI).
  * `frontend/src/components/copilot/QuickSOSButton.tsx` (Hold-to-trigger SOS button).
  * `backend/src/routes/sos.routes.ts` (Emergency broadcast endpoint).
* **Multiple Verification Methods:**
  * **Test 1 (Voice/Chat Query):** Send chat prompt *"Find vegetarian food in 10 km"*; verify accurate nearby suggestions.
  * **Test 2 (SOS Trigger):** Press and hold SOS button for 3 seconds; verify incident is created with exact GPS coordinates.
  * **Test 3 (Accidental Click Prevention):** Tap SOS button briefly; verify it cancels without triggering false alarms.
  * **Test 4 (Audio Ping):** Verify high-urgency audio notification triggers upon SOS activation.

#### Sub-Phase 5C: Smart Expense Tracker & Bill Splitter
* **Objective:** Build an integrated trip wallet to log charging costs, fuel bills, restaurant receipts, and split costs among travelers.
* **What You Will Achieve After Completion:**
  * Real-time visibility into total trip spend with 1-tap bill splitting among travel companions.
* **Exact Deliverables:**
  * `frontend/src/components/copilot/TripExpenseTracker.tsx` (Expense list & category breakdown).
  * `backend/src/services/expense.service.ts` (Expense CRUD and split math).
* **Multiple Verification Methods:**
  * **Test 1 (Math Accuracy):** Add 3 expenses for 4 travelers; verify per-person balance calculates with zero cent/paise rounding error.
  * **Test 2 (Category Totals):** Verify charging/fuel vs food vs stay expense breakdown chart updates instantly.
  * **Test 3 (Receipt Attachment):** Upload sample image; verify thumbnail preview renders cleanly.
  * **Test 4 (Offline Persistence):** Log expense without internet; verify it syncs automatically when back online.

---

### Phase 6: Post-Trip Memory, Journal & Carbon Analytics

#### Sub-Phase 6A: Carbon Offset & Cost Savings Benchmark
* **Objective:** Calculate verified financial savings and emissions avoided compared to conventional petrol/diesel baselines.
* **What You Will Achieve After Completion:**
  * Inspiring ESG impact stats (e.g. *"You saved ₹4,200 and 68 kg of CO2 — equivalent to planting 3 trees"*).
* **Exact Deliverables:**
  * `backend/src/services/trip.service.ts` (Trip completion & carbon benchmarking logic).
  * `frontend/src/components/summary/CarbonBenchmarkCard.tsx` (Animated visual impact badge).
* **Multiple Verification Methods:**
  * **Test 1 (Calculation Verification):** Compare calculated CO2 savings against government emissions factors; verify mathematical rigor.
  * **Test 2 (Fuel Cost Baseline):** Verify petrol baseline dynamically uses current local fuel prices.
  * **Test 3 (Visual Presentation):** Check animated counter increments smoothly upon page load.
  * **Test 4 (Export Report):** Click "Export PDF / CSV"; verify generated document is cleanly formatted.

#### Sub-Phase 6B: Interactive Photo Memory Journal & Feedback Loop
* **Objective:** Generate a shareable travel story reel with pinned photos on the route map and capture ratings for visited charging stations and eateries.
* **What You Will Achieve After Completion:**
  * A beautiful post-trip memory journal that users can share on Instagram or save as a keepsake, while training SafarAI's recommendation engine.
* **Exact Deliverables:**
  * `frontend/src/app/trips/[id]/journal/page.tsx` (Trip memory story page).
  * `frontend/src/components/journal/TripShareCard.tsx` (Social share card generator).
* **Multiple Verification Methods:**
  * **Test 1 (Share Preview):** Verify OpenGraph meta tags generate correct preview image and title.
  * **Test 2 (Review Submission):** Submit 5-star rating for a visited charging hub; verify database stores review and updates station average.
  * **Test 3 (Mobile Download):** Tap "Save Story Card"; verify canvas exports high-resolution image.
  * **Test 4 (Zero-Error Check):** Verify all image assets handle broken URLs with elegant fallback avatars.
