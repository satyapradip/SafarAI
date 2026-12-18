# SafarAI — Product Design System & Page-by-Page UI/UX Specification

## Current design review checklist

Use the [application page map](ENGINEERING/04-feature-dossiers.md) for routes. The screen names below also cover future surfaces. Review these details against the responsive app at `87aaab8`.

- Keep the scenic landing form stable through scene changes. Preserve manual input, readable contrast, keyboard focus and reduced motion.
- On `/trips/plan` label preview distance. On `/trips/[id]` separate road totals, energy estimates, terrain uncertainty and charger discovery.
- Use distinct states for unavailable search, no matches, partial coverage and unverified plugs. Show the range warning even when terrain is incomplete.
- On `/stations` and hold screens distinguish source observations and local records. Keep pending or uncertain writes visible across navigation.
- Review sign-in, recovery, vehicle forms and the private journal in both themes. No status should rely on colour alone.


**Version:** 5.0.0 (2026-10-30)  
**Status:** Authoritative UI/UX specification  
**Product:** SafarAI — Intelligent Journey & Co-Pilot Platform  
**Design language:** Premium Minimalism + Modern Mobility + Editorial Typography  
**Primary platforms:** Responsive Web/PWA, mobile-first; desktop planning optimized

> **Design language change (2026-10-30, `DOCS/MEMORY.md` DEC-057):** v4.0.0's "Aero-Origami + Neo-Brutalism + Dynamic Glassmorphism" is **SUPERSEDED**. Neo-brutalism is retired completely. The visual rules in §§0, 2–6, 30 and 32 below are the v5.0.0 rules. The retired v4.0.0 visual rules are kept, unchanged, in §37 for history only; they are not to be implemented. Page structure, provenance, data-truth, accessibility and driving rules are unchanged.

---

## 0. Design North Star

SafarAI should feel like a **premium automotive intelligence product**, not a generic travel website and not a generic SaaS dashboard.

The interface must communicate three ideas immediately:

1. **I know your journey.** Route, vehicle, battery, weather, places and stops are connected.
2. **I show you what is real.** Every external fact carries freshness/source/confidence where relevant.
3. **I reduce decisions while you travel.** Planning can be rich; driving must be glanceable.

### Core visual metaphor

> A well-made road atlas: generous white space, confident editorial headlines, precise route lines on an elegant map, and numbers set like instruments. Calm surfaces; colour reserved for meaning; motion only when something changes.

### Design language — Premium Minimalism + Modern Mobility + Editorial Typography

- **Premium minimalism:** dominant warm ivory canvas, lighter surfaces, hairline borders and soft shadows. Type, spacing and alignment establish hierarchy, while navigation and small overlays may use frosted glass.
- **Modern mobility:** deep blue for actions and focus, near-black for high-contrast sections, and travel imagery or route maps where they support the page. Use tabular figures for telemetry and energy data.
- **Editorial typography:** Space Grotesk headlines in sentence case, short supporting copy and generous line height. Use Instrument Serif italic for a short editorial phrase.

The result must look deliberately designed for SafarAI, not assembled from generic SaaS or AI-dashboard components.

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

## 2.2 Prohibited visual patterns (v5.0.0)

These are not allowed anywhere in the product UI:

- neo-brutalist styling of any kind
- heavy black or 2px dark borders on cards, inputs, buttons or badges
- hard offset ("neo") shadows such as `3px 3px 0 #0f172a`
- stacked blur layers, large blurred colour blobs or translucent data tables
- glow shadows and coloured halos (`0 0 30px rgba(...)`)
- gradient buttons, multiple competing gradients or gradient text outside an editorial headline
- random floating decorations and badges that move without a state change
- constant decorative animation (infinite float, pulse, ping, spin) — see §30
- emoji as navigation, control or status icons
- all-caps headlines and paragraphs (uppercase is allowed only for eyebrows and small badges, §4)
- generic AI-dashboard aesthetics: sparkle icons on every card, metric tiles without data, "Mission Control" copy

