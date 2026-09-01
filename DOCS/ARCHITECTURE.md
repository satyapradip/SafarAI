# SafarAI — System Architecture Document

**Document Version:** 1.1.0 (Senior Architect Hardened Baseline)  
**Status:** Approved for Implementation Baseline  
**System Title:** SafarAI EV Journey Intelligence Platform  
**Location:** `/DOCS/ARCHITECTURE.md`  

---

## 1. Monorepo Architecture & Repository Layout

SafarAI is architected as a high-performance **pnpm workspace monorepo** managed with **Turborepo** (`turbo.json`). This ensures shared TypeScript types, strict compilation boundaries, unified dependency management, and cached builds across all packages.

```
/safarai
├── DOCS/                       # Project governing documents (PRD, ARCHITECTURE, RULES, etc.)
│   ├── PRD.md
│   ├── ARCHITECTURE.md
│   ├── RULES.md
│   ├── PHASES.md
│   ├── PAGES.md
│   └── MEMORY.md
│
├── frontend/                   # Next.js Latest (App Router), React, Tailwind CSS, Leaflet
│   ├── src/
│   │   ├── app/                # App Router pages and route groups ((auth), (dashboard))
│   │   ├── components/         # UI design system, map loaders, widgets
│   │   │   ├── ui/             # Radix primitives + Tailwind components
│   │   │   ├── map/            # Dynamic Leaflet wrappers (SSR-safe)
│   │   │   └── shared/         # Skeletons, navbar, sidebar, error boundaries
│   │   ├── hooks/              # TanStack Query, useSocketRoom, useAuth hooks
│   │   ├── lib/                # API client with Refresh Queue interceptor
│   │   └── providers/          # QueryClientProvider, AuthProvider, SocketProvider
│   ├── public/                 # Static assets, map markers, icons
│   ├── package.json
│   ├── tailwind.config.ts
│   └── tsconfig.json
│
├── backend/                    # Express + TypeScript REST API & Real-time Server
│   ├── src/
│   │   ├── config/             # Environment variables & constants
│   │   ├── domain/             # Pure domain logic & deterministic heuristic engines
│   │   │   ├── prediction/     # RangePredictor (thermal/regen/drag) & SohEstimator
│   │   │   └── routing/        # Resilient 3-Tier Routing & Elevation Provider
│   │   ├── controllers/        # Express controllers (HTTP req/res translation)
│   │   ├── middleware/         # Auth, RBAC, Rate-limiting, Error handler, Pino
│   │   ├── routes/             # Express router definitions (/api/v1/...)
│   │   ├── services/           # Business logic layer (Transactions, bookings, trips)
│   │   ├── repositories/       # Prisma ORM & raw PostGIS SQL query layer (Dual-coord support)
│   │   ├── realtime/           # Socket.io server handlers & room managers
│   │   ├── jobs/               # BullMQ queue definitions and workers
│   │   ├── db/                 # Prisma schema, migrations, seeders
│   │   └── index.ts            # Server bootstrap & lifecycle hooks
│   ├── package.json
│   └── tsconfig.json
│
├── packages/
│   ├── types/                  # Shared TypeScript interfaces, DTOs, Zod schemas
│   │   ├── src/
│   │   │   ├── auth/           # Login, register, token payload schemas
│   │   │   ├── route/          # Route calculation request/response schemas
│   │   │   ├── station/        # Station, connector, slot booking schemas
│   │   │   ├── battery/        # Telemetry, SOH, degradation schemas
│   │   │   ├── trip/           # Trip logging, analytics, carbon schemas
│   │   │   ├── community/      # Review, fault report, SOS request schemas
│   │   │   ├── fleet/          # Fleet overview, aggregation schemas
│   │   │   └── index.ts
│   │   ├── package.json
│   │   └── tsconfig.json
│   │
│   └── config/                 # Shared dev configs
│       ├── eslint/             # ESLint base configurations
│       ├── tsconfig/           # Base strict tsconfig.json templates
│       └── prettier/           # Code styling rules
│
├── package.json                # Root package.json with pnpm workspaces
├── pnpm-workspace.yaml
├── turbo.json                  # Turborepo task pipeline definition
├── docker-compose.yml          # Local PostgreSQL+PostGIS & Redis containers
└── .env.example
```

