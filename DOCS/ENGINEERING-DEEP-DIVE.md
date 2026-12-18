# SafarAI — Engineering Deep Dive: Repository Architecture & System Blueprint

## Current implementation walkthrough

For the source at `87aaab8` start with [the runtime and data diagrams](ENGINEERING/01-system-architecture.md). To trace one plan, follow `/trips/plan` through place selection, the estimate and the temporary intent. The detail page requests the road plan and independently queries charger discovery. Compare the [server calculation](ENGINEERING/03-trip-planning.md) with [source confidence](DATA-SOURCES.md) before interpreting a displayed stop.

Tracking starts a persisted trip after authentication. Use the [HTTP and live contracts](ENGINEERING/02-api-contracts.md) to trace version checks, location updates and post-trip reporting. Use [current verification](ENGINEERING/06-testing-evidence.md) for results.

## Historical engineering audit


> Historical engineering record. Findings, paths and test results reflect the snapshot below. See the [final release report](../AUDIT/FINAL-SAFARAI-MAIN-READY-REPORT.md) for the later release candidate.

**Document Version:** 1.0.0\
**Status:** Staff Architect & Senior Full-Stack Engineering Audit\
**Date:** 2026-11-02\
**Target Repository:** `SafarAI` (`feat/ui-foundation`)\
**Audience:** Staff Software Architects, Lead Engineers, Infrastructure Engineers, Security Auditors\

---

## Executive Summary & System Verification Status

This document presents a comprehensive, evidence-based architectural audit of the **SafarAI** repository. SafarAI is an advanced consumer-first dual-engine journey intelligence platform built for Indian road trips, supporting both **Electric Odyssey (EV)** and **Scenic Explorer (Petrol/Internal Combustion Engine)** modes.

The core design philosophy is rooted in a non-negotiable architectural invariant: **Deterministic physics, spatial algorithms, and mathematical engines own the truth; Artificial Intelligence (LLMs) only summarizes, explains, and enriches validated structured facts.** Under no circumstances may AI or heuristic generators fabricate stations, availability, routes, SOC, energy, or emergency dispatch in production.

Throughout this audit, every architectural component, persistence layer, realtime subsystem, external integration, and end-to-end data flow has been traced directly to source code and verified against live configuration and test suites.

### Verification Baseline & Evidence Taxonomy
- **[VERIFIED IMPLEMENTATION]:** Directly confirmed by inspected TypeScript/SQL code and active unit/contract tests.
- **[DOCUMENTATION CLAIM]:** Stated in architecture or memory documents, but either partially implemented, missing, or superseded in code.
- **[INFERENCE]:** Logical architectural deduction based on observed component interactions and configurations.
- **[UNVERIFIED / UNTESTED]:** Code exists but has not been verified against live PostgreSQL, Redis, or real browser execution on the current development environment.

---

## 1. System Overview

### 1.1 Architectural Purpose & Dual-Engine Strategy
SafarAI integrates two distinct travel intelligence engines under a unified consumer experience:
1. **EV Journey Intelligence Engine:** Consumes vehicle curb weight, battery capacity, initial State of Charge (SOC), drag coefficients, ambient temperature, elevation differentials, auxiliary loads (HVAC), and regenerative braking dynamics. It determines route feasibility, reserve margin breaches, and corridor charging requirements.
2. **Scenic Explorer Engine:** Focuses on route scenic quality, curated highway dhabas, panoramic viewpoints, heritage stops, stays, and weather-aware scheduling.
3. **Unified Traveler Experience:** Single `TRAVELER` persona (B2B roles like `FLEET_MANAGER` and `STATION_ADMIN` are relegated to legacy/back-office debt).
4. **Live In-Cabin Co-Pilot:** Realtime GPS tracking, optimistic concurrency state transitions, turn-by-turn guidance, battery monitoring, and emergency SOS routing.

### 1.2 System Invariants
- **Deterministic Truth Boundary:** Route geometry, distance, duration, energy consumption, battery degradation, connector compatibility, and charging stop reachability are computed strictly in deterministic TypeScript domain modules. LLMs are never allowed to invent or alter these values.
- **The "Unknown" Principle:** Missing real-world information remains `UNKNOWN` or `null`. It is never filled with optimistic defaults, synthetic geometry, or fabricated charging stations.
- **Strict Provenance:** Every real-world fact (charging station, connector, availability, route, place, weather) carries provenance metadata: `sourceType`, `sourceName`, `fetchedAt`, `observedAt`, `expiresAt`, and `confidence`.
- **Database Authoritative Over Realtime:** PostgreSQL persistence is authoritative. Socket.IO events serve solely as transient notifications; client reconnects always reconcile with REST endpoints.
- **Local Holds $\neq$ Network Reservations:** SafarAI allows recording local bay holds (`LOCAL_HOLD`), but explicitly labels them as unconfirmed by CPO operators (`operatorConfirmed: false`).

### 1.3 High-Level System Architecture Diagram

