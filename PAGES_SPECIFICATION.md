# SafarAI — Master Page Architecture & UI/UX Design Specification (`pages.md`)

**Historical layout record.** Use [the current page specification](DOCS/PAGES.md), [implemented browser paths](DOCS/ENGINEERING/04-feature-dossiers.md) and [design system](DOCS/DESIGN.md).


> **SUPERSEDED VISUAL STANDARD (2026-10-30, `DOCS/MEMORY.md` DEC-057):** This file is an archived page/layout reference only (see `CLAUDE.md`). Its design standard below — glassmorphism, neo-brutalist borders and `shadow-neo*` shadows, the colour and shadow tokens, and every per-element class string — is superseded by `DOCS/DESIGN.md` v5.0.0 (Premium Minimalism + Modern Mobility + Editorial Typography). Do not implement its styling. The original text is kept unchanged below for history.

> **Platform Version:** SafarAI 2.2.0 (Authoritative Master Ground Truth)  
> **Design Standard:** Antigravity UI & Motion Design System (Spatial Depth, Glassmorphism, Neo-Brutalist Tactile Accents, Multi-Layered Shadows, Zero Generic Look)  
> **Device Target Hierarchy:**  
> - **Priority 1 (Absolute Highest):** Mobile Phones (`360px - 639px`)  
> - **Priority 2 (Tablet):** Tablets & Foldables (`640px - 1023px`)  
> - **Priority 3 (Desktop/PC):** Laptops & Monitors (`1024px - 1920px+`)  
> **Global Assistant Requirement:** `FloatingCoPilotButton.tsx` and `AIAssistantDrawer.tsx` must be ubiquitous across all routes (`fixed bottom-20 md:bottom-6 right-4 sm:right-6 z-40`).

---

## Global Visual Foundations & Token Matrix

### 1. Palette Tokens (WCAG AAA Contrast Standard)
| Token Name | Hex Code | Purpose & Semantic Role |
| :--- | :--- | :--- |
| **Canvas Light** | `#f8fafc` (`slate-50`) | Primary daytime canvas for planner, stations, and dashboards |
| **Canvas Dark / HUD** | `#030712` (`slate-950`) | True OLED Pitch Black for night HUD driving cockpit |
| **Brand Azure Primary** | `#0a84ff` (`azure-500`) | Primary CTAs, active pills, route trajectory vectors |
| **Brand Azure Deep** | `#0066cc` (`azure-600`) | Hover state for buttons, horizon banner transitions |
| **Electric Cyan** | `#06b6d4` (`cyan-500`) | Speed gauge arc, speedometer readout, simulator track line |
| **Neon Emerald** | `#10b981` (`emerald-500`)| Full SOC ($>50\%$), verified safe haven badge, carbon saved |
| **Solar Amber** | `#f59e0b` (`amber-500`)  | Cautionary SOC ($20\%-50\%$), weather reorder badge, speed limit |
| **Crimson Distress** | `#ef4444` (`rose-500`)   | Critical SOC ($<15\%$), emergency SOS trigger, police beacon |
| **Tactile Obsidian** | `#0f172a` (`slate-900`)  | Neo-brutalist 2px borders, heavy typography, physical drop-shadows |

### 2. Spatial Depth, Shadows & Glassmorphic Tokens
* **Neo-Brutalist Tactile Shadows:**
  * `shadow-neo-sm`: `2px 2px 0px 0px #0f172a` (Small badges, segmented pills)
  * `shadow-neo`: `4px 4px 0px 0px #0f172a` (Standard buttons, inputs, interactive cards)
  * `shadow-neo-lg`: `6px 6px 0px 0px #0f172a` (Hero cards, major modal dialogs)
* **Soft Diffused Elevation (Antigravity Floating):**
  * Daytime: `box-shadow: 0 20px 40px -15px rgba(0, 0, 0, 0.08)`
  * Night HUD: `box-shadow: 0 20px 40px -15px rgba(0, 0, 0, 0.45)`
  * Glass Specular Glow: `0 0 25px rgba(10, 132, 255, 0.20)`
* **Glassmorphic Surface Refraction:**
  * Daytime Cards: `backdrop-filter: blur(16px); background: rgba(255, 255, 255, 0.85); border: 1px solid rgba(255, 255, 255, 0.6);`
  * Night HUD Panels: `backdrop-filter: blur(20px); background: rgba(15, 23, 42, 0.88); border: 1px solid rgba(255, 255, 255, 0.12);`