---

## 2. High-Level System Architecture & Resilient Flow

```mermaid
flowchart TD
    subgraph Client Layer ["Frontend Client (Next.js Latest App Router)"]
        UI["React Server / Client Components"]
        APIClient["API Client + Auto-Refresh Promise Queue"]
        MapWrapper["Dynamic Leaflet Map (SSR-Safe Dynamic Import)"]
        SocketHook["useSocketRoom (Auto-cleanup subscriptions)"]
    end

    subgraph Edge & Ingress
        ReverseProxy["Reverse Proxy / Ingress\n(HTTPS / WSS / Helmet / CORS with Credentials)"]
    end

    subgraph Backend Application Server ["Express + TS API Service (/backend)"]
        Middlewares["Middlewares\n(Argon2 Auth, JWT/RBAC, RateLimit, Pino Logger)"]
        Controllers["Controllers & Routes (/api/v1/...)"]
        
        subgraph Domain Layer ["Domain & Calculation Engine"]
            RangePredictor["RangePredictor Engine\n(Kinetic Drag, Thermal Efficiency, Throttled Regen, HVAC)"]
            SohEstimator["SohEstimator Engine\n(Cycle Aging, Fast-Charge Stress, Arrhenius Thermal Fade)"]
            RoutingEngine["Resilient 3-Tier Routing Provider\n(1. Redis Cache -> 2. OSRM API -> 3. Offline Topo Synthesizer)"]
        end

        Services["Service Layer (Atomic Booking Transactions, SOS Triaging)"]
        Repositories["Repository Layer (Prisma + Dual-Coordinate PostGIS SQL)"]
        SocketIO["Socket.io Server (Rooms: stations, sos, fleet)"]
        BullMQWorker["BullMQ Worker (Queue: SOH Recalc, SOS Escalation Timeout)"]
    end

    subgraph Data & Storage Layer
        Postgres[("PostgreSQL 16 + PostGIS\nSpatial geography(Point, 4326) + Dual Float Lat/Lng + GiST")]
        Redis[("Redis 7\n(Token Rotation Denylist, OCM/OSRM Cache, Rate Limit, BullMQ)")]
    end

    subgraph External Public APIs
        OSRM["OSRM Routing API"]
        OpenElevation["Open-Elevation API"]
        OpenChargeMap["Open Charge Map API"]
    end

    UI <--> APIClient
    UI <--> MapWrapper
    UI <--> SocketHook
    
    APIClient <-->|"HTTPS REST + Refresh Cookie"| ReverseProxy
    SocketHook <-->|"WSS Real-time Push"| ReverseProxy
    
    ReverseProxy <--> Middlewares
    Middlewares <--> Controllers
    Controllers <--> Services
    Services <--> DomainLayer
    Services <--> Repositories
    Services <--> SocketIO
    Services <--> BullMQWorker
    
    Repositories <-->|"Prisma ORM & GiST Queries"| Postgres
    Services <-->|"Cache / Denylist / Queues"| Redis
    BullMQWorker <-->|"Job State"| Redis

    RoutingEngine <-->|"Cached Fetch (3.5s timeout)"| OSRM
    RoutingEngine <-->|"Cached Fetch (3.5s timeout)"| OpenElevation
    Services <-->|"Sync & Cache"| OpenChargeMap
```

---

## 3. Database Schema, Dual-Coordinate Mapping & PostGIS

### 3.1 Resolving the Prisma / PostGIS Binary (WKB) Dilemma
Prisma does not natively serialize PostGIS `geography(Point, 4326)` into clean JSON `{ latitude, longitude }` objects without raw queries. 