```mermaid
flowchart TB
    subgraph ClientLayer["Frontend Application (Next.js 16.4.3 + React 19)"]
        BrowserUI["Web / Mobile Browser (App Router)"]
        GeoAPI["Browser Geolocation API"]
        WebSpeech["Web Speech Synthesis API"]
        ApiClient["apiClient (Single-Flight Refresh & Token Management)"]
        SocketClient["Socket.IO Client (Handshake Auth & RealtimeSession)"]
    end

    subgraph EdgeLayer["Edge & Security Layer"]
        ReverseProxy["Reverse Proxy / CDN (Trust Proxy Hops)"]
        CorsHelmet["Helmet CSP + CORS (withCredentials)"]
        RateLimiters["express-rate-limit (Per-Endpoint Memory Stores)"]
    end

    subgraph BackendLayer["Backend Application (Express 4.22 + TypeScript)"]
        AppBootstrap["App Bootstrap (createApp, envelopeMiddleware)"]
        AuthMiddleware["Auth Middleware (JWT HS256 + Revocation Check)"]

        subgraph Controllers["REST Controllers"]
            AuthController["AuthController"]
            TripController["TripController"]
            RouteController["RouteController"]
            LiveTripController["LiveTripController"]
            StationController["StationController"]
            CopilotController["CopilotController"]
            ItineraryController["ItineraryController"]
            SosController["SosController"]
        end

        subgraph DomainServices["Application Services & Domain Engines"]
            AuthService["AuthService (argon2id + JWT)"]
            TripService["TripService"]
            LiveTripService["LiveTripService (State Machine & Concurrency)"]
            RoutingService["RoutingService (Cache -> Primary -> Fallback)"]
            RouteService["RouteService (Orchestrator)"]
            RangePredictor["RangePredictor (Physics-based EV Simulation)"]
            CorridorFinder["CorridorFinder (PostGIS Corridor Spatial Search)"]
            AiPlanningService["AiPlanningService (Gemini + Heuristic Synthesis)"]
            CopilotService["CopilotService (Gemini In-Cabin Assistant)"]
            StationService["StationService"]
            SosService["SosService (In-Memory Incident Store)"]
            WeatherService["WeatherService (OpenWeather Adapter)"]
        end

        subgraph RealtimeEngine["Realtime Engine (Socket.IO 4.8)"]
            SocketService["SocketService"]
            SocketAuth["SocketAuth (Room Access & Membership Revalidation)"]
        end
    end

    subgraph DataLayer["Persistence & Caching"]
        PostgresDB[("PostgreSQL 16 + PostGIS\n(Prisma ORM + Native SQL Triggers)")]
        RedisCache[("Redis 7 (ResilientRedisClient)\n(Token Denylist, Session Revocation, Route Cache)")]
    end

    subgraph ExternalProviders["External Integration Providers"]
        OlaMaps["Ola Maps Directions API (Primary)"]
        OSRM["OSRM Routing (Fallback)"]
        OpenElevation["Open-Elevation API (Topography)"]
        OpenWeather["OpenWeatherMap API (5-Day Corridor Forecast)"]
        GeminiAPI["Google Gemini 2.5 / 1.5 Flash (Generative AI)"]
        PhotonOSM["Komoot Photon / OSM (Geocoding Fallback)"]
    end

    %% Client Interactions
    BrowserUI --> ApiClient
    BrowserUI --> SocketClient
    GeoAPI --> BrowserUI
    WebSpeech --> BrowserUI

    ApiClient --> ReverseProxy
    SocketClient --> ReverseProxy
    ReverseProxy --> CorsHelmet
    CorsHelmet --> RateLimiters
    RateLimiters --> AppBootstrap
    AppBootstrap --> AuthMiddleware
    AuthMiddleware --> Controllers

    %% Controllers to Services
    AuthController --> AuthService
    TripController --> TripService
    LiveTripController --> LiveTripService
    RouteController --> RouteService
    StationController --> StationService
    CopilotController --> CopilotService
    ItineraryController --> AiPlanningService
    SosController --> SosService

    %% Service to Domain Engines
    RouteService --> RoutingService
    RouteService --> RangePredictor
    RouteService --> CorridorFinder
    AiPlanningService --> RangePredictor
    AiPlanningService --> CorridorFinder
    AiPlanningService --> WeatherService

    %% Persistence Interactions
    AuthService --> PostgresDB
    AuthService --> RedisCache
    LiveTripService --> PostgresDB
    RoutingService --> RedisCache
    CorridorFinder --> PostgresDB
    StationService --> PostgresDB

    %% Realtime Interactions
    LiveTripService --> SocketService
    SocketService --> SocketAuth
    SocketClient <--> SocketService

    %% External Provider Interactions
    RoutingService --> OlaMaps
    RoutingService --> OSRM
    RouteService --> OpenElevation
    WeatherService --> OpenWeather
    AiPlanningService --> GeminiAPI
    CopilotService --> GeminiAPI
    BrowserUI -.-> PhotonOSM
```

---

## 2. Actual Repository Structure

The SafarAI codebase is configured as a monorepo governed by **pnpm workspaces** and **Turborepo** (`turbo.json`).

```text
/safarai
├── .agents/                    # Agent directives and skill specifications
├── .github/                    # Workflows (CI/CD)
├── AUDIT/                      # Historical and active engineering audit reports
├── DOCS/                       # Authoritative architectural and operational documentation
├── backend/                    # Express REST API, Domain Engines, Prisma & Realtime
├── frontend/                   # Next.js 16 App Router presentation layer
├── packages/
│   ├── config/                 # Shared ESLint, Prettier, and TypeScript configurations
│   └── types/                  # Canonical Zod schemas, TypeScript types, and DTOs
├── docker-compose.yml          # Local container definitions (PostgreSQL + PostGIS, Redis)
├── package.json                # Root monorepo orchestration
├── pnpm-lock.yaml              # Pinned dependency tree
├── pnpm-workspace.yaml         # Workspace definition (backend, frontend, packages/*)
└── turbo.json                  # Turborepo task pipeline definitions
```

### 2.1 Major Directory Responsibilities

| Directory | Responsibility |
|---|---|
| `DOCS/` | System authority. Contains `ARCHITECTURE.md` (master spec), `PRD.md` (product requirements), `DESIGN.md` (UI design tokens and rules), `DATA-SOURCES.md` (provenance audit), `PAGES.md` (page specifications), `MEMORY.md` (historical decision log), and `PHASE-*.md` (handoff baselines). |
| `AUDIT/` | Active development tracking, security slice plans, and baseline test verifications (`FRONTEND-REBUILD-PROGRESS.md`, `LIVE-TRIP-AUDIT.md`, `SECURITY-SLICE-PLAN.md`). |
| `packages/types/` | Single source of truth for domain data contracts. Implements Zod validation schemas and generates strict TypeScript types shared across backend and frontend. Contains request bounds (`boundedRequestList`), canonical enums (`ConnectorTypeEnum`, `TripStatusEnum`), and charging contract models. |
| `packages/config/` | Shared toolchain configs: `base.json`, `next.json`, `node.json`, ESLint rules, Prettier configuration. |
| `backend/src/config/` | Strict Zod validation of environment variables (`process.env`), default policies, and security parameters. |
| `backend/src/controllers/` | Transport layer: parses incoming HTTP parameters, executes Zod parsing, delegates to services, and packages JSON responses. |
| `backend/src/services/` | Application business orchestration: authentication, trip lifecycle, live tracking, station filtering, weather, safety, and Copilot. |
| `backend/src/domain/` | Pure deterministic computational engines: mathematical physics models (`RangePredictor`), electrochemical degradation (`SohEstimator`), spherical corridor station search (`CorridorFinder`), and narrative sanitizers. |
| `backend/src/repositories/` | Database access abstraction. `station.repository.ts` provides native PostGIS `$queryRaw` queries. (Note: other repositories exist but are bypassed in favor of direct Prisma calls). |
| `backend/src/providers/` | Adapters for third-party HTTP APIs: Ola Maps Directions (`OlaMapsRouteProvider`), OSRM (`OsrmRouteProvider`), and route caching (`route-cache.ts`). |
| `backend/src/realtime/` | Socket.IO connection handling, handshake authentication, room authorization, and delivery-time access revalidation (`socket.ts`, `socket-auth.ts`). |
| `backend/src/middleware/` | Express pipeline filters: `auth.middleware.ts` (JWT verification & session revocation), `envelope.middleware.ts` (request ID & metadata envelope), `error.middleware.ts` (centralized error handler), `rate-limit.middleware.ts` (in-memory rate limiters). |
| `backend/src/db/` | Database connections (`prisma.ts`), Resilient Redis Client (`redis.ts`), safety guards (`target-guard.ts`), and static seed fixtures (`seed-places.ts`, `seed-safety.ts`). |
| `backend/prisma/` | Prisma schema (`schema.prisma`), SQL migrations (`0001_phase1_foundation`, `0002_trip_status`, `0003_live_trip`), and manual rollback scripts. |
| `frontend/src/app/` | Next.js App Router: layouts, error views, route groups (`(auth)`, `(dashboard)`), trip management (`/trips`), and public views. |
| `frontend/src/components/` | React components organized into UI primitives (`ui/`), shared shell (`shared/AppShell`), maps (`map/LeafletRouteMap`), and domain-specific cards. |
| `frontend/src/lib/` | Frontend business logic, single-flight API client (`api-client.ts`), geocoding resolution (`geocoding.ts`), realtime session management (`realtime-session.ts`), and view-state derivation. |
| `frontend/src/providers/` | Context providers: `AuthProvider` (auth state & token subscription), `QueryProvider` (React Query client), `SocketProvider` (realtime socket management). |

