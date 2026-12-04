# SafarAI Page Specification

**Version:** 1.0.0
**Date:** 2026-10-07
**Status:** Authoritative page and product-surface specification

## 1. Purpose and Authority

This document defines SafarAI's user-facing pages (product surfaces): what each page is for, who uses it, what it shows, which states it must handle and which rules constrain it. It specifies behaviour and content. It does not prescribe components, file names, hooks, styling classes or API implementation.

**Authority**

- `DOCS/PAGES.md` (this document) is the authoritative page and product-surface specification.
- `DOCS/ARCHITECTURE.md`, `DOCS/PRD.md`, `DOCS/DESIGN.md`, `DOCS/PHASES.md` and `DOCS/RULES.md` remain authoritative for their own domains: architecture, product requirements, visual and interaction design, delivery order and engineering invariants. If this document appears to contradict one of them in that domain, the domain document wins and this document must be corrected.
- `DOCS/MIGRATION-AUDIT.md` is an audit and reference snapshot only. It cannot override any document above.
- `PAGES_SPECIFICATION.md` (repository root) is interim/legacy source material. It does not override this document. Its demo access, "guaranteed" reservation, simulated GPS, fleet/admin and navigation decisions are not carried forward.
- `DOCS/legacy/PAGES.v2.md` is an archived earlier inventory and is not authoritative.
- `DOCS/PAGES-MIGRATION-REPORT.md` records the source conflicts that this document resolves.

**Product framing.** SafarAI is a deterministic journey intelligence platform with AI on top. The core loop, in order, is: trip → vehicle → route → energy → charging → journey (`DOCS/ARCHITECTURE.md` §54, `DOCS/PRD.md` §7).

**MVP status values used below**

| Status | Meaning |
|---|---|
| **MVP** | Required for the core traveler MVP. |
| **Deferred** | Not an MVP requirement. Must not block MVP and must not be built as if it were required. |
| **Legacy/Transition** | An existing route that keeps working during migration but is not canonical. |

## 2. Information Architecture

### 2.1 Canonical routes

```text
/
/login
/onboarding
/dashboard
/trips
/trips/new
/trips/[id]
/trips/[id]/live
/trips/[id]/journal
/chargers
/chargers/[id]
/places
/places/[id]
/weather
/battery
/ai
/expenses
/profile
```

The authentication surface also includes `/register` as the sibling of `/login`.

### 2.2 Non-route surfaces

These are product surfaces without their own canonical route.

| Surface | Where it lives |
|---|---|
| **Vehicle** (garage) | Collected during `/onboarding` and the vehicle step of `/trips/new`; managed under `/profile`. |
| **Trip Results** | `/trips/[id]` for a planned trip. |
| **Route alternatives** | Part of Trip Results (`DOCS/DESIGN.md` §14). |
| **SOS** | A control inside Live Trip, plus emergency contacts under `/profile`. It is not a primary navigation destination. |
| **AI Copilot** | Reachable globally and through `/ai` (see §2.3 and the ambiguity note in §10.3). |

### 2.3 Page relationships

```text
/ ──► /login ──► /onboarding ──► /dashboard
                                   │
        ┌──────────────┬───────────┼───────────────┬───────────────┐
        ▼              ▼           ▼               ▼               ▼
     /trips ◄──► /trips/new    /chargers        /battery        /profile
        │              │           │                                │
        ▼              ▼           ▼                          (vehicles,
   /trips/[id] ◄───────┘      /chargers/[id]                 contacts)
        │
        ├──► /trips/[id]/live
        └──► /trips/[id]/journal      (Deferred)

/places, /places/[id], /weather: reachable from Trip Results, Dashboard and Plan.
/ai: reachable from any page.
/expenses: Deferred.
```

## 3. Global Navigation

### 3.1 Primary traveler navigation

**Current navigation (DEC-059, 2026-10-31).** Until the canonical routes below exist, the app shows only
existing, working routes (`frontend/src/lib/navigation.ts`):

