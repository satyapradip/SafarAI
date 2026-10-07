# SafarAI — Product Design System & Page-by-Page UI/UX Specification

**Version:** 4.0.0  
**Status:** Authoritative UI/UX specification  
**Product:** SafarAI — Intelligent Journey & Co-Pilot Platform  
**Design language:** Aero-Origami + Neo-Brutalism + Dynamic Glassmorphism  
**Primary platforms:** Responsive Web/PWA, mobile-first; desktop planning optimized

---

## 0. Design North Star

SafarAI should feel like a **premium automotive intelligence product**, not a generic travel website and not a generic SaaS dashboard.

The interface must communicate three ideas immediately:

1. **I know your journey.** Route, vehicle, battery, weather, places and stops are connected.
2. **I show you what is real.** Every external fact carries freshness/source/confidence where relevant.
3. **I reduce decisions while you travel.** Planning can be rich; driving must be glanceable.

### Core visual metaphor

> A journey floating above a map: clean geometric route lines, translucent information layers, tactile controls, and restrained motion.

---

# 1. Experience Architecture

SafarAI has five visual modes:

| Mode | Purpose | Visual density |
|---|---|---:|
| Marketing | Explain product and convert visitors | Low |
| Planning | Create and inspect journeys | Medium-high |
| Discovery | Chargers, places, weather, safety | Medium |
| Live Trip | Drive with minimal distraction | Very low |
| Post Trip | Review, journal, insights | Medium |

**Critical rule:** never reuse the dense planning UI inside Live Trip.

---

# 2. Brand Identity

## 2.1 Brand personality

SafarAI should feel:

- intelligent, not robotic
- adventurous, not childish
- premium, not luxury-only
- technical, not developer-centric
- Indian, without relying on clichés
- calm under pressure
- trustworthy about uncertainty

Avoid:

- excessive gradients
- neon gaming aesthetics
- generic AI sparkle icons everywhere
- crowded dashboards
- stock-photo travel clichés
- fake "live" badges
- fake map data
- fake availability

---

# 3. Color System

## 3.1 Core tokens

```css
--sky-azure-50: #f0f7ff;
--sky-azure-100: #e0effe;
--sky-azure-500: #0a84ff;
--sky-azure-600: #0066cc;
--sky-azure-700: #0052a3;
--sky-azure-900: #0c2e59;

--energy-cyan: #06b6d4;
--energy-emerald: #10b981;
--energy-amber: #f59e0b;
--energy-crimson: #ef4444;

--slate-obsidian: #0f172a;
--canvas-dark: #030712;

--frost-light: rgba(255,255,255,.85);
--frost-dark: rgba(15,23,42,.88);
```

## 3.2 Semantic usage

- Azure = primary action, route, selected state
- Cyan = live telemetry / navigation
- Emerald = healthy / verified / sufficient energy
- Amber = caution / medium SOC / weather advisory
- Crimson = critical / emergency / low SOC
- Obsidian = text, borders, dark navigation
- White glass = planning surfaces

Never use color as the only signal. Pair it with text, iconography or shape.

---

# 4. Typography

### Display
`Plus Jakarta Sans` or `Outfit`

- 900: hero headlines
- 800: section headings
- 700: cards and prominent labels

### UI/body
`Inter`

- 700: controls
- 600: labels
- 500: body

### Telemetry
`JetBrains Mono`

Use tabular numerals for:

- km/h
- SOC %
- km
- ETA
- ₹ cost
- kWh
- charging power

### Scale

| Token | Desktop | Mobile |
|---|---:|---:|
| Hero | 72–96 | 44–56 |
| H1 | 48–64 | 34–42 |
| H2 | 32–40 | 28–32 |
| H3 | 22–28 | 20–24 |
| Body | 16–18 | 15–17 |
| Caption | 12–14 | 12–13 |

---

# 5. Shape, Borders & Depth

## 5.1 Radius

- small controls: 10–14px
- cards: 18–24px
- hero panels: 28–36px
- pills: 9999px
- driving controls: 16–24px

## 5.2 Neo shadows

```css
shadow-neo-sm: 2px 2px 0 #0f172a;
shadow-neo: 4px 4px 0 #0f172a;
shadow-neo-lg: 6px 6px 0 #0f172a;
```