---

## 3. System Architecture Map

### 3.1 Frontend Architecture

#### Framework & Build Pipeline
- **Next.js Version:** 16.4.3 running React 19.0.0.
- **Compiler:** Next.js Turbopack (`next build` executes static site generation and generates dynamic routes).
- **TypeScript:** Strict mode enabled, zero `any` tolerance.
- **Styling & Design System:** Tailwind CSS 3.4.4 driven by CSS custom properties (`frontend/src/styles/tokens.css`). Adheres to SafarAI Visual Language v5.0.0 (Premium Minimalism + Restrained Mobility UI).

#### App Router Layouts & Routing Hierarchy
- Root Layout (`frontend/src/app/layout.tsx`): Configures fonts (`Outfit`, `Inter`, `JetBrains Mono`), inserts the pre-paint script `RAIL_PREPAINT_SCRIPT` to prevent tablet sidebar hydration snap, and mounts `QueryProvider`, `AuthProvider`, and `SocketProvider`.
- App Shell (`frontend/src/components/shared/AppShell.tsx`): Wraps authenticated and main product pages. Features a responsive desktop/tablet navigation rail (collapsible 72px/240px), top Navbar with breadcrumb and user profile menu, and mobile bottom navigation bar (`MobileBottomNav.tsx`).
- Route Protection (`frontend/src/components/auth/RequireAuth.tsx` & `frontend/src/lib/auth-routes.ts`):
  - Client-side route gating prevents unauthenticated rendering of `/dashboard`, `/battery`, `/stations/[id]/book`, `/profile`, `/fleet/*`, and `/admin/*`.
  - Public routes: `/` (Landing), `/login`, `/register`, `/sos`, `/trips/plan`, `/trips/[id]`, `/stations`, `/stations/[id]`.

#### State Management
1. **Server State:** Handled exclusively via `@tanstack/react-query` (v5). Queries use deterministic key arrays containing entity type and authenticated user ID (e.g., `['account', userId, 'vehicles']`).
2. **Transient UI State:** Local component state (`useState`, `useReducer`) and native HTML forms via `react-hook-form` with `@hookform/resolvers/zod`.
3. **Session & Auth State:** In-memory token store (`currentAccessToken` in `api-client.ts`) with pub-sub event listeners (`subscribeAccessToken`). Refresh tokens are stored in an httpOnly cookie (`safarai_refresh`).
4. **Trip Planning Context:** Passed through URL search parameters (`?t=outsideTemp&ac=hvac&kg=payload&c=connectors`) and persisted locally via `localStorage` (`lastPlannedTrip`) to survive browser refreshes without backend schema pollution.

#### API Client & Communication Layer (`frontend/src/lib/api-client.ts`)
- **Single-Flight Session Refresh (`refreshSession`):** Proactively prevents race conditions during token rotation. If multiple API requests or socket reconnects encounter a 401 simultaneously, they all await a single shared promise. If the session was explicitly terminated via `endSession()`, in-flight refresh responses are discarded.
- **Envelope Unwrapping:** Backend responses wrap data in `{ success: true, data: T, meta: { requestId, timestamp } }`. The `apiClient` unpackages `data` transparently.
- **Error Handling:** Parses `ApiErrorResponse` into typed `ApiError` instances containing machine-readable `code`, HTTP `statusCode`, and sanitized traveler-friendly error messages.

---

### 3.2 Backend Architecture

#### Express Bootstrap & Middleware Pipeline (`backend/src/app.ts` & `index.ts`)
The server initializes an Express 4.22 application wrapped by Node.js native `http.createServer` to bind Socket.IO on the same port:

```text
[Incoming HTTP Request]
        │
        ▼
1. trust proxy (app.set('trust proxy', config.TRUST_PROXY_HOPS))
        │
        ▼
2. helmet (Content-Security-Policy enabled in production)
        │
        ▼
3. cors (Origin: config.CORS_ORIGIN, Credentials: true)
        │
        ▼
4. envelopeMiddleware (Generates X-Request-Id, attaches res.locals.meta)
        │
        ▼
5. pinoHttp (Structured JSON logging; query coordinates and auth headers redacted)
        │
        ▼
6. express.json({ limit: '1mb' }) & express.urlencoded({ extended: true, limit: '1mb' })
        │
        ▼
7. cookieParser() (Reads safarai_refresh cookie)
        │
        ▼
8. Express Router (/api/v1 -> apiRoutes)
        │
        ├── Endpoint Rate Limiter (express-rate-limit)
        ├── Auth Middleware (authenticate / optionalAuthenticate / requireRole)
        ├── Request Validation (Zod schema.parse)
        └── Controller Execution
        │
        ▼
9. 404 Catch-All (Throws NotFoundError)
        │
        ▼
10. Centralized errorHandler (Translates AppError -> ApiErrorResponse, logs via Pino)
```