---

# 3. Color System

## 3.1 Core tokens

CSS variables are the single source of truth (`frontend/src/styles/tokens.css`, §33). Tailwind maps them; components never use raw hex values. There is exactly one token system: the v4 palettes (`beige`, `sand`, `electric`, `dark`, duplicate `sky`/`brand` scales) and the `neo`, `glow`, `glass` and `antigravity` shadow tokens are retired.

```css
/* Brand */
--azure-50:  #eff6ff;
--azure-100: #dbeafe;
--azure-500: #346bb0;   /* route line and focus ring */
--azure-600: #1b477a;   /* selected controls */
--azure-700: #15365e;   /* links */
--azure-900: #102640;

--cyan-500: #06b6d4;    /* live navigation fills, device position */
--cyan-700: #0e7490;    /* cyan text on light surfaces */

/* Semantic */
--emerald-50: #ecfdf5;  --emerald-600: #059669;  --emerald-700: #047857;
--amber-50:   #fffbeb;  --amber-500:   #f59e0b;  --amber-700:   #b45309;
--crimson-50: #fef2f2;  --crimson-600: #dc2626;  --crimson-700: #b91c1c;

/* Neutrals */
--obsidian:  #0a0b0d;   /* dark surfaces: Live Trip, footer */
--slate-900: #0f172a;   /* primary text */
--slate-700: #334155;   /* secondary text */
--slate-500: #536271;   /* tertiary text on beige */
--slate-400: #94a3b8;   /* icons, placeholders, disabled; never body text */
--slate-200: #dedfdc;   /* hairline borders */
--slate-100: #f1f5f9;   /* subtle fills */

/* Surfaces */
--canvas:          #f6f5f0;  /* warm beige canvas */
--surface:         #fffefa;  /* porcelain cards and forms */
--surface-subtle:  #efede6;  /* inset areas */
--surface-overlay: rgba(255,254,250,.88); /* translucent navigation and map overlays */
```

## 3.2 Semantic usage

- Azure = primary action, route, selected state, links
- Cyan = live navigation and device position (only when a real live source exists)
- Emerald = healthy / sufficient energy / success / sourced data
- Amber = caution / medium SOC / advisory / unavailable data
- Crimson = critical / emergency / low SOC / destructive
- Obsidian & slate = text, borders, dark surfaces
- Warm beige and sand-tinted surfaces = page canvas and planning surfaces

Text uses the `-600`/`-700` shades on light surfaces (WCAG AA ≥ 4.5:1); `-500` fills carry white or obsidian text only where contrast passes.

Gradients are restrained: at most one decorative gradient per view (the landing hero atmosphere), always low-contrast; no gradient text or gradient buttons.

Never use color as the only signal. Pair it with text, iconography or shape.

---

# 4. Typography

Inter, Space Grotesk and Instrument Serif load through `next/font/local`. The bundled Latin WOFF2 assets come from Fontsource 5.3.0 and retain their SIL Open Font Licenses. Use Space Grotesk for headings, navigation and the wordmark, Inter for body text and forms, and Instrument Serif italic for the landing accent.

The daytime canvas is warm ivory. The planning steps sit on a subtly darker surface connected by a dashed route. Primary actions use deep blue. The footer and driving surfaces stay dark. The navbar theme toggle switches the shared canvas to black and remembers the selection on the device. The initial setting follows the device preference. Use glass for navigation, overlays and the landing trip starter. Group related content using whitespace and dividers. The road illustration bleeds to the hero edge on wide screens and occupies a dedicated band on phones. The S-shaped route mark appears in the wordmark and favicon. Smooth scrolling and small motion enhancements respect the system reduced-motion setting.

### Display
`Space Grotesk`

- 600–700: hero headlines and page titles (sentence case, tight tracking −0.02em)
- 600: section headings
- 500–600: card titles

### UI/body
`Inter`

- 600: buttons and controls
- 500: labels
- 400: body (line height 1.5–1.6)