| Section | Items |
|---|---|
| Plan | Dashboard (`/dashboard`), My trips (`/trips`, DEC-069), Plan a trip (`/trips/plan`), Live trip (only for a trip planned in this browser). The legacy Route planner (`/routes/planner`) left navigation in DEC-070 and stays reachable by URL. |
| Explore | Charging stations (`/stations`), Battery health (`/battery`) |
| Account | Profile (`/profile`, DEC-069; also reached from the header's name and email) |
| Safety | Emergency SOS (`/sos`) |

Mobile bottom bar (< 768px): Home, Plan, Trips, Chargers, **SOS** (DEC-070; guests: Home → `/`, Plan, Chargers, SOS).
Guests are not offered sign-in-only destinations in the sidebar or menu (DEC-070). SOS stays one tap away on mobile; this
supersedes the §2.2 note that SOS is not a primary navigation destination until SOS moves into Live Trip and
Profile. The AI Copilot is a header action from 768px and a floating button below it that never covers the
bottom bar or a map (`DOCS/DESIGN.md` §9, current app shell). When a canonical route ships, it replaces its
legacy entry here.

**Target navigation**, in this order:

1. **Home** (`/dashboard`)
2. **Trips** (`/trips`)
3. **Plan** (`/trips/new`)
4. **Map/Chargers** (`/chargers`)
5. **AI** (`/ai`, or the global assistant entry)
6. **Profile** (`/profile`)

Rules:

- Navigation shows only destinations that exist and are in scope. Deferred surfaces do not appear in primary navigation.
- Secondary destinations (Places, Weather, Battery) are reached from the Dashboard, Trip Results, Plan and the desktop sidebar. `DOCS/DESIGN.md` §9 lists Places and Battery in the desktop sidebar.
- On mobile the navigation is a bottom bar with touch targets of at least 48 px (`DOCS/DESIGN.md` §29). On desktop it is a sidebar.
- The AI entry must not obscure or collide with the mobile bottom navigation.
- Fleet and station-administration entries are not part of traveler navigation.

### 3.2 Live Trip navigation

Live Trip does **not** use the normal planning navigation shell. While a trip is active, normal navigation is replaced by driving controls (`DOCS/DESIGN.md` §9, §21). See §6.

### 3.3 Public and authenticated areas

- `/`, `/login` and `/register` are public.
- All other canonical routes require an authenticated traveler.
- **Current (DEC-062, 2026-11-01; DEC-069, 2026-11-02 adds `/trips` and `/profile`):** the frontend gates `/dashboard`,
  `/battery`, `/trips` (My Trips only, not `/trips/plan` or `/trips/[id]`), `/profile`, `/stations/[id]/book`, `/fleet/*`
  and `/admin/*` (`frontend/src/lib/auth-routes.ts`), redirecting to `/login?next=<path>` and returning there after
  sign-in. `/sos`, guest planning (`/trips/plan`, `/routes/planner`, `/trips/[id]`) and the charger directory stay
  public until a product decision changes that. The backend enforces authentication on every account endpoint.
- Every protected resource (trip, vehicle, profile data, emergency contact) is readable and writable only by its owner (`DOCS/ARCHITECTURE.md` §30).

## 4. MVP Page Map

MVP priority surfaces, taken from `DOCS/PRD.md` §7 and `DOCS/PHASES.md`:

| Surface | Route | Status |
|---|---|---|
| Landing | `/` | MVP |
| Authentication | `/login`, `/register` | MVP |
| Onboarding | `/onboarding` | MVP |
| Dashboard | `/dashboard` | MVP |
| Vehicle | Onboarding, Plan step, `/profile` | MVP |
| Plan Trip | `/trips/new` | MVP |
| Trip Results | `/trips/[id]` | MVP |
| Charging Explorer | `/chargers` | MVP |
| Charger Details | `/chargers/[id]` | MVP |
| Battery | `/battery` | MVP |
| Places | `/places`, `/places/[id]` | MVP |
| Weather | `/weather` | MVP |
| Live Trip | `/trips/[id]/live` | MVP |
| Basic AI Copilot | `/ai` and global entry | MVP |
| My Trips | `/trips` | MVP |
| Profile | `/profile` | MVP |
| Trip Journal | `/trips/[id]/summary` | Private note for saved trips. Advanced journal remains deferred. |
| Expenses | `/trips/[id]/summary` | Record and remove personal expenses for saved trips. |
| Privacy notice and terms | `/privacy`, `/terms` | Public disclosures and registration links. Legal review remains due. |

Deferred items are listed in §9.

## 5. Page Specifications

Common to every page below (`DOCS/ARCHITECTURE.md` §47, `DOCS/DESIGN.md` §28): each page defines loading, empty, error and, where it shows dynamic external facts, stale and unknown states. §7 defines those states.

---

### 5.1 Landing

- **Route:** `/`
- **Page purpose:** Explain SafarAI's value in under ten seconds and move the visitor to trip planning.
- **Primary user:** Prospective traveler (EV or scenic roadtripper), not signed in.
- **MVP status:** MVP
- **Entry points:** Direct visit, shared links, search.
- **Primary actions:** `Plan a trip` (leads into authentication and then `/trips/new`), `Explore how it works` (scrolls to the explanation).
- **Key information displayed:**
  - Headline: **"Plan the road. Understand the journey."**
  - Supporting copy: "Routes, EV charging, weather, places and live trip guidance — connected in one intelligent journey."
  - The core loop explained as trip → vehicle → route → energy → charging → journey.
  - Sections from `DOCS/DESIGN.md` §10: product promise, EV Journey Intelligence, Scenic Explorer, how it works, a plain explanation of data freshness and trust, AI Copilot, Live Trip preview, final call to action, footer.
- **Important states:** Loading is not applicable (static content). Any illustrative route or vehicle composition must be visibly illustrative.
- **Trust/provenance requirements:** Marketing copy makes no claim of real-time accuracy, guaranteed charging, guaranteed reservations, absolute safety or provider coverage. Example numbers (SOC, range, chargers) are labelled as illustrative if shown. Testimonials appear only when real (`DOCS/DESIGN.md` §10).
- **Navigation relationship:** Public navigation with sign-in. Entry to `/login`, `/register`.
- **Business/rules constraints:** No fake social-login buttons; support only authentication providers that are implemented. No demo-account button in production (§8).
- **Dependencies:** None on backend data.
- **Current implementation (DEC-070, 2026-11-02):** headline "Every kilometre, accounted for." with the trip starter as
  the primary action (guest planning, no account needed; places confirmed in `/trips/plan`), a labelled route
  illustration (charging *candidates*, no numbers), four capabilities that exist today (route and energy, charging
  candidates, trip in progress with an account, emergency help), how it works, principles, the assistant, example
  drives (open `/trips/plan?from=&to=`, no longer the legacy planner presets) and a footer with public links and
  sign-in/registration only. Not promoted: weather (no provider in QA), battery health (no way to record logs),
  Scenic Explorer, testimonials, statistics or partners.

---

### 5.2 Authentication

- **Route:** `/login` (and `/register`)
- **Page purpose:** Fast, calm entry: register, log in.
- **Primary user:** Traveler.
- **MVP status:** MVP
- **Entry points:** Landing, protected-route redirects, session expiry.
- **Primary actions:** Register, log in; log out is available from `/profile`.
- **Key information displayed:** Form fields, validation messages, error messages.
- **Important states:** Submitting, validation error, invalid credentials, rate-limited, session expired (prompt to sign in again), server error.
- **Trust/provenance requirements:** Not applicable.
- **Navigation relationship:** After a first registration, go to `/onboarding`. After a later login, go to `/dashboard`, or back to the originally requested protected page.
- **Business/rules constraints:** Secure session handling per `DOCS/ARCHITECTURE.md` §29 (short-lived access token, rotated refresh token). Only implemented sign-in methods are shown. No role selection (traveler is the only consumer role).
- **Dependencies:** Authentication backend (`DOCS/PRD.md` FR-01).

---

### 5.3 Onboarding

- **Route:** `/onboarding`
- **Page purpose:** Capture the minimum profile needed to personalize planning: who the traveler is, what they drive, what they care about.
- **Primary user:** Newly registered traveler.
- **MVP status:** MVP
- **Entry points:** First login after registration; incomplete-profile prompts from Dashboard.
- **Primary actions:** Complete three steps; skip or edit later (editing is in `/profile`).
- **Key information displayed:**
  1. Who you travel with: solo, couple, family, friends.
  2. What you drive: EV, petrol/diesel, other. For EV, capture vehicle details (`DOCS/PRD.md` FR-03).
  3. What you care about: scenic routes, food, heritage, nature, budget, comfort, EV charging.
  - A progress indicator across the three steps.
- **Important states:** In progress, saved, validation error, save failure with retry. Vehicle fields the traveler does not know remain empty/unknown, not guessed.
- **Trust/provenance requirements:** Each vehicle property carries a source classification where applicable: manufacturer specification, user-entered, observed or estimated (`DOCS/PRD.md` FR-03).
- **Navigation relationship:** Leads to `/dashboard`. Reachable again for editing through `/profile`.
- **Business/rules constraints:** Do not present a manufacturer spec the system does not have. Current SOC is user-entered or unknown unless a supported telemetry source provides it.
- **Dependencies:** Profile and vehicle storage.

---

### 5.4 Dashboard

- **Route:** `/dashboard`
- **Page purpose:** The traveler's command center: continue the current journey, start a new one, see vehicle status.
- **Primary user:** Signed-in traveler.
- **MVP status:** MVP
- **Entry points:** Home navigation, post-login redirect, post-onboarding.
- **Primary actions:** Continue an active or upcoming trip, plan a trip, find a charger, explore places.
- **Key information displayed:** Greeting, next or active trip card with route preview, quick actions (Plan Trip, Find Charger, Explore Places), upcoming or saved trips, vehicle card (with Battery summary for EV), recent activity, recommended places (`DOCS/DESIGN.md` §11).
- **Important states:**
  - Empty: no trips yet, with a clear prompt to plan the first one.
  - Empty: no vehicle yet, with a prompt to add one.
  - Loading, error with retry, offline (latest saved data shown and labelled).
  - A vehicle card shows SOC only with its source: user-entered, estimated or live.
- **Trust/provenance requirements:** Any SOC, range or battery-health figure is labelled estimate, user-entered or live. Charger distances come from data with a visible freshness status.
- **Navigation relationship:** Home. Links to Trips, Plan, Chargers, Battery, Places, Profile, and to Live Trip for an active trip.
- **Business/rules constraints:** Hardcoded sample vehicles, trips or chargers must never appear as the user's data.
- **Dependencies:** Trips, vehicle, route preview, optional charger and weather summaries.
- **Current implementation (DEC-063, 2026-11-01):** `GET /vehicles`, `GET /trips`, `GET /battery/vehicle/:id`,
  `GET /trips/intent/:id` and the trip last planned in this browser. Weather, charger summaries and recommended
  places are not shown yet (no corridor-independent source; the weather provider is not configured in QA).

---

### 5.5 Vehicle (non-route surface)

- **Route:** None. Appears in `/onboarding`, the vehicle step of `/trips/new`, and the vehicles section of `/profile`.
- **Page purpose:** Record the vehicle(s) used by energy and charging planning.
- **Primary user:** EV traveler (and non-EV traveler for basic vehicle type and fuel assumptions).
- **MVP status:** MVP
- **Entry points:** Onboarding, Plan Trip, Profile, Dashboard vehicle card.
- **Primary actions:** Add, edit, remove, choose the active vehicle, update current SOC.
- **Key information displayed:** Make, model, variant, battery capacity, usable battery capacity, supported connector types, charging power, base consumption, current SOC, reserve preference, with a source classification per property.
- **Important states:** Empty (no vehicle), validation error, unknown property, save failure.
- **Trust/provenance requirements:** Property source shown as manufacturer specification, user-entered, observed or estimated. Missing values stay unknown. Energy results derived from incomplete vehicle data show reduced confidence (`DOCS/ARCHITECTURE.md` §8).
- **Navigation relationship:** Part of Onboarding, Plan and Profile.
- **Business/rules constraints:** Ownership applies. No fallback to a default or someone else's vehicle.
- **Dependencies:** Vehicle storage (`DOCS/PHASES.md` Phase 2).
- **Current implementation (2026-12-04).** The Vehicles section of `/profile` (`#vehicles`) lists the traveler's garage and supports adding, editing and removing owned vehicles. A vehicle with linked trip or battery activity is retained. The planner can use a vehicle selected from the garage. Supported profile inputs are make, model, year and rated battery capacity. Vehicle-property provenance and SOC controls remain deferred.

---

### 5.6 My Trips

- **Route:** `/trips`
- **Page purpose:** List all of the traveler's trips by state.
- **Primary user:** Signed-in traveler.
- **MVP status:** MVP
- **Entry points:** Trips navigation, Dashboard.
- **Primary actions:** Open a trip, resume or start a planned trip, create a new trip, filter.
- **Key information displayed:** Cards grouped as upcoming, active, completed and drafts, each with route, date, distance, mode, trip status and a primary action. Filters: All, EV, Scenic, Completed (`DOCS/DESIGN.md` §24).
- **Important states:** Empty (no trips, prompt to plan), loading, error with retry, filtered-empty.
- **Trust/provenance requirements:** Distance and duration are shown as planned values unless the trip is completed with recorded data.
- **Navigation relationship:** Links to `/trips/[id]`, `/trips/new`, and to `/trips/[id]/live` for an active trip.
- **Business/rules constraints:** Trip states follow `DOCS/ARCHITECTURE.md` §37: draft, planning, planned, active, paused, completed, cancelled. Only the owner sees a trip.
- **Dependencies:** Trip storage.
- **Current implementation (2026-12-04).** `/trips` pages through the signed-in traveler's saved records. Status filters and date order stay in the URL and apply to loaded records. Each record links to `/trips/[id]/summary`; planned, active and paused records also link to Live Trip. The summary reads the owner's durable trip record and shows recorded distance, duration, energy and average speed. After finishing a Live Trip, the traveler can enter missing measurements from its details. Cost, savings, journal, certificates and EV or scenic filters are deferred. Legacy logs without lifecycle status read "Status not recorded."

---

### 5.7 Plan Trip

- **Route:** `/trips/new`
- **Page purpose:** Collect the journey intent and generate a trip. This is the most important planning experience (`DOCS/DESIGN.md` §12).
- **Current implementation (DEC-065, 2026-11-02):** `/trips/plan` (canonical `/trips/new` not created yet). Public; saved vehicles when signed in. Submits `POST /trips/intent` and opens `/trips/[id]` with the driving conditions in the URL.
- **Primary user:** Traveler planning a journey.
- **MVP status:** MVP
- **Entry points:** Plan navigation, Dashboard quick action, landing call to action, empty states.
- **Primary actions:** Complete the steps and generate the trip.
- **Key information displayed (steps):**
  1. **Intent:** journey mode (EV Journey or Scenic Explorer), origin, destination, dates, travelers.
  2. **Vehicle:** EV: vehicle model, current SOC, battery capacity, connector, reserve preference. Non-EV: vehicle type and fuel assumptions where supported.
  3. **Preferences:** fastest, balanced, scenic, fewer stops, lower cost, food, attractions, hotels, accessibility.
  4. **Generate:** progress through the real orchestration stages: route, terrain, energy, charging options, weather, places, itinerary.
- **Important states:** Per-step validation error, location not found, no route possible, generation in progress, partial success (for example the route succeeded but charging data is unavailable, shown explicitly), failure with retry.
- **Trust/provenance requirements:** Progress reflects actual backend stages. Do not fake provider progress while waiting.
- **Navigation relationship:** On success, go to `/trips/[id]`. Draft state is saved so the traveler can resume from `/trips`.
- **Business/rules constraints:** The core plan (route, energy, charging) must remain usable if the AI itinerary step fails. Place search for origin and destination goes through the SafarAI backend, never directly to a provider from the browser (`DOCS/ARCHITECTURE.md` §45).
- **Dependencies:** Routing, energy, charging, places, weather, optional AI synthesis (`DOCS/PHASES.md` Phases 3–9).

---

### 5.8 Trip Results

- **Route:** `/trips/[id]`
- **Page purpose:** The flagship planning screen: understand the planned journey and decide whether to start it (`DOCS/DESIGN.md` §13).
- **Current implementation (DEC-065, 2026-11-02):** `[id]` is the trip-intent session (24 h). Data: `GET /trips/intent/:id`, `POST /routes/plan` (EV with conditions), `POST /routes/calculate` (route provenance), `POST /itinerary/plan` on request. States: loading, not found (invalid id, no request), expired / other account (404), sign-in (401), load failure with retry, route failure with retry, conditions missing (form). Public, like guest planning.
- **Primary user:** Traveler who has generated or opened a trip.
- **MVP status:** MVP
- **Entry points:** After generation, from `/trips`, Dashboard.
- **Primary actions:** Start trip, switch route alternative, add or remove places, edit trip, view a charger, open Weather.
- **Key information displayed:**
  - Trip header (origin → destination, distance, duration, mode).
  - Map with route, chargers, places and weather.
  - Journey summary: arrival SOC, recommended and backup chargers, itinerary stop count.
  - Route alternatives (fastest, charger-safe, scenic), each with distance, ETA, detour, toll estimate when available, energy estimate for EV, and confidence/freshness where applicable (`DOCS/DESIGN.md` §14).
  - Cards: route summary, energy curve, charging plan, weather, safety, itinerary, cost.
  - Day-by-day timeline.
- **Important states:**
  - Loading with progressive results; the route may render before charging and AI sections.
  - No route, no compatible charger found (never show fake chargers), AI itinerary unavailable (core plan still shown), partial data, offline (latest saved trip, labelled).
- **Trust/provenance requirements:**
  - Energy and SOC values are labelled estimates with confidence and, where available, lower/upper bounds.
  - Each charger shows its availability status, freshness and source.
  - Weather and safety carry source and observation time.
  - The route shows its provider and when it was calculated.
- **Navigation relationship:** From Plan and My Trips. To Live Trip, Charger Details, Place Details, Weather. After completion, to Journal (Deferred).
- **Business/rules constraints:**
  - A recommended charger must be connector-compatible and reachable with reserve, not merely nearby (`DOCS/PRD.md` FR-08).
  - A reservation is never presented as guaranteed (§7.3).
  - "Safe" is never stated as an absolute.
- **Dependencies:** Persisted trip, route, energy, charging, places, weather, safety, optional AI itinerary.

---

### 5.9 Charging Explorer

- **Route:** `/chargers`
- **Page purpose:** Explore charging stations on a map and list, with honest availability and data status.
- **Primary user:** EV traveler.
- **MVP status:** MVP
- **Entry points:** Map/Chargers navigation, Dashboard quick action, Trip Results charging cards.
- **Primary actions:** Filter, open a station, navigate, report an issue (when supported).
- **Key information displayed:**
  - Full-screen map and station cards.
  - Filters: connector, AC/DC, minimum kW, network, availability, price, amenities.
  - Per card: name, network, power class and kW, connector types, availability status, last update, detour.
- **Important states:** Loading, empty (no compatible charger within the configured corridor), provider outage (saved station data is still shown and labelled), location permission denied, offline.
- **Trust/provenance requirements:**
  - Availability is one of AVAILABLE, OCCUPIED, FAULTED, OFFLINE or UNKNOWN. UNKNOWN is visually distinct from AVAILABLE.
  - A green or "available" indicator appears only for an authoritative, fresh AVAILABLE observation, never because a station exists.
  - Each card shows its source and update time.
- **Navigation relationship:** From Primary navigation. To `/chargers/[id]`.
- **Business/rules constraints:** Never display synthesized or placeholder stations. Discovery, availability and booking are separate concepts (`DOCS/ARCHITECTURE.md` §10). Station administration is not part of this page.
- **Dependencies:** Charging data platform, PostGIS corridor/radius search (`DOCS/PHASES.md` Phase 5).
- **Current implementation (DEC-067, 2026-11-02):** served at `/stations` (legacy route, §8). Name search works without a location; a distance search needs a chosen location (device on request, a place from search, or the last planned trip's start) and uses `GET /stations` with a 150 km straight-line radius. Every filter (connector, minimum power, "availability reported now") is applied by the API; results are limited to 50 with a notice. Each card shows listed status, verification and availability as separate badges, the record source and its stored time. Not yet built: AC/DC, network, price and amenity filters, detour, report an issue.

---

### 5.10 Charger Details

- **Route:** `/chargers/[id]`
- **Page purpose:** Show everything known about one station and what the traveler can actually do about it.
- **Primary user:** EV traveler.
- **MVP status:** MVP
- **Entry points:** Charging Explorer, Trip Results, Live Trip next-charger, AI Copilot cards.
- **Primary actions:** Navigate, open the provider, report an issue. Reserve only when an external provider supports and confirms it.
- **Key information displayed:** Name, network, data status and last update, connectors, power, availability, pricing, amenities, photos, user reports (labelled user-reported), provider/source, directions (`DOCS/DESIGN.md` §16).
- **Important states:** Loading, not found, unknown availability ("Availability isn't currently reported by the source."), stale data, provider outage, unknown pricing.
- **Trust/provenance requirements:** Source, source record age and confidence are visible. Booking capability is shown as one of reservation, start session, external booking, none or unknown.
- **Navigation relationship:** Back to Charging Explorer or Trip Results.
- **Business/rules constraints:** See §7.3. A local hold is not a provider reservation. `Reserve` appears only if the provider confirms reservations.
- **Dependencies:** Station, connector, availability and booking-capability data.
- **Current implementation (DEC-067, 2026-11-02):** served at `/stations/[id]` (legacy route, §8). Shows listed status, verification ("User-reported, not verified" / "Test record, not real station data" / verified date), live availability with source and age (or "Availability isn't currently reported by the source."), a connector table (unknown power, quantity and tariff read "Not reported"), booking capability with "SafarAI cannot reserve a charger", and the record's timestamps kept apart (stored, source update, verified, created, last changed). Actions: "View on OpenStreetMap" at the recorded coordinates and "Plan a trip here" (address as planner search text). Separate not-found and load-failure states, each with an h1. Not yet built: amenities, photos, user reports, open the provider, report an issue (no data or endpoint).

---

### 5.11 Battery

- **Route:** `/battery`
- **Page purpose:** Show the traveler's battery state and estimates.
- **Primary user:** EV traveler.
- **MVP status:** MVP (EV users)
- **Entry points:** Dashboard vehicle card, navigation sidebar, Trip Results energy card.
- **Primary actions:** Update current SOC, view trends, read preservation suggestions.
- **Key information displayed:** Current SOC, estimated usable energy, estimated consumption, arrival SOC on an active trip, confidence, reserve, estimated state of health, degradation trend and projection, fast-charging impact, thermal exposure, preservation suggestions (`DOCS/DESIGN.md` §20, `DOCS/PRD.md` FR-27).
- **Important states:** No EV or no vehicle (empty, with a prompt), insufficient history for health estimate (shown as unknown), loading, error.
- **Trust/provenance requirements:**
  - Never imply live SOC unless a supported telemetry source provides it. Otherwise label it user-entered or estimated.
  - State of health is an estimate, not a manufacturer diagnosis or warranty determination.
- **Navigation relationship:** Secondary navigation. Linked from Dashboard and Trip Results.
- **Business/rules constraints:** Non-EV travelers do not see EV battery content.
- **Dependencies:** Vehicle data, energy engine, battery health estimator (`DOCS/PHASES.md` Phase 4).
- **Current implementation (DEC-069, 2026-11-02):** `GET /vehicles` + `GET /battery/vehicle/:id` (`?vehicle=` picks one
  of the account's vehicles). Recorded log values (SOH reading, cycles, fast charges, temperature, log date and age,
  log history) are labelled "Recorded"; the backend model SOH and usable capacity are labelled "Estimated". Live charge
  level is shown as unavailable (no telemetry). Not shown: remaining-lifetime km (unsourced 200,000 km assumption),
  rule tips, a 0 % fast-charge ratio without cycles. Not built: update SOC, trends/projection, arrival SOC.

---

### 5.12 Places

- **Routes:** `/places`, `/places/[id]`
- **Page purpose:** Discover food, viewpoints, attractions, hotels, rest stops and essential services near the route or a location, and add them to a trip.
- **Primary user:** Any traveler, especially scenic travelers.
- **MVP status:** MVP
- **Entry points:** Dashboard, Trip Results, secondary navigation.
- **Primary actions:** Filter, open details, add to trip.
- **Key information displayed:**
  - List: image, name, category, rating if sourced, distance, open/closed only if the source is fresh, data badges, `Add to trip`. Filters: food, viewpoints, attractions, hotels, rest, hospitals, pharmacies (`DOCS/DESIGN.md` §17).
  - Details: description, why SafarAI recommends it, hours and source freshness, cost estimate if supported, accessibility, nearby charger, route detour, safety notes, reviews (`DOCS/DESIGN.md` §18).
- **Important states:** Loading, empty (no places in the corridor), unknown hours, stale data, error.
- **Trust/provenance requirements:** Ratings, hours and prices appear only when sourced, with source and freshness. Unsourced values are omitted or shown as unknown.
- **Navigation relationship:** From Trip Results and Dashboard. Back to the originating page.
- **Business/rules constraints:** "Verified", "clean" or "safe" claims require a defined evidence basis. Do not state safety as an absolute; use specific sourced indicators.
- **Dependencies:** Places data (`DOCS/PHASES.md` Phase 7).

---

### 5.13 Weather

- **Route:** `/weather`
- **Page purpose:** Route-aware weather for a journey, not generic city weather.
- **Primary user:** Any traveler with a trip.
- **MVP status:** MVP
- **Entry points:** Trip Results weather card, Dashboard, secondary navigation.
- **Primary actions:** Choose a trip or route, scrub through times, review advisories.
- **Key information displayed:** Weather along the route at departure and expected passage times (temperature, precipitation probability, conditions), with source and confidence where appropriate (`DOCS/DESIGN.md` §19).
- **Important states:** No trip selected (empty, prompt to choose one), loading, provider unavailable (shown as unknown), stale forecast, error.
- **Trust/provenance requirements:** Source and observation/forecast time are visible. Missing weather is shown as unknown, never as clear skies or a default temperature.
- **Navigation relationship:** Secondary. Linked from Trip Results, Plan and Dashboard.
- **Business/rules constraints:** Weather influences itinerary ordering and advisories, not route authority (`DOCS/ARCHITECTURE.md` §14).
- **Dependencies:** Weather provider (`DOCS/PHASES.md` Phase 8).

---

### 5.14 Live Trip

- **Route:** `/trips/[id]/live`
- **Page purpose:** Guide the driver through an active trip with minimum distraction. See §6 for the full experience.
- **Primary user:** Traveler during an active journey.
- **MVP status:** MVP
- **Entry points:** `Start Trip` on Trip Results, Dashboard and My Trips for an active trip.
- **Primary actions:** Follow guidance, view the next charging stop, pause or end the trip, trigger SOS.
- **Key information displayed and states:** See §6.
- **Navigation relationship:** Replaces the planning navigation while active. Exit returns to `/trips/[id]` or `/dashboard`.
- **Business/rules constraints:** See §6 and §7.
- **Dependencies:** GPS position, route, energy, charging, optional realtime channel (`DOCS/PHASES.md` Phase 10).
- **Current implementation (DEC-068, 2026-11-02; not yet verified in a browser):** `/trips/<plan id>/live` starts a
  live trip from a plan (signed-in only; a guest is sent to `/login?next=…` and returns to the same page with the plan
  kept); `/trips/<trip id>/live` shows the persisted trip from `GET /trips/:id/live`. Controls offer only the server's
  allowed transitions (start, pause, resume, end, cancel; end and cancel ask for confirmation; an active trip is paused
  before it can be cancelled, ARCHITECTURE §37). Location sharing is opt-in and only while in progress; the last known
  fix is shown with its accuracy and age, plus the straight-line distance to the destination (labelled, not road
  distance). Not available and stated as such: next maneuver, route progress, ETA, live battery (no telemetry), map
  (Ola Maps tiles not integrated). Battery shows the start level the traveler entered and planned estimates from the
  backend planner, labelled. Entry points: Trip Results "Start live trip", Dashboard recent trips for a planned,
  active or paused trip.

---

### 5.15 AI Copilot

- **Route:** `/ai` (plus a global entry available on pages)
- **Page purpose:** A conversational journey assistant over validated structured facts.
- **Primary user:** Any signed-in traveler.
- **MVP status:** MVP (basic)
- **Entry points:** AI navigation item, the global "Ask SafarAI" entry on pages, suggested prompts from Trip Results.
- **Primary actions:** Ask a question, use a suggested prompt, open a card the answer returns.
- **Key information displayed:** Conversation, suggested prompts (for example: find my next charger, make this trip more scenic, find lunch near the route, explain my battery estimate), and structured cards from backend data whenever an answer contains facts (`DOCS/DESIGN.md` §23).
- **Important states:** Empty (suggested prompts), thinking, AI unavailable (the rest of the product keeps working; show a clear message), error with retry, answer lacking data ("I don't have current data for that").
- **Trust/provenance requirements:** Factual content (stations, availability, routes, weather, SOC) comes from backend structured data and is shown as cards with their own status. The assistant never invents station, availability, reservation, SOC, route or emergency facts (`DOCS/ARCHITECTURE.md` §2).
- **Navigation relationship:** Global. Within Live Trip, only a minimal entry is allowed; long chat is not part of the Live Trip primary view (§6).
- **Business/rules constraints:** Core trip planning does not depend on the AI. External text used by the AI is untrusted data, not instructions.
- **Dependencies:** AI orchestration over validated facts (`DOCS/PHASES.md` Phase 9).

---

### 5.16 Profile

- **Route:** `/profile`
- **Page purpose:** Manage the traveler's account, vehicles and preferences.
- **Primary user:** Signed-in traveler.
- **MVP status:** MVP
- **Entry points:** Profile navigation, Dashboard prompts.
- **Primary actions:** Edit personal details, manage vehicles, edit preferences, manage emergency contacts, log out.
- **Key information displayed:** Personal details, vehicles, travel preferences (travel style, dietary, activities, budget), emergency contacts, privacy, notification settings, connected providers, data export/delete (`DOCS/DESIGN.md` §27, `DOCS/PRD.md` FR-02).
- **Important states:** Loading, validation error, save success and failure, empty vehicle list, no emergency contacts.
- **Trust/provenance requirements:** Vehicle property sources as in §5.5. A section that depends on a feature not yet available (for example connected providers or data export) is hidden or marked unavailable, not shown as functional.
- **Navigation relationship:** Primary navigation.
- **Business/rules constraints:** Ownership applies to all data. Never log or display secrets or tokens.
- **Dependencies:** Profile, vehicle and emergency contact storage.
- **Current implementation (2026-12-04).** `/profile` shows the signed-in traveler's name, email, phone, account type and member-since date. The traveler can edit their display name and manage their garage (§5.5). Links lead to My Trips and Battery. Sign-out clears session data, and sign-in from an expired session returns to Profile. Password change, preferences, emergency contacts, provider connections, notifications and data export or deletion remain deferred.

---

## 6. Live Trip Experience

Live Trip is substantially simpler than the planning UI. Planning is rich and exploratory; driving is minimal, high contrast and uses large controls (`DOCS/ARCHITECTURE.md` §36, `DOCS/DESIGN.md` §21).

### 6.1 Information priority

In order of importance:

1. Next maneuver and distance to it.
2. Current position on the route.
3. Battery/SOC (EV).
4. ETA.
5. Next charging stop.
6. Important journey alerts.
7. Emergency/SOS access.

Everything else is secondary or omitted. Also shown when available: speed and estimated range (`DOCS/PRD.md` FR-19).

### 6.2 Experience rules

- Dedicated driving layout. It ignores the normal responsive planning layout and uses dedicated driving breakpoints and a landscape-first composition (`DOCS/DESIGN.md` §29).
- High contrast, dark canvas, large touch targets (at least 56 px for driving controls per `DOCS/DESIGN.md` and `DOCS/RULES.md`).
- No dense cards, no long AI chat, no unnecessary animation, no marketing or planning content.
- Normal planning navigation is replaced by driving controls.
- Audio and haptic cues, if provided, are for navigation and critical alerts only.

### 6.3 Position and data honesty

- The displayed position comes from the device's genuine GPS. The position model includes accuracy, heading, speed, timestamp and source (`DOCS/ARCHITECTURE.md` §18).
- When GPS is unavailable, show the last-known position **with its age**. Never silently present a dead-reckoned or estimated position as GPS truth.
- **Simulated GPS is not real telemetry.** It may exist only as an explicit development/test capability, visibly labelled as simulated, never available in production and never presented as live telemetry (§8).
- SOC and range are shown with their source (user-entered, estimated or live from a supported source). An estimate is never labelled live.
- ETA and route progress are labelled with last update time when stale.
- Realtime events are notifications. After a reconnect the client recovers authoritative state from the REST/database state (`DOCS/ARCHITECTURE.md` §19).

### 6.4 Alerts

Alerts shown in Live Trip: off-route, reroute available or in progress, low-battery or charging-needed warnings, charger status change for the next planned stop, severe weather advisory, and loss of GPS or connectivity. Alerts state the facts and their freshness. They do not invent availability or safety claims.

### 6.5 Next charging stop

Shows the planned next charger with distance, estimated arrival SOC and its availability status with freshness (UNKNOWN if not reported). If the stop is no longer suitable, show an alternative from backend data, never from the AI.

### 6.6 Emergency / SOS

- SOS is reachable from the driving view with a deliberate action (such as a press-and-hold) to prevent accidental activation (`DOCS/DESIGN.md` §21).
- SOS captures trip, user, current position, timestamp and emergency contacts, and shows its real dispatch state: created, dispatching, notified, acknowledged, failed or cancelled (`DOCS/PRD.md` FR-23).
- **Never claim emergency dispatch or help on the way unless the configured provider confirmed it.** If no dispatch provider is configured, say so clearly and show only what is actually available. Do not fabricate an incident, an incident ID or a "broadcast" confirmation.
- Emergency helplines shown must come from a verified source (to be recorded in `DOCS/DATA-SOURCES.md`).
- **Current implementation (DEC-070, 2026-11-02; numbers DEC-071):** `/sos` (public) puts `tel:` links to the nationwide numbers first (112, and 1033 for NHAI tolled National Highways; state-dependent numbers such as 108 and 181 are not listed)
  (`GET /sos/helplines`, with the same list built in as a fallback), then the device location shared on request with the
  browser's permission state, accuracy and age, "Copy coordinates" and an OpenStreetMap link. Saving an **incident
  record** (`POST /sos`, signed in, rate-limited 10 / 10 min) is secondary and requires confirmation. Migration `0005` stores the account, shared coordinates, creation time and expiry in PostgreSQL. Access ends after 24 hours, and expired rows are purged in batches. Guests can sign in and return to `/sos`. A three-second hold in Live Trip opens the same help panel and a separate confirmation saves the record. Dispatch remains `NOT_CONNECTED`. Emergency contacts and staff notifications are deferred.

### 6.7 Page states

| State | Behaviour |
|---|---|
| Trip not active | Offer to start it from Trip Results; do not show an empty cockpit. |
| Waiting for first GPS fix | Show that GPS is being acquired. Do not show a made-up position. |
| GPS lost | Last-known position and its age; clear prompt; keep route context. |
| Offline | Latest saved route and essential itinerary data, labelled as saved. |
| Route unavailable | Explicit error with retry. No substitute geometry. |
| Reroute in progress | Show that rerouting is happening. |
| Trip completed | Move to completion; Journal is Deferred. |

Implemented states (DEC-068): signed out (sign-in prompt with return path), plan unavailable or expired, trip not found
or another account's (same message), loading, start error (including "another trip in progress" with a link to it),
connecting / reconnecting / disconnected / live updates refused, location permission allowed / not asked / blocked /
unsupported, no location shared yet, position not precise enough, old or future device time rejected, trip changed
elsewhere (409, state reloaded), finished or cancelled (location deleted). GPS loss shows the last-known fix and its age.

## 7. Trust, Freshness and Unknown States

### 7.1 Required states

Any page showing a dynamic external fact (charging availability, weather, safety, live journey data, reservations, place hours and prices) must support all of these states:

| State | Meaning | Presentation requirement |
|---|---|---|
| **Known / current** | Value from an authoritative source within its freshness window. | Value with source and "updated N min ago". |
| **Stale** | Value exists but is older than its freshness window. | Value de-emphasized and labelled stale with its age. Not shown as live. |
| **Unknown / unavailable** | No authoritative data, or the provider is unavailable. | Explicit "unknown" or "unavailable" wording. Visually distinct from a positive state. |
| **Estimated** | Computed by SafarAI, not observed. | Labelled "Estimated", with confidence where available. |
| **Conflicting** | Sources disagree. | Say so; do not silently pick one. |
| **Source/provenance** | Where the fact came from. | Source name and observation or verification time available where applicable. |

Quality states map to `DOCS/ARCHITECTURE.md` §27: fresh, stale, expired, unknown, conflicting, unavailable.

### 7.2 Rules

- Do not silently convert missing provider data into a positive claim. A missing value is never rendered as available, clear, safe, open, free or zero.
- Do not use a positive color or indicator merely because a record exists.
- Never use color as the only signal; pair it with text, an icon or a shape (`DOCS/DESIGN.md` §3.2).
- "Live" is displayed only when the underlying source genuinely supports live data and the observation is fresh.
- Cached or saved data shown during an outage or offline is labelled as saved, with its age.

### 7.3 Charging availability and reservations

- Availability is AVAILABLE, OCCUPIED, FAULTED, OFFLINE or UNKNOWN. With no authoritative live source it is **UNKNOWN**.
- **Never present a charging reservation as guaranteed unless an external provider has actually confirmed it.** Words such as "Guaranteed Fast-Charging Slot" must not appear unless that provider confirmation exists.
- Reservation capability is displayed as reservation, start session, external booking, none or unknown. Only a provider-confirmed reservation is shown as confirmed.
- A SafarAI-local hold or lock is an internal coordination mechanism, not a charger reservation. If one is ever shown, it is labelled as a hold and not as a booking.
- Reservation states: requested, pending provider, confirmed (provider confirmation only), failed, cancelled, expired, completed (`DOCS/ARCHITECTURE.md` §38).
- `Reserve` actions appear only for stations whose provider supports and confirms reservations.

### 7.4 Weather

Show source and forecast time. Missing weather is unknown. Do not substitute seasonal or default values.

### 7.5 Safety information

Safety is advisory. Use `LOWER_RISK`, `MODERATE`, `ELEVATED` or `UNKNOWN` with source, observation time, severity, confidence and expiry (`DOCS/ARCHITECTURE.md` §15). No unqualified "safe", "excellent" or similar label without a defined evidence basis. No numeric safety score without a documented data source.

### 7.6 Live journey data

Position, ETA, progress and SOC carry their source and age (§6.3).

### 7.7 Common state copy

Wording from `DOCS/DESIGN.md` §28 is the baseline, for example:

- No route: "We couldn't calculate this route." Actions: try again, change destination, view cached plan.
- No charger: "No compatible charger was found within the configured corridor."
- Unknown availability: "Availability isn't currently reported by the source."
- Offline: "You're offline. Showing the latest saved trip data."
- Provider outage: "Live charger data is temporarily unavailable. Your saved station data is still available."

## 8. Demo/Development Boundaries

- Demo, mock, seeded or simulated behaviour is allowed **only** when it is explicitly identified as development, test or demo behaviour, visibly labelled as such, and isolated from production data (`DOCS/ARCHITECTURE.md` §2, `DOCS/PRD.md` §4.6, `DOCS/RULES.md`).
- **Production UI must not silently fall back to fabricated:**
  - stations
  - availability
  - routes or geometry
  - reservations
  - weather
  - safety claims
  - live telemetry
  - incident or emergency confirmations
- When real data is missing, the page shows the empty, unknown or error state from §7, never a plausible substitute.
- Placeholder, example and illustrative values must be labelled illustrative.
- A demo account or demo trip is not a production feature. If kept for development or demonstration, it is available only in non-production environments, is visibly labelled "Demo", and uses isolated data. This is an open decision (§10.1).
- Simulated GPS is a development/test capability only (§6.3).
- Randomly generated identifiers or certificates must not be shown as real records.

## 9. Deferred and Legacy Surfaces

### 9.1 Deferred (not MVP requirements)

These must not block the core MVP and must not be treated as current requirements. Basis: `DOCS/PRD.md` §7, §12, §16 and `DOCS/PHASES.md` §24 (Explicitly Deferred Work), Phases 11 and 14.

| Surface | Route | Reason |
|---|---|---|
| Trip Journal | `/trips/[id]/journal` | Advanced journal/reviews. PRD FR-25/FR-26, Phase 11. Not in the MVP loop. |
| Expenses | `/expenses` | Advanced expenses. PRD FR-24, Phase 11. |
| Reviews / feedback | Within Charger and Place Details | Advanced reviews (FR-26). The user-reported data label requirement applies if built. |
| Provider-dependent reservation guarantees | n/a | Requires provider support. Universal reservations are deferred. |
| Live charging session | `/charging/session/[id]` (not canonical) | Requires provider-supplied session telemetry. Never simulate a live meter. |
| Advanced B2B fleet functionality | `/fleet/battery` | Out of scope for the traveler MVP. |
| Advanced fleet management | n/a | Fleet dashboard is explicitly deferred. |
| Station administration | `/admin/stations`, `/admin/stations/new` | Not a traveler-facing surface. B2B roles are not added until the product requires them (`DOCS/ARCHITECTURE.md` §30). |
| OBD/BLE, OEM telemetry, payments, native app, full offline routing, advanced voice navigation | n/a | Explicitly deferred (`DOCS/PHASES.md` §24). |

Deferred surfaces do not appear in primary navigation. If a deferred route remains in the application during migration, it must not present fabricated data or guarantees (§7, §8).

### 9.2 Legacy/Transition

Existing routes that continue to work during migration are listed in §10. They are not canonical and are not extended.

## 10. Route Migration Notes

No route is changed by this document. Existing routes may continue to work during migration. Frontend route changes are a separate, planned implementation task.

### 10.1 Route migration table

| Canonical route | Existing route(s) | Status | Migration note |
|---|---|---|---|
| `/` | `/` | Aligned | Replace content to match §5.1 headline and sections. No route change. |
| `/login` | `/login` | Aligned | Remove the one-click demo explorer from production (§8). |
| `/register` (auth sibling) | `/register` | Aligned | Keep. |
| `/onboarding` | none | New | Create. |
| `/dashboard` | `/dashboard`, `/(dashboard)` root | Aligned | Review against §5.4. Remove hardcoded sample content. |
| `/trips` | none | New | Create (My Trips). |
| `/trips/new` | `/trips/plan` | Legacy/Transition | Keep `/trips/plan` working. Redirect to the canonical route when ready. |
| `/trips/[id]` | `/trips/[id]`, `/trips/itinerary` | Aligned / Legacy | Existing `/trips/itinerary` is legacy. |
| `/trips/[id]/live` | `/trips/[id]/live` | Aligned | Align with §6. Remove the simulated-GPS toggle from production. |
| `/trips/[id]/journal` | `/trips/[id]/summary` | Deferred / Existing | `/summary` displays the owner's saved trip and recorded measurements. The journal remains deferred. |
| `/chargers` | `/stations` | Legacy/Transition | Keep `/stations` working until the chargers route exists. |
| `/chargers/[id]` | `/stations/[id]` | Legacy/Transition | Same. |
| `/places`, `/places/[id]` | none (corridor places appear inside route planning) | New | Create. |
| `/weather` | none (weather appears inside itinerary and planner) | New | Create. |
| `/battery` | `/battery` | Aligned | Review against §5.11. |
| `/ai` | none (global CoPilot drawer exists) | New | See the ambiguity in §10.3. |
| `/expenses` | none (expense tracker is a component) | Deferred | Not an MVP route. |
| `/profile` | none | New | Create. |
| Route planner | `/routes/planner` | Legacy/Transition | Its function moves into `/trips/new` and `/trips/[id]`. Keep until then. |
| Slot booking | `/stations/[id]/book` | Legacy / Deferred | Not canonical. Must not claim guaranteed reservations (§7.3). |
| SOS | `/sos` | Legacy/Transition | SOS is a Live Trip control and a profile concern (§6.6). Keep until relocated. |
| Fleet battery | `/fleet/battery` | Deferred | Out of scope for the traveler MVP. |
| Station admin | `/admin/stations`, `/admin/stations/new` | Deferred | Out of scope for the traveler MVP. |
| Not found | `/404`, not-found page | Aligned | Keep. |

### 10.2 Principles

- Prefer redirects from legacy to canonical routes once the canonical page exists.
- Do not delete a legacy route until its canonical replacement is live and verified.
- Route renames are done as separate, reviewed implementation tasks following `DOCS/PHASES.md`.

### 10.3 Ambiguities recorded

1. **`/ai` as a route versus a global drawer.** `DOCS/DESIGN.md` §23 defines the AI Copilot as a global drawer. The required canonical routes include `/ai`. This document treats `/ai` as a page-level entry for the same assistant, in addition to the global entry. Confirm the intended presentation.
2. **`/expenses` versus `/trips/[id]/expenses`.** `DOCS/DESIGN.md` §26 scopes expenses to a trip. The canonical list has a top-level `/expenses`. Deferred either way. Decide the scope when the surface is built.
3. **Demo explorer.** Whether a demo account or demo mode is kept for non-production use is not decided here (§8).
4. **Primary navigation.** Six items (Home, Trips, Plan, Map/Chargers, AI, Profile) versus the five-item mobile bar in `DOCS/DESIGN.md` §9 (Home, Trips, Map, AI, Profile). Confirm how six items fit on mobile.
5. **Basic AI Copilot scope.** "Basic" is not defined in the authoritative documents. The scope in §5.15 is the minimum derived from `DOCS/DESIGN.md` §23.
6. **SOS in the MVP.** `DOCS/PHASES.md` places SOS in Phase 11, while this document requires an emergency/SOS control in Live Trip. The UI must reflect real dispatch state (§6.6). Confirm whether an MVP SOS is limited to presenting official helplines and contacts until a dispatch provider exists.
7. **Weather and Places as standalone pages.** Both exist as pages in `DOCS/DESIGN.md` and in the MVP surface list, but they depend on a trip or location context. Behaviour without a selected trip is specified as an empty state.

## 11. Cross-Page Rules

1. **Four states on every page.** Loading, empty, error and, where applicable, unknown/stale (`DOCS/ARCHITECTURE.md` §47).
2. **Trust first.** Estimates are labelled estimates. Live is labelled live only when it is. Unknown stays unknown (§7).
3. **Core works without AI.** Planning, route, energy and charging remain usable if the AI fails.
4. **No browser calls to private providers.** Place search, geocoding and routing go through the SafarAI backend. No provider secret in client code.
5. **Ownership.** Trips, vehicles, profile data and emergency contacts are visible only to their owner.
6. **Accessibility and touch.** Touch targets of at least 48 px on mobile. Never rely on color alone. Respect reduced-motion preferences (`DOCS/DESIGN.md` §29, §30).
7. **Responsive.** Mobile (<640 px) one column with bottom navigation; tablet (640–1024 px) adaptive two-column; desktop (>1024 px) sidebar and split map/content; driving uses dedicated layouts (`DOCS/DESIGN.md` §29).
8. **Offline and outage.** Show the latest saved data, labelled with its age. Do not fabricate data to fill the gap.
9. **Back navigation.** Every non-root page provides a clear way back.
10. **Copilot placement.** The global AI entry must not collide with mobile navigation and must not clutter Live Trip.
11. **Consistent data status.** Use one consistent pattern for status, freshness and source across pages (`DOCS/DESIGN.md` §8).
12. **Deferred is not required.** Nothing in §9.1 is a requirement.
13. **Documentation updates.** When a page boundary, route or MVP classification changes, update this document, and mark any superseded decision in `DOCS/MEMORY.md`.