#### Layering & Architectural Boundary Findings
- **Controllers (`backend/src/controllers/`):** Strict boundary compliance. No business rules or raw database queries exist in controllers; they validate input with Zod and return standardized envelopes.
- **Services (`backend/src/services/`):** Coordinate domain logic and persistence.
- **Repository Layer Bypass [ARCHITECTURAL WEAKNESS]:** While `station.repository.ts` is fully utilized for spatial queries, other repositories (`user.repository.ts`, `trip.repository.ts`, `vehicle.repository.ts`) are completely bypassed by their respective services (`auth.service.ts`, `trip.service.ts`, `vehicle.service.ts`), which invoke `prisma.*` directly.

#### Validation & Request Bounding
- Built with Zod 3.23.
- Mitigates ReDoS and array injection attacks using `boundedRequestList()` from `@safarai/types` (`MAX_REQUEST_LIST_ITEMS = 32`), enforcing array length ceilings *before* validating individual elements.

---

### 3.3 Data Architecture

#### PostgreSQL 16 + PostGIS
Persistence is managed via Prisma 5.16 with native extensions:
- `extensions = [postgis]` in `schema.prisma`.
- Spatial data type: `geography(Point, 4326)` for charging stations and places; `geography(LineString, 4326)` for routes.

#### Spatial Sync Trigger (`0001_phase1_foundation/migration.sql`)
To eliminate binary parsing issues with Prisma while retaining PostGIS indexing speed, coordinates are written to explicit Decimal columns (`latitude`, `longitude`) and synchronized to PostGIS geography via a PostgreSQL PL/pgSQL trigger:

```sql
CREATE OR REPLACE FUNCTION safarai_sync_point_location() RETURNS trigger AS $$
BEGIN
  NEW."location" := ST_SetSRID(ST_MakePoint(NEW."longitude"::float8, NEW."latitude"::float8), 4326)::geography;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER charging_stations_sync_location
  BEFORE INSERT OR UPDATE OF "latitude", "longitude" ON "charging_stations"
  FOR EACH ROW EXECUTE FUNCTION safarai_sync_point_location();
```

#### Core Database Models & Relationships
1. **User & Session:**
   - `User`: Holds identity, hashed password (Argon2id), and assigned role (`UserRole`: `TRAVELER`, `DRIVER`, `FLEET_MANAGER`, `STATION_ADMIN`, `SUPPORT_STAFF`).
   - `Session`: Tracks refresh token hashes (`refreshTokenHash`), user agent, and revocation timestamps.
2. **Vehicle & Battery:**
   - `Vehicle`: Linked to `User` (and optional `Fleet`). Stores rated battery capacity, preferred connector, and base consumption.
   - `BatteryHealthLog`: Append-only historical battery telemetry (`sohPercent`, `fastChargeCount`, `totalChargeCycles`, `highTempExposureHrs`).
3. **Charging Infrastructure:**
   - `ChargingStation`: Station identity, network name, coordinates, PostGIS `location` with GiST index.
   - `StationConnector`: Connectors linked to station (`CCS2`, `TYPE2`, etc.), power in kW, tariff per kWh.
   - `StationAvailability`: Append-only observation table. Carries `state` (`AVAILABLE`, `OCCUPIED`, `FAULTED`, `OFFLINE`, `UNKNOWN`), `availableCount`, `totalCount`, and data provenance.
   - `ChargingSession`: Represents slot reservations/holds. Status: `BOOKED`, `ACTIVE`, `COMPLETED`, `CANCELLED`.
4. **Trip & Route:**
   - `Trip`: Unified model for historical logs and live active journeys (Migration `0003_live_trip`). Tracks status (`TripStatus`: `DRAFT`, `PLANNING`, `PLANNED`, `ACTIVE`, `PAUSED`, `COMPLETED`, `CANCELLED`), `sourceIntentId`, optimistic concurrency `stateVersion`, and the latest GPS coordinates (`lastLatitude`, `lastLongitude`, `lastAccuracyM`, `lastLocationAt`).
   - `Route`: Polyline geometry and provider metadata linked to a trip.
5. **Safety & SOS:**
   - `SosRequest`: Database schema exists for incidents, but runtime creation currently writes to an in-memory Map (`sos.service.ts`).

#### Database Invariants & Constraints (Migration 0003)
- `trips_one_live_trip_per_user`: Partial unique index on `trips(user_id)` where `status IN ('ACTIVE', 'PAUSED')`. Guarantees a traveler can never have more than one active or paused journey simultaneously.
- `trips_source_intent_id_key`: Unique constraint ensuring one live trip per planned intent session.
- `trips_state_version_nonnegative`: Enforces `state_version >= 0`.
- `trips_last_location_pair`: Enforces that location coordinates, accuracy, and timestamps must either be completely null or completely populated.
- `trips_last_location_only_while_live`: Enforces that `last_latitude` can only exist if `status IN ('ACTIVE', 'PAUSED')`. Cleared automatically upon completion or cancellation.

---

### 3.4 Redis Architecture

The Redis subsystem is encapsulated within `ResilientRedisClient` (`backend/src/db/redis.ts`).

#### Environment Modes & Fail-Closed Safety
- **Development & Test (`fallback: 'memory'`):** If Redis is offline, falls back to an internal TypeScript `Map`.
- **Production (`fallback: 'none'`):** Strict fail-closed semantics. If Redis is unreachable or a command exceeds `REDIS_COMMAND_TIMEOUT_MS` (2000 ms), it immediately throws `ServiceUnavailableError('STATE_STORE_UNAVAILABLE')`. It never fails open, ensuring revoked tokens or security sessions are never bypassed.

#### Redis Key Namespaces, Types, and TTLs

| Namespace / Key Pattern | Type | TTL | Purpose |
|---|---|---|---|
| `route:v1:<providerId>:<namespace>:<hash>` | String (JSON) | 5 to 30 min (max 1800s) | Route cache. Key hash contains origin, destination, and profile rounded to 5 decimal places (~1.1 m). |
| `denylist:token:<jti>` | String (`'revoked'`) | Remaining JWT lifetime | Revoked refresh tokens. Written during token rotation or explicit logout. |
| `denylist:user_family:<userId>` | String (Timestamp) | 7 days (604,800s) | Global revocation timestamp for a user. Any access or refresh token issued $\le$ this timestamp is rejected. Triggered upon detecting refresh token replay. |
| `trip_intent:<sessionId>` | String (JSON) | 24 hours (86,400s) | Trip planning intent session. Holds origin, destination, vehicle parameters, and preferences. |
| `itinerary:<sessionId>` | String (JSON) | 24 hours (86,400s) | Cached multi-day itinerary plan. |

