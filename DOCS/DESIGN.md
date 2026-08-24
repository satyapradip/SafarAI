# SafarAI — Frontend Design System & UI Specification

**Document Version:** 1.0.0  
**Status:** Approved for Implementation Baseline  
**Governing Standard:** Aero-Origami Glassmorphism & Shadcn/UI Component Architecture  
**Location:** `/DOCS/DESIGN.md`  

---

## 1. Executive Design Vision & Aesthetic Identity

**SafarAI** redefines electric mobility with an **Aero-Origami & Neo-Glassmorphic Travel Intelligence** design aesthetic. Drawing inspiration from modern high-end travel platforms and advanced electric vehicle interfaces, SafarAI combines:
1. **Sky & Azure Gradient Horizons:** Vibrant sky blues, cobalt depths, and electric cyan/emerald highlights that evoke aerodynamic flight, sustainable energy, and open-road freedom.
2. **3D Origami & Polyhedral Motifs:** Crisp geometric folds, paper-plane trajectory vectors, and low-poly architectural landmarks representing seamless, mathematical journey precision.
3. **Floating Segmented Travel Consoles:** Multi-tabbed, pill-shaped floating search bars and control decks that bridge the hero section with actionable route calculations.
4. **Soft Embossed Glass & Neumorphic Highlights:** Semi-transparent frosted glass panels (`backdrop-blur-xl`), delicate inner bezels (`0 0 1px 1px rgba(255,255,255,0.6)`), and soft diffuse shadows.
5. **Shadcn/UI First Philosophy:** 100% accessible, composable, and customizable UI primitives styled with Tailwind CSS tokens and Radix UI headless foundations.

```
+----------------------------------------------------------------------------------------------------+
|                                    SafarAI Visual Ecosystem                                        |
+----------------------------------------------------------------------------------------------------+
|  [ Sky Horizon & Poly-Mesh ] -> [ Floating Segmented Search ] -> [ 3D Embossed Feature Pillars ]   |
|  [ Curated EV Scenic Routes ] -> [ Tabbed Tier Pricing Matrix ] -> [ Connected 4-Step Workflow ]    |
|  [ Live PostGIS Map Console ] -> [ Battery Radial Diagnostics ] -> [ SOS Emergency Dispatch HUD ]   |
+----------------------------------------------------------------------------------------------------+
```

---

## 2. Color Palette & Design Tokens

### 2.1 Core Palette Hierarchy

| Token Name | Hex Code | HSL Value | Semantic Role |
|---|---|---|---|
| `--sky-gradient-start` | `#0a84ff` | `213 100% 52%` | Hero sky backdrop top, primary brand accents |
| `--sky-gradient-mid` | `#0066cc` | `210 100% 40%` | Horizon transition, active tab highlight |
| `--sky-gradient-end` | `#0284c7` | `199 89% 48%` | Electric cyan edge, ocean/sky horizon base |
| `--cobalt-deep` | `#0f172a` | `222 47% 11%` | Night sky, dark mode background, telemetry canvas |
| `--electric-emerald` | `#10b981` | `158 64% 52%` | Clean energy, full battery (>50% SOC), active station |
| `--electric-cyan` | `#00f2fe` | `184 100% 50%` | Fast charging indicator, route trajectory glow |
| `--solar-amber` | `#f59e0b` | `38 92% 50%` | Moderate battery (20–50% SOC), busy station, warnings |
| `--pulse-crimson` | `#ef4444` | `0 84% 60%` | Depleted battery (<20% SOC), emergency SOS trigger |
| `--frost-white` | `#ffffff` | `0 0% 100%` | Card background (light mode), primary typography (hero) |
| `--frost-glass` | `rgba(255,255,255,0.85)` | `—` | Floating console backdrop with `backdrop-blur-xl` |
| `--frost-glass-dark` | `rgba(15,23,42,0.80)` | `—` | Dark mode glass panel with `backdrop-blur-2xl` |

### 2.2 Tailwind CSS Extended Theme Configuration

