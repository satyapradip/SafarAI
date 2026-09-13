# SafarAI — Unified Page Architecture & UI/UX Design Specification (`pages.md`)

> **Platform Version:** SafarAI 2.0  
> **Design Philosophy:** Antigravity Design System (Spatial Depth, Glassmorphism, Weightless Floating Elements, Neo-Brutalist Tactile Accents)  
> **Target Devices:** Desktop / PC (1440px+ & 1024px), Tablet (768px - 1023px), Mobile (390px - 767px)

---

## Global Design System Tokens & Foundations

### 1. Color Hierarchy & Antigravity Aesthetics
| Token Name | Hex Code | Purpose & Usage |
| :--- | :--- | :--- |
| **Canvas Light** | `#f8fafc` (`slate-50`) | Primary application background for daytime dashboards & planning |
| **Canvas Dark / HUD** | `#030712` (`slate-950` Pitch Black) | Night driving Live Co-Pilot HUD canvas |
| **Electric Cyan** | `#06b6d4` (`cyan-500`) | Navigation routes, speed gauge arc, telemetry highlights |
| **Neon Emerald** | `#10b981` (`emerald-500`) | Battery health, EV charging status, active states, success |
| **Solar Amber** | `#f59e0b` (`amber-500`) | Warnings, speed limits, toll badges, ghat alerts |
| **Crimson Distress** | `#ef4444` (`red-500`) | Emergency SOS button, critical battery ($< 15\%$), police beacon |
| **Deep Azure** | `#0284c7` (`sky-600`) | Primary brand gradients, hero horizons, active navigational pills |
| **Tactile Ink** | `#0f172a` (`slate-900`) | Neo-brutalist 2px borders, high-contrast typography, button outlines |

### 2. Antigravity Spatial Motion Rules (GreenSock / CSS 3D)
- **Weightlessness:** Elevated cards have soft, multi-layered diffused shadows: `box-shadow: 0 20px 40px -15px rgba(0, 0, 0, 0.08)`.
- **Glassmorphism:** Frosted surfaces use `backdrop-filter: blur(16px)` with `rgba(255, 255, 255, 0.85)` (Day) or `rgba(3, 7, 18, 0.90)` (Night HUD).
- **Smooth State Transitions:** Zero instant snaps; all transitions use `transition: all 0.3s cubic-bezier(0.16, 1, 0.3, 1)`.
- **Tactile Neo-Press Feedback:** Buttons depress with `active:translate-x-[1px] active:translate-y-[1px]` and shadow collapse.
- **Mobile Ergonomics:** Minimum touch target $\ge 48$px for all driving-critical buttons (SOS, Voice Pill, Reroute).

---

## Master Pages Directory & Navigation Map

```
/ (Root Landing Page)
├── /dashboard (Unified Travel Overview)
├── /trips/plan (Smart Multi-Day Itinerary Wizard)
├── /trips/[id] (Interactive Multi-Day Timeline & Route Details)
│   ├── /trips/[id]/live (In-Cabin Live Co-Pilot HUD)
│   └── /trips/[id]/summary (Post-Trip Memory & Carbon Analytics)
├── /routes/planner (Deterministic Physics Route & Range Planner)
├── /stations (Charging Station Explorer & Slot Booker)
├── /battery (Predictive SOH & Degradation Diagnostics)
├── /sos (Emergency Recovery & Safe-Haven Beacon)
└── /(auth)
    ├── /login (Traveler Sign In & 1-Click Demo)
    └── /register (New Driver Registration)
```

---

## Page 1: Root Landing Page (`/`)

### Purpose
High-converting hero overview introducing Indian EV travelers to zero range anxiety, corridor charging, physics route synthesis, and live in-cabin copilot.

### Layout & Component Hierarchy

