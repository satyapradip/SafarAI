# SafarAI — Product Requirements Document (PRD)

**Document Version:** 2.0.0 (Consumer-First Dual-Engine Travel Platform)  
**Status:** Approved Architectural Baseline  
**Project Title:** SafarAI — Intelligent Journey & Road-Trip Platform  
**Target Release:** v2.0 Consumer MVP & Prosumer Scale  
**Location:** `/DOCS/PRD.md`  

---

## 1. Executive Summary & Vision

Modern road travel is plagued by two distinct, painful problems:
1. **The EV Traveler Dilemma:** Severe range anxiety, inaccurate vehicle dashboard estimators ("Guess-O-Meters") that ignore mountainous elevation (like Western Ghats / Bhor Ghats) or high AC load in 40°C heat, broken chargers, and queuing friction.
2. **The General Tourist Dilemma:** Fragmented travel planning across 6+ apps (Google Maps, TripAdvisor, weather apps, scam forums, split-wise expense sheets). Unexpected rain ruins outdoor attractions, drivers fall for local tourist scams or unhygienic highway food, and women/solo travelers lack trustworthy route safety intelligence.

### The SafarAI Vision
**SafarAI** is the world’s first **Dual-Engine AI Journey Intelligence Platform**. It unites:
* **The Precision of EV Physics:** Deterministic range calculations, elevation profiles, and guaranteed charging reservations.
* **The Delight of Curated Tourism:** Authentic highway food, weather-adaptive multi-day itineraries, verified boutique stays, and a proactive women safety & scam radar.
* **A Unified Live Co-Pilot:** An in-trip companion featuring an interactive itinerary, multilingual voice/chat assistant, instant emergency SOS, and smart expense splitting.

```
+-------------------------------------------------------------------------------------------------------+
|                                        SafarAI Travel Platform                                        |
+---------------------------------------------------+---------------------------------------------------+
|               ⚡ Mode A: EV Roadtripper            |          🚗 Mode B: Scenic Tourist & Petrol        |
+---------------------------------------------------+---------------------------------------------------+
| • Vehicle Battery Profile & Health (SoH)          | • Fuel Budget & Scenic Corridors                  |
| • Physics Range Engine (Weather + Drag + Slopes)  | • Handpicked Local Food & Hidden Gems             |
| • Guaranteed Charging Bay Reservation             | • Dynamic Weather-Aware Itinerary Reordering      |
| • Real-time Charger Occupancy & Health            | • Women Safety Score & Local Tourist Scam Radar   |
+---------------------------------------------------+---------------------------------------------------+
|                                  🧠 UNIFIED AI PLANNING ENGINE                                        |
|                          (LLM Synthesizer + RAG + Route Heuristics)                                   |
+-------------------------------------------------------------------------------------------------------+
|                                    🚗 SHARED LIVE-TRIP HUD                                            |
|        [ Multi-Day Itinerary ]  •  [ Live Nav & Traffic ]  •  [ Multilingual AI Voice Assistant ]     |
|                   [ Emergency SOS Quick Dispatch ]  •  [ Smart Expense Splitter ]                     |
+-------------------------------------------------------------------------------------------------------+
|                                 🏆 POST-TRIP MEMORY & JOURNAL                                         |
|                   [ Photo & Story Journal ]  •  [ Carbon & Cost Savings Benchmark ]                   |
+-------------------------------------------------------------------------------------------------------+
```

---

## 2. Target Personas (Consumer-First)

Instead of confusing everyday travelers with back-office B2B roles, SafarAI focuses 100% on travelers:

### 2.1 Persona 1: The Modern EV Roadtripper (Aarav, 31)
* **Profile:** Drives a Tata Nexon EV Max / MG ZS EV / Hyundai Ioniq 5. Loves tech, values sustainability, travels on weekends.
* **Core Pain Points:** Range anxiety on highways; fear of reaching a charger that is broken, unverified, or occupied; battery degradation worries from fast charging in extreme summer heat.
* **Needs from SafarAI:** Accurate battery arrival SOC predictions taking into account mountain ghats, reserved charging slots, and battery longevity tips.

### 2.2 Persona 2: The Family & Weekend Tourist (Priya & Vikram, 36)
* **Profile:** Married couple traveling with an 8-year-old child in an ICE (Petrol/Diesel) SUV or Hybrid car.
* **Core Pain Points:** Kids getting fussy if travel delays occur; unhygienic roadside washrooms; outdoor plans ruined by sudden rainfall; scams by unmetered local operators.
* **Needs from SafarAI:** Reliable, hygienic highway restaurant recommendations, clean amenities, child-friendly stops, and automated schedule adjustments when weather turns bad.

