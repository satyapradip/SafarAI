# SafarAI system architecture

SafarAI is a Next.js web client and one modular Express application. The client asks for a trip, displays the response and manages interactions. The server owns provider calls, plan estimates, permissions and durable writes. The deployment can change without changing those responsibilities.

## Runtime boundaries

```mermaid
flowchart TB
  UI["Next.js App Router / React Query"]
  UI -->|"HTTPS /api/v1"| Edge["Same-origin rewrite or staging gateway"]
  Edge --> API["Express routes and controllers"]
  UI <-->|"authorised trip events"| Socket["Socket.IO on the API server"]
  UI -->|"Leaflet tiles"| Tiles["OpenStreetMap"]
  API --> Services["Services and access checks"]
  Services --> Logic["Energy, charging, geometry and day planning"]
  Services --> Adapters["Provider adapters"]
  Services --> Repo["Repositories and Prisma"]
  Repo --> DB[("PostgreSQL and PostGIS")]
  Services --> Cache[("Redis")]
  Services --> Socket
  Adapters --> Sources["Maps, elevation, stations, forecasts and optional text"]
  Sync["Optional directory sync"] -->|"lease"| Cache
  Sync --> Adapters
  Sync --> Repo
```

The hosted setup uses Vercel for the web app and Render for the API, with PostgreSQL on Neon and a separate Redis connection. Local development and the isolated staging gateway have different origins. A working map tile, a passing readiness probe and a successful provider query each establish different things.

## Where a change belongs

| Location | Responsibility | Example |
| --- | --- | --- |
| [frontend/src/app](../../frontend/src/app) and [frontend/src/lib](../../frontend/src/lib) | App Router pages, forms, request lifecycle and display | A user selects a location and inspects coverage |
| [packages/types/src](../../packages/types/src) | Shared TypeScript shapes and runtime Zod contracts | [Discovery requests and cost estimates](../../packages/types/src/discovery.ts) |
| [backend/src/app.ts](../../backend/src/app.ts) and [routes](../../backend/src/routes/index.ts) | Middleware, route mounting, authentication and per-route budgets | Express mounts the router at `/api/v1` |
| [controllers](../../backend/src/controllers) and [services](../../backend/src/services) | Parse the request, authorise resources and coordinate IO | `route.service.ts` resolves inputs while `routing.service.ts` obtains the road route |
| [domain](../../backend/src/domain) | Calculations and policy | Predict per-segment charge, test reserve, evaluate candidates and schedule breaks |
| [providers](../../backend/src/providers) and [repositories](../../backend/src/repositories) | Normalise external data and query persistent records | Ola route validation and PostGIS corridor filtering |
| [backend/src/index.ts](../../backend/src/index.ts) | HTTP server, realtime, optional directory timer, incident cleanup and shutdown | [Directory scheduler](../../backend/src/jobs/charging-schedule.ts) |

## How a plan becomes a recorded trip

1. `POST /places/search` resolves an input to candidate coordinates. `POST /routes/estimate` gives a labelled preview.
2. `POST /trips/intent` saves a time-limited intent. The client opens `/trips/[id]` and restores the selected driving conditions. Guest IDs grant access to that temporary plan. Signed-in plans are owner-scoped.
3. The road route, EV calculation, station discovery and optional day plan have separate requests and failure states. See [planning](03-trip-planning.md).
4. A signed-in traveler can start a live trip. The unique source intent prevents duplicate starts. REST transitions check the expected version. Socket events tell clients when to reconcile with REST.
5. Post-trip reporting records supported measurements separately from lifecycle changes. Owners can retrieve history, summaries, expenses and a private journal.

## Data ownership

```mermaid
erDiagram
  User ||--o{ Vehicle : owns
  User ||--o{ Trip : records
  Trip ||--o{ TripExpense : includes
  User ||--o{ SosIncident : records
  Vehicle ||--o{ BatteryHealthLog : has
  ChargingStation ||--o{ StationConnector : lists
  ChargingStation ||--o{ StationAvailability : observes
  ChargingStation ||--o{ ChargingSession : hosts
  User ||--o{ ChargingSession : holds
```

The diagram selects the main relationships. See the [Prisma schema](../../backend/prisma/schema.prisma) and [migrations](../../backend/prisma/migrations) for fields and constraints. A model alone does not establish that a route uses it.

| Lifetime | What lives there | Failure impact |
| --- | --- | --- |
| PostgreSQL | Users, garage, recorded trips and journal, saved trip expenses, station directory, local holds, sync and review records, private SOS incidents | A failed write must surface as a failure. Do not show a successful hold without the server record. |
| Redis | Intent and generated itinerary keys each expire after 24 hours. Route cache entries last at most 1,800 seconds. Revocation and sync leases have separate lifetimes. | A lost plan may need recreation. Production readiness depends on Redis. A cache miss alone can trigger a provider call. |
| API process | Rate-limit counters, temporary intent expenses, in-flight lookups and some provider caches | Restart can clear them. Replicas need shared coordination before relying on global limits. |
| Browser | Form drafts, preferences, trip conditions and in-memory access token. The refresh cookie is HttpOnly. | A draft can be device-specific. Session refresh depends on cookie delivery. |

## Operating boundaries

The process schedules private incident cleanup every 15 minutes. An optional Open Charge Map sync runs at startup and on a timer or through the compiled CLI. Both sync paths need a shared Redis lease. BullMQ is a declared dependency. The current scheduler uses a timer and lease. There is no running SOS dispatch queue.

[API contracts](02-api-contracts.md) · [Data sources](../DATA-SOURCES.md) · [Security](05-failure-and-security.md) · [Release](07-mvp-and-release.md)