```typescript
// frontend/tailwind.config.ts extension snippet
module.exports = {
  theme: {
    extend: {
      colors: {
        sky: {
          50: '#f0f9ff',
          100: '#e0f2fe',
          200: '#bae6fd',
          300: '#7dd3fc',
          400: '#38bdf8',
          500: '#0ea5e9',
          600: '#0284c7',
          700: '#0369a1',
          800: '#075985',
          900: '#0c4a6e',
          950: '#082f49',
        },
        azure: {
          500: '#0a84ff',
          600: '#0066cc',
          700: '#0052a3',
        },
        energy: {
          emerald: '#10b981',
          cyan: '#00f2fe',
          amber: '#f59e0b',
          crimson: '#ef4444',
        },
      },
      boxShadow: {
        'soft-float': '0 20px 40px -15px rgba(0, 102, 204, 0.12)',
        'soft-glow': '0 0 25px rgba(10, 132, 255, 0.25)',
        'embossed-icon': 'inset 0 2px 4px rgba(255,255,255,0.8), 0 8px 16px -4px rgba(0,102,204,0.15)',
        'glass-bezel': '0 0 0 1px rgba(255, 255, 255, 0.6), 0 12px 32px rgba(0, 50, 120, 0.08)',
      },
      borderRadius: {
        'pill': '9999px',
        '2xl': '1rem',
        '3xl': '1.5rem',
        '4xl': '2rem',
      },
    },
  },
};
```

---

## 3. Typography & Text Hierarchy

* **Primary Font Family:** `Inter` / `Plus Jakarta Sans` — Clean, legible modern sans-serif for UI controls, inputs, telemetry, and cards.
* **Display Font Family:** `Outfit` / `Plus Jakarta Sans` (Weight 700/800) — High-impact headings, promotional hero banners.
* **Accent Script / Subheader:** `Kaushan Script` / `Playfair Display Italic` — Expressive cursive taglines (*"Explore. Dream. Discover."*, *"Zero Range Anxiety."*).
* **Telemetry & Monospace:** `JetBrains Mono` / Tabular Numerics — Numerical readings for Battery SOC (%), SOH (%), Distance (km), Speed (km/h), and Elevation (m).

```css
/* Typography Utilities */
.hero-title {
  @apply font-extrabold tracking-tight text-white uppercase text-4xl sm:text-5xl md:text-6xl lg:text-7xl drop-shadow-md;
}

.hero-subtitle {
  @apply font-serif italic text-sky-100 text-xl sm:text-2xl md:text-3xl font-light tracking-wide;
}

.tabular-stat {
  font-variant-numeric: tabular-nums lining-nums;
  @apply font-bold tracking-tight;
}
```

---

## 4. Shadcn/UI Component Architecture

SafarAI uses a customized Shadcn/UI component architecture located in `frontend/src/components/ui/`.

```
frontend/src/components/ui/
├── accordion.tsx         # Collapsible route elevation segments & FAQ
├── badge.tsx             # Connector badges (CCS2, Type 2), SOC status pills
├── button.tsx            # Sky gradient, glass-pill, SOS pulse button variants
├── card.tsx              # Base glassmorphic & embossed card containers
├── command.tsx           # Geocoding search & vehicle selector combobox
├── dialog.tsx            # 30-min slot booking modal & confirmation receipts
├── dropdown-menu.tsx     # Role switchers, user profile actions
├── input.tsx             # Segmented bar inputs with embedded icons
├── popover.tsx           # Date/time calendar picker & connector spec popups
├── progress.tsx          # Real-time route completion & SOC drain progress
├── select.tsx            # Vehicle garage & EV connector dropdowns
├── sheet.tsx             # Mobile navigation drawer & SOS dispatch console
├── slider.tsx            # Initial SOC (10%-100%) & battery slider
├── table.tsx             # Telemetry logs, fleet vehicle inventory table
├── tabs.tsx              # Arched floating search tabs & role switchboards
├── toast.tsx             # Real-time WebSocket notifications & alert triggers
└── tooltip.tsx           # Hover breakdown on elevation and charging curves
```

### 4.1 Signature Shadcn Component Customizations

#### 1. Arched Segmented `Tabs`
```tsx
// Custom top-rounded tab list that seamlessly bridges with the floating card
<TabsList className="bg-transparent p-0 gap-2 border-b-0 h-auto">
  <TabsTrigger 
    value="route" 
    className="rounded-t-2xl rounded-b-none px-6 py-3.5 bg-white/70 hover:bg-white text-slate-700 data-[state=active]:bg-white data-[state=active]:text-azure-600 data-[state=active]:shadow-lg font-semibold transition-all"
  >
    <Navigation className="w-4 h-4 mr-2" /> Route Planner
  </TabsTrigger>
  <TabsTrigger 
    value="stations" 
    className="rounded-t-2xl rounded-b-none px-6 py-3.5 bg-white/70 hover:bg-white text-slate-700 data-[state=active]:bg-white data-[state=active]:text-azure-600 data-[state=active]:shadow-lg font-semibold transition-all"
  >
    <Zap className="w-4 h-4 mr-2" /> Find Chargers
  </TabsTrigger>
</TabsList>
```

