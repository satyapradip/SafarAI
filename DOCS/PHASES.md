# SafarAI — Master Development Phases

For the implementation at `87aaab8` start with the [current handoff](#current-handoff). The phased requirements below describe delivery goals. A phase number alone does not establish release status.


**Document Version:** 3.0.0  
**Status:** Master Implementation Roadmap  
**Audience:** Developers, AI coding agents, QA, DevOps, product owner  
**Architecture:** `DOCS/ARCHITECTURE.md` v3.0.0  
**PRD:** `DOCS/PRD.md` v3.0.0

---

# 0. Purpose

This document defines the order in which SafarAI should be built.

The roadmap is intentionally dependency-driven.

A later phase must not bypass a required foundation simply to make the UI look complete.

The guiding rule is:

> **Build the smallest real vertical slice first, then expand it without creating architectural debt.**

---

# 1. Phase Map

```text
PHASE 0  → Architecture + Repository Foundation
PHASE 1  → Database + Shared Contracts
PHASE 2  → Authentication + Traveler + Vehicle
PHASE 3  → Route Engine
PHASE 4  → EV Energy + Battery Intelligence
PHASE 5  → Charging Data Platform
PHASE 6  → Charging Planner
PHASE 7  → Places + Tourism
PHASE 8  → Weather + Safety
PHASE 9  → Trip Itinerary + AI
PHASE 10 → Live Trip Guidance
PHASE 11 → SOS + Expenses + Journal
PHASE 12 → Production Hardening
PHASE 13 → Real-World Pilot
PHASE 14 → Scale + Advanced Integrations
```

---

# 2. Completion Rule

A phase is not complete because:

```text
UI exists
```

or:

```text
unit tests pass
```

A phase is complete only when:

```text
Implementation
+
Validation
+
Error handling
+
Tests
+
Observability
+
Documentation
```

are complete for that phase.

---

# 3. Phase 0 — Architecture & Repository Foundation

## Goal

Create the clean technical foundation.

## Deliverables

```text
pnpm workspace
Turborepo
frontend
backend
packages/types
packages/config
DOCS
```

## Engineering

- strict TypeScript;
- ESLint;
- Prettier;
- shared tsconfig;
- environment configuration;
- development scripts;
- build pipeline.

## Acceptance Criteria

- [ ] `pnpm install`
- [ ] frontend builds
- [ ] backend builds
- [ ] shared package builds
- [ ] lint passes
- [ ] typecheck passes
- [ ] turbo pipeline works
- [ ] no secret committed

## Exit condition

The repository can be cloned and started by another developer with documented setup steps.

---

# 4. Phase 1 — Database + Shared Contracts

## Goal

Create the persistence and type foundation.

## Database

Install/configure:

```text
PostgreSQL
PostGIS
Prisma
```

## Initial entities

```text
User
Session
Vehicle
Trip
Route
Place
ChargingStation
StationConnector
StationAvailability
```

## Spatial

Implement:

```text
latitude
longitude
location geography(Point,4326)
GiST index
```

## Shared types

Create Zod schemas for:

```text
Auth
User
Vehicle
Trip
Route
Station
Place
Weather
Safety
API response
```

## Acceptance Criteria

- [ ] Prisma schema
- [ ] migration
- [ ] PostGIS enabled
- [ ] spatial query tested
- [ ] shared Zod package
- [ ] API envelope
- [ ] repository pattern
- [ ] integration tests

---

# 5. Phase 2 — Authentication + Traveler + Vehicle

## Goal

Create a real consumer identity system.

## Build

```text
register
login
refresh
logout
me
profile
vehicle CRUD
```

## Security

- password hashing;
- secure refresh tokens;
- access token;
- authorization middleware;
- ownership checks.

## UI

```text
/login
/register
/profile
```

## Acceptance Criteria

- [ ] unauthorized users blocked
- [ ] users cannot access another user's trip/vehicle
- [ ] refresh rotation works
- [ ] logout invalidates session
- [ ] rate limits exist
- [ ] auth tests pass

---

# 6. Phase 3 — Route Engine

## Goal

Build reliable route planning independently of EV logic.

## Architecture

```text
RouteService
  ↓
RoutingProvider interface
  ↓
Primary provider
  ↓
Fallback provider
  ↓
Cache
```

## Build

- route request schema;
- route provider abstraction;
- primary provider adapter;
- fallback provider;
- route normalization;
- route persistence;
- Redis cache;
- route alternatives.

## Outputs

```text
geometry
distance
duration
legs
steps
bounds
provider
freshness
```

## Acceptance Criteria

- [ ] route generated
- [ ] route persisted
- [ ] cache hit works
- [ ] provider timeout handled
- [ ] fallback works
- [ ] invalid provider response rejected
- [ ] route API tested

---

# 7. Phase 4 — EV Energy + Battery Intelligence

## Goal

Make SafarAI's EV engine useful and explainable.

## Build

### Energy

- RangePredictor;
- segment energy;
- elevation adjustment;
- weather adjustment;
- HVAC adjustment;
- reserve;
- confidence interval.

### Battery

- SoH estimator;
- degradation trend;
- battery-health dashboard;
- preservation recommendations.

## Important

Do not let the LLM calculate these values.

## Acceptance Criteria

- [ ] deterministic tests
- [ ] known test scenarios
- [ ] uphill scenario
- [ ] temperature scenario
- [ ] low-SOC scenario
- [ ] charging reserve scenario
- [ ] uncertainty represented
- [ ] explanation available

---

# 8. Phase 5 — Charging Data Platform

## Goal

Replace static/synthetic charger assumptions with a real provider architecture.

## Build provider adapters

Initial candidates:

```text
BEE
Open Charge Map
OCPI
CPO/operator APIs when credentials/data are available
```

## Data pipeline

```text
Fetch
 ↓
Schema validation
 ↓
Normalize
 ↓
Deduplicate
 ↓
Quality checks
 ↓
Provenance
 ↓
PostgreSQL
 ↓
Redis
```

## Station fields

- provider;
- provider ID;
- coordinates;
- connector;
- power;
- tariff if available;
- amenities;
- source timestamp;
- freshness;
- reliability.

## Availability

```text
AVAILABLE
OCCUPIED
FAULTED
OFFLINE
UNKNOWN
```

## Acceptance Criteria

- [ ] no fabricated production stations
- [ ] provider source stored
- [ ] source timestamps stored
- [ ] duplicate handling
- [ ] PostGIS search
- [ ] stale data detected
- [ ] unknown state supported
- [ ] ingestion tests

---

# 9. Phase 6 — Charging Planner

## Goal

Turn charger data into route-aware charging decisions.

## Pipeline

```text
Route
 ↓
Energy profile
 ↓
Candidate stations
 ↓
Reachability
 ↓
Connector filter
 ↓
Detour calculation
 ↓
Power
 ↓
Reliability
 ↓
Availability confidence
 ↓
Ranking
```

## Build

- charger candidate generation;
- reachability;
- reserve;
- target SOC;
- charge-time estimate;
- multi-stop insertion;
- ranking;
- station explanation.

## Acceptance Criteria

- [ ] incompatible charger rejected
- [ ] unreachable charger rejected
- [ ] reserve respected
- [ ] detour calculated
- [ ] multiple candidates ranked
- [ ] stale availability downgraded
- [ ] no station scenario handled

---

# 10. Phase 7 — Places + Tourism

## Goal

Build the general road-trip discovery engine.

## Categories

```text
ATTRACTION
RESTAURANT
DHABA
CAFE
VIEWPOINT
HOTEL
REST_STOP
FUEL
HOSPITAL
POLICE
TOILET
```

## Build

- places provider abstraction;
- search;
- nearby;
- corridor search;
- category filtering;
- preference ranking;
- waypoint insertion.

## Acceptance Criteria

- [ ] nearby places
- [ ] corridor places
- [ ] category filter
- [ ] PostGIS ranking
- [ ] place freshness
- [ ] provider failure handling

---

# 11. Phase 8 — Weather + Safety

## Goal

Add contextual intelligence to the route.

## Weather

Build:

```text
weather provider interface
forecast normalization
corridor sampling
weather cache
weather snapshots
```

## Safety

Build:

```text
safety advisory
safe haven
scam information
emergency information
source tracking
expiry
confidence
```

## Acceptance Criteria

- [ ] forecast displayed
- [ ] route corridor weather
- [ ] stale weather state
- [ ] safety source
- [ ] safety timestamp
- [ ] advisory expiry
- [ ] unknown safety state

---

# 12. Phase 9 — Trip Itinerary + AI

## Goal

Turn structured travel facts into a useful trip plan.

## Deterministic preparation

Generate:

```text
route facts
energy facts
charging facts
place facts
weather facts
safety facts
user preferences
```

## AI

Use AI only after deterministic facts are available.

## Pipeline

```text
Facts
 ↓
Structured AI Context
 ↓
LLM
 ↓
JSON
 ↓
Zod
 ↓
Business validation
 ↓
Trip itinerary
```

## Build

- trip days;
- itinerary items;
- AI prompt orchestration;
- structured response;
- RAG;
- weather reorder;
- regeneration;
- fallback without AI.

## Acceptance Criteria

- [ ] itinerary generated
- [ ] output schema validated
- [ ] invalid AI output rejected
- [ ] AI failure handled
- [ ] no fabricated station
- [ ] no fabricated weather
- [ ] itinerary persisted

---

# 13. Phase 10 — Live Trip Guidance

## Goal

Turn a saved plan into an active journey.

## Build

```text
GPS
 ↓
position normalization
 ↓
route matching
 ↓
progress
 ↓
ETA
 ↓
off-route detection
 ↓
reroute
```

## Realtime

Implement Socket.IO:

```text
trip:{tripId}
```

Events:

```text
position.updated
route.updated
soc.updated
warning.created
eta.updated
```

## HUD

Display:

- next maneuver;
- distance;
- speed;
- SOC;
- range;
- next charger;
- ETA;
- warning.

## Acceptance Criteria

- [ ] active trip
- [ ] GPS updates
- [ ] position shown
- [ ] route progress
- [ ] ETA
- [ ] off-route detection
- [ ] reroute
- [ ] socket reconnect
- [ ] REST recovery

---

# 14. Phase 11 — SOS + Expenses + Journal

## SOS

Build:

```text
create
dispatch
status
cancel
helplines
```

States:

```text
CREATED
DISPATCHING
NOTIFIED
ACKNOWLEDGED
FAILED
CANCELLED
```

## Expenses

Build:

```text
add
edit
delete
list
summary
```

## Journal

Build:

```text
trip completion
trip summary
route summary
charging summary
expense summary
AI story
reviews
```

## Acceptance Criteria

- [ ] SOS lifecycle
- [ ] provider result persisted
- [ ] expense persistence
- [ ] journal generated from real facts
- [ ] no fabricated numbers

---

# 15. Phase 12 — Production Hardening

This phase is mandatory.

## Current handoff

The [local verification record](ENGINEERING/06-testing-evidence.md) covers the frozen workspace at `87aaab8`. It separates passing checks from database-backed tests that need isolated infrastructure.

1. Record the candidate commit and run [CI](../.github/workflows/ci.yml) including the disposable PostGIS job. Verify a clean install and upgrade through `0007_password_recovery`.
2. Verify owner scope, garage writes, hold concurrency, lifecycle conflicts, session idle expiry, recovery mail and persistence across restart.
3. Test both station discovery modes on a known corridor, inspect failed sources and connector uncertainty, then exercise an approved bounded sync. Record configuration and actual responses separately.
4. Follow [hosted checks](ENGINEERING/07-mvp-and-release.md) for HTTPS, API path forwarding, cookies, sockets and failure handling. Verify accessibility, backup recovery and the privacy request workflow before a pilot.

## 12.1 Security

- [ ] OWASP review
- [ ] IDOR tests
- [ ] auth abuse tests
- [ ] rate limiting
- [ ] CORS
- [ ] CSP/security headers
- [ ] secret audit
- [ ] dependency audit

## 12.2 Provider resilience

- [ ] timeouts
- [ ] retry policy
- [ ] exponential backoff
- [ ] circuit breakers
- [ ] provider health
- [ ] fallback
- [ ] stale-cache behavior

## 12.3 Observability

- [ ] structured logs
- [ ] request IDs
- [ ] metrics
- [ ] provider latency
- [ ] provider failures
- [ ] charging freshness
- [ ] energy prediction error
- [ ] AI failures
- [ ] socket health
- [ ] SOS health

## 12.4 Performance

- [ ] API load test
- [ ] database indexes
- [ ] Redis hit-rate analysis
- [ ] PostGIS benchmark
- [ ] frontend bundle analysis
- [ ] map performance
- [ ] socket load test

---

# 16. Phase 13 — Real-World Pilot

Do not immediately launch to thousands of users.

## Stage A — 10 Trips

Focus:

- route correctness;
- charger existence;
- station quality;
- SOC estimate;
- GPS.

## Stage B — 50 Trips

Focus:

- provider reliability;
- false charger availability;
- rerouting;
- itinerary usefulness.

## Stage C — 100 Trips

Focus:

- repeated patterns;
- charging recommendation acceptance;
- prediction error;
- UX.

## Stage D — 500+ Trips

Focus:

- scalability;
- source quality;
- retention;
- operational cost.

---

# 17. Phase 14 — Scale + Advanced Integrations

Only after real-world validation.

Potential work:

```text
OEM APIs
OBD/BLE
charging payments
charging session APIs
reservation partnerships
hotel inventory
restaurant inventory
voice-first navigation
native mobile app
fleet platform
international maps/providers
advanced personalization
```

---

# 18. Feature Dependency Matrix

| Feature | Depends On |
|---|---|
| Login | Phase 2 |
| Vehicle | Phase 2 |
| Route | Phase 3 |
| EV Range | Phase 4 |
| Battery Health | Phase 4 |
| Charger Search | Phase 5 |
| Charger Ranking | Phase 6 |
| Places | Phase 7 |
| Weather | Phase 8 |
| Safety | Phase 8 |
| AI Itinerary | Phase 9 |
| Live HUD | Phase 10 |
| SOS | Phase 11 |
| Expenses | Phase 11 |
| Journal | Phase 11 |
| Production | Phase 12 |
| Real-world launch | Phase 13 |
| OEM/OBD | Phase 14 |

---

# 19. Vertical Slice Milestones

Instead of building isolated modules forever, create vertical slices.

## Slice 1 — Basic Journey

```text
User
 ↓
Trip
 ↓
Route
 ↓
Save
```

## Slice 2 — EV Journey

```text
Vehicle
 ↓
Route
 ↓
Energy
 ↓
Charging
 ↓
Trip
```

## Slice 3 — Intelligent Journey

```text
Route
+
Charging
+
Places
+
Weather
+
Safety
 ↓
AI itinerary
```

## Slice 4 — Live Journey

```text
Saved Trip
 ↓
GPS
 ↓
Progress
 ↓
Reroute
 ↓
HUD
```

## Slice 5 — Complete Journey

```text
Plan
 ↓
Drive
 ↓
Charge
 ↓
Expense
 ↓
Complete
 ↓
Journal
```

---

# 20. AI Coding Agent Workflow

For every phase:

```text
1. Read ARCHITECTURE.md
2. Read PRD.md
3. Read current PHASES.md section
4. Inspect existing repository
5. Identify existing types/services
6. Do not duplicate existing code
7. Implement smallest increment
8. Run typecheck
9. Run lint
10. Run tests
11. Run integration tests where applicable
12. Update docs
13. Report changed files
14. Report remaining limitations
```

The coding agent must not silently skip failed tests.

---

# 21. Phase Completion Template

Every phase should produce:

```text
### Implemented
- ...

### Files Changed
- ...

### Database Changes
- ...

### API Changes
- ...

### UI Changes
- ...

### Tests
- ...

### Known Limitations
- ...

### Production Readiness
- ...

### Next Phase
- ...
```

---

# 22. Testing Gates

Every phase has gates.

## Gate A — Static

```text
TypeScript
ESLint
format
```

## Gate B — Unit

```text
domain tests
utility tests
```

## Gate C — Integration

```text
database
redis
providers
API
```

## Gate D — E2E

```text
user flow
```

## Gate E — Failure

```text
provider timeout
bad response
stale data
missing data
unauthorized request
```

A feature is not considered complete if the failure gate is ignored.

---

# 23. Definition of Done

A phase is complete when:

```text
[ ] Feature implemented
[ ] Shared types updated
[ ] Zod schemas updated
[ ] Database migration complete if needed
[ ] API complete
[ ] UI complete where applicable
[ ] Loading state
[ ] Empty state
[ ] Error state
[ ] Unknown/stale state where relevant
[ ] Unit tests
[ ] Integration tests
[ ] E2E tests where applicable
[ ] Security review
[ ] Observability
[ ] Documentation
[ ] No fabricated production data
```

---

# 24. Explicitly Deferred Work

The following must not block the core MVP:

```text
OBD/BLE
OEM telemetry
full offline routing
native mobile app
fleet dashboard
payments
universal reservations
international expansion
advanced voice navigation
complex recommendation ML
```

---

# 25. Production Readiness Gate

Before calling SafarAI production-ready:

```text
Architecture
    ✓

Authentication
    ✓

Route reliability
    ✓

Energy validation
    ✓

Charging data provenance
    ✓

Charging availability accuracy
    ✓

Places
    ✓

Weather
    ✓

Safety
    ✓

AI guardrails
    ✓

Live guidance
    ✓

SOS
    ✓

Observability
    ✓

Security
    ✓

Load testing
    ✓

Real-world pilot
    ✓
```

---

# 26. Final Build Strategy

The implementation order is:

```text
FOUNDATION
   ↓
DATA + CONTRACTS
   ↓
AUTH
   ↓
ROUTE
   ↓
EV PHYSICS
   ↓
REAL CHARGING DATA
   ↓
CHARGING OPTIMIZER
   ↓
PLACES
   ↓
WEATHER + SAFETY
   ↓
AI ITINERARY
   ↓
LIVE GUIDANCE
   ↓
SOS + EXPENSES + JOURNAL
   ↓
PRODUCTION HARDENING
   ↓
REAL-WORLD PILOT
   ↓
SCALE
```

The project should not move forward by declaring all phases complete in advance.

Each phase becomes complete only after its implementation and validation gates pass.

---

# 27. Master Objective

The final product should achieve one simple outcome:

> **A traveler enters where they are going, what they are driving, what they care about, and when they are traveling. SafarAI turns that intent into a trustworthy, explainable journey plan and helps them execute it in real time.**

The architecture exists to make that promise reliable.
