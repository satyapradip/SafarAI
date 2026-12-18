# SafarAI — Master System Architecture

## Implementation at `87aaab8` · 18 December 2026

The numbered sections define the architecture and its design goals. The [runtime diagram and data model](ENGINEERING/01-system-architecture.md) describe the code at this revision. Consult the [endpoint inventory](ENGINEERING/02-api-contracts.md) before integrating. Proposed capabilities and policy targets below require implementation evidence.

| Decision | Current implementation | Design work still open |
| --- | --- | --- |
| Service boundaries | Next.js client, Express and Socket.IO in one API process, shared types and Zod | Coordinate rate limits and process-local state before adding replicas |
| Trip lifecycle | Redis intents and generated plans, PostgreSQL live and saved trips, owner checks and optimistic transitions | Device and hosted recovery tests per release |
| Stations | PostGIS directory, optional feeds, independent discovery, reviewed reports and local capacity holds | Verified operator access, live occupancy coverage and external reservations |
| Automation | Timed incident cleanup and optional leased directory sync | Dedicated workers, dispatch and distributed scheduling |
| Persistence | [Seven ordered migrations](../backend/prisma/migrations) through password recovery | Verify each environment separately |


**Version:** 3.0.0  
**Status:** Production-oriented master baseline  
**Audience:** Human developers, AI coding agents, QA, DevOps, reviewers  
**Stack:** Next.js + React + TypeScript, Express + TypeScript, PostgreSQL + PostGIS, Prisma, Redis, Socket.IO
**Modes:** EV Roadtrip + Scenic/Petrol Roadtrip

> SafarAI may estimate, recommend, rank and explain. It must never fabricate a real-world fact.

## 1. Architectural Goals

SafarAI combines two journey engines:

- **EV Journey Intelligence:** vehicle profile, battery capacity, SOC, energy prediction, elevation/weather effects, charging planning, connector compatibility, charging-time estimates, charger reliability and battery-health estimation.
- **Scenic Journey Intelligence:** route planning, scenic corridors, food, dhabas, viewpoints, stays, weather-aware itinerary ordering, safety/scam information and expenses.
- **Unified AI:** consumes validated structured facts and synthesizes itineraries, explanations, translations and conversational assistance.
- **Live Co-Pilot:** GPS position, route progress, next maneuver, ETA, SOC/range, next charger, off-route detection, rerouting, SOS and expenses.

## 2. Non-Negotiable Principles

1. Deterministic engines own route, energy, reachability and compatibility decisions.
2. LLMs never invent stations, availability, reservations, SOC, routes or emergency facts.
3. External providers are untrusted dependencies: validate, normalize, timestamp and score their data.
4. Redis is a cache/coordination layer, not the source of truth.
5. `UNKNOWN` is a valid production state.
6. Demo/synthetic records are isolated from production.
7. REST/database state remains authoritative; realtime events are notifications.
8. Every live fact carries source, observed time, freshness and confidence.
9. Core trip planning must remain usable when AI fails.
10. Never claim guarantees that an external system has not confirmed.

## 3. System Context