#### 2. Segmented Connected Search Group (`SegmentedInputGroup`)
An integrated horizontal bar merging Origin, Swap Button, Destination, SOC Selector, Departure Date/Time, and a Primary Action Button into a single unified pill structure with inner separators:
```tsx
<div className="flex flex-col lg:flex-row items-center bg-white rounded-3xl p-3 shadow-soft-float border border-white/80 divide-y lg:divide-y-0 lg:divide-x divide-slate-100">
  {/* Origin Field */}
  <div className="flex items-center gap-3 px-4 py-2 w-full lg:w-1/4">
    <MapPin className="w-5 h-5 text-azure-600 shrink-0" />
    <div>
      <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider">From</div>
      <input className="font-medium text-slate-900 focus:outline-none w-full bg-transparent" placeholder="Origin city or address..." />
    </div>
  </div>
  {/* Swap Trigger */}
  <button className="p-2 hover:bg-sky-50 rounded-full text-slate-400 hover:text-azure-600 transition">
    <ArrowLeftRight className="w-4 h-4" />
  </button>
  {/* Destination Field */}
  <div className="flex items-center gap-3 px-4 py-2 w-full lg:w-1/4">
    <Navigation className="w-5 h-5 text-emerald-500 shrink-0" />
    <div>
      <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider">To</div>
      <input className="font-medium text-slate-900 focus:outline-none w-full bg-transparent" placeholder="Destination..." />
    </div>
  </div>
  {/* SOC & Vehicle Field */}
  <div className="flex items-center gap-3 px-4 py-2 w-full lg:w-1/4">
    <BatteryCharging className="w-5 h-5 text-amber-500 shrink-0" />
    <div>
      <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Battery SOC</div>
      <span className="font-bold text-slate-900">80% (Tata Nexon EV)</span>
    </div>
  </div>
  {/* Action Button */}
  <div className="p-2 w-full lg:w-auto">
    <Button className="w-full lg:w-auto px-8 py-6 rounded-2xl bg-gradient-to-r from-azure-600 to-sky-600 hover:from-azure-700 hover:to-sky-700 text-white font-bold shadow-lg shadow-azure-600/30">
      Calculate Route <ArrowRight className="w-4 h-4 ml-2" />
    </Button>
  </div>
</div>
```

---

## 5. Signature Modular UI Patterns

### Pattern 1: Hero Banner with 3D Origami Geometry & Soaring Trajectory
* **Background:** Vivid sky gradient (`#0a84ff` $\rightarrow$ `#0066cc`) with translucent low-poly 3D origami models (geometric EV silhouettes, iconic monuments, elevation triangles).
* **Flight Trajectory Lines:** Dotted curved SVG flight vectors with pulsing particles representing algorithmic energy calculation.
* **Callout Badges:** Floating pill pills ("⚡ AI Physics Range Engine", "🌱 100% Zero Emission Corridors").

### Pattern 2: 4-Pillar 3D Embossed Feature Highlights
A 4-column responsive grid showcasing SafarAI's foundational capabilities using neumorphic embossed square icon tiles:
1. **Deterministic Range Physics** (3D Origami Speedometer / Battery icon): Incorporates kinetic drag, terrain elevation gain/loss, and AC climate load.
2. **Guaranteed Slot Reservation** (3D Origami Shield & Check icon): 30-minute guaranteed charging bays with atomic transactional locks.
3. **24/7 Roadside SOS Dispatch** (3D Origami Headset & Beacon icon): Sub-3 minute SLA triage with real-time support tracking.
4. **ESG & Carbon Savings Engine** (3D Origami Earth & Leaf icon): Quantified CO2 avoided vs petrol/diesel with exportable compliance certificates.

### Pattern 3: Popular EV Scenic Routes & Corridor Grid
* **Card Structure:** Crisp white rounded-3xl cards with 16:9 scenic photos, subtle elevation profile tags, and transparent gradient overlays.
* **Telemetry Badges:** 
  * Distance pill (e.g. `580 km`)
  * Charging stops (e.g. `2 Fast Charges • 35 min`)
  * Net Energy (e.g. `74 kWh`)
  * User rating (e.g. `4.9 ★`)