### 3. Motion Curves & Tactile Press Physics
* **Natural Spring Curves:** `transition: all 0.3s cubic-bezier(0.16, 1, 0.3, 1)`
* **Tactile Button Press:** `active:scale-[0.98] active:translate-x-[2px] active:translate-y-[2px] active:shadow-none`
* **Card Hover Elevation:** `hover:-translate-y-1 hover:shadow-neo-lg transition-all`
* **Staggered Grid Entrances:** Child cards enter with `delay-[50ms]` cascading fade & slide.
* **Audio Cues (Web Audio API):**
  * `< 300m` turn countdown navigation chime
  * Overspeed velocity limit audio warning
  * Critical SOC ($< 15\%$) chime alert

---

## Complete Pages Directory

```
/ (Root Landing Page)
├── /dashboard (Unified Traveler Dashboard)
├── /trips/plan (Universal 5-Step Trip Intent Wizard)
├── /trips/[id] (Interactive Multi-Day Timeline & Route Details)
│   ├── /trips/[id]/live (In-Cabin Live Co-Pilot HUD)
│   └── /trips/[id]/summary (Post-Trip Memory Journal & ESG Carbon Analytics)
├── /routes/planner (Deterministic Physics Route & Range Planner)
├── /stations (Charging Stations Explorer)
│   ├── /stations/[id] (Station Detail & Live Connector Status)
│   └── /stations/[id]/book (Slot Reservation & Visual Pass)
├── /battery (Predictive SOH & Degradation Diagnostics)
├── /fleet/battery (Fleet Battery Health Telemetry)
├── /admin/stations (Charging Station Operations Desk)
├── /sos (Emergency Recovery & 24/7 Safe-Haven Beacon)
└── /(auth)
    ├── /login (Traveler Sign In & 1-Click Demo Explorer)
    └── /register (New Traveler Registration)
```

---

## Page-by-Page Detailed Specifications

### Page 1: Root Landing Page (`/`)
* **Purpose:** Showcase SafarAI's zero range anxiety, physics-based route optimizer, and live in-cabin HUD.
* **Header / Navigation (`LandingNavbar.tsx`):**
  * Sticky glassmorphic bar (`h-16 px-4 md:px-8 border-b-2 border-slate-900 bg-white/80 backdrop-blur-xl`).
  * *Left:* White logo square (`w-10 h-10 rounded-2xl bg-white border-2 border-slate-900 shadow-neo-sm`) + `SAFARAI` wordmark.
  * *Center Capsule Pill (Desktop):* `Home`, `✨ Plan Trip` (`bg-emerald-400 text-slate-950 font-black`), `Route Planner`, `Find Chargers`, `Battery Health`, `⚡ Co-Pilot HUD`, `🚨 SOS`.
  * *Right:* `⚡ 1-Click Demo` button (`bg-amber-400 text-slate-900 border-2 border-slate-900 shadow-neo-sm`) + `Sign In` (`/login`).
* **Hero Section (`HeroHorizon.tsx`):**
  * Fluid gradient sky background with subtle polyhedral origami vector lines.
  * *Badge:* `SafarAI 2.0 • Intelligent EV Journey Platform` with pulsing green dot.
  * *Headline:* `DRIVE BEYOND ALL BOUNDARIES` (72px bold, tracking-tight).
  * *Dual Action Buttons:*
    1. `⚡ Plan Your Journey` (`/trips/plan`) — `bg-azure-600 hover:bg-azure-700 text-white font-extrabold border-2 border-slate-900 shadow-neo-lg`.
    2. `🚀 Launch Co-Pilot HUD` (`/trips/demo/live`) — `bg-slate-900 hover:bg-slate-800 text-white font-extrabold border-2 border-slate-900 shadow-neo-lg`.
  * *Right 3D Showcase Card:* Floating isometric glass card showing live Tata Nexon EV telemetry (82% SOC, 248 km range, elevation line).
* **Responsive Layout:**
  * **Mobile:** Single column stack, headline auto-scaled to 36px, sticky `MobileBottomNav`.
  * **Tablet:** 2-column hero with compressed floating card.
  * **Desktop:** Full 12-column grid with spatial CSS 3D depth.

---

### Page 2: Core Dashboard (`/dashboard`)
* **Purpose:** Central mission control for active vehicles, saved itineraries, nearby chargers, and quick safety alerts.
* **Layout Structure:**
  * **Desktop:** Left collapsible `Sidebar` (256px wide) + Top `Navbar` (64px high) + Main Area.
  * **Mobile:** Compact Top Navbar + Fixed `MobileBottomNav` (68px).
