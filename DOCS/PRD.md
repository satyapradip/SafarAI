# SafarAI — Product Requirements Document

## Product scope in the current build

At `87aaab8` the public journey starts at `/trips/plan`. A guest can compare a rough preview with a road plan and examine EV estimates, station leads, route gaps and a day plan. A traveler who signs in can manage a garage, track a trip, request local holds and maintain a private journal and recorded expenses.

**Acceptance criteria for the current experience**

- Compute the route, consumption, reserve, preview and cost on the server. Explain assumptions and show terrain uncertainty.
- Let the driver search even when terrain is missing. Separate unavailable search, an empty result, unverified plugs and a validated charging sequence.
- Use a local hold label. External booking, universal station coverage and emergency dispatch require independent evidence.
- Preserve public access to planning and protect saved records. [Feature inventory](ENGINEERING/04-feature-dossiers.md) describes actual routes. Remaining product requirements describe the target experience.


**Document Version:** 3.0.0  
**Status:** Master Product Requirements Baseline  
**Product:** SafarAI — Intelligent Journey & Road-Trip Platform  
**Audience:** Product owner, developers, AI coding agents, QA, designers, DevOps  
**Primary Market:** India-first  
**Primary Modes:** EV Roadtrip + Scenic Roadtrip  
**Architecture Reference:** `DOCS/ARCHITECTURE.md`

---

# 1. Product Definition

SafarAI is a consumer-first intelligent journey platform that combines:

1. reliable route planning;
2. EV-specific energy and charging intelligence;
3. tourism and road-trip discovery;
4. weather-aware itinerary planning;
5. safety and tourist-scam information;
6. AI-powered itinerary synthesis;
7. live trip guidance;
8. battery health intelligence;
9. expenses and trip journaling.

SafarAI is **not** intended to replace mature navigation products at launch.

Its differentiation is the combination of:

```text
Route
+
Energy
+
Charging
+
Places
+
Weather
+
Safety
+
AI
+
Live Journey Context
```

---

# 2. Product Vision

> **Make every road journey easier to plan, safer to execute, and more intelligent to experience.**

For EV travelers, SafarAI should reduce:

- range anxiety;
- charger uncertainty;
- charging-stop planning effort;
- battery-health confusion.

For general road travelers, SafarAI should reduce:

- fragmented planning across multiple apps;
- weather-related itinerary problems;
- difficulty discovering useful stops;
- uncertainty around local tourist risks;
- expense-management friction.

---

# 3. Core Product Loop

The central product loop is:

```text
Traveler Intent
      ↓
Route
      ↓
Energy Estimate
      ↓
Charging Plan
      ↓
Places + Weather + Safety
      ↓
AI Itinerary
      ↓
Live Trip Guidance
      ↓
Trip Feedback
      ↓
Better Future Recommendations
```

The product should optimize this loop before adding secondary features.

---

# 4. Product Principles

## 4.1 Trust before intelligence

SafarAI must never fabricate a real-world fact.

The following must always be source-aware:

- charging station;
- charger availability;
- reservation;
- weather;
- route;
- place information;
- emergency information;
- safety advisory.

Unknown information must remain:

```text
UNKNOWN
```

rather than being guessed.

## 4.2 Deterministic systems own numerical truth

Code/domain engines calculate:

- distance;
- route;
- ETA;
- energy;
- SOC;
- charger reachability;
- connector compatibility;
- charging time.

AI explains and personalizes these results.

## 4.3 AI is optional

If the LLM is unavailable, the core trip must remain usable.

## 4.4 Live means genuinely live

A UI must not label cached or stale information as live.

## 4.5 Progressive experience

Users should receive useful information as soon as each subsystem is ready.

## 4.6 Demo data is never production truth

Seeded or synthetic records are allowed only in development/demo environments and must be clearly separated.

---

# 5. Target Users

## 5.1 EV Roadtripper

Needs:

- realistic range estimate;
- charging stops;
- compatible connectors;
- charger power;
- availability where supported;
- charging duration;
- battery-health guidance.

Primary success metric:

> Can the traveler confidently complete the route without unexpected charging uncertainty?

## 5.2 Scenic / Petrol Roadtripper

Needs:

- scenic routes;
- local food;
- viewpoints;
- stays;
- attractions;
- weather-aware scheduling;
- road-trip convenience.

## 5.3 Family Traveler

Needs:

- predictable stops;
- food;
- toilets;
- stays;
- weather alternatives;
- safety information.