The diagram below is the target system. The [running components](ENGINEERING/01-system-architecture.md#runtime-boundaries) omit a standalone job worker and emergency dispatch.

```mermaid
flowchart TB
    U[Traveler]
    subgraph Client[Client]
      Web[Next.js Web/PWA]
      GPS[Browser GPS]
      Sensors[Device APIs]
    end
    subgraph Edge[Edge]
      CDN[CDN / Reverse Proxy]
      WAF[WAF / Rate Limiting]
    end
    subgraph App[SafarAI Backend]
      API[Express REST API]
      RT[Socket.IO]
      Orch[Journey Orchestrator]
      Domain[Deterministic Domain Engines]
      Providers[Provider Adapter Layer]
      AI[AI Orchestrator]
      Jobs[BullMQ Workers]
    end
    subgraph Data[Persistence]
      PG[(PostgreSQL + PostGIS)]
      R[(Redis)]
      Vector[(Vector/RAG Store)]
    end
    subgraph External[External Systems]
      Maps[Maps/Routing]
      Weather[Weather]
      Charging[Charging Networks]
      Places[Places/POI]
      LLM[LLM Provider]
    end
    U-->Web
    GPS-->Web
    Sensors-->Web
    Web-->CDN-->WAF
    WAF-->API
    WAF-->RT
    API-->Orch
    Orch-->Domain
    Orch-->Providers
    Orch-->AI
    API-->PG
    API-->R
    RT-->R
    Jobs-->R
    Jobs-->PG
    Providers-->Maps
    Providers-->Weather
    Providers-->Charging
    Providers-->Places
    AI-->LLM
    AI-->Vector
```

## 4. Monorepo

```text
/safarai
├── DOCS/
│   ├── PRD.md
│   ├── ARCHITECTURE.md
│   ├── DESIGN.md
│   ├── PAGES.md
│   ├── PHASES.md
│   ├── RULES.md
│   ├── MEMORY.md
│   └── DATA-SOURCES.md
├── frontend/
│   ├── src/app/
│   ├── src/components/
│   ├── src/hooks/
│   ├── src/lib/
│   └── src/providers/
├── backend/
│   ├── src/controllers/
│   ├── src/services/
│   ├── src/domain/
│   ├── src/repositories/
│   ├── src/providers/
│   ├── src/realtime/
│   ├── src/jobs/
│   └── prisma/
└── packages/
    ├── types/
    └── config/
```

Use pnpm + Turborepo, strict TypeScript, shared Zod schemas and shared DTOs.

## 5. Backend Layering

```text
HTTP → Middleware → Controller → Service → Domain/Provider → Repository → DB
```

- **Controller:** HTTP translation only.
- **Service:** use-case orchestration and transaction boundaries.
- **Domain:** pure deterministic business rules.
- **Repository:** Prisma and parameterized PostGIS SQL.
- **Provider adapter:** external API authentication, retries, schema validation and normalization.

The domain must never import provider SDK types.

## 6. Core Domains

```text
Identity
 ├─ User
 └─ Vehicle
Journey
 ├─ Route
 ├─ Energy
 ├─ Charging
 ├─ Places
 ├─ Weather
 ├─ Safety
 └─ Itinerary
Live Trip
 ├─ Position
 ├─ Guidance
 ├─ SOC
 ├─ Events
 └─ SOS
Post Trip
 ├─ Expenses
 ├─ Journal
 └─ Reviews
```

## 7. Route Architecture

Routing, energy and charging are separate engines.

```mermaid
flowchart LR
    Intent[Trip Intent]-->Route[Route Engine]
    Route-->Geometry[Geometry]
    Route-->Distance[Distance]
    Route-->Steps[Steps]
    Geometry-->Energy[Energy Engine]
    Distance-->Energy
    Energy-->SOC[SOC Profile]
    Geometry-->Charge[Charging Planner]
    SOC-->Charge
    Charge-->Stops[Charging Stops]
```

Provider abstraction:

```ts
interface RoutingProvider {
  calculateRoute(input: RouteRequest): Promise<RouteResult>;
}
```

The [routing service](../backend/src/services/routing.service.ts) checks a validated Redis cache entry first and then requests Ola Maps. Missing or invalid data without a usable route produces an explicit failure. The OSRM adapter is unregistered. A persisted-route fallback and route alternatives remain extensions.

Do not use fabricated/topographic geometry as real navigation.

Route result contains provider, provider route ID, geometry, distance, duration, bounds, legs, steps, source timestamp and confidence.

Proposed alternatives include `FASTEST`, `CHARGER_SAFE`, `SCENIC`, `BALANCED`.

## 8. EV Energy Engine

The `RangePredictor` is deterministic and explainable.

Inputs:

- usable battery capacity;
- current SOC;
- base consumption;
- distance;
- speed profile;
- elevation;
- temperature;
- HVAC estimate;
- payload;
- road/weather adjustment;
- regeneration assumptions.

Conceptual model:

```text
Base consumption
+ elevation work
+ speed/aerodynamic adjustment
+ HVAC adjustment
+ payload/road adjustment
- regeneration credit
= estimated energy
```

Output:

```text
energy consumed
segment consumption
arrival SOC
minimum SOC
estimated range
lower/upper bound
confidence
confidence reason
```

Planning uses configurable reserve thresholds, not a universal hard-coded 15% rule. Example defaults can be `minimumArrivalSoc=15`, `targetArrivalSoc=20`, `chargingTargetSoc=70`.

## 9. Battery Health

`SohEstimator` may use:

- battery age;
- cycles;
- DC fast charging frequency;
- thermal exposure;
- SOC dwell;
- observed usable capacity.

Output is an estimate, not a manufacturer diagnosis or warranty determination.

## 10. Charging Data Architecture

Charging has three separate concepts:

```text
Station identity
Availability
Booking/transaction capability
```

Source types:

```text
BEE
OPEN_CHARGE_MAP
OCPI
OPERATOR_API
MANUAL_VERIFIED
USER_REPORTED
```

Availability:

```text
AVAILABLE | OCCUPIED | FAULTED | OFFLINE | UNKNOWN
```

Booking capability:

```text
RESERVATION | START_SESSION | EXTERNAL_BOOKING | NONE | UNKNOWN
```

Station model:

```text
id
provider
providerStationId
name
networkName
latitude
longitude
location geography(Point,4326)
address
connectorTypes
maxPowerKw
tariff
amenities
operatingHours
source
sourceUpdatedAt
lastVerifiedAt
reliabilityScore
bookingCapability
```

Connector model:

```text
id
stationId
connectorType
powerKw
status
source
sourceUpdatedAt
```

Availability model:

```text
stationId
connectorId
status
observedAt
expiresAt
source
confidence
```

**Production rule:** never synthesize a real charger. A missing station remains missing.

A local Redis lock only prevents conflicts between SafarAI requests. It is not a reservation with a CPO. `CONFIRMED` reservation status is permitted only after authoritative provider confirmation.

## 11. Charging Provider Strategy

`POST /stations/discover` can combine local directory matches and external search results without importing every hit. It keeps plug uncertainty, source failures and route gaps visible. The optional Open Charge Map importer reconciles records separately. An OCPI Locations feed provides only the supported snapshot. The opt-in India mirror is historical. A station report awaits review.

See [source configuration](DATA-SOURCES.md), [search limits](ENGINEERING/CHARGING-DISCOVERY.md) and [hold ownership](ENGINEERING/CHARGING-HOLD-MANAGEMENT.md). Operator-backed booking requires a separate integration.

## 12. Charging Planner

The [implemented assessment](ENGINEERING/03-trip-planning.md#energy-and-uncertainty) checks reserve along the route. Missing terrain leaves formal need unknown even when the estimate warns of depletion. A suggested station must independently pass the planner's checks.

Candidate ranking considers:

1. connector compatibility;
2. reachability with reserve;
3. route detour;
4. charging power;
5. reliability;
6. availability freshness;
7. tariff;
8. amenities;
9. user preference.

Example output:

```json
{
  "stationId":"...",
  "arrivalSoc":18,
  "targetSoc":70,
  "estimatedChargeMinutes":31,
  "detourMinutes":6,
  "availability":"AVAILABLE",
  "availabilityObservedAt":"...",
  "confidence":0.86
}
```

## 13. Places

Input lookup uses server-side Ola and Photon. Optional discovery covers attractions, restaurants, lodging and hospitals. A route kilometre marker alone supplies no venue identity.

The target `Place` record includes provider, providerPlaceId, name, category, coordinates, address, rating, price tier, opening hours, amenities, tags, source timestamp and confidence.

Categories include attraction, restaurant, dhaba, cafe, viewpoint, hotel, rest stop, fuel, hospital, police and toilet.

Use PostGIS corridor/radius queries rather than downloading huge datasets into application memory.

## 14. Weather

```mermaid
flowchart LR
    Route-->Sample[Sample Corridor]
    Sample-->Provider[Weather Provider]
    Provider-->Normalize[Normalize]
    Normalize-->Cache[Redis]
    Normalize-->DB[(PostgreSQL Snapshot)]
    Cache-->Itinerary
    DB-->Itinerary
```

Weather can influence itinerary ordering, not route authority.

Open-Meteo's current public documentation states that its free API is for non-commercial use up to 10,000 calls/day and requires attribution; commercial use/higher-volume workloads use paid access or self-hosting. Therefore the weather provider must remain replaceable and the deployment/license decision must be explicit.

## 15. Safety

Safety is advisory, never an absolute guarantee.

Represent:

```text
LOWER_RISK | MODERATE | ELEVATED | UNKNOWN
```

Every advisory carries source, observedAt, severity, confidence and expiry.

Do not label a road, location or person simply as “safe” without a defined evidence basis.

## 16. AI Architecture

Mistral and Gemini provide optional wording, in that order when configured. CoPilot also has a local mode. The deterministic planner owns the schedule, energy, pricing inputs and charging facts. Unsupported output is discarded. The diagram illustrates the intended information boundary.

```mermaid
flowchart TB
    Intent[User Intent]-->Planner[Journey Planner]
    Planner-->RouteFacts[Route Facts]
    Planner-->EnergyFacts[Energy Facts]
    Planner-->ChargeFacts[Charging Facts]
    Planner-->WeatherFacts[Weather Facts]
    Planner-->PlaceFacts[Place Facts]
    Planner-->SafetyFacts[Safety Facts]
    RouteFacts-->Context[Structured AI Context]
    EnergyFacts-->Context
    ChargeFacts-->Context
    WeatherFacts-->Context
    PlaceFacts-->Context
    SafetyFacts-->Context
    Context-->Guard[AI Guardrails]
    Guard-->LLM[LLM]
    LLM-->JSON[Structured JSON]
    JSON-->Zod[Zod Validation]
    Zod-->Business[Business-rule Validation]
    Business-->UI[Itinerary]
```

AI may summarize, explain, personalize, reorder validated activities, translate and answer questions. AI may not invent operational facts.

### 16.1 AI Narrative Boundary & Grounding Invariants (DEC-055)

The AI narrative boundary enforces factual containment between Gemini generative text and the deterministic engine:

1. **Deterministic Ownership Invariant:** Backend engines strictly own route geometry, distances, durations, turn-by-turn maneuvers, charging stops, battery SOC, dates, item costs, and `day.summary`. Model outputs can never overwrite or alter these values.
2. **Measurement & Figure Containment:** AI narrative (`day.narrative`) must never state measurements, distances, durations, speeds, percentages, clock times, or currency figures (e.g., `Rs. 500`, `150-km`, `80-km/h`, `08:00 AM`). Stated figures compete with or contradict authoritative backend calculations.
3. **Operational Claim Prohibitions:** AI text must never state that a route is safe, guaranteed, or that hotel/dining reservations are confirmed.
4. **Exact Place Grounding:** Any named venue recommended in narrative must exactly match a curated corridor place (`dhabas`, `viewpoints`, `stays`) or deterministic item location using exact normalized identity matching (`normalizedAllowed.has(norm)`). Substring matching is forbidden, and geographic endpoints (cities/regions) are excluded from the allowed venue set.
5. **Safe Failure & Fallback:** If AI narrative fails boundary validation or the LLM provider fails, `day.narrative` is omitted and the UI cleanly renders the deterministic itinerary and backend-generated `day.summary`.

RAG content is data, not instructions. Treat external text as untrusted input and defend against prompt injection.

## 17. Trip Planning Flow

```mermaid
sequenceDiagram
    U->>FE: Submit Trip Intent
    FE->>API: POST /trips/plan
    API->>Route: Calculate Route
    Route-->>API: Route
    API->>Energy: Calculate Energy
    Energy-->>API: SOC Profile
    API->>Charge: Find Charging Stops
    Charge-->>API: Candidates
    API->>Places: Corridor Places
    Places-->>API: Ranked Places
    API->>Weather: Forecast
    Weather-->>API: Weather
    API->>Safety: Safety Signals
    Safety-->>API: Advisories
    API->>AI: Synthesize
    AI-->>API: Structured Itinerary
    API->>DB: Persist
    API-->>FE: Progressive Result
```

Core result must be usable even if AI fails.

## 18. Live Trip

The shipped feature is authenticated location tracking and trip lifecycle management. The following guidance diagram describes a target. See [live synchronization](ENGINEERING/02-api-contracts.md#live-synchronization) for the current inputs and events.

```mermaid
flowchart TB
    GPS[GPS]-->Position[Position Normalizer]
    Position-->Match[Route Matching]
    Match-->Progress[Route Progress]
    Progress-->Maneuver[Next Maneuver]
    Progress-->ETA[ETA]
    Progress-->OffRoute[Off Route]
    OffRoute-->Reroute{Reroute?}
    Reroute-->|Yes|Route[Routing Provider]
    Route-->Progress
    Position-->Telemetry[Trip Telemetry]
    Telemetry-->Redis[(Redis)]
    Telemetry-->DB[(PostgreSQL)]
    Redis-->Socket[Socket.IO]
    Socket-->HUD[Live HUD]
```

HUD priority: next maneuver, distance, speed, SOC, range, next charger, ETA, SOS.

Position model:

```text
tripId
latitude
longitude
accuracyMeters
heading
speedKph
altitudeMeters
timestamp
source
```

GPS sampling must be configurable and adaptive. When GPS is unavailable, show last-known position and age; never silently present a dead-reckoned point as GPS truth.

Implementation status (DEC-068, 2026-11-02): the trip lifecycle and position ingestion exist (`POST /trips/live`,
`POST /trips/:id/transition`, `POST /trips/:id/location`, `GET /trips/:id/live`) on the single `Trip` model (migration
`0003_live_trip`). Only the latest position is persisted on the trip row (no history) and it is cleared when the trip
ends. Route matching, progress, maneuvers, ETA, off-route and rerouting are not implemented; telemetry is not
integrated, so SOC is not live.

## 19. Realtime

Connect Socket.IO to the API. Pass the access token in the handshake auth payload. Subscribe through `trip:join` and `trip:leave`. Owner-scoped rooms deliver `trip:state` and `trip:location`. After a disconnect, read the REST snapshot before making another transition. The `station:occupancy_changed` notification can prompt a refetch. It cannot establish a physical bay guarantee. See the [live contract](../packages/types/src/trip/live.ts).

## 20. SOS

**Proposed dispatch integration.** The following sequence and states require an external emergency partner. The application currently records a private incident only.

```mermaid
sequenceDiagram
    U->>FE: Hold SOS
    FE->>API: POST /sos
    API->>DB: Create SOS
    API->>Q: Queue Dispatch
    API->>RT: Status Event
    Q->>Provider: Attempt Notification
    Provider-->>Q: Result
    Q->>DB: Update Status
    Q->>RT: Result Event
```

States:

```text
CREATED | DISPATCHING | NOTIFIED | ACKNOWLEDGED | FAILED | CANCELLED
```

Never claim emergency dispatch unless the configured provider confirms it.

Current implementation uses the private `sos_incidents` table. The owner can read a record for 24 hours. The backend periodically deletes expired rows in bounded batches. A saved record contains the submitted coordinates and timestamps and reports `NOT_CONNECTED`. The dispatch sequence above requires a future provider integration.

## Current account privacy and saved trip records

Migration `0006_trip_records_and_privacy` adds an owner-linked expense table, an optional journal note and completion vehicle mode on saved trips, and a deletion-request timestamp on accounts. Saved expenses reference the trip with cascading deletion. Expense reads and deletes also scope the related trip by the account. Legacy intent expenses remain temporary. The recorded-metrics summary reads durable trip values and current saved expenses. Preview assumptions stay separate from recorded input.

Profile can submit and check a deletion request. The first request timestamp is preserved. Account removal requires a reviewed operator process for identity, sessions, related records and backups. The account remains usable while the request is awaiting review.

## 21. Database

The [Prisma schema](../backend/prisma/schema.prisma) at `87aaab8` declares 18 models. Check [migration SQL](../backend/prisma/migrations) for spatial columns, indexes and constraints.

| Area | Declared models |
| --- | --- |
| Identity and vehicles | `Fleet`, `User`, `Session`, `Vehicle`, `BatteryHealthLog` |
| Planning and records | `Route`, `Place`, `Trip`, `TripExpense` |
| Directory and local holds | `ChargingStation`, `StationConnector`, `StationAvailability`, `ChargingSession`, `StationReview` |
| Incidents | `SosRequest`, `SosIncident` |
| Import and review | `ProviderSyncScan`, `StationQuarantineRecord` |

The active private incident API uses `SosIncident`. The journal is stored on the trip. A model declaration alone does not expose a public API.

**Target entities for design discussions.** Some of the concepts below are fields or transient calculations today.

```text
User
Session
Vehicle
Trip
TripParticipant
TripDay
Route
RouteSegment
RouteStep
TripEvent
TripPosition
EnergyEstimate
BatterySnapshot
ChargingProvider
ChargingStation
StationConnector
StationAvailability
ChargingReservation
ChargingSession
Place
PlaceSource
ItineraryItem
WeatherSnapshot
SafetyAdvisory
EmergencyContact
SOSRequest
Expense
ExpenseSplit
TripJournal
TripReview
ProviderSyncLog
DataQualityRecord
AIInteraction
AIUsage
```

Spatial pattern:

```text
latitude + longitude
location geography(Point,4326)
GiST index
```

Use Prisma for normal relations and parameterized raw SQL for PostGIS operations.

Do not promise a universal fixed query latency such as `<50ms`; benchmark the real deployment.

## 22. API Contract

The [mounted contract](ENGINEERING/02-api-contracts.md) lists all 65 method and path pairs relative to `/api/v1`. Both trip and expense routers mount under `/trips`. New planning uses `POST /trips/intent` followed by route and discovery calls. Live state changes use `POST /trips/:tripId/transition`. The completion endpoint records measurements.

The common response shape below illustrates application endpoints. Health and certain direct responses use their own shapes.

```ts
interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: {
    code: string;
    message: string;
    details?: Record<string, string[]>;
  };
  meta: { requestId: string; timestamp: string };
}
```

## 23. Validation

All HTTP, provider and AI input is validated with Zod. TypeScript types are not runtime validation.

Validation chain:

```text
HTTP → Zod → Application Rules → Domain Invariants → DB Constraints
```

## 24. Cache

The current route TTL is capped at 1,800 seconds. Intent and itinerary keys expire after 24 hours. Other values below are design targets.

| Data | TTL target |
|---|---:|
| Route | 5–30 min |
| Place metadata | 6–24 h |
| Station metadata | 12–24 h |
| Live availability | 1–5 min |
| Weather | 30–60 min |
| Vehicle specs | long-lived/versioned |
| Live position | seconds |
| AI itinerary | trip-scoped |

These are cache policies, not freshness guarantees.

Example keys:

```text
route:v1:{provider}:{hash}
weather:v1:{lat}:{lng}:{date}
station:v1:{stationId}
availability:v1:{stationId}
places:v1:{geo}:{category}:{filtersHash}
trip:v1:{tripId}
```

## 25. Background Jobs

The [API entry point](../backend/src/index.ts) starts incident cleanup and can start the [directory scheduler](../backend/src/jobs/charging-schedule.ts). With `CHARGING_SYNC_ENABLED=true`, a bounded Open Charge Map import runs on startup and at 15-minute intervals. The CLI uses the same shared Redis lease. Sleeping API hosts can miss timer ticks.

BullMQ is declared as a dependency. The current sync runs on a timer. Queue workers, retries with dead letters, forecast refresh and emergency delivery are future design work.

## 26. Provider Adapter Rules

Every adapter must implement:

```text
request
provider authentication
timeout
retry policy
schema validation
normalization
provenance
quality status
metrics
```

Transient failures may retry with exponential backoff + jitter. Do not retry invalid credentials or malformed requests.

Use circuit breakers:

```text
CLOSED → OPEN → HALF_OPEN
```

## 27. Data Provenance

Every provider-derived record should retain:

```text
sourceType
sourceName
sourceRecordId
fetchedAt
observedAt
expiresAt
confidence
rawPayloadHash
```

Quality states:

```text
FRESH | STALE | EXPIRED | UNKNOWN | CONFLICTING | UNAVAILABLE
```

## 28. Charging Conflict Resolution

Retain multiple observations. Do not overwrite one source with another without provenance.

Typical authority order for live operational data:

```text
CPO/OCPI live
> Operator API
> official registry
> curated/manual
> community source
```

The exact ranking is configurable by field and provider.

## 29. Authentication

The [24-hour idle cap](../backend/src/services/session-idle.ts) applies to access and refresh. The refresh cookie is scoped to `/api/v1/auth`. Migration `0007_password_recovery` adds password recovery storage. Check [failure and security handling](ENGINEERING/05-failure-and-security.md).

Use short-lived access tokens and rotated httpOnly Secure SameSite refresh tokens. Keep token state server-side where necessary. Never store refresh tokens in localStorage.

The frontend API client must implement one single-flight refresh queue so concurrent 401 responses do not trigger multiple refresh requests.

## 30. Authorization

Current consumer role:

```text
TRAVELER
```

Every trip, vehicle, expense, journal and SOS read/write must verify ownership.

Do not add B2B roles until the product requires them.

## 31. Security

Required:

- Helmet;
- CORS allowlist;
- request limits;
- rate limiting;
- parameterized SQL;
- password hashing;
- secure cookies;
- CSRF strategy where applicable;
- secret management;
- audit logging;
- PII minimization.

Never log passwords, access tokens, refresh tokens or authorization headers.

## 32. Rate Limits

Current quotas use process-local counters. Multiple replicas need a coordinated budget. Separate quotas apply to the following areas.

```text
auth
trip planning
routing
places
AI
SOS
telemetry
```

Protect provider quotas with server-side request budgets and caching.

## 33. Failure Strategy

The following is a design pattern. Each adapter has its own recovery behaviour. Use the [implemented failure matrix](ENGINEERING/05-failure-and-security.md) for incident response.

```text
Provider timeout
 → retry if transient
 → fallback provider
 → cache
 → stale data with explicit status
 → graceful failure
```

AI failure must not break route, energy or charging planning.

Redis failure should degrade to PostgreSQL where feasible. Socket failure must degrade to REST synchronization.

## 34. Observability

Every request has:

```text
requestId
traceId
userId when authenticated
provider
latency
status
errorCode
```

Metrics:

```text
route.success_rate
route.latency
route.fallback_rate
station.freshness
station.availability_accuracy
energy.prediction_error
trip.plan.latency
ai.latency
ai.validation_failure_rate
socket.connections
sos.dispatch.success_rate
```

Use structured logging rather than production `console.log`.

## 35. Performance

Use progressive rendering rather than unrealistic end-to-end guarantees.

Targets:

```text
cached route: <2s target
fresh route: <5s target
AI itinerary: <8s target
```

These are engineering targets, not guarantees because provider latency is outside SafarAI's control.

## 36. Frontend Architecture

Use Next.js App Router, React Server Components by default, client islands for maps/GPS/WebSocket/forms/audio, TanStack Query for server state, React Hook Form + Zod for forms and a typed API client.

Driving HUD is intentionally simpler than planning UI:

```text
Planning = rich / exploratory
Driving = minimal / high contrast / large controls
```

Core routes:

```text
/
/login
/register
/trips/plan
/routes/planner
/dashboard
/trips
/trips/:id
/trips/:id/live
/trips/:id/journal
/stations
/stations/:id
/battery
/profile
```

## 37. Trip State Machine

The diagram shows the domain lifecycle. Public transition requests accept only `ACTIVE`, `PAUSED`, `COMPLETED` or `CANCELLED` subject to the current state and version. A plan intent is temporary.

```mermaid
stateDiagram-v2
    [*] --> DRAFT
    DRAFT --> PLANNING
    PLANNING --> PLANNED
    PLANNING --> DRAFT
    PLANNED --> ACTIVE
    ACTIVE --> PAUSED
    PAUSED --> ACTIVE
    ACTIVE --> COMPLETED
    DRAFT --> CANCELLED
    PLANNED --> CANCELLED
    PAUSED --> CANCELLED
```

## 38. Reservation State Machine

The diagram describes future operator-backed booking. The [current hold](ENGINEERING/CHARGING-HOLD-MANAGEMENT.md) is a local `ChargingSession` with capacity and ownership checks.

```mermaid
stateDiagram-v2
    [*] --> REQUESTED
    REQUESTED --> PENDING_PROVIDER
    PENDING_PROVIDER --> CONFIRMED
    PENDING_PROVIDER --> FAILED
    CONFIRMED --> CANCELLED
    CONFIRMED --> EXPIRED
    CONFIRMED --> COMPLETED
```

`CONFIRMED` means provider confirmation. A local Redis lock is only a temporary internal hold.

## 39. Station Availability State Machine

This is the target availability model. Discovery exposes `UNKNOWN`, `AVAILABLE`, `OCCUPIED` or `OUT_OF_SERVICE` alongside observation timestamps when supplied.

```mermaid
stateDiagram-v2
    [*] --> UNKNOWN
    UNKNOWN --> AVAILABLE
    UNKNOWN --> OCCUPIED
    UNKNOWN --> OFFLINE
    UNKNOWN --> FAULTED
    AVAILABLE --> OCCUPIED
    AVAILABLE --> FAULTED
    AVAILABLE --> OFFLINE
    AVAILABLE --> UNKNOWN
    OCCUPIED --> AVAILABLE
    OCCUPIED --> UNKNOWN
    OFFLINE --> AVAILABLE
    FAULTED --> AVAILABLE
```

## 40. Offline Strategy

Cache the active trip, route geometry, essential itinerary, charging candidates and critical safety data. Do not initially promise complete offline routing, universal offline maps or perfect dead reckoning.

## 41. Expenses and Journal

Expenses are normal application data; AI is optional.

Categories:

```text
CHARGING | FUEL | TOLL | FOOD | HOTEL | PARKING | ATTRACTION | OTHER
```

Journal is produced from persisted route, visited places, charging sessions, expenses and user notes. AI may write the narrative but cannot invent numerical facts.

## 42. Deployment

The hosted configuration pairs Vercel and Render with PostgreSQL/PostGIS and Redis. The [release guide](ENGINEERING/07-mvp-and-release.md) covers same-origin API paths and socket settings. The following target adds a dedicated worker.

```mermaid
flowchart TB
    CDN[CDN/Edge]-->FE[Next.js]
    CDN-->API[Express Container]
    API-->PG[(Managed PostgreSQL)]
    API-->Redis[(Managed Redis)]
    Worker[BullMQ Worker]-->Redis
    Worker-->PG
    API-->Providers[External Providers]
    Worker-->Providers
```

Keep the application stateless so API and worker replicas can scale horizontally.

## 43. Environment

```text
development
staging
production
```

The [server schema](../backend/src/config/index.ts) validates runtime configuration. Use `DATABASE_URL`, `REDIS_URL`, distinct `JWT_SECRET` and `JWT_REFRESH_SECRET`, and `CORS_ORIGIN`. Reserve direct migration access for migration tooling. Use [the source matrix](DATA-SOURCES.md) to configure optional services. The browser reads public API and Socket.IO locations. Never supply provider credentials to the browser.

## 44. Testing

### Unit

RangePredictor, SoHEstimator, charging optimizer, route scoring, safety scoring, place ranking, state machines.

### Integration

Postgres, PostGIS, Redis, repositories, provider adapters and API contracts.

### E2E

```text
register → login → vehicle → trip → route → energy → charger → itinerary → live → SOS → complete → journal
```

### Security

Test expired tokens, refresh replay, IDOR, SQL injection, provider abuse, socket auth, SOS abuse and prompt injection.

## 45. AI Coding-Agent Rules

1. Never invent provider endpoints.
2. Never invent credentials.
3. Never silently invent DB fields.
4. Search shared types before creating new types.
5. Reuse Zod schemas.
6. Controllers contain no business logic.
7. Frontend never calls private provider APIs.
8. Never put secrets in frontend code.
9. Never use random data in production.
10. Never fabricate live data.
11. Add tests for every domain rule.
12. Add failure states.
13. Preserve the API envelope.
14. Add logs/metrics for external calls.
15. Update architecture docs when boundaries change.

## 46. Human Developer Checklist

Before coding:

- What domain owns this?
- What is the source of truth?
- Is the data static, cached, estimated or live?
- What happens when the provider fails?
- What happens when data is stale?
- Can the feature work without AI?
- What must be persisted?

Before merge:

- unit tests;
- integration test;
- authorization;
- loading/empty/error states;
- observability;
- migration;
- documentation.

## 47. Feature Definition of Done

```text
[ ] domain model
[ ] shared type
[ ] Zod schema
[ ] controller
[ ] service
[ ] repository
[ ] provider adapter if required
[ ] failure strategy
[ ] tests
[ ] logging
[ ] metrics
[ ] authorization
[ ] UI loading state
[ ] UI empty state
[ ] UI error state
[ ] stale/unknown state where relevant
[ ] documentation
```

## 48. Architecture Invariants

```text
Frontend never calls private provider APIs.
LLM never owns deterministic truth.
Unknown data remains unknown.
Production never uses fabricated real-world records.
Every provider response is validated.
Every live fact has freshness metadata.
REST/database state is authoritative over realtime.
Transactions never wait unnecessarily on external APIs.
Every protected resource checks ownership.
AI failure cannot destroy core trip planning.
```

## 49. Implementation Dependency Graph

```mermaid
flowchart TD
    Foundation[Monorepo + Config]-->Types[Shared Types + Zod]
    Foundation-->DB[Postgres + Prisma + PostGIS]
    Foundation-->Redis[Redis]
    Types-->Auth[Auth]
    DB-->Auth
    Redis-->Auth
    Auth-->User[User + Vehicle]
    User-->Trip[Trip Core]
    Providers[Provider Layer]-->Route[Routing]
    Providers-->Weather[Weather]
    Providers-->Charging[Charging]
    Providers-->Places[Places]
    Trip-->Route
    User-->Energy[Energy]
    Route-->Energy
    Energy-->Charging
    Route-->Places
    Weather-->Itinerary[Itinerary]
    Places-->Itinerary
    Charging-->Itinerary
    Energy-->Itinerary
    Safety[Safety]-->Itinerary
    Itinerary-->AI[AI Synthesis]
    Trip-->Live[Live Trip]
    Live-->SOS[SOS]
    Live-->Expenses[Expenses]
    Trip-->Journal[Journal]
```

## 50. Recommended Build Order

1. Monorepo/config/shared types.
2. PostgreSQL/PostGIS/Prisma/Redis.
3. Authentication.
4. User + vehicle.
5. Routing provider abstraction.
6. Route persistence/cache.
7. Deterministic energy engine.
8. Charging ingestion/normalization.
9. PostGIS station search.
10. Charging optimizer.
11. Places.
12. Weather.
13. Safety.
14. Itinerary.
15. AI synthesis.
16. GPS/live guidance.
17. Socket.IO.
18. SOS.
19. Expenses.
20. Journal/reviews.
21. Observability/security/load testing.
22. Real-world pilot validation.

## 51. Real-World Validation

Passing unit tests does not prove external-data reliability.

Pilot in stages:

```text
10 internal trips
→ 50 controlled trips
→ 100 real trips
→ 500+ real trips
```

Measure route failures, charger false positives, SOC prediction error, reroute rate, provider uptime, trip completion and user acceptance of charging recommendations.

## 52. What SafarAI Must Never Claim

Never display:

- guaranteed charger availability without authoritative confirmation;
- guaranteed reservation without provider confirmation;
- real-time when the observation is stale;
- verified station without defined verification criteria;
- live SOC when it is only estimated;
- absolute road safety;
- emergency dispatch without provider confirmation;
- exact battery range when it is a prediction;
- complete offline navigation unless actually implemented;
- zero runtime errors;
- universal sub-50ms queries;
- AI knowledge of current provider state without current source data.

## 53. Master Architecture

This diagram combines current and proposed capabilities. Compare it with the [runtime diagram](ENGINEERING/01-system-architecture.md#runtime-boundaries) before planning infrastructure.

```mermaid
flowchart TB
    User[Traveler]
    subgraph Experience[SafarAI Experience]
      PlannerUI[Trip Planner]
      TripUI[Interactive Itinerary]
      LiveUI[Live Co-Pilot]
      StationUI[Charging]
      BatteryUI[Battery Health]
      JournalUI[Journal]
    end
    subgraph Backend[SafarAI Backend]
      API[API]
      Journey[Journey Orchestrator]
      Route[Route Engine]
      Energy[Energy Engine]
      Charging[Charging Planner]
      Places[Places Engine]
      Weather[Weather Engine]
      Safety[Safety Engine]
      AI[AI Orchestrator]
      Live[Live Engine]
      SOS[SOS Engine]
    end
    subgraph Data[Data]
      PG[(PostgreSQL + PostGIS)]
      Redis[(Redis)]
      RAG[(RAG)]
    end
    subgraph Providers[External Data]
      Maps[Maps/Routing]
      Chargers[Charging Networks]
      WeatherAPI[Weather]
      PlacesAPI[Places]
      LLM[LLM]
    end
    User-->Experience-->API-->Journey
    Journey-->Route
    Journey-->Energy
    Journey-->Charging
    Journey-->Places
    Journey-->Weather
    Journey-->Safety
    Journey-->AI
    Route-->Maps
    Charging-->Chargers
    Weather-->WeatherAPI
    Places-->PlacesAPI
    AI-->LLM
    AI-->RAG
    Journey-->PG
    Journey-->Redis
    API-->Live
    API-->SOS
    Live-->LiveUI
```

## 54. Final Architectural Position

SafarAI is a **deterministic journey intelligence platform with AI on top**, not an AI chatbot pretending to be a navigation system.

The product loop is:

```text
Trip intent
→ reliable route
→ realistic energy estimate
→ reachable charging plan
→ useful places + weather + safety
→ AI itinerary
→ live trip guidance
→ real-world feedback
→ better recommendations
```

The responsibility split is:

```text
Providers      = external facts
Domain engines = deterministic decisions
PostgreSQL     = durable application state
Redis          = speed + ephemeral coordination
AI             = synthesis + explanation + personalization
Frontend       = safe, understandable presentation
```

This document is the master baseline. Subsequent implementation documents should derive their decisions from it rather than introducing contradictory architecture.