* **Action:** Circular floating arrow button (`->`) triggering instant route simulation.

### Pattern 4: Tabbed Tier Pricing Matrix (Driver, Fleet, CPO)
* **Header:** Integrated Sky-gradient card with "PRICING DETAILS" and paper-plane watermark.
* **4 Distinct Tiers:**
  * **Driver Free:** Essential energy-aware routing, public charger locator.
  * **Driver Pro (Most Popular):** Highlighted with elevated blue header ribbon, predictive SOH analysis, guaranteed slot booking, priority SOS.
  * **Commercial Fleet:** Multi-vehicle live PostGIS map, low-SOC alert matrix, driver telemetry, ESG carbon audit.
  * **Charge Point Operator (CPO):** Station admin console, dynamic tariff controls, real-time occupancy push.
* **Checklist Items:** Custom SVG checkmark icons with bullet benefits and high-contrast "Select Plan" pill buttons.

### Pattern 5: "How SafarAI Works" 4-Step Interactive Pipeline
* **Horizontal Pipeline:** Four numbered stages interconnected by dotted animated bezier curves and 3D origami badges:
  1. **Select EV & Route:** Input origin, destination, and starting battery percentage.
  2. **AI Energy Computation:** RangePredictor computes elevation, kinetic drag, and HVAC drain.
  3. **Reserve Charging Bay:** Secure zero-queue 30-minute booking at verified DC fast hubs.
  4. **Drive with Peace of Mind:** Real-time SOC tracking and turn-by-turn elevation telemetry.

### Pattern 6: Live Stats & Social Proof Testimonial Strip
* **Stats Counter:** Full-width Azure banner displaying:
  * `500K+ km` Energy-Optimized Routes
  * `12,000+` Verified Fast Chargers
  * `99.8%` SOC Prediction Accuracy
  * `24/7` Emergency Response Grid
* **Social Proof Card:** Integrated testimonial card featuring 3D geometric heart badge, 5-star rating, driver quotation, and verified driver tag.

---

## 6. Real-time Telemetry & Map HUD Design

### 6.1 Split-Screen Route & Map View
* **Left Console (40% width):** Floating glassmorphic panel containing:
  * Elevation Profile & SOC Degradation Synchronized Area Chart (Recharts).
  * Turn-by-turn charging stop itinerary cards with detour minutes and kWh added.
* **Right Map Canvas (60% width):** Fullscreen Leaflet map rendered with custom dark/light tiles, elevation-colored polyline gradients (Green $\rightarrow$ Yellow $\rightarrow$ Red for steep hill climbs), and custom pulsing charging station markers.

### 6.2 Radial Battery SOH & Diagnostics HUD
* **Centerpiece:** High-precision SVG radial gauge displaying State of Health (SOH %) with color-coded arc.
* **Stress Factor Meters:** Horizontal segmented bars displaying:
  * DC Fast Charge Exposure (%)
  * High Temperature Ambient Hours
  * Deep Discharges (<10% SOC)
* **AI Recommendation Cards:** Actionable longevity tips generated by `SohEstimator` with interactive checklist items.

---

## 7. Motion & Micro-Interactions

* **Hover Elevate:** `hover:translate-y-[-4px] hover:shadow-2xl transition-all duration-300 ease-out`.
* **Pill Tab Slider:** Smooth framer-motion/CSS transform sliding background between active tabs.
* **Live Occupancy Pulse:** Glowing emerald/amber/red indicator (`animate-ping`) on real-time station bays.
* **Battery Charging Shimmer:** Gradient wave animation (`bg-gradient-to-r from-emerald-500 via-teal-300 to-emerald-500 animate-shimmer`) across active charging bars.

---

## 8. Responsive Design & Accessibility (WCAG 2.1 AA)

* **Mobile Adaptability (< 768px):** Segmented search bar gracefully folds into vertical stack; bottom navigation bar for quick role switching; drawer sheets for route details.
* **Contrast Compliance:** Minimum 4.5:1 text-to-background contrast across all sky gradients and dark mode telemetry panels.
* **Keyboard Navigation:** Full tab-stop and keyboard focus rings (`focus-visible:ring-2 focus-visible:ring-azure-500`) across all interactive Shadcn components.
