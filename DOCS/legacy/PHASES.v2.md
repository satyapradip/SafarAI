# SafarAI — Phased Delivery Roadmap & Sub-Chunk Execution Plan

**Document Version:** 3.0.0 (Phase 0 Through Phase 6 Completed — 100% Master Roadmap Achieved)  
**Status:** Approved Master Roadmap (All 6 Core Phases & Full-Stack API Integration Completed)  
**Execution Strategy:** Consumer-First Dual-Engine Build Order (Smallest Atomic Sub-Phases)  
**Living Memory Protocol:** Update `/DOCS/MEMORY.md` and `/DOCS/PHASES.md` after EVERY completed or semi-completed task.  
**Location:** `/DOCS/PHASES.md`  

---

## 1. Master Phase Dependency Map

```mermaid
flowchart TD
    P0["Phase 0: Infrastructure & Core Engine Baseline (✅ Complete)"]
    
    subgraph Phase1 ["Phase 1: Consumer Auth & Onboarding Clean-up (✅ Complete)"]
        P1A["1A: Clean Consumer Auth Backend (Single TRAVELER Identity)"]
        P1B["1B: Sleek Glassmorphic Consumer Login & 1-Click Demo Explorer"]
        P1A --> P1B
    end

    subgraph Phase2 ["Phase 2: Universal Dual-Mode Trip Intent Wizard (✅ Complete)"]
        P2A["2A: Common Trip Setup Wizard UI (Origin, Dates, Group, Budget, Food)"]
        P2B["2B: Mode-Specific Parameter Selectors (EV Specs vs Petrol/Scenic)"]
        P2A --> P2B
    end

    subgraph Phase3 ["Phase 3: Dual Intelligence Domain Services (✅ Complete)"]
        P3A["3A: EV Physics Engine & Corridor Charging Optimizer (Complete)"]
        P3B["3B: Tourism, Food & Stays Discovery Service (Complete)"]
        P3C["3C: Women Safety & Local Scam Radar (Complete)"]
        P3A --> P3B --> P3C
    end

    subgraph Phase4 ["Phase 4: Unified AI Planning & Itinerary Engine (✅ Complete)"]
        P4A["4A: AI Prompt Orchestration & Weather-Aware Dynamic Reordering"]
        P4B["4B: Interactive Multi-Day Itinerary UI with Leaflet Route HUD"]
        P4A --> P4B
    end

    subgraph Phase5 ["Phase 5: Shared Live-Trip Companion (Co-Pilot HUD) (✅ Complete)"]
        P5A["5A: Live Navigation & Real-time Telemetry HUD"]
        P5B["5B: Multilingual AI Travel Assistant & 1-Tap SOS Dispatch"]
        P5C["5C: Smart Expense Tracker & Bill Splitter"]
        P5A --> P5B --> P5C
    end

    subgraph Phase6 ["Phase 6: Post-Trip Memory & Carbon Analytics (✅ Complete)"]
        P6A["6A: Carbon Offset & Cost Savings Benchmark"]
        P6B["6B: Interactive Photo Memory Journal & Feedback Loop"]
        P6A --> P6B
    end

    subgraph Integration ["Full-Stack API Integration & Verification (✅ Complete)"]
        INT1["API Client Envelope Unwrapping Fix"]
        INT2["Backend GET /api/v1/trips/:tripId Route"]
        INT3["Live Emergency SOS Dispatch Wiring"]
        INT1 --> INT2 --> INT3
    end

    P0 --> P1A
    P1B --> P2A
    P2B --> P3A
    P3C --> P4A
    P4B --> P5A
    P5C --> P6A
    P6B --> Integration
```

---

## 2. Granular Sub-Phase Specifications

---

### Phase 1: Consumer Auth & Onboarding Clean-Up (COMPLETED)