Use neo shadows selectively. Do not put a thick shadow on every element.

## 5.3 Glass

Planning cards may use:

```css
background: rgba(255,255,255,.82);
backdrop-filter: blur(20px);
border: 1px solid rgba(255,255,255,.65);
```

Maps should remain visible behind glass. Never blur the primary map itself.

---

# 6. Iconography

Use one icon family consistently.

Recommended: Lucide.

Rules:

- stroke-based icons
- 1.75–2px stroke
- no mixed emoji/icon systems in core controls
- emojis may appear in travel content as optional decoration
- every icon-only button needs an accessible label

---

# 7. Map Language

The map is a primary product surface, not background decoration.

## Route colors

- selected route: Azure
- alternate route: slate/gray
- live vehicle: Cyan
- recommended charger: Emerald
- charger caution: Amber
- charger critical/unknown: Crimson or neutral gray depending on state
- itinerary POI: category-specific icon, not random colors

## Station marker hierarchy

Marker should communicate:

1. station type
2. connector compatibility
3. availability state, if known
4. power
5. freshness

Example:

`⚡ 120 kW · CCS2 · Available · 7 min`

Do not display "Available" if the provider did not supply current availability.

---

# 8. Information Provenance UI

SafarAI must visibly distinguish estimates from live facts.

Every important dynamic card can show:

- `Live`
- `Updated 4 min ago`
- `Estimated`
- `Last verified 2 days ago`
- `Availability unknown`
- `Source: Operator`
- `Source: Open Charge Map`

Use a small `DataStatus` component.

Example:

```text
120 kW DC
CCS2
Availability unknown
Updated 3h ago
```

Never use a green dot merely because a station exists.

---

# 9. Navigation Architecture

## Desktop

Left sidebar:

- Home
- Plan Trip
- My Trips
- Chargers
- Places
- Live Trip
- Battery
- Journal
- Expenses

Bottom/sidebar utility:

- AI Copilot
- Notifications
- Profile

## Mobile

Sticky bottom navigation:

1. Home
2. Trips
3. Map
4. AI
5. Profile

During Live Trip, replace normal navigation with driving controls.

---

# 10. PAGE INVENTORY

---

## PAGE 01 — Landing Page `/`

### Goal
Explain SafarAI in <10 seconds and move the user to trip planning.

### Hero

Left:

- eyebrow: `INTELLIGENT JOURNEY PLANNING`
- headline:
  `Plan the road. Understand the journey.`
- supporting copy:
  `Routes, EV charging, weather, places and live trip guidance — connected in one intelligent journey.`

CTAs:

- `Plan a trip`
- `Explore how it works`

Right:

Large floating map/route composition:

- route line
- EV vehicle
- charger markers
- scenic POIs
- weather layer
- glass trip summary card

### Sections

1. Hero
2. Product promise
3. `EV Journey Intelligence`
4. `Scenic Explorer`
5. Interactive route visualization
6. How it works
7. Trust/data freshness explanation
8. AI Copilot
9. Live Trip preview
10. India corridor showcase
11. Testimonials / real user stories when available
12. Final CTA
13. Footer

### Animation

Hero route draws once. Cards float subtly. Do not continuously animate the whole page.

---

## PAGE 02 — Auth `/login`, `/register`

### Goal
Fast, calm entry.

Desktop:
- left visual journey panel
- right auth card

Mobile:
- single card, no decorative obstruction

Support only providers actually implemented.

Avoid fake social-login buttons.

---

## PAGE 03 — Onboarding `/onboarding`

Three-step progressive setup:

### Step 1
Who are you travelling with?

- Solo
- Couple
- Family
- Friends

### Step 2
What do you drive?

- EV
- Petrol/Diesel
- Other

### Step 3
What do you care about?

- Scenic routes
- Food
- Heritage
- Nature
- Budget
- Comfort
- EV charging

Progress indicator:

`01 Profile → 02 Vehicle → 03 Preferences`

---

# 11. HOME / DASHBOARD `/dashboard`

This is the user's command center.

## Desktop layout