Uppercase is reserved for eyebrows and small badges (12px, 600, tracking 0.08em). Headlines, buttons, labels and paragraphs are never set in all caps. `font-black` (900) is not used.

### Telemetry
Use the system monospace font with tabular numerals for technical measurements and telemetry:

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

12px is the minimum text size anywhere (10–11px text is not allowed).

---

# 5. Shape, Borders, Depth & Spacing

## 5.1 Radius

```css
--radius-sm:   8px;    /* badges, small chips */
--radius-md:   12px;   /* buttons, inputs, menu items */
--radius-lg:   16px;   /* cards */
--radius-xl:   24px;   /* hero panels, sheets, dialogs */
--radius-pill: 9999px;
```

Driving controls: 16–24px.

## 5.2 Borders and shadows

Borders are 1px `--slate-200` (dark surfaces: `rgba(255,255,255,.10)`). Shadows are soft, natural and neutral:

```css
--shadow-sm: 0 1px 2px rgba(15,23,42,.06);
--shadow-md: 0 4px 12px -2px rgba(15,23,42,.08), 0 2px 4px -2px rgba(15,23,42,.04);
--shadow-lg: 0 20px 40px -15px rgba(15,23,42,.12), 0 4px 12px -4px rgba(15,23,42,.08);
```

No hard offset shadows, no coloured glows, no 2px dark borders.

## 5.3 Surfaces

| Surface | Use | Style |
|---|---|---|
| `surface` | default cards, panels, forms | `--surface`, 1px border, no shadow |
| `surface-raised` | menus, popovers, the primary card of a view, hover elevation | `--surface`, 1px border, `--shadow-md` |
| `surface-overlay` | controls and summaries placed **on top of a map** only | `--surface-overlay`, `backdrop-filter: blur(8px)` maximum, 1px border, `--shadow-md` |

Blur is allowed only for `surface-overlay`. Maps stay visible behind overlays; never blur the primary map itself. Live Trip uses obsidian surfaces (§21).

## 5.4 Spacing, layout and breakpoints

- 4px base scale: 4, 8, 12, 16, 24, 32, 48, 64, 96.
- Page gutters: 16px mobile, 24px tablet, 32px desktop; content max width 1280px; prose max width ~65ch.
- One padding owner per layout level (the shell owns page padding; pages do not add their own outer padding).
- Breakpoints (Tailwind defaults): `sm` 640, `md` 768, `lg` 1024, `xl` 1280 (§29).

## 5.5 Controls and states

- Button heights: `sm` 32px, `md` 40px, `lg` 48px. On mobile every touch target is at least 48×48px (§29); on desktop at least 32px high.
- Button variants: `primary` (azure-600 fill), `secondary` (white, 1px border), `ghost`, `danger` (crimson-600). A link that looks like a button is rendered as a link (never a `<button>` inside an `<a>`).
- Form states: default (1px slate-200), hover (slate-300), focus (azure ring), invalid (crimson-600 border + message linked with `aria-describedby`), disabled (slate-100 fill, slate-400 text, `not-allowed`), read-only.
- Focus: every interactive element shows a visible `:focus-visible` ring — 2px `--azure-500` with a 2px offset (on dark surfaces, `--cyan-500`). `outline: none` without a replacement is not allowed.
- Status badges (`StatusBadge` / `DataStatus`, §8): `Live` (cyan; only with a real live source), `Estimated` (slate), `Unknown` (slate outline), `Unavailable` / `Not connected` (amber), `Sourced` with source and "Last updated" (emerald), `Critical` (crimson). A badge always has text; colour is never the only signal.

---

# 6. Iconography

Use one icon family consistently.

Recommended: Lucide.

Rules:

- stroke-based icons
- 1.75–2px stroke
- no emoji in navigation, controls, status or headings; emojis may appear only inside travel content as optional decoration
- every icon-only button needs an accessible label
- the AI Copilot uses a SafarAI mark, never another company's brand colours or logo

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