#### 1. Top Horizon Wrapper (`gradient-sky-hero` with Cloud Mask)
- **PC (Desktop):**
  - **Top Navigation Bar (`LandingNavbar.tsx`):** Sticky, full width, max-width 1280px centered.
    - *Left:* Tactile White Logo Card (`w-10 h-10 rounded-2xl bg-white border-2 border-slate-900 shadow-neo-sm`) + `SAFARAI` Bold Wordmark + `JOURNEY INTELLIGENCE` caption.
    - *Center Capsule Pill:* Frosted dark capsule (`bg-slate-900/40 backdrop-blur-xl border-2 border-white/25 rounded-full px-4 py-1.5`) containing:
      - `Home` (`/`) — Active white pill.
      - `✨ Plan Trip` (`/trips/plan`) — Vibrant emerald badge (`bg-emerald-400 text-slate-950 font-black`).
      - `Route Planner` (`/routes/planner`).
      - `Find Chargers` (`/stations`).
      - `Battery Health` (`/battery`).
      - `⚡ Co-Pilot HUD` (`/trips/demo/live`) — Cyan glowing border, pulsing radio dot.
      - `🚨 SOS` (`/sos`) — Rose pill with emergency beacon.
    - *Right Action Group:*
      - `⚡ Demo Explorer` Button: 1-Click instant login bypass for travelers.
      - `Sign In` (`/login`): Clean white border button.
  - **Hero Horizon (`HeroHorizon.tsx`):**
    - *Left Column (7 cols):*
      - Pill Badge: `SafarAI 2.0 • Intelligent EV Journey Platform`.
      - Headline: `DRIVE BEYOND ALL BOUNDARIES` in 72px bold display font + gold drop-shadow.
      - Script Tagline: `"Zero Range Anxiety. Guaranteed Power. Pure Freedom."` in italic hand-drawn font.
      - Dual CTA Buttons: `⚡ Plan Your Journey` (`/trips/plan`) + `🚀 Launch Co-Pilot HUD` (`/trips/demo/live`).
    - *Right Column (5 cols):*
      - Floating 3D Isometric Telemetry Glass Card with live simulated Tata Nexon EV (82% SOC, 248 km range, live route geometry).
- **Mobile (Viewport < 768px):**
  - Sticky top header with brand logo, demo login, and hamburger toggle.
  - Stacked hero with headline auto-scaled to 36px, single primary CTA button (`Plan Trip`), and mobile swipeable corridor preview.
  - Fixed `MobileBottomNav` anchored at bottom with frosted glass background.

---

## Page 2: Core Dashboard (`/dashboard`)

### Purpose
Mission control for authenticated travelers: active vehicles, upcoming trips, saved corridors, quick charger booking, and safety scores.

### Layout & Component Hierarchy

#### 1. Shell Structure
- **Desktop:** Left collapsible `Sidebar` (256px wide) + Top `Navbar` (64px high) + Central Scrollable Main Area (max-width 1280px).
- **Mobile:** Top compact `Navbar` + Fixed bottom `MobileBottomNav` (height 68px).

#### 2. Main Content Grid (12-Column Responsive)
- **Header Banner:**
  - Personalized greeting: `Welcome back, [Traveler Name]` + Current Highway Region (`Western Expressway Corridor`).
  - Active Vehicle Widget: Model badge (e.g. `Tata Curvv.ev 55kWh`), current state of charge (78%), battery health (98% SOH).
- **Section 1: Quick Action Cards (4-Column Grid):**
  1. `🚀 Launch Live HUD` (`/trips/demo/live`): Pitch black card with cyan neon border, 1-click in-cabin driving launch.
  2. `🗺️ Plan Multi-Day Trip` (`/trips/plan`): Emerald gradient card for setting up multi-day tours.
  3. `⚡ Nearest Fast Charger` (`/stations`): Distance to closest DC charger (e.g. `Jio-BP 60kW - 4.2 km`).
  4. `🛡️ Highway SOS Panic` (`/sos`): Rose crimson card with emergency helpline numbers.
- **Section 2: Active & Upcoming Trips List:**
  - Trip Cards displaying origin $\rightarrow$ destination, distance (km), estimated charging stops, rain-swap warnings, and `View Itinerary` button.