* **Sections & Buttons:**
  1. *Welcome Banner:* Personalized driver name, active vehicle chip (`Tata Curvv.ev 55kWh • 78% SOC • 98% SOH`).
  2. *Quick Action Grid (4 Cards):*
     - `🚀 Launch Live HUD` (`/trips/demo/live`): Black OLED card, cyan neon border.
     - `🗺️ Plan Multi-Day Trip` (`/trips/plan`): Emerald gradient, calendar icon.
     - `⚡ Nearest Fast Charger` (`/stations`): Amber card with live distance callout (`Jio-bp 60kW - 4.2 km`).
     - `🛡️ Highway SOS Panic` (`/sos`): Crimson card with emergency dial shortcut.
  3. *Active Itineraries List:* Card list showing origin ➔ destination, total distance, scheduled charging stops, and `View Itinerary` CTA button.

---

### Page 3: Universal 5-Step Trip Intent Wizard (`/trips/plan`)
* **Purpose:** Interactive wizard gathering trip preferences to synthesize weather-aware AI itineraries.
* **Step Breakdown:**
  * **Step 1: Origin & Destination:** Search inputs with autocomplete suggestions for 18+ Indian cities + `📍 Use Current Location` + quick corridor chips (`Mumbai ➔ Goa`, `Delhi ➔ Jaipur`, `Bengaluru ➔ Ooty`).
  * **Step 2: Dual Mode Switcher:**
    * `⚡ Electric Odyssey (EV)`: Battery capacity slider (15–100 kWh), starting SOC % slider (default 85%).
    * `🚗 Scenic Explorer (Petrol/Tourist)`: Mileage (km/L) and fuel tank size.
  * **Step 3: Duration & Group:** Stepper buttons for Days (1–7) and Group Size (1–12 travelers).
  * **Step 4: Budget & Vibe:** Segmented control (`Budget ₹`, `Balanced ₹₹`, `Luxury ₹₹₹`) + Interest chips (`Scenic Views`, `Heritage & Forts`, `Temple Circuits`).
  * **Step 5: Dietary Preferences:** Toggle pills: `Pure Veg (No Onion/Garlic)`, `Jain Friendly`, `Highway Dhabas`, `Clean Washrooms`.
* **Submit Action:**
  * Giant button: `✨ Synthesize Weather-Aware AI Itinerary` (`POST /api/v1/itinerary/plan`).
  * Displays progress bar, animated checkmarks, and transitions to `/trips/[id]`.

---

### Page 4: Interactive Multi-Day Itinerary Page (`/trips/[id]`)
* **Purpose:** Full multi-day trip view with synchronized Leaflet map and weather-aware reordering.
* **Layout:**
  * **Desktop (Split View):**
    * *Left (7 cols):* Weather banner with rain alerts, Day accordions (`DayTimeline.tsx`), waypoint cards with photos, dietary badges, and `⚡ Weather Swap` replacement pill.
    * *Right (5 cols, Sticky):* Leaflet route map showing full path polyline, station stops, viewpoints, and safe havens.
  * **Mobile:** Floating Segmented Switcher: `🗓️ Timeline` vs `🗺️ Map View`.
* **Primary Header CTAs:**
  * `← Back to Planner` button.
  * `🚀 Launch In-Cabin Co-Pilot HUD` (`/trips/[id]/live`) — High-energy cyan button.

---

### Page 5: In-Cabin Live Co-Pilot HUD (`/trips/[id]/live`)
* **Purpose:** Distraction-free, glare-resistant in-cabin driving cockpit companion.
* **Visual Style:** Pitch Black OLED (`#030712`) canvas, high-contrast neon telemetry, $\ge 56$px touch targets.
* **Widgets & Controls:**
  1. *Top Driving Banner:* Route completion % badge + `🎮 Sim` vs `🛰️ GPS` toggle + **Quick SOS Button (`QuickSOSButton.tsx`)** (circular button requiring 3-second hold with visual SVG ring).
  2. *Telemetry Gauges (`TelemetryGauge.tsx`):*
     - **Speedometer:** 240° cyan radial arc, giant readout (`98 km/h`), road sign speed limit badge (`MAX 100`) with red flashing on overspeed.
     - **Battery SOC:** 240° radial arc colored by SOC (>30% Emerald, 15–30% Amber, <15% Crimson) + estimated range (`~218 km`) + power draw (`+24.5 kW` / `-12.4 kW REGEN`).
  3. *Turn-by-Turn Maneuver Pill (`CoPilotTurnByTurn.tsx`):* Large turn arrow icon, distance countdown (`In 2.4 km`), target road, and upcoming hazard preview.
  4. *Corridor Map:* Vehicle marker following polyline with live heading and day/night mode toggle.
  5. *Bottom Drawer Buttons:*
     - `🤖 CoPilot AI`: Slides in `AIAssistantDrawer.tsx` (Voice/text assistant with Gemini 2.5 Flash Lite synthesis).
     - `💳 Trip Wallet`: Slides in `TripExpenseTracker.tsx` (Bill logging and multi-traveler debt splitting).