---

### 3.5 Realtime Architecture (Socket.IO)

#### Initialization & Handshake Security (`backend/src/realtime/socket.ts` & `socket-auth.ts`)
- **Transport:** WebSocket with polling fallback.
- **Authentication Handshake (`authenticateSocket`):** Evaluates `socket.handshake.auth.token` or `Authorization: Bearer` header.
  - Valid token: Decodes JWT, validates HS256 signature, checks `isIssuedBeforeRevocation`. If valid, binds user identity (`sub`, `role`) and token expiry to `socket.data`.
  - Malformed or revoked token: Handshake rejected immediately (`UNAUTHORIZED`).
  - Missing token: Handshake accepted as **anonymous** (restricted to public rooms).

#### Room Authorization Model
All room joins are strictly authorized by the backend server; client room names are never trusted:
1. `stations` & `station:<uuid>`: **Public.** Open to anonymous and authenticated sockets. Broadcasts charger occupancy changes.
2. `trip:<id>`: **Private (Owner Only).** Verified via `assertTripScopeOwnedBy(tripId, user.sub)`. Non-owners receive 404 (preventing ID enumeration).
3. `sos:ticket:<uuid>`: **Private (Owner Only).** Verified via `sosService.isIncidentOwner`.
4. `sos:support`: **Server-Only.** Client join attempts receive 403 `FORBIDDEN`.
5. `telemetry:push`: Explicitly rejected (`SERVER_OWNED`). Client devices cannot push arbitrary telemetry into trip rooms.

#### Send-Time Membership Revalidation
Joining a room does not confer a permanent grant. When delivering private events (`emitToAuthorizedMembers`), SafarAI inspects each member socket via `revalidateMembership`:
- `DELIVER`: Token valid and user still owns the resource.
- `EVICT`: Token expired, user session revoked, or trip deleted $\rightarrow$ socket leaves room.
- `SKIP`: Transient failure during revocation lookup $\rightarrow$ message dropped for that recipient to fail closed.

---

### 3.6 External Integrations & Fallback Strategy

| Integration | Primary Provider | Purpose | Implementation File | Fallback Provider / Behavior |
|---|---|---|---|---|
| **Routing** | Ola Maps Directions API | Turn-by-turn driving route, distance, duration, overview polyline | `backend/src/providers/routing/ola-maps.provider.ts` | **OSRM Provider** (`osrm.provider.ts`). If both fail, returns explicit HTTP 503 (`ROUTE_PROVIDER_UNAVAILABLE`) or 422 (`NO_ROUTE_FOUND`). Never creates straight lines. |
| **Elevation** | Open-Elevation API | Topographic elevation profile along route coordinates | `backend/src/domain/routing/elevation-client.ts` | Returns `null` if unreachable or $>100$ points. Energy engine flags terrain as `UNKNOWN` rather than assuming flat ground. |
| **Corridor Weather** | OpenWeatherMap API (5-day) | Temperature, precipitation probability, storm warnings | `backend/src/services/weather.service.ts` | If unconfigured or failed: seasonal demo weather **only if** `DEMO_MODE=true`. Otherwise returns `UNAVAILABLE`. |
| **Generative AI** | Google Gemini (2.5 / 1.5 Flash) | Natural language synthesis for Copilot and Itinerary | `backend/src/services/copilot.service.ts`, `ai-planning.service.ts` | **Deterministic Heuristic Planner.** Keyword matching and rule-based itineraries run when Gemini is unconfigured, times out, or fails validation. |
| **Geocoding & Search** | Local Hubs + Ola Places | Location autocomplete and coordinate lookup | `frontend/src/lib/geocoding.ts`, `olamaps.ts` | 1. Local hubs (`COMPREHENSIVE_INDIAN_HUBS`) $\rightarrow$ 2. Ola Places API $\rightarrow$ 3. **Komoot Photon API (OSM)**. |
| **Map Rendering** | Leaflet + OpenStreetMap | Interactive map tiles and route/station visualization | `frontend/src/components/map/LeafletRouteMap.tsx` | OpenStreetMap tiles (CartoDB fallback). Ola Maps vector tiles are **not integrated**. |
| **Charging Stations** | Local PostGIS Database | Discovery, availability, connector power | `backend/src/repositories/station.repository.ts` | Stored database rows. Connector trust allowlist is empty in production, so stations return as *candidates* only. |

---

## 4. End-to-End Request Flows

```mermaid
sequenceDiagram
    autonumber
    actor Traveler
    participant UI as Frontend (Next.js)
    participant API as Express Router & Controllers
    participant Service as Domain Services
    participant DB as PostgreSQL (Prisma + PostGIS)
    participant Redis as Redis Cache
    participant Ext as External APIs (Ola / OpenWeather / Gemini)
    participant RT as Socket.IO Server

    %% Flow 1: Trip Planning & Route Generation
    Note over Traveler, Ext: Flow: Trip Intent Creation & Deterministic Route Plan
    Traveler->>UI: Submit Trip Wizard (/trips/plan)
    UI->>API: POST /api/v1/trips/intent
    API->>Service: tripService.saveIntent(intent)
    Service->>Redis: SET trip_intent:{sessionId} (TTL 24h)
    API-->>UI: 201 Created { sessionId }
    UI->>UI: Navigate to /trips/{sessionId}
    UI->>API: POST /api/v1/routes/plan
    API->>Service: routeService.planRoute(routePlanRequest)
    Service->>Redis: GET route:v1:ola-maps:... (Cache Check)
    alt Cache Miss
        Service->>Ext: POST Ola Maps Directions API
        Ext-->>Service: 200 OK (Polyline + Legs)
        Service->>Redis: SET route:v1:ola-maps:... (TTL 1800s)
    end
    Service->>Ext: POST Open-Elevation API (Elevations)
    Ext-->>Service: Elevation profile
    Service->>Service: RangePredictor.simulateRoute() (Physics SOC)
    Service->>DB: CorridorFinder (PostGIS ST_DWithin on simplified polyline)
    DB-->>Service: Station candidates within 25km
    Service->>Service: planChargingSection() (Candidates mapped)
    API-->>UI: 200 OK { route, energyAssessment, charging }

    %% Flow 2: Live Trip Lifecycle
    Note over Traveler, RT: Flow: Starting Live Trip & Streaming Location
    Traveler->>UI: Click "Start Trip" (/trips/{id}/live)
    UI->>API: POST /api/v1/trips/live { intentSessionId }
    API->>Service: liveTripService.startLiveTrip(userId, intentSessionId)
    Service->>DB: INSERT into trips (status: ACTIVE, state_version: 0)
    Service->>RT: socketService.emitTripState(tripId, { status: ACTIVE })
    RT-->>UI: Socket Event 'trip:state'
    API-->>UI: 201 Created { LiveTripDto }
    UI->>RT: Emit 'trip:join' { tripId }
    RT->>RT: socketAuth.authorizeRoom()
    RT-->>UI: Ack { ok: true }

    Traveler->>UI: Device GPS Position Update
    UI->>API: POST /api/v1/trips/{id}/location { lat, lng, accuracy, recordedAt }
    API->>Service: liveTripService.recordLocation()
    Service->>DB: Conditional UPDATE trips (Rate limit: 5s interval)
    DB-->>Service: 1 row updated
    Service->>RT: socketService.emitTripLocation(tripId, locationFix)
    RT-->>UI: Socket Event 'trip:location'
    API-->>UI: 200 OK { accepted: true }
```