## Current app shell (DEC-059, 2026-10-31)

The lists above are the target information architecture. Until those pages exist, the shell shows only
existing, working routes (`frontend/src/lib/navigation.ts`, `DOCS/PAGES.md` §3.1):

| Width | Navigation | Copilot entry |
|---|---|---|
| < 768px | Header with menu button (navigation sheet from the left) and the 5-item bottom bar: Home, Plan, Planner, Chargers, SOS | Floating button above the bottom bar (and the device safe area); hidden while it would cover a map (`data-avoid-floating`); also an item in the menu sheet |
| 768–1023px | 72px icon rail (labels as tooltips and screen-reader text), no bottom bar | Header action (icon) |
| ≥ 1024px | 240px rail with section labels, collapsible to the icon rail (kept per browser) | Header action (icon and label) |

- One `<main id="main-content">` per page, reached by a "Skip to main content" link; the landing page has the
  same landmarks (header laid over the hero, `<main>`, footer).
- While a dialog or sheet is open the rest of the page is `inert`.
- Every page has its own document title ("<Page> · SafarAI").
- Below 768px `<main>` keeps bottom padding for the bar and the floating button, so the end of a page always
  scrolls clear of both. The live trip renders without the shell and without the floating button.
- Header (DEC-060): brand, menu (< 768px), Ask SafarAI (≥ 768px), Live trip (only for a real stored trip),
  account initial, name/email (truncated) and Sign out, all 40px controls. No persistent connection badge and no
  role badge. Connection problems appear as a polite notice below the header only while genuine (browser
  offline, or an established realtime connection lost for ≥ 4 s).
- The rail's collapsed state is applied before the first paint (`<html data-rail="collapsed">`), so it never
  snaps from 240px to 72px after load.

---

# 10. PAGE INVENTORY

---

## PAGE 01 — Landing Page `/`

Navigation overlays the scene. It includes the SafarAI road mark, section links, theme toggle, assistant and account entry. On small screens the menu includes the assistant and trip planner.

### Goal
Explain SafarAI in <10 seconds and move the user to trip planning.

### Hero

The assistant opens from the desktop header, mobile menu or dedicated section. The homepage omits the floating button to keep the form clear. The illustrated route below the hero uses a scroll-driven vehicle when supported. It stays still with reduced motion.

Three local illustrations show a Himalayan lake, Rajasthan and the Goa coast. The desert uses a locally hosted Anton headline. The other scenes pair a serif headline with Instrument Serif italics. One persistent form sends optional From and To search terms to `/trips/plan` for confirmation. Scene changes never populate the form.

### Sections

1. Hero and trip starter
2. Scenic drives at `#routes` open editable place searches
3. Route and energy, charging, Live Trip and emergency features alongside a layered SVG route illustration
4. How it works
5. CoPilot entry
6. Planner action and footer

### Animation

Advance the scene every ten seconds while visible. Pause for trip input, hidden tabs and offscreen content. The visitor can pause, swipe or select a scene. In the same tab, start one scene after the last displayed index when possible. Store only that index. Reduced motion disables autoplay and animated effects.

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