### 2.3 Persona 3: The Solo & Women Explorer (Ananya, 26)
* **Profile:** Independent traveler exploring coastal corridors and heritage routes solo or with friends.
* **Core Pain Points:** Personal safety on isolated highway stretches at night; touts and deceptive taxi/guide fees; anxiety during vehicle breakdown or flat tire.
* **Needs from SafarAI:** Real-time Women Safety corridor ratings, verified safe-haven stops, local scam alerts, and one-tap emergency SOS broadcasting live GPS coordinates.

---

## 3. Product User Journey & Core Functional Modules

### Module 1: Streamlined Onboarding & Auth
* **FR-AUTH-01 (Clean Consumer Auth):** Sign-in and sign-up with Email/Password, Google OAuth, or Phone OTP. Zero enterprise/role selector prompts for standard travelers.
* **FR-AUTH-02 (Traveler Profile):** Manage home base, dietary preferences (Pure Veg, Jain, Halal, Vegan), vehicle garage (EV model or Petrol mileage), and travel style (Budget, Balanced, Luxury).
* **FR-AUTH-03 (Instant Demo Explorer):** 1-click demo access for first-time visitors to explore the entire trip planner and live HUD with zero friction.

### Module 2: The Universal Trip Intent Wizard
* **FR-WIZ-01 (Journey Type Toggle):** Prominent choice between `⚡ Electric Odyssey (EV)` and `🚗 Scenic Explorer (Petrol / Tourist)`.
* **FR-WIZ-02 (Common Trip Setup):**
  * Origin & Destination with fuzzy geocoding search.
  * Travel Dates & Duration (Single-day or multi-day trip calendar).
  * Travel Party configuration (Solo, Couple, Family with Kids, Group of Friends).
  * Budget bracket (Backpacker/Budget, Comfort/Balanced, Luxury/Boutique).
  * Interests (Heritage & Culture, Nature & Hiking, Food & Cafes, Photography, Nightlife).
* **FR-WIZ-03 (EV-Specific Step):** Select vehicle from garage or preset library (e.g. Nexon EV, ZS EV, Ioniq 5, Tiago EV), current Starting SOC (0–100%), and AC comfort level.
* **FR-WIZ-04 (Tourist-Specific Step):** Vehicle fuel type/mileage, preferred pace (Relaxed vs Fast-paced), and scenic preference (Coastal routes, Mountain passes, Expressways).

### Module 3: EV Journey Intelligence Engine
* **FR-EV-01 (Deterministic Physics Range Engine):** Energy consumption modeled per segment considering:
  * Kinetic aerodynamic drag ($F_{drag} = 0.5 \rho C_d A v^2$).
  * Gravitational elevation changes from topographic elevation APIs ($\Delta E = m g \Delta h$).
  * Rolling resistance and road friction.
  * Regenerative braking efficiency throttled at high SOC (>90%).
  * Ambient temperature HVAC penalty curves (Arrhenius & thermal cabin load).
* **FR-EV-02 (Corridor Charging Stop Optimizer):** Automatically inserts verified charging stops along the route when arrival SOC is projected below 15%. Prioritizes high-speed DCFC (>50 kW) with amenities (cafes, clean washrooms).
* **FR-EV-03 (Atomic Slot Reservation):** Reserve 30-minute charging slots at supported networks with transaction isolation preventing double-booking.
* **FR-EV-04 (Battery Health & Longevity Coaching):** State of Health (SoH) diagnostics, fast-charge degradation trends, and actionable preservation recommendations.

### Module 4: Tourism & Petrol Vehicle Module
* **FR-TOUR-01 (Curated Local Food & Highway Dhabas):** Highly rated, hygiene-inspected dining spots (e.g. authentic highway food, clean vegetarian eateries, specialty coastal cafes).
* **FR-TOUR-02 (Verified Stays & Hotels):** Strategic overnight stop recommendations synchronized with vehicle charging or journey checkpoints.
* **FR-TOUR-03 (Dynamic Weather-Aware Itinerary Reordering):** Continuously monitors weather forecast APIs. If heavy rain or extreme heat is predicted for an outdoor attraction time-slot, dynamically swaps it with an indoor museum, art gallery, or café.
* **FR-TOUR-04 (Safety & Scam Radar):**
  * **Women Safety Index:** Corridor illumination, 24/7 emergency response proximity, and verified safe stops.
  * **Tourist Scam Advisory:** Real-time localized alerts (e.g., *"Unmetered taxi touts active near fort entrance; use official prepaid booth"* or *"Counterfeit toll booths reported on state highway detour"*).