### Detailed Flow Traces

#### Flow 1: User Login and Session Refresh
1. **Starting Point:** `frontend/src/app/(auth)/login/page.tsx` submits form to `AuthProvider.login`.
2. **Frontend Call:** `apiClient<AuthResponse>('/auth/login', { method: 'POST', body })` in `frontend/src/lib/api-client.ts`.
3. **Backend Route & Middleware:** `backend/src/routes/auth.routes.ts` routes to `rateLimiters.login` (10 req/15 min) and `authController.login`.
4. **Controller:** `authController.login` parses `loginRequestSchema`.
5. **Service & Database:** `authService.login` (`backend/src/services/auth.service.ts`) executes `prisma.user.findUnique({ where: { email } })` and validates password via `argon2.verify()`.
6. **Token Generation:** Signs 15-minute access token (`JWT_SECRET`) and 7-day refresh token with UUID `jti` (`JWT_REFRESH_SECRET`).
7. **Response & Cookie:** Controller writes httpOnly cookie `safarai_refresh` (`Path=/api/v1/auth`, `SameSite=Strict`, `Secure=true`) and returns HTTP 200 with user and access token.
8. **Session Refresh:** `refreshSession()` in `frontend/src/lib/api-client.ts` calls `POST /api/v1/auth/refresh`. `authService.refresh()` checks Redis token denylist `denylist:token:<jti>`. If replayed, it calls `revokeAllSessionsOfUser()`; if valid, it adds old `jti` to Redis denylist and returns a rotated token pair.

#### Flow 2: Trip Planning
1. **Starting Point:** `frontend/src/app/trips/plan/page.tsx` form submission.
2. **Frontend Call:** `createTripPlan(intent)` calls `apiClient<CreateTripPlanResponse>('/trips/intent', { method: 'POST', body })`.
3. **Backend Route & Middleware:** `backend/src/routes/trip.routes.ts` routes through `optionalAuthenticate` to `tripController.createIntent`.
4. **Service & Redis:** `tripService.saveIntent` generates UUID `sessionId` and saves payload to Redis key `trip_intent:${sessionId}` with 24-hour TTL (`EX 86400`).
5. **Response & Navigation:** Frontend receives `sessionId` and routes to `/trips/[id]`, passing driving parameters (`t`, `ac`, `kg`, `c`, `r`) in the query string.

#### Flow 3: Route Generation and Energy Calculation
1. **Starting Point:** `frontend/src/app/trips/[id]/page.tsx` mounts and issues `POST /api/v1/routes/plan`.
2. **Backend Route & Middleware:** `backend/src/routes/route.routes.ts` routes through `rateLimiters.planning` to `routeController.planRoute`.
3. **Service Orchestration:** `routeService.planRoute` (`backend/src/services/route.service.ts`):
   - Delegates to `routingService.calculate()`: Checks Redis route cache (`route:v1:...`). On miss, calls `OlaMapsRouteProvider` (or fallback `OsrmRouteProvider`), validates normalized coordinates, and caches in Redis.
   - Calls `ElevationClient.fetchElevations()` to query Open-Elevation API.
   - Executes `RangePredictor.simulateRoute()`: Calculates drag, rolling resistance, gravitational potential energy, and HVAC loads. Computes per-step net energy and battery reserve breach point.
   - Executes `planChargingSection()`: Projects route onto sphere, queries PostGIS `stationRepository.findIdsAlongCorridor()`, checks connector compatibility, and outputs canonical `ChargingSection`.
4. **Response:** HTTP 200 `RoutePlanResponse` rendered via `ChargingPlanCard`, `ElevationSocChart`, and `LeafletRouteMap`.

#### Flow 4: Charging Station Discovery
1. **Starting Point:** `frontend/src/app/(dashboard)/stations/page.tsx`.
2. **Frontend Call:** `apiClient<ChargingStationDto[]>('/stations?...')`.
3. **Backend Route & Controller:** `backend/src/routes/station.routes.ts` $\rightarrow$ `stationController.getStations`. Validates `stationFilterQuerySchema` (requires latitude/longitude or search string).
4. **Repository (PostGIS):** `stationRepository.findWithinRadius()` executes `$queryRaw` with `ST_DWithin` on the GiST-indexed `location` column. Joins connectors and fresh availabilities.
5. **Response:** HTTP 200 list of `ChargingStationDto`.

#### Flow 5: Starting a Live Trip
1. **Starting Point:** `frontend/src/app/trips/[id]/live/page.tsx`.
2. **Frontend Call:** `apiClient<LiveTripDto>('/trips/live', { method: 'POST', body: { intentSessionId } })`.
3. **Backend Route & Middleware:** `backend/src/routes/trip.routes.ts` routes through `authenticate` and `rateLimiters.liveTripLifecycle`.
4. **Service & Transaction:** `liveTripService.startLiveTrip` reads intent from Redis, verifies user has no other `ACTIVE` or `PAUSED` trip, and inserts a new `Trip` row in PostgreSQL with `status: ACTIVE`, `state_version: 0`.
5. **Realtime Broadcast:** Emits `trip:state` to Socket room `trip:${trip.id}`.
6. **Frontend Synchronization:** Socket joins `trip:${trip.id}` via `joinTripRoom`.