#### Sub-Phase 1A: Clean Consumer Auth Backend & Schema Migration (COMPLETED)
* **Objective:** Streamline the authentication service and database to treat every incoming consumer as a `TRAVELER` by default. Strip B2B role requirements from registration and token generation.
* **Status:** `COMPLETED`
* **Deliverables:**
  * `packages/types/src/auth/index.ts` (Cleaned `registerRequestSchema` and `UserDto`).
  * `backend/src/services/auth.service.ts` (Default role assignment, zero fleet dependency).
  * `backend/src/controllers/auth.controller.ts` (Cookie-safe refresh tokens).
* **Test Verification:** Automated auth integration tests passing; default `TRAVELER` assignment verified.

#### Sub-Phase 1B: Sleek Glassmorphic Consumer Login & 1-Click Demo Explorer (COMPLETED)
* **Objective:** Remove the 4-role switcher (`DRIVER`, `FLEET_MANAGER`, `STATION_ADMIN`, `SUPPORT_STAFF`) from the login and register pages. Provide a stunning consumer login card with a "1-Click Demo Explorer" button.
* **Status:** `COMPLETED`
* **Deliverables:**
  * `frontend/src/app/(auth)/login/page.tsx` (Redesigned with glassmorphic cards and demo explorer button).
  * `frontend/src/app/(auth)/register/page.tsx` (Traveler onboarding form).
  * `frontend/src/providers/AuthProvider.tsx` (Updated demo credentials for instant traveler access).
* **Test Verification:** 1-Click demo button authenticates into demo explorer account with zero console errors.

---

### Phase 2: Universal Dual-Mode Trip Intent Wizard (COMPLETED)

#### Sub-Phase 2A: Common Trip Setup Wizard UI (COMPLETED)
* **Objective:** Build the unified multi-step wizard gathering core travel details: Origin, Destination, Dates, Party Size, Budget Bracket, and Food Preferences.
* **Status:** `COMPLETED`
* **Deliverables:**
  * `frontend/src/app/trips/plan/page.tsx` (5-step animated wizard with Framer Motion transitions).
  * `packages/types/src/trip/index.ts` (`TripPlanRequestSchema`).
* **Test Verification:** Wizard successfully validates all steps and generates intent payload.

#### Sub-Phase 2B: Mode-Specific Parameter Selectors (COMPLETED)
* **Objective:** Implement conditional configuration cards based on travel mode: `Electric Odyssey` (Battery capacity, initial SOC, AC temperature) vs `Scenic Explorer` (Fuel efficiency, engine type).
* **Status:** `COMPLETED`
* **Deliverables:**
  * `frontend/src/components/wizard/EvParameterStep.tsx` (Interactive battery sliders and vehicle presets).
  * `frontend/src/components/wizard/PetrolParameterStep.tsx` (Mileage and fuel type inputs).
  * `backend/src/domain/routing/trip-intent.ts` (Intent caching service).
* **Test Verification:** 4/4 unit tests passing in `trip-intent.test.ts`.

---

### Phase 3: Dual Intelligence Domain Services (COMPLETED)

#### Sub-Phase 3A: EV Physics Engine & Corridor Charging Optimizer (COMPLETED)
* **Objective:** Deliver realistic kinetic drag, gravity/elevation gain, HVAC auxiliary load math, dynamic location search bar, click-to-pick map pin tool, Ola Maps routing adapter, and PostGIS spatial charging stop insertion with non-linear BMS charging taper curve.
* **Status:** `COMPLETED`
* **Sub-Tasks Completed:**
  * **3A.1 — Physics Math & Route Simulation:** Aerodynamic drag $F_{\text{aero}}$, rolling resistance $F_{\text{roll}}$, gravitational slope force $F_{\text{gravity}}$, and auxiliary HVAC load.
  * **3A.2 — Wizard Intent Session Hydration into Planner:** `GET /trips/intent/:sessionId` hydrates `/routes/planner`.
  * **3A.3.1 — Interactive Map Click-to-Select Origin/Destination:** Interactive pin picker toolbar in `LeafletRouteMap.tsx`.
  * **3A.3.2 — Ola Maps Routing Provider Adapter:** `OlaMapsClient` Tier-1 routing with decoded polylines.
  * **3A.3.3 — PostGIS Corridor Station Query & BMS Taper Stop Insertion:** Spatial `ST_DWithin` charging queries with 1.35x taper curve above 60% SOC and multi-stop insertion.
  * **3A.3.4 — Dynamic Origin-Destination Search & Navigation De-cluttering:** City hub autocomplete and removal of dead `/community` links.