## 5.4 Solo Traveler

Needs:

- route confidence;
- safe stops;
- emergency information;
- scam advisories;
- live guidance.

## 5.5 Future User Types

Potential future personas:

- fleet traveler;
- corporate road traveler;
- EV fleet manager;
- charging operator;
- tourism partner.

These are outside the initial consumer product scope.

---

# 6. Product Modes

## 6.1 EV Roadtrip

Inputs:

```text
origin
destination
dates
group size
budget
preferences
vehicle
battery/SOC
connector
```

Outputs:

```text
route
energy estimate
SOC curve
charging stops
charging duration
station reliability
availability status
tourism stops
weather
safety
AI itinerary
live trip guidance
```

## 6.2 Scenic Roadtrip

Inputs:

```text
origin
destination
dates
group size
budget
interests
food preferences
travel style
```

Outputs:

```text
route
scenic alternatives
places
food
stays
weather
safety
AI itinerary
live trip guidance
expenses
journal
```

---

# 7. MVP Definition

The MVP must deliver one complete reliable loop:

```text
Create account
 ↓
Create vehicle/profile
 ↓
Enter origin/destination
 ↓
Generate route
 ↓
For EV: calculate energy
 ↓
For EV: find compatible charging stations
 ↓
Add useful places
 ↓
Show weather
 ↓
Generate itinerary
 ↓
Save trip
 ↓
Start trip
 ↓
Receive live position/progress
```

The MVP does not require every advanced feature to be complete.

---

# 8. Functional Requirements

# FR-01 — Authentication

Users must be able to:

- register;
- log in;
- refresh session;
- log out;
- view profile;
- maintain secure session state.

Requirements:

- secure password storage;
- short-lived access token;
- secure refresh mechanism;
- authorization on protected resources.

---

# FR-02 — Traveler Profile

Users can configure:

- name;
- contact information;
- travel style;
- dietary preferences;
- preferred activities;
- budget preference.

---

# FR-03 — Vehicle Garage

EV users can store:

- make;
- model;
- variant;
- battery capacity;
- usable battery capacity;
- connector types;
- charging power;
- base consumption;
- current SOC.

Every vehicle property should have a source classification where applicable:

```text
MANUFACTURER_SPEC
USER_ENTERED
OBSERVED
ESTIMATED
```

---

# FR-04 — Trip Creation

The trip wizard must collect:

### Step 1
Journey mode.

### Step 2
Origin and destination.

### Step 3
Travel dates/duration.

### Step 4
Travelers, budget and preferences.

### Step 5
Vehicle details for EV mode.

---

# FR-05 — Route Planning

The system must provide:

- route geometry;
- distance;
- estimated duration;
- route legs;
- navigation steps;
- route alternatives.

Route alternatives may include:

```text
FASTEST
BALANCED
CHARGER_SAFE
SCENIC
```

The route provider must be abstracted behind a provider interface.

---

# FR-06 — EV Energy Planning

For EV mode, SafarAI must calculate:

- estimated energy consumption;
- segment energy;
- arrival SOC;
- minimum SOC;
- estimated range;
- confidence;
- lower/upper estimate where possible.

Inputs may include:

- battery capacity;
- vehicle consumption;
- distance;
- elevation;
- temperature;
- HVAC assumptions;
- speed;
- payload;
- regeneration assumptions.

The output must clearly be labelled as an estimate.

---

# FR-07 — Charging Discovery

SafarAI must discover charging stations from supported sources.

Potential sources:

```text
BEE
Open Charge Map
OCPI
CPO/operator APIs
curated/manual data
```

Station data must include provenance and freshness.

---

# FR-08 — Charging Compatibility

A charging recommendation must consider:

- connector compatibility;
- power requirements;
- vehicle charging limits;
- route reachability;
- battery reserve;
- detour.

A station must not be recommended solely because it is geographically nearby.

---

# FR-09 — Charging Availability

Availability states:

```text
AVAILABLE
OCCUPIED
FAULTED
OFFLINE
UNKNOWN
```

If no authoritative live data exists:

```text
UNKNOWN
```

must be shown.

---

# FR-10 — Charging Reservation

Reservations must distinguish:

```text
RESERVATION
START_SESSION
EXTERNAL_BOOKING
NONE
UNKNOWN
```

A SafarAI-local lock is not a real charger reservation.

The UI may only display a confirmed reservation after the authoritative provider confirms it.