**Senior Architectural Solution:** We implement **Dual-Coordinate Modeling**:
1. All spatial tables store explicit `latitude DECIMAL(9,6)` and `longitude DECIMAL(9,6)` columns for standard Prisma relational queries.
2. The table maintains a generated or trigger-synchronized `location geography(Point, 4326)` column with a dedicated **GiST** index for sub-50ms native SQL spatial queries (`ST_DWithin`, `ST_Distance`).
3. A PostgreSQL database trigger `sync_location_point` ensures `location` is automatically updated whenever `latitude` or `longitude` changes:
```sql
CREATE OR REPLACE FUNCTION sync_location_point()
RETURNS TRIGGER AS $$
BEGIN
    NEW.location := ST_SetSRID(ST_MakePoint(NEW.longitude, NEW.latitude), 4326)::geography;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_sync_charging_stations_location
BEFORE INSERT OR UPDATE OF latitude, longitude ON charging_stations
FOR EACH ROW EXECUTE FUNCTION sync_location_point();
```

### 3.2 Full Entity-Relationship Model

```mermaid
erDiagram
    Fleet ||--o{ User : "employs / scopes"
    Fleet ||--o{ Vehicle : "owns"
    User ||--o{ Vehicle : "registers / drives"
    User ||--o{ ChargingSession : "books"
    User ||--o{ Trip : "logs"
    User ||--o{ StationReview : "authors"
    User ||--o{ SOSRequest : "creates"
    User ||--o{ SOSRequest : "assigned support staff"
    
    Vehicle ||--o{ ChargingSession : "charges"
    Vehicle ||--o{ Trip : "executes"
    Vehicle ||--o{ BatteryHealthLog : "records"
    Vehicle ||--o{ SOSRequest : "involves"

    ChargingStation ||--o{ ChargingSession : "hosts"
    ChargingStation ||--o{ StationReview : "receives"
    User ||--o{ ChargingStation : "administers (if Station Admin)"
```

### 3.3 Core Table Definitions

#### `users`
* `id` UUID PK
* `fleet_id` UUID NULL FK -> `fleets(id)`
* `name` VARCHAR(100) NOT NULL
* `email` VARCHAR(255) UNIQUE NOT NULL
* `password_hash` VARCHAR(255) NOT NULL (Argon2id)
* `role` ENUM (`DRIVER`, `FLEET_MANAGER`, `STATION_ADMIN`, `SUPPORT_STAFF`)
* `phone_number` VARCHAR(30) NULL
* `created_at`, `updated_at` TIMESTAMPTZ NOT NULL

#### `vehicles`
* `id` UUID PK
* `user_id` UUID NOT NULL FK -> `users(id)`
* `fleet_id` UUID NULL FK -> `fleets(id)`
* `make` VARCHAR(50), `model` VARCHAR(50), `year` INT
* `battery_capacity_kwh` DECIMAL(6,2) NOT NULL
* `usable_capacity_kwh` DECIMAL(6,2) NOT NULL (default 92% of nominal)
* `current_soc_percent` DECIMAL(5,2) NOT NULL CHECK (0-100)
* `preferred_connector` ENUM (`CCS2`, `TYPE2`, `CHADEMO`, `AC_TYPE1`, `GB_T`)
* `base_consumption_kwh_km` DECIMAL(5,3) NOT NULL (default 0.150)
* `odometer_km` DECIMAL(10,2) NOT NULL
* `created_at`, `updated_at` TIMESTAMPTZ NOT NULL

#### `charging_stations`
* `id` UUID PK
* `admin_user_id` UUID NULL FK -> `users(id)`
* `name` VARCHAR(150) NOT NULL, `network_name` VARCHAR(100) NOT NULL
* `address` TEXT NOT NULL
* `latitude` DECIMAL(9,6) NOT NULL
* `longitude` DECIMAL(9,6) NOT NULL
* `location` geography(Point, 4326) NOT NULL (GiST Indexed)
* `connector_types` ENUM[] NOT NULL
* `max_power_kw` DECIMAL(6,2) NOT NULL
* `tariff_per_kwh` DECIMAL(6,2) NOT NULL
* `total_slots` INT NOT NULL CHECK (> 0)
* `available_slots` INT NOT NULL CHECK (>= 0)
* `status` ENUM (`ACTIVE`, `UNDER_MAINTENANCE`, `OFFLINE`)
* `created_at`, `updated_at` TIMESTAMPTZ NOT NULL