**Implemented (DEC-063, 2026-11-01).** Signed-in only. PageHeader (date eyebrow, "Good evening, <first name>",
Refresh, Plan a trip) → "Continue your journey" (`surface-raised`, the one decorative element: static contour
lines; stored plan with route line glyph, route distance in mono when stored, View trip / Open live trip only while
the plan's session exists, "Plan this trip again" when it has expired; empty: Plan a trip / Open route planner) beside
"Your vehicle" (make, model, year, rated capacity; battery health as an Estimated value or Unknown) → Quick actions
(Plan a trip, Route planner, Find chargers, Battery health, Emergency SOS) → Recent trips (recorded on the account).
Not shown until real sources exist: search, notifications, weather, recommended places, recent activity, SOC.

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

**Implemented at `/trips/plan` (DEC-065, 2026-11-02).** One page, four numbered sections on white cards: 1 Where are
you going (place search with source per suggestion, "Use my current location" on request, swap, start date, days) →
2 Your vehicle (Electric / Petrol or diesel; saved vehicles or typed name + rated capacity; battery level now) →
3 Driving conditions, EV only (outside temperature with 15/25/35 °C quick values, air conditioning on/off + cabin
temperature, passengers and luggage, optional connectors; "More options": energy use, arrival reserve) → Trip
preferences (travellers, group, interests, food, budget; used only for day-by-day suggestions). A sticky summary
card (route line glyph, labelled rough distance, entered facts, "Plan journey") sits beside the form from `lg`;
validation shows one error summary listing every problem. No vehicle catalogue, no preset values.

## Step 1 — Intent

Large mode selector (Lucide icons, not emoji):

`EV Journey` | `Scenic Explorer`

Origin and destination are chosen from place search results (validated coordinates); typed text alone is never submitted as a location.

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

**Implemented (DEC-065, 2026-11-02).** Sticky toolbar (back to planner, eyebrow with mode and date, h1 "Origin to
Destination", Share, Edit plan, Start live trip) → facts strip (distance and drive time from the routing provider;
for an EV: battery on arrival "Estimated" or "Runs out", energy "Estimated", charging Needed / Not needed / Unknown)
with route provenance and the tile source → charging card (candidates as "not a confirmed stop") and "Battery and
energy inputs" (each value with its source badge) beside the route map (OpenStreetMap tiles, labelled) → day-by-day
suggestions on request. Alternatives and journey cost are not shown: the backend returns one route and no
genuinely calculated trip cost.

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

**Current implementation (DEC-068, 2026-11-02).** The route is `/trips/[id]/live` (not `/live/[tripId]`). The HUD
above is the target; its maneuver, SOC and ETA have no data source yet, so they are not drawn. The page is a v5
status-and-control page on light surfaces, rendered without the app shell: status and connection badges, driving
controls at 56 px (`size="lg"`, `min-h-14`), location, battery and plan, an explicit "map unavailable" panel (Ola Maps
tiles are not integrated), and the press-and-hold SOS. End and cancel use the v5 `Dialog`. The dark OLED driving
canvas remains open until live data exists to fill it.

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

The landing page adds a user-controlled slideshow, a progress indicator, CSS perspective on the route illustration and brief transitions on interactive controls. Keep automatic scene changes out of live driving, emergency and account pages.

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

- route reveal (once)
- card elevation on hover/focus
- drawer and sheet slide
- map camera movement
- progress transitions
- loading indicators (spinners/skeletons) while work is actually in progress
- a single subtle pulse on a genuinely live indicator (real live source only)

### Forbidden

- infinite decorative motion anywhere (float, bob, pulse, ping, spin on idle elements, shimmer outside loading)
- parallax and mouse-tilt effects
- bouncing CTA buttons and pulsing emergency buttons
- animation that hides content
- animation before critical data becomes readable
- animating layout properties (`width`, `height`, `top`, `left`, `margin`) — animate `transform` and `opacity`

### Reduced motion

Respect `prefers-reduced-motion` everywhere: CSS transitions and animations, smooth scrolling, `scrollIntoView` behaviour and JavaScript/canvas animation loops (gated by a shared reduced-motion hook). With reduced motion, state changes are instant.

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
- Card (`surface` / `surface-raised`)
- MapOverlay (`surface-overlay`, map contexts only)
- Field (label + control + hint/error, linked by id)
- Combobox (place search: listbox, keyboard navigation, loading/empty/error states)
- PageHeader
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

Do not scatter raw colors, shadows and radii through components. `tokens.css` holds the §3 and §5 CSS variables; `tailwind.config.ts` maps them (no parallel palettes); utility classes that do not exist in the installed Tailwind version are not used.

### 33.1 Token → Tailwind mapping (implemented 2026-10-31)

Colours are stored as RGB channels (`--azure-600: 0 102 204`) and mapped as `rgb(var(--…) / <alpha-value>)`, so opacity modifiers work (`bg-azure-600/10`).

| Token (`tokens.css`) | Tailwind utility |
|---|---|
| `--azure-{50,100,500,600,700,900}` | `*-azure-{50,…,900}` |
| `--cyan-{500,700}`, `--emerald-{50,600,700}`, `--amber-{50,500,700}`, `--slate-{100,200,400,500,700,900}` | the same shades of Tailwind's palettes (other default shades unchanged) |
| `--crimson-{50,600,700}` | `*-crimson-{50,600,700}` |
| `--obsidian`, `--canvas`, `--surface`, `--surface-subtle` | `*-obsidian`, `*-canvas`, `*-surface`, `*-surface-subtle` |
| `--surface-overlay` | `bg-surface-overlay` (map overlays only; no opacity modifier) |
| `--radius-sm / md / lg / xl / pill` | `rounded-badge` / `rounded-control` / `rounded-card` / `rounded-panel` / `rounded-pill` |
| `--shadow-sm / md / lg` | `shadow-hairline` (alias `shadow-xs`) / `shadow-raised` / `shadow-overlay` |
| `--ease-standard`, `--duration-micro / card / drawer` | `ease-standard`, `duration-micro` / `duration-card` / `duration-drawer` |
| `--font-display / sans / mono` (set by `next/font` in `app/layout.tsx`) | `font-display` / `font-sans` / `font-mono` |

Semantic names are used where a Tailwind default name (e.g. `rounded-xl`, `shadow-md`) would otherwise change meaning under unrestyled pages. v4 values still used by unrestyled pages live in a `LEGACY_V4` block in `tailwind.config.ts` and a marked legacy section of `globals.css`; they are migration debt, capped by `src/design-tokens.test.ts`, and are deleted as pages are restyled.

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
- no §2.2 prohibited pattern (offset shadows, dark 2px borders, glow, decorative blur, emoji controls, all-caps headlines, infinite decorative motion)
- every visible link and button leads to a real, supported destination or action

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

---

# 37. SUPERSEDED — v4.0.0 visual language (historical record only)

**Status: SUPERSEDED 2026-10-30 by v5.0.0 (DEC-057).** Kept so the decision history is not lost. Do not implement anything in this section; where it conflicts with §§0–36, §§0–36 win.

v4.0.0 header: `Design language: Aero-Origami + Neo-Brutalism + Dynamic Glassmorphism`.

v4.0.0 core visual metaphor:

> A journey floating above a map: clean geometric route lines, translucent information layers, tactile controls, and restrained motion.

v4.0.0 §3.1 core tokens:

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

v4.0.0 §3.2 also listed "White glass = planning surfaces".

v4.0.0 §4 display font: `Plus Jakarta Sans` or `Outfit`, weights 900 (hero), 800 (sections), 700 (cards).

v4.0.0 §5.1 radius: small controls 10–14px, cards 18–24px, hero panels 28–36px, pills 9999px, driving controls 16–24px.

v4.0.0 §5.2 neo shadows:

```css
shadow-neo-sm: 2px 2px 0 #0f172a;
shadow-neo: 4px 4px 0 #0f172a;
shadow-neo-lg: 6px 6px 0 #0f172a;
```

"Use neo shadows selectively. Do not put a thick shadow on every element."

v4.0.0 §5.3 glass — planning cards may use:

```css
background: rgba(255,255,255,.82);
backdrop-filter: blur(20px);
border: 1px solid rgba(255,255,255,.65);
```

v4.0.0 §10 landing: "Large floating map/route composition … glass trip summary card"; animation "Hero route draws once. Cards float subtly."

v4.0.0 §12 mode selector: `⚡ EV Journey` | `🚗 Scenic Explorer`.

v4.0.0 §30 allowed motion included "subtle telemetry pulses"; forbidden motion listed "infinite decorative motion in driving mode" only.

v4.0.0 §32 core primitives included `GlassCard` and `NeoCard`.