#### Flow 6: Live Location Updates
1. **Starting Point:** `watchPosition` callback in `frontend/src/app/trips/[id]/live/page.tsx`.
2. **Frontend Call:** `apiClient('/trips/:id/location', { method: 'POST', body: { latitude, longitude, accuracyM, recordedAt } })`.
3. **Backend Route & Middleware:** `trip.routes.ts` $\rightarrow$ `authenticate` + `rateLimiters.liveTripLocation` (30/min).
4. **Database Update:** `liveTripService.recordLocation` runs a conditional SQL update on `Trip`: requires `status = ACTIVE`, age $< 2$ min, clock skew $\le 5$s, and updates only if $\ge 5$s has elapsed since `last_location_received_at`.
5. **Realtime Broadcast:** Emits `trip:location` to authorized members in room `trip:${trip.id}`.

#### Flow 7: Trip Pause, Resume, and Completion
1. **Starting Point:** User triggers Pause/Resume/Complete on Live Trip page.
2. **Frontend Call:** `apiClient('/trips/:id/transition', { method: 'POST', body: { to, expectedVersion } })`.
3. **Service & Optimistic Concurrency:** `liveTripService.transitionTrip` validates allowed state transitions (`canTransitionTripStatus`). Executes conditional SQL:
   `UPDATE trips SET status = :to, state_version = state_version + 1 WHERE id = :id AND user_id = :userId AND status = :from AND state_version = :expectedVersion`.
   If version is mismatched, throws 409 `STALE_STATE_VERSION`. If completed, clears live coordinates.
4. **Realtime Broadcast:** Emits `trip:state` to room `trip:${trip.id}`.

#### Flow 8: SOS Incident Creation
1. **Starting Point:** `frontend/src/app/(dashboard)/sos/page.tsx` confirmation dialog.
2. **Frontend Call:** `apiClient<SosIncidentResponse>('/sos', { method: 'POST', body })`.
3. **Backend Route & Middleware:** `backend/src/routes/sos.routes.ts` $\rightarrow$ `authenticate` + `rateLimiters.sos` (10/10 min).
4. **Service Storage:** `sosService.createIncident` stores the incident in an in-memory `Map<string, SosIncidentRecord>`. Sets status to `CREATED` and dispatch to `NOT_CONNECTED`.
5. **Realtime Broadcast:** Emits `sos:new_request` to internal room `sos:support` (which no client is permitted to join).
6. **Response:** Returns HTTP 201 with disclaimer that emergency services were not dispatched and providing direct `tel:112` links.

#### Flow 9: AI Copilot Request
1. **Starting Point:** `frontend/src/components/copilot/AIAssistantDrawer.tsx`.
2. **Frontend Call:** `apiClient<AssistantQueryResponse>('/copilot/query', { method: 'POST', body })`.
3. **Backend Route & Middleware:** `backend/src/routes/copilot.routes.ts` $\rightarrow$ `optionalAuthenticate` + `rateLimiters.copilot`.
4. **Service & Context Gathering:** `copilotService.processQuery`:
   - Gathers corridor context: if `DEMO_MODE=true`, queries seed places and safety havens; if production, context returns empty records.
   - If `GEMINI_API_KEY` exists, calls Google Gemini API (`models/gemini-2.5-flash:generateContent`) with 9-second timeout.
   - If Gemini fails or key is missing, executes `synthesizeHeuristic()`.
5. **Response:** HTTP 200 with contextual text and suggested action.

---

## 5. Architectural Weaknesses & Risks

The following issues are identified directly from code evidence:

### 5.1 In-Memory State in Multi-Process / Clustered Environments
- **SOS Incidents Stored in Server Memory (`backend/src/services/sos.service.ts` line 87):**
  `private incidents: Map<string, SosIncidentRecord> = new Map();`
  *Evidence:* SOS incidents are not persisted to PostgreSQL. If the server process restarts, crashes, or is deployed across multiple instances behind a load balancer, all active incident records are lost.
- **In-Memory Rate Limiting (`backend/src/middleware/rate-limit.middleware.ts` line 14):**
  Uses default `express-rate-limit` memory store. In multi-instance deployments, rate limits multiply by the number of instances, allowing brute-force attempts across nodes.
- **Weather In-Memory Cache (`backend/src/services/weather.service.ts` line 72):**
  Uses local `Map<string, CacheEntry>`. Redundant OpenWeather API requests will occur across different worker processes.

### 5.2 Layering Inconsistencies & Repository Bypass
- **Bypassed Repositories:** `auth.service.ts`, `trip.service.ts`, and `vehicle.service.ts` directly call `prisma.user`, `prisma.trip`, and `prisma.vehicle`, ignoring `user.repository.ts`, `trip.repository.ts`, and `vehicle.repository.ts`.
- **Result:** Data access logic is split between repository files and service files, leading to duplicated query logic.

### 5.3 Unbounded Database Queries
- **Unbounded Trip Retrieval (`backend/src/services/trip.service.ts` line 94):**
  ```typescript
  public async getUserTrips(userId: string): Promise<TripDto[]> {
    const trips = await prisma.trip.findMany({
      where: { userId },
      include: { vehicle: true },
      orderBy: { createdAt: 'desc' },
    });
  ```
  *Evidence:* There is no `take` or pagination cursor. As active users accumulate trips, this query will degrade database performance and consume unbounded server memory.

### 5.4 Dead / Unused Dependencies
- **Unused BullMQ (`backend/package.json` line 29):**
  `"bullmq": "^5.8.6"` is declared as a dependency, and `DOCS/ARCHITECTURE.md` §25 specifies background jobs for ingestion and analytics. However, there are zero imports of `bullmq` and no workers or queues implemented in `backend/src/`.

### 5.5 Access Token Invalidation Gap
- When a user logs out (`auth.service.ts`), only the refresh token JTI is blacklisted in Redis (`denylist:token:<jti>`). Because JWT access tokens are stateless and lack individual JTIs, an access token remains valid until its 15-minute expiration time expires.

---

## 6. Special Investigation: Trip Planning & Generic Corridor Synthesis

> **Superseded 2026-11-07 by DEC-072.** The behaviour below was corrected. Current state: `DOCS/ENGINEERING/03-trip-planning.md`.