```text
┌─────────────────────────────────────────────────────────────┐
│ Header: greeting | search | notifications | profile         │
├──────────────┬──────────────────────────────────────────────┤
│ Sidebar      │ Hero: Continue your journey                  │
│              │                                               │
│ Home         │ [Last Trip Map / Route Preview]               │
│ Plan Trip    │ [Continue Trip] [View Details]                │
│ Trips        ├──────────────────────────────────────────────┤
│ Chargers     │ Quick Actions                                 │
│ Places       │ Plan Trip | Find Charger | Explore Places     │
│ Battery      ├──────────────────────────────────────────────┤
│ Journal      │ Upcoming Trip / Saved Trips                   │
│ Expenses     ├──────────────────────────────────────────────┤
│              │ Vehicle Health + Recent Activity              │
└──────────────┴──────────────────────────────────────────────┘
```

### Mobile

- greeting
- next trip card
- quick action carousel
- recent trips
- vehicle card
- recommended places
- bottom nav

---

# 12. PLAN TRIP `/trips/new`

This is the most important planning experience.

## Step 1 — Intent

Large mode selector:

`⚡ EV Journey` | `🚗 Scenic Explorer`

Then:

- origin
- destination
- dates
- travelers

## Step 2 — Vehicle

EV:

- vehicle model
- current SOC
- battery capacity
- connector
- reserve preference

Non-EV:

- vehicle type
- fuel assumptions where supported

## Step 3 — Preferences

- fastest
- balanced
- scenic
- fewer stops
- lower cost
- food
- attractions
- hotels
- accessibility

## Step 4 — Generate

Show deterministic progress:

```text
Finding route
↓
Checking terrain
↓
Estimating energy
↓
Finding charging options
↓
Checking weather
↓
Finding places
↓
Building itinerary
```

Do not fake provider progress if the backend is simply waiting. Show broad meaningful stages from actual orchestration state.

---

# 13. TRIP RESULTS `/trips/[id]`

This is the flagship planning screen.

## Layout

Desktop:

```text
┌─────────────────────────────────────────────────────────────┐
│ Trip header: Delhi → Jaipur | 303 km | 1d | EV              │
├───────────────────────────────┬─────────────────────────────┤
│ MAP                           │ JOURNEY SUMMARY             │
│                               │ 42% arrival SOC             │
│ Route                         │ 1 recommended charger       │
│ Chargers                      │ 2 backup chargers           │
│ POIs                          │ 6 itinerary stops           │
│ Weather                       │                             │
│                               │ [Start Trip]                │
├───────────────────────────────┴─────────────────────────────┤
│ Day 1 timeline                                               │
│ 09:00 Start                                                  │
│ 11:20 Scenic viewpoint                                      │
│ 13:00 Lunch                                                  │
│ 15:10 Charge — 25 min                                       │
│ 18:30 Hotel                                                  │
└─────────────────────────────────────────────────────────────┘
```

### Key cards

- route summary
- energy curve
- charging plan
- weather
- safety
- itinerary
- cost
- alternatives

---

# 14. ROUTE ALTERNATIVES

Three tabs:

### Fastest
Minimize travel time.

### Charger-safe
Maximize charging reliability and reserve.

### Scenic
Accept reasonable detours for places and landscapes.

Each route must show:

- distance
- ETA
- detour
- toll estimate when available
- energy estimate when EV
- confidence/freshness where applicable

---

# 15. CHARGER MAP `/chargers`

Full-screen map.

Top filter bar:

- Connector
- AC/DC
- Minimum kW
- Network
- Availability
- Price
- Amenities

Left/bottom station cards:

```text
Tata Power — Station Name
DC Fast · 120 kW
CCS2
Availability: Unknown
Updated 18 min ago
12.4 km detour
[Details]
```

### Critical UX

Unknown must visually differ from Available.

---

# 16. CHARGER DETAILS `/chargers/[id]`

Header:

- station name
- network
- data status
- last update

Sections:

1. connectors
2. power
3. availability
4. pricing
5. amenities
6. photos
7. user reports
8. provider/source
9. directions
10. reservation/start-session only if actually supported

CTA states:

- `Navigate`
- `Open provider`
- `Reserve` only if external provider confirms reservation
- `Report issue`