---

## Page 3: Smart Multi-Day Trip Setup Wizard (`/trips/plan`)

### Purpose
Interactive planning console where travelers input origin, destination, vehicle parameters, budget, interests, and dietary preferences to generate AI-crafted multi-day road trips.

### Form Inputs & Positions
1. **Origin & Destination Inputs:**
   - Autocomplete search inputs with GPS "Use My Location" target button.
   - Quick corridor chips: `Mumbai ➔ Goa (NH 66)`, `Delhi ➔ Jaipur (NH 48)`, `Bengaluru ➔ Ooty`.
2. **Traveler Parameters Strip:**
   - Mode Toggle: `⚡ Electric Vehicle (EV)` vs `🚗 Petrol / Hybrid`.
   - Duration Selector: Stepper buttons (`1 Day` to `7 Days`).
   - Group Size: Counter (`1` to `12` travelers).
   - Budget Tier: Segmented control (`Budget ₹`, `Balanced ₹₹`, `Luxury ₹₹₹`).
3. **Preferences & Cultural Filters:**
   - Dietary Guarantee Pills: `Pure Veg (No Onion/Garlic)`, `Jain Friendly`, `Local Flavors`, `Highway Dhabas`.
   - Interest Tags: `Scenic Views`, `Heritage & Forts`, `Temple Circuits`, `Nature Trails`.
4. **EV Traction Parameters:**
   - Battery capacity slider (kWh, 15 to 100 kWh).
   - Starting SOC % input (default 85%).
5. **Submit Action:**
   - Full-width button: `✨ Synthesize Weather-Aware AI Itinerary` (`POST /api/v1/itinerary/plan`).

---

## Page 4: Interactive Multi-Day Itinerary Page (`/trips/[id]`)

### Purpose
Comprehensive trip schedule displaying day-by-day itineraries, weather outlook, rain-swaps, charging stop recommendations, and interactive Leaflet map.

### Layout Specifications
- **Top Sticky Bar:**
  - Back button (`/routes/planner`).
  - Title: Trip Name (e.g. `Mumbai to Pune Scenic Odyssey`).
  - Stats Badge: `2 Days • 164 km • ₹2,450 Est. Budget`.
  - Floating Action Button: `🚀 Launch Live Co-Pilot` (Direct link to `/trips/[id]/live`).
- **Desktop (2-Column Grid):**
  - *Left Column (7 cols):*
    - Weather overview banner with rain precipitation warnings.
    - Day Accordions (`Day 1: Coastal Ghats Ascent`, `Day 2: Cultural Valley Exploration`).
    - Itinerary Waypoint Cards with time slots, photos, cleanliness ratings, dietary badges, and "Weather Swap" replacement pill.
  - *Right Column (5 cols, Sticky):*
    - Interactive Leaflet route map showing full route polyline, charging stops, scenic viewpoints, and safe havens.
- **Mobile (< 768px):**
  - Segmented tab switch: `🗓️ Timeline` vs `🗺️ Map View`.

---

## Page 5: In-Cabin Live Co-Pilot HUD (`/trips/[id]/live`)

### Purpose
Full-screen, distraction-free in-cabin driving companion designed for car mount phone and tablet screens.

### Design Principles (Night HUD)
- **Background:** OLED True Black (`#030712`) eliminating dashboard glare.
- **Contrast:** High-visibility neon accents (Electric Cyan `#06b6d4`, Neon Emerald `#10b981`, Warning Amber `#f59e0b`).
- **Touch Targets:** Large driving-safe touch targets ($\ge 56$px).

### Layout Breakdown

#### 1. Top Driving Banner (Sticky, 64px)
- *Left:* Exit button (`<`) + `SafarAI LIVE HUD` + Route completion progress badge (`42% COMPLETE`).
- *Center:* Top progress bar gradient spanning the corridor width.
- *Right:*
  - GPS Mode Selector: `🎮 Sim` vs `🛰️ GPS` toggle.
  - **Quick SOS Button (`QuickSOSButton.tsx`):** 56px circular button with glowing red pulse and 3-second hold SVG progress ring to prevent accidental bumps while driving.