### 6.1 The Problem Statement
When generating an itinerary for certain corridors (e.g., **Kolkata–Siliguri**), the system outputs generic segments labeled `Highway Corridor Sector 1`, `Highway Corridor Sector 2`, alongside repeated time slots (e.g., `07:30 AM - 08:00 AM`, `08:30 AM - 09:30 AM`) on consecutive days.

### 6.2 Root Cause Analysis from Source Code

#### Finding 1: Seed Place Corridors are Geographically Confined
In `backend/src/db/seed-places.ts`, the hardcoded `HIGHWAY_PLACES_SEED` array contains exactly 18 places across only 5 corridors:
1. `Mumbai - Pune`
2. `Delhi - Agra`
3. `Delhi - Jaipur`
4. `Bengaluru - Mysuru`
5. `Pune - Goa`

**There are zero records for the Kolkata–Siliguri corridor (NH 12 / NH 27).**

#### Finding 2: Place Grounding Automatically Rejects Gemini Synthesis
When Gemini generates an itinerary for Kolkata–Siliguri, it naturally attempts to recommend regional stops (e.g., dhabas or attractions in Malda, Raiganj, or Murshidabad).

However, `AiPlanningService.groundAiPlaces` (`backend/src/services/ai-planning.service.ts` lines 990–1026) enforces strict place grounding:
```typescript
for (const day of itinerary.days) {
  for (const [i, item] of day.items.entries()) {
    if (!GROUNDED_ITEM_TYPES.has(item.type)) continue;
    const place = curated.get(key(item.locationName));
    if (place) { ... continue; }
    const endpoint = endpoints.get(key(item.locationName));
    if (endpoint) { ... continue; }
    logger.warn({ itemId: item.id, type: item.type }, 'Gemini itinerary names a place SafarAI has no record of; using the deterministic planner');
    return null;
  }
}
```
Because SafarAI has zero curated records along the Kolkata–Siliguri corridor, any valid real-world attraction or dhaba returned by Gemini causes `groundAiPlaces` to return `null`.

**Result:** The Gemini response is completely discarded, and the system falls back to `synthesizeHeuristicItinerary()`.

#### Finding 3: Heuristic Planner Hardcodes Identical Time Slots & Generic Labels
In `AiPlanningService.synthesizeHeuristicItinerary` (`ai-planning.service.ts` lines 576–750):
1. **Loop Initialization per Day:**
   ```typescript
   for (let dayIndex = 1; dayIndex <= totalDays; dayIndex++) {
     let currentHour = 7;
     let currentMin = 30;
     const depTimeSlot = this.formatTimeSlot(currentHour, currentMin, 30);
     currentMin += 30;
     currentHour += 1;
     const driveTimeSlot = this.formatTimeSlot(currentHour, currentMin, 60);
   ```
   For **every day index**, `currentHour` and `currentMin` reset to 7:30 AM!
   - Day 1: Departure 07:30 AM – 08:00 AM, Drive 08:30 AM – 09:30 AM.
   - Day 2: Drive 08:30 AM – 09:30 AM.
   This causes identical, repeating time slots across multiple days.

2. **Hardcoded Sector Names:**
   ```typescript
   items.push({
     id: `item-d${dayIndex}-drive-1`,
     timeSlot: driveTimeSlot,
     type: 'DRIVE',
     title: `Highway drive`,
     description: `Drive along the planned route.`,
     locationName: `Highway Corridor Sector ${dayIndex}`,
     coordinates: {
       latitude: routeOutput.coordinates[Math.floor((routeOutput.coordinates.length * dayIndex) / (totalDays + 1))][1],
       longitude: routeOutput.coordinates[Math.floor((routeOutput.coordinates.length * dayIndex) / (totalDays + 1))][0],
     },
     durationMinutes: 60,
     estimatedCost: 200,
   });
   ```
   When no dhabas or viewpoints match (`dhabas.length === 0`), no food stops or scenic items are generated. The only items emitted are the hardcoded `Highway Corridor Sector ${dayIndex}` and the final destination arrival.

3. **Missing Departure on Day 2+:**
   ```typescript
   const previousStay = isFirstDay ? undefined : stays[(dayIndex - 2) % Math.max(1, stays.length)];
   if (isFirstDay || previousStay) {
     items.push({ type: 'DEPARTURE', ... });
   }
   ```
   Because `stays` is empty, `previousStay` is undefined. Therefore, Day 2 has **no departure item** at all—it abruptly begins with `Highway Corridor Sector 2` at 08:30 AM.

---

## 7. Recommended Learning & Development Sequence

To proceed safely with engineering improvements without destabilizing existing foundations:

1. **Phase 1: Real-Infrastructure Verification (Phase 8 Handoff)**
   - Run Docker Compose to launch real PostgreSQL 16 with PostGIS and Redis 7.
   - Execute Migration `0003_live_trip` against the test database and run `migration-0003-live-trip.test.ts`.
   - Execute integration tests with `SAFARAI_INTEGRATION_DB=1` to verify PostGIS spatial queries.
2. **Phase 2: Persistent State Migration**
   - Migrate `SosService` from the in-memory `Map` to Prisma `prisma.sosRequest`.
   - Configure a Redis adapter for `express-rate-limit` to enable distributed rate limiting.
3. **Phase 3: Verified Station Ingestion Adapter**
   - Implement an approved, verified CPO/OCPI station ingestion adapter.
   - Populate `lastVerifiedAt` and trusted sources so `PRODUCTION_CONNECTOR_TRUST` can promote stations from candidates to confirmed charging stops.
4. **Phase 4: Place Ingestion & Corridor Expansion**
   - Implement dynamic corridor place discovery (e.g., via Google Places or OSM Overpass) or expand seed coverage to major national corridors including Kolkata–Siliguri (NH 12).
   - Relax `groundAiPlaces` to allow validated geocoded entities with proper provenance tagging.
5. **Phase 5: Background Processing Engine**
   - Wire up `bullmq` to process background telemetry batching, periodic station availability scraping, and cache warming.

---

## 8. Verification & Audit Sign-Off

### Repository Cleanliness Check
- Working tree preserved; no changes staged.
- Only `DOCS/ENGINEERING-DEEP-DIVE.md` has been authored.
- No source code or environment files were modified.

**Report Compiled by:** Antigravity AI — Staff Software Architect & Senior Full-Stack Engineer\
**Date:** 2026-11-02\
**Verdict:** Complete, evidence-based architectural discovery completed successfully.