---

# 17. PLACES `/places`

Discovery-first visual grid + map.

Filters:

- food
- viewpoints
- attractions
- hotels
- rest
- hospitals
- pharmacies

Card:

- image
- name
- category
- rating if sourced
- distance
- open/closed only if source is fresh
- safety/data badges
- `Add to trip`

---

# 18. PLACE DETAILS `/places/[id]`

Hero image.

Then:

- description
- why SafarAI recommends it
- hours/source freshness
- cost estimate if supported
- accessibility
- nearby charger
- route detour
- safety notes
- reviews

Do not state "safe" as an absolute. Use specific sourced indicators.

---

# 19. WEATHER `/weather`

Route-aware weather rather than generic city weather.

Display:

```text
Delhi ───── Jaipur
09:00       13:00       17:00

🌤 31°      🌧 28°      🌙 25°
10%         65%         20%
```

Show weather confidence/source where appropriate.

---

# 20. BATTERY `/battery`

## Hero

Large SOC ring.

```text
72%
Battery
```

Below:

- estimated usable energy
- estimated consumption
- arrival SOC on active trip
- confidence
- reserve

Sections:

1. current battery
2. trip energy
3. charging history
4. SoH
5. efficiency trends
6. battery-preservation suggestions

Never imply live SOC unless a supported telemetry source provides it.

---

# 21. LIVE TRIP `/live/[tripId]`

## Safety-critical design

Dark OLED canvas.

```text
┌──────────────────────────────────────────────────────────┐
│ 72% SOC                 ETA 18:42               84 km    │
│                                                          │
│                   MAP / ROUTE                            │
│                                                          │
│        NEXT TURN                                         │
│        ↱ RIGHT IN 2.4 KM                                │
│                                                          │
│ ──────────────────────────────────────────────────────── │
│ 72%       84 km       2h 12m       NEXT CHARGER         │
│                                                          │
│             [  HOLD SOS  ]                              │
└──────────────────────────────────────────────────────────┘
```

### Driving hierarchy

1. next maneuver
2. distance
3. vehicle position
4. SOC
5. ETA
6. next charging stop
7. warnings
8. SOS

Everything else is secondary.

No dense cards. No long AI chat. No unnecessary animation.

---

# 22. LIVE CHARGING `/charging/session/[id]`

Hero:

```text
Charging
67%
```

Live metrics only when provider supplies them:

- power kW
- delivered kWh
- duration
- cost
- estimated completion

If not available:

`Session telemetry unavailable`

Never simulate a live meter.

---

# 23. AI COPILOT

Global drawer.

### Entry

Floating button:

`Ask SafarAI`

### Drawer

```text
SafarAI
Your journey copilot

"What should I do if my charger is unavailable?"

[ Type a message... ]

Suggested:
• Find my next charger
• Make this trip more scenic
• Find lunch near the route
• Explain my battery estimate
```

AI answers must include structured cards when factual data is involved.

Example:

`I found 2 alternative stations.`

Then station cards from backend data.

Never let the model invent station data.

---

# 24. MY TRIPS `/trips`

Cards:

- upcoming
- active
- completed
- drafts

Each card:

- route
- date
- distance
- mode
- trip status
- primary action

Filters:

- All
- EV
- Scenic
- Completed

---

# 25. TRIP JOURNAL `/trips/[id]/journal`

Post-trip editorial experience.

- hero trip photo
- route map
- timeline
- visited places
- expenses
- charging summary
- personal notes
- AI-generated recap
- share/export

AI recap must be grounded in stored trip facts.

---

# 26. EXPENSES `/trips/[id]/expenses`

Summary:

- total
- per person
- charging/fuel
- food
- stay
- tolls
- other

Split UI:

```text
Total ₹8,420

You paid       ₹5,200
Aman paid      ₹2,000
Priya paid     ₹1,220

[Settle up]
```

Never create payment settlement unless an actual payment integration exists.

---

# 27. PROFILE `/profile`

Sections:

- personal details
- vehicles
- preferences
- emergency contacts
- privacy
- notification settings
- connected providers
- data export/delete

---

# 28. ERROR / EMPTY / OFFLINE STATES