---

### Page 6: Route & Range Planner (`/routes/planner`)
* **Purpose:** Deterministic physics-based route optimizer calculating elevation changes, regen gains, and required charging stops.
* **Controls & Components:**
  * Dynamic Origin & Destination search with autocomplete for Indian highway hubs + `⇄ Swap` button.
  * Vehicle Selector dropdown (Tata Nexon EV, Curvv.ev, Mahindra XUV400, MG ZS EV, Hyundai Ioniq 5).
  * Payload & AC Load sliders (Passenger weight, luggage, ambient temperature up to 45°C).
  * Recharts Elevation Profile Chart showing uphill drain and downhill regenerative energy recapture.
  * Recommended Charging Stop Cards with arrival SOC, charge duration, and connector availability.

---

### Page 7: Charging Stations Explorer (`/stations`)
* **Purpose:** Search, filter, and discover 14,000+ verified Indian charging hubs with real database records.
* **Controls & Components:**
  * Filter Bar: Connector type (`CCS2`, `Type 2`, `CHAdeMO`), Power (`> 50 kW DC Fast`, `> 120 kW Hyper`), Amenities (`Clean Restroom`, `24/7 Dhaba`, `CCTV`).
  * Map / List View: Left card deck, right interactive Leaflet map with colored station pins.
  * Station Card Buttons:
    * `View Station Details` (`/stations/[id]`).
    * `⚡ Book Charging Bay` (`/stations/[id]/book`).

---

### Page 8: Station Detail & Real-Time Bays (`/stations/[id]`)
* **Purpose:** Detailed station overview with live bay occupancy, tariff rates, reviews, and amenities.
* **Components:**
  * Station Header: Name, operator logo (Tata Power, Jio-bp, Statiq), verified badge, address, and directions link.
  * Real-Time Bay Status Grid: Each bay displays connector standard, power rating (e.g., 60 kW DC), tariff per kWh, and status badge (`AVAILABLE`, `OCCUPIED`, `RESERVED`).
  * Amenity Chips: Restrooms, café, Wi-Fi, 24/7 security.
  * CTA: `Reserve Charging Bay Now` button (links to `/stations/[id]/book`).

---