---

# FR-11 — Charging Recommendation Ranking

Candidates should be ranked using:

- reachability;
- detour;
- power;
- reliability;
- availability confidence;
- tariff;
- amenities;
- user preferences.

---

# FR-12 — Places Discovery

Users must be able to discover:

- attractions;
- restaurants;
- dhabas;
- cafés;
- viewpoints;
- hotels;
- rest stops;
- fuel stations;
- hospitals;
- police;
- toilets.

Places should be searchable by:

- location;
- category;
- route corridor;
- preferences.

---

# FR-13 — Corridor Places

The route planner should surface relevant places around the route.

Filters can include:

```text
All
Food
Dhabas
Stays
Viewpoints
Attractions
```

Users can add a place as a waypoint.

---

# FR-14 — Weather Intelligence

SafarAI should retrieve weather forecasts along the journey.

Relevant signals:

- temperature;
- precipitation probability;
- rain;
- visibility;
- wind;
- extreme heat.

Weather can influence itinerary ordering.

---

# FR-15 — Weather-Aware Itinerary

If a forecast creates a meaningful problem, SafarAI may suggest:

```text
Outdoor attraction
→ indoor alternative
```

The system must explain the reason:

```text
"Rain probability is high between 14:00–16:00."
```

---

# FR-16 — Safety Intelligence

SafarAI may show:

- safety advisories;
- safe havens;
- emergency facilities;
- tourist scam information;
- route warnings.

Safety information must include:

- source;
- severity;
- timestamp;
- confidence;
- expiry where applicable.

SafarAI must not make absolute claims such as:

```text
"This road is completely safe."
```

---

# FR-17 — AI Itinerary

The AI may synthesize:

- route;
- charging stops;
- places;
- weather;
- safety;
- user preferences.

The output should contain:

- day;
- time;
- activity;
- location;
- estimated cost;
- reason;
- warnings.

AI output must be validated with Zod.

---

# FR-18 — AI Assistant

The assistant may answer:

- travel questions;
- trip questions;
- charger questions using current structured data;
- itinerary questions;
- language/translation questions.

It must not invent current information.

---

# FR-19 — Live Trip

Users should be able to start an active trip and see:

- current GPS position;
- route progress;
- next maneuver;
- distance to maneuver;
- ETA;
- speed;
- SOC if available;
- estimated range;
- next charging stop;
- warnings.

---

# FR-20 — GPS Position

The system should store/reconcile:

```text
latitude
longitude
accuracy
heading
speed
altitude
timestamp
source
```

Telemetry frequency must be configurable.

---

# FR-21 — Off-Route Detection

SafarAI should detect when the traveler moves significantly away from the planned route.

The system may:

```text
warn
request recalculation
automatically request reroute
```

depending on configuration.

---

# FR-22 — Re-Routing

If rerouting is triggered:

```text
current position
+
destination
+
remaining waypoints
+
EV energy state
```

should be used to create a new route.

For EV journeys, charging feasibility must be recalculated.

---

# FR-23 — SOS

Users must be able to trigger SOS.

SOS should capture:

- trip;
- user;
- current position;
- timestamp;
- emergency contacts;
- dispatch state.

States:

```text
CREATED
DISPATCHING
NOTIFIED
ACKNOWLEDGED
FAILED
CANCELLED
```

---

# FR-24 — Expenses

Users can record:

- charging;
- fuel;
- toll;
- food;
- hotel;
- parking;
- attraction;
- other.

Expenses can be split among trip participants in future iterations.

---

# FR-25 — Trip Journal

After trip completion, SafarAI should generate a trip memory containing:

- route;
- distance;
- stops;
- expenses;
- charging;
- notes;
- reviews;
- user photos if implemented.

AI can generate narrative text from stored facts.

---

# FR-26 — Reviews / Feedback

Users can review:

- charging stations;
- food stops;
- places.

Charging feedback should optionally include:

- station existed;
- charger operational;
- connector compatible;
- price accuracy;
- availability accuracy;
- waiting time.

User reports are clearly labelled as user-reported data.

---

# FR-27 — Battery Health

EV users can view:

- estimated SoH;
- degradation trend;
- projected degradation;
- fast-charging impact;
- thermal exposure;
- battery-preservation recommendations.

Battery health is an estimate, not a manufacturer diagnostic.

---

# 9. Non-Functional Requirements

## NFR-01 — Type Safety

All application code uses strict TypeScript.