Every page needs these.

### No route

`We couldn't calculate this route.`

Actions:

- Try again
- Change destination
- View cached plan

### No charger

`No compatible charger was found within the configured corridor.`

Never show fake chargers.

### Unknown availability

`Availability isn't currently reported by the source.`

### Offline

`You're offline. Showing the latest saved trip data.`

### Provider outage

`Live charger data is temporarily unavailable. Your saved station data is still available.`

---

# 29. RESPONSIVE SYSTEM

## Mobile <640px

- one-column
- bottom navigation
- bottom sheets
- minimum 48px touch targets
- planning map height ~40vh
- sticky primary CTA

## Tablet 640–1024px

- two-column adaptive layouts
- side sheets
- larger map

## Desktop >1024px

- sidebar
- split map/content
- hover interactions
- keyboard shortcuts where useful

## Driving

Ignore normal responsive layout. Use dedicated HUD breakpoints and landscape-first composition.

---

# 30. MOTION SYSTEM

### Principles

Motion should explain state, not decorate it.

### Durations

- micro interaction: 120–180ms
- card: 200–280ms
- drawer: 280–360ms
- route drawing: 500–900ms
- major transition: <500ms

### Easing

```css
cubic-bezier(0.16, 1, 0.3, 1)
```

### Allowed

- route reveal
- card elevation
- drawer slide
- map camera movement
- progress transitions
- subtle telemetry pulses

### Forbidden

- infinite decorative motion in driving mode
- excessive parallax
- bouncing CTA buttons
- animation that hides content
- animation before critical data becomes readable

Respect `prefers-reduced-motion`.

---

# 31. ACCESSIBILITY

Minimum:

- WCAG AA contrast
- keyboard navigation
- visible focus states
- semantic HTML
- ARIA labels for icon-only controls
- reduced-motion support
- screen-reader-friendly status changes
- no color-only state
- large driving controls

Driving controls should be at least 56px.

---

# 32. COMPONENT LIBRARY

Core primitives:

- Button
- IconButton
- Input
- SearchInput
- Select
- SegmentedControl
- Badge
- StatusBadge
- DataFreshness
- Card
- GlassCard
- NeoCard
- BottomSheet
- Modal
- Drawer
- Tabs
- Toast
- Tooltip
- Skeleton
- EmptyState
- ErrorState

Domain components:

- RouteMap
- RouteSummary
- RouteAlternativeCard
- ChargerMarker
- ChargerCard
- ChargerStatus
- ChargingPlan
- SOCGauge
- EnergyCurve
- WeatherStrip
- PlaceCard
- ItineraryTimeline
- SafetyBadge
- AIMessage
- LiveHUD
- SOSButton
- ExpenseCard
- JournalTimeline

---

# 33. DESIGN TOKENS IMPLEMENTATION

Keep all design values centralized.

Suggested structure:

```text
frontend/src/styles/
  tokens.css
  globals.css
  map.css
  hud.css

frontend/src/components/ui/
frontend/src/components/maps/
frontend/src/components/trips/
frontend/src/components/charging/
frontend/src/components/live/
frontend/src/components/ai/
```

Do not scatter raw colors, shadows and radii through components.

---

# 34. VISUAL QA CHECKLIST

Before a page is considered complete:

- desktop checked
- mobile checked
- tablet checked
- dark mode checked where applicable
- loading checked
- empty checked
- error checked
- offline checked
- keyboard checked
- screen-reader labels checked
- reduced motion checked
- no layout shift
- no fake data
- data freshness visible where needed
- primary CTA obvious
- no information overload

---

# 35. DESIGN INSPIRATION SOURCES

These are references for interaction patterns, not templates to copy.

- EV charging + route planning: Safar EV, Sarai, EV charging UI concepts
- India automotive navigation: Mappls automotive experience
- Travel editorial direction: large imagery + strong typography
- Modern EV map: route + charging + battery in one composition

The SafarAI interface should combine these patterns into its own visual identity rather than cloning another product.

---

# 36. FINAL DESIGN RULE

> **Planning can be beautiful. Driving must be obvious.**

The closer the user is to moving the vehicle, the less information the UI should display.