* **Deliverables:** `backend/src/domain/prediction/range-predictor.ts`, `backend/src/domain/routing/ola-maps-client.ts`, `backend/src/domain/routing/corridor-finder.ts`, `backend/src/services/route.service.ts`.
* **Test Verification:** 7/7 unit tests in `range-predictor.test.ts`, 6/6 in `ola-maps-client.test.ts`, 7/7 in `corridor-finder.test.ts`.

#### Sub-Phase 3B: Tourism, Food & Stays Discovery Service (COMPLETED)
* **Objective:** Implement the recommendation service for authentic local highway food (Dhabas, specialty eateries), verified hotels, and scenic viewpoints along the route.
* **Status:** `COMPLETED`
* **Deliverables:**
  * `packages/types/src/tourism/index.ts`: `HighwayPlaceDto`, `PlaceCategory`, `DietaryOption`, `AmenityTag`, `CorridorPlacesQuerySchema`.
  * `backend/src/db/seed-places.ts`: Curated verified stops across Mumbai-Pune, Delhi-Agra-Jaipur, Bengaluru-Mysuru, and Pune-Goa corridors.
  * `backend/src/services/places.service.ts`: Haversine cross-track proximity matching within 15-25 km buffer, strict `PURE_VEG` and `JAIN_FRIENDLY` dietary filtering, clean washroom verification ($\ge 4.0$), and sequential driving distance sorting.
  * `backend/src/routes/places.routes.ts`: `GET /api/v1/places/corridor`.
  * `frontend/src/components/route/CorridorPlacesCard.tsx`: Mobile-first responsive card with category tabs (`All`, `🍲 Dhabas & Food`, `🏞️ Viewpoints`, `🏨 Stays`), quick filter pills (`Pure Veg`, `Clean Washrooms`, `EV Charger`), and rich place previews.
* **Test Verification:** 7/7 unit tests passing in `places.test.ts` (100%).

#### Sub-Phase 3C: Women Safety & Local Scam Radar (COMPLETED)
* **Objective:** Build the Safety & Scam advisory engine providing safety corridor scores, verified safe-haven stops, 1-tap emergency dialers, and real-time tourist scam warnings.
* **Status:** `COMPLETED`
* **Deliverables:**
  * `packages/types/src/safety/index.ts`: `SafetyLevel`, `SafeHavenStopDto`, `ScamAlertDto`, `CorridorSafetyReportDto`.
  * `backend/src/db/seed-safety.ts`: 24/7 monitored toll plazas, NHAI emergency posts, and police checkposts. Documented scam alerts (Ghat puncture extortion, fake FASTag booths, unauthorized toll touts).
  * `backend/src/services/safety.service.ts`: Empirical safety scoring (0-100), lighting scores, patrol frequency, 24/7 emergency response time calculation, safe-haven proximity filtering, and national helpline resolution (`112`, `1091`, `1033`, `108`).
  * `backend/src/routes/safety.routes.ts`: `GET /api/v1/safety/corridor`.
  * `frontend/src/components/safety/SafetyRadarBadge.tsx`: Mobile-first safety radar card with safety score (e.g. `93/100`), night travel advisory, 1-tap emergency dialers, safe-havens carousel, and expandable scam radar alerts with actionable prevention tips.
* **Test Verification:** 5/5 unit tests passing in `safety.test.ts` (100%). All 57/57 backend tests passing.

---

### Phase 4: Unified AI Planning & Multi-Day Itinerary Engine (ACTIVE NEXT)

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