## NFR-02 — Runtime Validation

All external inputs use runtime schemas.

## NFR-03 — Availability

Core trip planning should degrade gracefully when optional providers fail.

## NFR-04 — Performance

Use progressive rendering.

Targets:

```text
cached route: <2s target
fresh route: <5s target
AI itinerary: <8s target
```

These are targets, not hard guarantees.

## NFR-05 — Security

Sensitive data must be encrypted in transit and securely handled at rest.

## NFR-06 — Scalability

Backend services should remain horizontally scalable.

## NFR-07 — Observability

All critical workflows must emit logs and metrics.

## NFR-08 — Accessibility

Driving mode should use large, high-contrast controls.

## NFR-09 — Data Freshness

External live data must expose observation time/freshness.

## NFR-10 — Resilience

Provider failure must not automatically become application failure.

---

# 10. Product Data Freshness

| Data | Typical Freshness Policy |
|---|---|
| Live charger availability | 1–5 min target |
| Weather | 30–60 min |
| Station metadata | 12–24 h |
| Places metadata | 6–24 h |
| Vehicle specifications | Versioned/long-lived |
| Route | Trip-scoped + cache |
| Safety advisory | Source-defined expiry |
| GPS | Seconds |

These values are configurable and must not be treated as universal guarantees.

---

# 11. Trust & Data Provenance

Every external fact should expose:

```text
source
sourceRecordId
observedAt
fetchedAt
expiresAt
confidence
status
```

Example:

```json
{
  "status": "AVAILABLE",
  "source": "OCPI",
  "observedAt": "2026-10-05T12:10:00Z",
  "confidence": 0.93
}
```

---

# 12. Explicit Product Boundaries

SafarAI does NOT promise:

- universal live charger occupancy;
- universal charger reservations;
- universal live EV SOC;
- guaranteed traffic accuracy;
- perfect offline navigation;
- exact battery range;
- absolute safety;
- emergency dispatch without a real provider;
- fabricated charger availability.

---

# 13. Success Metrics

## Activation

- account creation;
- first trip plan;
- vehicle registration.

## Planning

- trip plans created;
- plan completion rate;
- route generation success;
- charging recommendation acceptance.

## Live Journey

- trips started;
- trip completion;
- reroute frequency;
- GPS/session stability.

## Charging

- station detail views;
- station recommendation acceptance;
- successful charging feedback;
- availability accuracy.

## AI

- itinerary acceptance;
- regeneration rate;
- AI failure rate;
- response latency;
- token cost.

## Retention

- completed trips;
- repeat trip rate;
- saved trip count.

---

# 14. Critical Product Metric

The primary product question is:

> **Can SafarAI reliably help a traveler complete a journey with fewer planning decisions and less uncertainty?**

Everything else is secondary until this works.

---

# 15. MVP Acceptance Criteria

A release candidate must pass:

### Authentication

- [ ] Register
- [ ] Login
- [ ] Refresh
- [ ] Logout
- [ ] Protected routes

### Trip

- [ ] Create trip
- [ ] Save trip
- [ ] Retrieve trip
- [ ] Update trip
- [ ] Start/complete trip

### Route

- [ ] Valid route
- [ ] Distance
- [ ] Duration
- [ ] Geometry
- [ ] Fallback
- [ ] Error handling

### EV

- [ ] Vehicle
- [ ] SOC
- [ ] Energy estimate
- [ ] Charging candidates
- [ ] Connector compatibility
- [ ] Confidence

### Tourism

- [ ] Places
- [ ] Corridor search
- [ ] Weather
- [ ] Safety

### AI

- [ ] Structured context
- [ ] Structured output
- [ ] Zod validation
- [ ] Failure fallback

### Live

- [ ] GPS
- [ ] Progress
- [ ] ETA
- [ ] Off-route detection
- [ ] Recalculation

---

# 16. Future Product Expansion

After core reliability:

- OEM vehicle integrations;
- OBD/BLE;
- richer live battery telemetry;
- charging session integrations;
- payments;
- deeper hotel inventory;
- booking partnerships;
- voice-first navigation;
- mobile native applications;
- fleet features;
- international expansion.

These should not become MVP blockers.

---

# 17. Product Decision

SafarAI's competitive advantage is not:

> "It has AI."

It is:

> **It combines deterministic journey intelligence, EV energy reasoning, real charging data, tourism context, and AI into one journey workflow.**

AI is the interface layer over trustworthy systems.