#### 2. Primary Telemetry Console (`TelemetryGauge.tsx`)
- **Speedometer Gauge (Left):**
  - 240-degree SVG radial arc with glowing cyan trail.
  - Giant digital speed readout (`98 km/h`).
  - Speed limit road sign badge (`MAX 100`) with flashing red border on overspeed.
- **Traction Battery Gauge (Right):**
  - 240-degree SVG radial arc colored by SOC:
    - $> 30\%$: Glowing Emerald.
    - $15\% - 30\%$: Warning Amber.
    - $< 15\%$: Pulsing Crimson Critical Alert.
  - Digital readout (`82% SOC`) + Estimated range (`~218 km range`).
  - Power draw metric: `+24.5 kW` acceleration vs `-12.4 kW REGENERATIVE BRAKING` green badge.

#### 3. Turn-By-Turn Navigation Banner (`CoPilotTurnByTurn.tsx`)
- Maneuver countdown (e.g. `In 2.4 km`).
- Directional arrow icon (Straight, Turn Left/Right, Exit Ramp, Roundabout, Charger Ahead, Toll Ahead).
- Target road: `Mumbai-Pune Expressway (KM 42) ➔ Khandala Ghat`.
- Preview strip: `THEN: Caution: Steep curves ahead in Khandala Ghat`.

#### 4. Interactive Corridor Map (Right Column / Split)
- Live vehicle marker with directional heading following the route geometry.
- Live stats strip: `Ghat Grade (-4.2% Descent)`, `Est. Arrival (42 mins)`, `Weather (27°C Clear)`.
- High contrast day/night HUD mode toggle button (`Sun / Moon`).

#### 5. Bottom Action Bar & Modal Drawers
- **Left Controls (Simulator Mode):** Play/Pause button + Speed multiplier pills (`1x`, `2x`, `5x`, `10x`) + Reset.
- **Right Action Buttons:**
  - `🤖 CoPilot AI` Button: Slides in `AIAssistantDrawer.tsx` (English/Hindi voice queries, Gemini 2.5 Flash Lite synthesis, speech playback).
  - `💳 Trip Wallet` Button: Slides in `TripExpenseTracker.tsx` (bill logging, category charts, bilateral debt settlement matrix).

---

## Page 6: Route & Range Planner (`/routes/planner`)

### Purpose
Deterministic physics-based route optimizer calculating elevation changes, regenerative braking gains, and optimal charging station stops.

### Components & Controls
- Route query form: Origin, Destination, Vehicle Model selection.
- Elevation Profile Chart (Recharts): Visualizes ascent/descent across the Western Ghats with energy consumption overlay.
- Recommended Charging Stop Cards: Station name, charger power (kW), arrival SOC %, target SOC %, and charging duration.

---

## Page 7: Charging Stations Explorer (`/stations`)

### Purpose
Real-time discovery and slot booking across all major Indian CPO networks (Tata Power EZ Charge, Jio-BP pulse, Zeon, ChargeZone, Statiq).

### Components & Controls
- Filter bar: Connector types (`CCS2`, `Type 2`, `CHAdeMO`), Power rating (`> 50 kW DC Fast`), Amenities (`Clean Restroom`, `24/7 Dhaba`, `CCTV`).
- Map / List Split View: Leaflet map on right, station cards on left.
- 1-Click Reservation Button: Holds a 30-minute charging buffer to prevent queueing.

---

## Page 8: Predictive Battery Health Diagnostics (`/battery`)

### Purpose
Real-time State of Health (SOH) telemetry diagnostics, degradation curve modeling, and thermal runaway prevention warnings.