#### `charging_sessions`
* `id` UUID PK
* `station_id` UUID NOT NULL FK -> `charging_stations(id)`
* `user_id` UUID NOT NULL FK -> `users(id)`
* `vehicle_id` UUID NOT NULL FK -> `vehicles(id)`
* `slot_start_time` TIMESTAMPTZ NOT NULL
* `slot_end_time` TIMESTAMPTZ NOT NULL
* `energy_delivered_kwh` DECIMAL(6,2) NULL
* `total_cost` DECIMAL(8,2) NULL
* `status` ENUM (`BOOKED`, `ACTIVE`, `COMPLETED`, `CANCELLED`)
* `created_at`, `updated_at` TIMESTAMPTZ NOT NULL

#### `trips`
* `id` UUID PK
* `user_id` UUID NOT NULL FK -> `users(id)`
* `vehicle_id` UUID NOT NULL FK -> `vehicles(id)`
* `start_location_name` VARCHAR(200), `end_location_name` VARCHAR(200)
* `start_latitude` DECIMAL(9,6), `start_longitude` DECIMAL(9,6)
* `end_latitude` DECIMAL(9,6), `end_longitude` DECIMAL(9,6)
* `start_point` geography(Point, 4326), `end_point` geography(Point, 4326)
* `distance_km` DECIMAL(8,2) NOT NULL, `duration_minutes` INT NOT NULL
* `energy_used_kwh` DECIMAL(6,2) NOT NULL
* `avg_speed_kmh` DECIMAL(5,2) NOT NULL
* `cost_incurred` DECIMAL(8,2) NOT NULL
* `ice_cost_baseline` DECIMAL(8,2) NOT NULL
* `co2_saved_kg` DECIMAL(8,2) NOT NULL
* `created_at` TIMESTAMPTZ NOT NULL

#### `battery_health_logs`
* `id` UUID PK
* `vehicle_id` UUID NOT NULL FK -> `vehicles(id)`
* `soh_percent` DECIMAL(5,2) NOT NULL CHECK (0-100)
* `fast_charge_count` INT NOT NULL DEFAULT 0
* `total_charge_cycles` INT NOT NULL DEFAULT 0
* `avg_temperature_c` DECIMAL(4,1) NOT NULL
* `high_temp_exposure_hrs` DECIMAL(6,1) NOT NULL DEFAULT 0
* `recorded_at` TIMESTAMPTZ NOT NULL

#### `station_reviews`
* `id` UUID PK
* `station_id` UUID NOT NULL FK -> `charging_stations(id)`
* `user_id` UUID NOT NULL FK -> `users(id)`
* `rating` INT NOT NULL CHECK (1-5)
* `comment` TEXT NOT NULL
* `fault_reported` BOOLEAN NOT NULL DEFAULT false
* `fault_details` TEXT NULL
* `created_at` TIMESTAMPTZ NOT NULL

#### `sos_requests`
* `id` UUID PK
* `user_id` UUID NOT NULL FK -> `users(id)`
* `vehicle_id` UUID NOT NULL FK -> `vehicles(id)`
* `assigned_support_staff_id` UUID NULL FK -> `users(id)`
* `latitude` DECIMAL(9,6) NOT NULL, `longitude` DECIMAL(9,6) NOT NULL
* `location` geography(Point, 4326) NOT NULL (GiST Indexed)
* `location_address` TEXT NOT NULL
* `issue_type` ENUM (`BATTERY_DEPLETED`, `CHARGER_UNREACHABLE`, `BREAKDOWN`, `OTHER`)
* `notes` TEXT NULL
* `status` ENUM (`OPEN`, `ASSIGNED`, `EN_ROUTE`, `RESOLVED`)
* `resolution_notes` TEXT NULL
* `created_at`, `updated_at` TIMESTAMPTZ NOT NULL

---

## 4. Resilient 3-Tier Routing & Elevation Provider

To prevent app failure when public third-party APIs are rate-limited or offline, the routing service uses a **3-Tier Fallback Provider**:

```mermaid
flowchart TD
    Req["Route & Elevation Request"] --> L1{"1. Redis Cache Hit?"}
    L1 -->|Yes| RetCache["Return Cached Route (< 5ms)"]
    L1 -->|No| L2{"2. Call OSRM / Open-Elevation\n(3.5s timeout)"}
    L2 -->|Success| CacheAndRet["Save to Redis Cache & Return"]
    L2 -->|Timeout / 429 / Offline| L3["3. Deterministic Topographic Synthesizer\n(Haversine Interpolation + Regional Elevation Seed)"]
    L3 --> RetFallback["Return Valid Fallback Route + Warning Banner"]
```

* **Tier 1 (Redis Cache):** Cache route geometry and elevation by geohash keys (`cache:route:<hash>`) with 24h TTL.
* **Tier 2 (Live API):** Calls OSRM and Open-Elevation with 3.5s timeout and exponential backoff retry.
* **Tier 3 (Topographic Synthesizer):** If live APIs are unreachable, generates step geometry via high-resolution Haversine waypoint interpolation and realistic elevation curves based on terrain lookup tables. This guarantees **zero 500 errors and uninterrupted demos**.

---

## 5. Pure TypeScript Prediction Engines

### 5.1 `RangePredictor` (Hardened Mathematical Formulation)

$$E_{\text{step}, i} = d_i \cdot C_{\text{base}} \cdot F_{\text{speed}}(v_i) \cdot K_{\text{temp}}(T_{\text{ambient}}) + E_{\text{elevation}, i} + P_{\text{HVAC}} \cdot \frac{t_i}{60}$$

Where:
1. **Speed Drag Factor ($F_{\text{speed}}$):**
   $$F_{\text{speed}}(v) = 1.0 + 0.00008 \cdot \max(0, v - 60)^{2.2}$$
2. **Temperature Efficiency Multiplier ($K_{\text{temp}}$):**
   Lithium battery internal resistance increases in cold temperatures:
   $$K_{\text{temp}}(T) = \begin{cases} 1.0 + 0.012 \cdot (20 - T) & \text{if } T < 20^\circ\text{C} \\ 1.0 & \text{if } 20^\circ\text{C} \le T \le 30^\circ\text{C} \\ 1.0 + 0.006 \cdot (T - 30) & \text{if } T > 30^\circ\text{C} \end{cases}$$
3. **Elevation Energy & Regenerative Braking ($E_{\text{elevation}}$):**
   $$\Delta E = \Delta h_i \cdot \frac{m \cdot g}{3.6 \times 10^6}$$
   * If $\Delta h_i > 0$ (uphill): $E_{\text{elevation}} = \frac{\Delta E}{\eta_{\text{climb}}}$ with $\eta_{\text{climb}} = 0.88$.
   * If $\Delta h_i < 0$ (downhill regen): $E_{\text{elevation}} = \Delta E \cdot \eta_{\text{regen}} \cdot R_{\text{regen}}(\text{SOC})$ with $\eta_{\text{regen}} = 0.65$.
   * **Regen Throttling ($R_{\text{regen}}$):** Throttled at high SOC to prevent cell overvoltage:
     $$R_{\text{regen}}(\text{SOC}) = \begin{cases} 1.0 & \text{if } \text{SOC} \le 85\% \\ \frac{100 - \text{SOC}}{15} & \text{if } 85\% < \text{SOC} < 100\% \\ 0.0 & \text{if } \text{SOC} \ge 100\% \end{cases}$$
4. **HVAC Auxiliary Power ($P_{\text{HVAC}}$):**
   $$P_{\text{HVAC}} = 0.35\text{ kW (base electronics)} + \begin{cases} 0.08 \cdot |22 - T_{\text{ambient}}| & \text{if AC active} \\ 0.0 & \text{if AC off} \end{cases}$$

### 5.2 `SohEstimator` (Battery Degradation Model)

$$\text{SOH}_{\text{est}} = 100.0 - \left( N_{\text{cycles}} \cdot 0.018\% + N_{\text{fast\_charge}} \cdot 0.045\% + H_{>35^\circ\text{C}} \cdot 0.0035\% + H_{\text{dwell } 100\%} \cdot 0.002\% \right)$$