### Module 5: Unified AI Planning Engine
* **FR-AI-01 (Multi-Day Itinerary Synthesis):** Orchestrates route geometry, energy stops, dining, attractions, and accommodations into a coherent day-by-day schedule with estimated start/end times and budgets.
* **FR-AI-02 (RAG-Powered Local Intelligence):** Leverages specialized knowledge bases to enrich itineraries with cultural context, best photography times (golden hour), and dress codes for historic/spiritual sites.
* **FR-AI-03 (Interactive Customization):** Drag-and-drop itinerary reordering, 1-click alternative stop swaps, and custom personal notes.

### Module 6: Shared Live-Trip Companion & Co-Pilot HUD
* **FR-LIVE-01 (Live Navigation & Segment Telemetry):** Dynamic Leaflet/MapLibre map with turn-by-turn guidance, speed warnings, and real-time remaining battery SOC vs elevation profile.
* **FR-LIVE-02 (Multilingual Travel Assistant):** Voice and text AI assistant supporting English, Hindi, and regional languages for conversational queries (*"Where is the next clean restroom?"*, *"Can I reach Pune without charging?"*).
* **FR-LIVE-03 (One-Tap Emergency SOS):** Instant panic trigger that broadcasts live GPS coordinates, vehicle telemetry, and battery level to emergency contacts, local police, and nearest roadside towing/boost van.
* **FR-LIVE-04 (Smart Trip Expense Splitter):** Real-time expense logging categorized by Charging/Fuel, Food, Stay, Tolls, and Activities, with instant multi-traveler bill splitting.

### Module 7: Post-Trip Memory & Feedback Loop
* **FR-POST-01 (Trip Journal & Memory Reel):** Automatically summarizes completed journey with total km traveled, photo pins on route map, and downloadable story card.
* **FR-POST-02 (Carbon & Financial Savings Benchmark):** Computes exact money saved and kg of CO2 avoided compared to standard ICE vehicle baselines.
* **FR-POST-03 (Continuous AI Feedback Loop):** Travelers rate charging stations, restaurants, and safety ratings, feeding back into the AI scoring model for future travelers.

---

## 4. Non-Functional Requirements (NFR)

* **NFR-PERF-01 (Speed & Responsiveness):** Initial page load (LCP) `< 1.2s`. Route generation with AI itinerary in `< 2.8s`. Instant UI transitions with zero stutter.
* **NFR-PERF-02 (Zero-Error Code Quality):** 100% strict TypeScript, zero `any`, strict Zod schema validation across all API requests and responses. Zero unhandled exceptions.
* **NFR-PERF-03 (Dynamic SSR Encapsulation):** All Leaflet and interactive map widgets strictly dynamically imported with `ssr: false` to guarantee zero Next.js hydration errors.
* **NFR-SEC-01 (Data Privacy & Security):** Argon2id password hashing, httpOnly secure SameSite cookies for refresh tokens, Redis token rotation denylist, and strict rate-limiting.
* **NFR-MOB-01 (Mobile-First Ergonomics):** 100% responsive design with bottom navigation bars, swipeable drawers, and touch-friendly controls for in-car and smartphone usage.

---

## 5. What Makes SafarAI Truly Unique in the Global Market?

If SafarAI were just Google Maps, users wouldn't need it. If it were just an EV charger finder (like PlugShare), it would be boring.

The unique product moat is the synthesis of three worlds:

1. **The EV Physics Precision:** Google Maps doesn't know battery SoC, uphill gradient consumption (Western Ghats / Bhor Ghats climb), or AC thermal load in 42°C Indian heat. SafarAI models deterministic physics ($F_{drag}$, $m g \Delta h$, HVAC heat curves, high-SOC regen throttling) to predict exact arrival battery states.
2. **Weather-Adaptive Intelligence:** Static itineraries break when it rains or heats up. SafarAI dynamically monitors forecasts and reshuffles stops so the traveler never has a ruined day (e.g. swapping outdoor viewpoints for indoor art cafes when rain is predicted).
3. **Safety & Scam Intelligence (Especially Women & Family Safety):** Road tripping in developing tourism markets has real friction (touts, unverified dark highway stops, broken chargers). Having a built-in safety radar (corridor illumination, verified safe havens, scam advisories, and 1-tap SOS) makes SafarAI indispensable.
4. **Zero Penalty for Non-EV Users:** Families traveling in hybrid or petrol cars can still use SafarAI for the best AI-curated road trips without feeling excluded. Mode B (`🚗 Scenic Explorer`) delivers curated dhabas, boutique stays, scenic corridors, and safety intelligence with zero battery overhead.