### Page 9: Charging Bay Slot Booking & Pass (`/stations/[id]/book`)
* **Purpose:** Atomic 30-minute reservation to hold a charging bay and prevent highway queueing.
* **Components:**
  * Vehicle Selection dropdown (auto-fills traveler's vehicle).
  * Time Slot Grid: 30-minute interval buttons with availability state (`Available`, `Booked`, `Selected`).
  * Energy & Cost Estimator: Real-time estimate of energy delivered (kWh) and total cost (₹).
  * `Confirm Reservation` Button: Executes atomic reservation (`POST /api/v1/stations/:id/book`).
  * Confirmation Pass Modal: Displays visual QR booking pass with Booking ID, bay number, and navigation link.

---

### Page 10: Predictive Battery Health Diagnostics (`/battery`)
* **Purpose:** Real-time SOH diagnostics, electrochemical aging breakdown, and battery degradation forecasting.
* **Components:**
  * SOH Radial Score Gauge: High-contrast circular dial displaying health (e.g. `96.4% SOH`).
  * 4 Degradation Factor Meters: Cycle aging, DC fast charging stress, high thermal exposure, calendar dwell.
  * Recharts 8-Year Warranty Degradation Projection: Shows vehicle degradation curve compared against the 70% warranty threshold.
  * AI Preservation Coaching Card: Actionable habits (e.g. `Limit DC fast charging above 80% for daily commutes`).

---

### Page 11: Fleet Battery Health Analytics (`/fleet/battery`)
* **Purpose:** Aggregate fleet battery health telemetry for commercial operators.
* **Components:**
  * Fleet Overview KPIs: Total vehicles, average fleet SOH, vehicles needing battery inspection.
  * Fleet Degradation Distribution Chart (Recharts).
  * Vehicle Telemetry Table: VIN, model, current SOC, SOH %, last charged timestamp, and detail CTA.

---

### Page 12: Station Operations & Management (`/admin/stations`)
* **Purpose:** Station management console for charging point operators (CPOs).
* **Components:**
  * Station Inventory Table: Station name, location, total bays, active sessions, today's revenue.
  * Operational Actions: Toggle bay maintenance mode, update tariff per kWh, view active charging sessions.

---

### Page 13: Emergency SOS Recovery Portal (`/sos`)
* **Purpose:** Instant 24/7 emergency dispatch and roadside assistance on Indian highways.
* **Components:**
  * Emergency Category Selector (4 Cards): `0% Battery Depleted`, `Flat Tyre / Mechanical`, `Medical Trauma Emergency`, `Accident / Police Support`.
  * Dynamic Verified National Helplines Grid (Fetched live from `GET /api/v1/sos/helplines`):
    * `112`: National Police & Emergency
    * `1033`: NHAI Highway Patrol & Crane Rescue
    * `108`: Emergency Medical Ambulance
    * `1091`: Women Safety Helpline
  * Location Lock: GPS coordinates + auto-detected highway mile marker + Landmark input.
  * `DISPATCH EMERGENCY RESCUE VAN (3-MIN SLA)` Button: Submits to `POST /api/v1/sos` with Socket.io broadcast.
  * Active Ticket Status Tracker: Live 4-step progress banner (`1. Request Received ➔ 2. Unit Assigned ➔ 3. En Route ➔ 4. Assistance Rendered`) + assigned rescue van info + nearest safe haven details.
  * EV High-Voltage Safety Checklist Card: Crucial guidelines on neutral towing and avoiding high-voltage jump attempts.

---

### Page 14: Authentication Pages (`/login` & `/register`)
* **Purpose:** Traveler login and registration with 1-Click Demo Explorer.
* **Components:**
  * Neo-brutalist glassmorphic card with clean inputs for Email and Password.
  * `⚡ 1-Click Demo Explorer` Button: Instantly logs in as verified demo traveler with active vehicle and saved trips.
  * Sign in / Register toggle links.

---

### Page 15: Post-Trip Memory Journal & ESG Carbon Analytics (`/trips/[id]/summary`)
* **Purpose:** Post-journey celebration debriefing showing emissions saved, money saved vs petrol, regen energy recaptured, and group bill settlement.
* **Components:**
  * Hero ESG Victory Banner: Atmospheric carbon eliminated (`XX.X kg CO₂ Saved`), tree equivalence (`≈ X.X Trees`), Vanguard tier badge.
  * Comparative Financial Savings Card: ₹ saved vs ICE petrol baseline (14 km/L @ ₹104.5/L vs ₹14.5/kWh EV).
  * Energy & Western Ghats Regen Card: Total kWh consumed, downhill regen recovered ($-X.X\text{ kWh}$), ascent/descent elevation.
  * Group Bill Settlement Matrix: Minimal-transfer debt settlement cards ("Traveler A pays Traveler B ₹XXX") with `Mark Settled` check button.
  * Official "Green Traveler Certificate" Journey Pass with SHA-256 integrity hash and 1-Click `Share Journey Story` CTA.

---

## Global Ubiquitous Components

### 1. Global CoPilot AI Assistant
* **Floating Launcher (`FloatingCoPilotButton.tsx`):** Anchored at `fixed bottom-20 md:bottom-6 right-4 sm:right-6 z-40`. Round, glowing button with pulsing radio dot.
* **Drawer Panel (`AIAssistantDrawer.tsx`):** Slide-out sheet supporting English & Hindi voice/text, Gemini 2.5 Flash Lite synthesis, live sound equalizer wave, and speech playback.

### 2. Mobile Bottom Navigation Dock (`MobileBottomNav.tsx`)
* Fixed at `fixed bottom-0 inset-x-0 z-30 sm:hidden` with frosted glass backdrop (`backdrop-blur-xl bg-white/90 border-t-2 border-slate-900`).
* 5 Core Navigation Icons: `Home` (`/`), `Plan` (`/trips/plan`), `Stations` (`/stations`), `Battery` (`/battery`), `SOS` (`/sos`).
* Minimum 48px touch targets with active indicator glow.

### 3. Smart Expense Tracker (`TripExpenseTracker.tsx`)
* Slides out from bottom or side drawer.
* Allows adding expenses (Charging, Food, Tolls, Stays), categorizes spend with charts, and calculates bilateral debts using $O(N \log N)$ algorithm.