---

## 6. Race-Condition-Proof Slot Reservation Engine

To prevent double-booking during concurrent user requests:

```sql
-- Atomic check and reserve inside a PostgreSQL SERIALIZABLE transaction
BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ;

-- 1. Lock the station row for update
SELECT id, total_slots, status FROM charging_stations 
WHERE id = $station_id FOR UPDATE;

-- 2. Count overlapping active sessions
SELECT COUNT(*) AS active_count FROM charging_sessions
WHERE station_id = $station_id
  AND status IN ('BOOKED', 'ACTIVE')
  AND slot_start_time < $new_end_time
  AND slot_end_time > $new_start_time;

-- 3. If active_count < total_slots -> INSERT session, else RAISE EXCEPTION 'SLOT_UNAVAILABLE';
INSERT INTO charging_sessions (id, station_id, user_id, vehicle_id, slot_start_time, slot_end_time, status)
VALUES ($id, $station_id, $user_id, $vehicle_id, $new_start_time, $new_end_time, 'BOOKED');

COMMIT;
```

---

## 7. Frontend Architecture & Leaflet SSR Hydration Safety

Next.js App Router renders on the server where `window` and `document` do not exist. To prevent SSR crashes with Leaflet:

1. **SSR-Safe Dynamic Map Loading:**
```typescript
// frontend/src/components/map/DynamicMap.tsx
import dynamic from 'next/dynamic';
import { MapSkeleton } from '@/components/map/MapSkeleton';

export const DynamicMap = dynamic(
  () => import('@/components/map/LeafletMapContainer'),
  { ssr: false, loading: () => <MapSkeleton /> }
);
```
2. **Auto-Refresh Interceptor Promise Queue:**
   The frontend API client (`/frontend/src/lib/api-client.ts`) implements a singleton refresh lock:
   * When the first `401 Unauthorized` arrives, it triggers a single `POST /api/v1/auth/refresh`.
   * Parallel failing requests join an internal Promise queue.
   * When the refresh completes, all queued requests retry simultaneously with the new JWT Bearer token without triggering race conditions or multiple refresh attempts.

3. **Socket Room Lifecycle Hook (`useSocketRoom`):**
```typescript
// frontend/src/hooks/useSocketRoom.ts
export function useSocketRoom(room: string, events: Record<string, Function>) {
  useEffect(() => {
    const socket = getSocketInstance();
    socket.emit('join_room', room);
    Object.entries(events).forEach(([evt, handler]) => socket.on(evt, handler));
    return () => {
      socket.emit('leave_room', room);
      Object.entries(events).forEach(([evt, handler]) => socket.off(evt, handler));
    };
  }, [room]);
}
```

---

## 8. Architectural Decision Records (ADRs)

* **ADR-001 (Monorepo Layout):** Standardized on `/frontend`, `/backend`, `/packages/types`, `/packages/config`, and `/DOCS`.
* **ADR-002 (Dual-Coordinate Spatial Architecture):** Implemented explicit `latitude` / `longitude` float columns synchronized via trigger to `location geography(Point, 4326)` for seamless Prisma serialization alongside high-speed GiST spatial queries.
* **ADR-003 (3-Tier Resilient Routing Provider):** Implemented Redis Cache $\rightarrow$ Live API $\rightarrow$ Offline Topographic Synthesizer fallback chain to guarantee zero 500 errors and 100% demo uptime.
* **ADR-004 (Hardened Prediction Physics):** Enhanced `RangePredictor` with ambient temperature electrochemical efficiency curves and high-SOC regenerative braking throttling.
* **ADR-005 (Repeatable Read Slot Booking):** Enforced PostgreSQL transactional locking for slot reservations to guarantee zero double-booking under high concurrency.
* **ADR-006 (Client Token Refresh Queue):** Built single-flight refresh lock interceptor in frontend client to eliminate refresh token race conditions.
* **ADR-007 (SSR-Safe Map Strategy):** Isolated all Leaflet imports behind client-only dynamic boundaries with explicit loading skeletons.