### Components & Controls
- SOH Radial Gauge: Displays overall battery condition (e.g. `96.4% Healthy`).
- Cell voltage balancing status bar and temperature heatmap.
- Recommended charging habits advice (e.g. `Limit DC fast charging to 80% for daily commutes`).

---

## Page 9: Emergency SOS Recovery Portal (`/sos`)

### Purpose
Instant distress hub for vehicle breakdown, accidents, or night travel safety concerns on Indian highways.

### Components & Controls
- Giant 1-Tap SOS Beacon: Broadcasts live GPS coordinates to highway patrol.
- Toll-Free National Helplines Directory:
  - `112`: National Emergency Police
  - `1033`: NHAI Highway Patrol & Crane Rescue
  - `108`: Emergency Medical Ambulance
  - `1091`: Women Safety Helpline
- Nearest Verified Highway Safe Havens: Monitored fuel plazas, toll complexes, and 24/7 police posts with direct dial buttons.

---

## Page 10: Authentication Pages (`/login` & `/register`)

### Purpose
Secure traveler onboarding with JWT authentication, refresh token rotation, and 1-click Demo Explorer bypass.

### Components & Controls
- Clean glassmorphic card with neo-brutalist border.
- Email & password inputs with validation.
- `⚡ 1-Click Demo Explorer`: Instantly authenticates as demo traveler without credentials.

---

## Page 11: Post-Trip Memory Journal & Carbon Analytics (`/trips/[id]/summary`)

### Purpose
Comprehensive post-journey debriefing for travelers celebrating atmospheric emissions averted, fuel savings vs ICE, regenerative braking recapture down highway Ghats, and multi-traveler bill settlements.

### Layout & Component Hierarchy

#### 1. Top Navigation Bar (Sticky, Glassmorphic)
- *Left:* Return button (`<`) + Trip Route Title (`Mumbai BKC ➔ Pune Hinjewadi`) + Certificate ID pill (`SAFAR-ESG-XXXXXXXX`).
- *Right:* 1-Click `Share Pass` button (Web Share API + clipboard fallback) + `Dashboard` link.

#### 2. Hero ESG Victory Banner (`EsgHeroVictory`)
- Multi-layered dark emerald gradient canvas (`from-slate-900 via-emerald-950 to-slate-900`) with diffuse particle glow.
- Large atmospheric carbon eliminated metric (`XX.X kg CO₂ Saved`).
- Mature tree absorptive capacity equivalent badge (`≈ X.X Trees Annual Offset`).
- Certified Vanguard tier pill (`🌱 Sapling Scout`, `🌿 Grove Guardian`, `🌲 Forest Champion`, `🌍 Earth Vanguard`).
- Visual emission avoided percentage dial (`XX% cleaner than petrol`).

#### 3. Comparative Savings & Efficiency Grid (2-Column Responsive)
- **Card 1: Financial Fuel Savings (EV vs Petrol Baseline):**
  - ICE baseline calculation ($14\text{ km/L} @ ₹104.5/\text{L}$).
  - Actual EV charging expense ($₹14.5/\text{kWh}$ blended DC fast + AC).
  - Net wallet savings callout with percentage reduction ($60\% - 75\%$).
  - Two-tone comparative progress bar.
- **Card 2: Energy & Regenerative Recovery:**
  - Total traction energy consumed ($kWh$) and efficiency rate ($kWh/100km$).
  - Western Ghats downhill regenerative braking energy recovered ($-X.X kWh$).
  - Topographic ascent/descent summary ($+640m / -580m$) and peak pass altitude indicator.

#### 4. Multi-Traveler Expense Settlement Matrix
- Total trip expenditure aggregate.
- Bilateral minimal-transfer settlement cards ("Traveler A pays Traveler B ₹XXX").
- 1-tap tactile "Mark Settled" check button.

#### 5. Official "Green Traveler Certificate" Journey Pass
- Printable and exportable neo-brutalist digital passport card.
- Route corridor, date, vehicle standard, verified checkpoints visited, and SHA-256 integrity hash.
- 1-Click "Share Journey Story" CTA.
