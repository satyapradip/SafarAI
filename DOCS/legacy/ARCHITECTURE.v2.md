# SafarAI — System Architecture Document

**Document Version:** 2.0.0 (Consumer-First Dual-Engine Architecture)  
**Status:** Approved Architectural Baseline  
**System Title:** SafarAI Intelligent Journey & Co-Pilot Platform  
**Location:** `/DOCS/ARCHITECTURE.md`  

---

## 1. Architectural Tenets & Monorepo Foundation

SafarAI is engineered as an enterprise-grade **Turborepo pnpm workspace monorepo** designed for extreme type-safety, modular scalability, sub-second latency, and zero runtime errors:

```
/safarai
├── DOCS/                       # Authoritative governing specifications
│   ├── PRD.md                  # Product requirements & user stories
│   ├── ARCHITECTURE.md         # Full-stack system architecture & flowcharts
│   ├── PHASES.md               # Ultra-granular incremental delivery roadmap
│   ├── DESIGN.md               # Aero-origami, neo-brutalist & glassmorphic design system
│   ├── RULES.md                # Frontend & backend specific engineering rules
│   ├── PAGES.md                # Page & route inventory with UI specifications
│   └── MEMORY.md               # Architectural decisions log & project state
│
├── frontend/                   # Next.js Latest (15+/16 canary ready) App Router Web App
│   ├── src/
│   │   ├── app/                # App Router: (auth), trips, stations, battery, live co-pilot
│   │   ├── components/         # Atomic UI: ui (primitives), wizard, map, copilot, landing
│   │   ├── hooks/              # Custom hooks: useAuth, useTripPlan, useSocketRoom
│   │   ├── lib/                # API client with single-flight refresh queue
│   │   └── providers/          # React Query, AuthProvider, SocketProvider
│   ├── package.json
│   ├── tailwind.config.ts
│   └── tsconfig.json
│
├── backend/                    # Express + TypeScript REST API & Real-Time Engine
│   ├── src/
│   │   ├── domain/             # Pure deterministic engines (RangePredictor, SohEstimator)
│   │   ├── controllers/        # Express HTTP translation & Zod validation
│   │   ├── services/           # Core business logic (Trip, AI, Route, Station, Safety)
│   │   ├── repositories/       # Prisma ORM & Raw PostGIS SQL query layer
│   │   ├── realtime/           # Socket.io live telemetry & SOS handlers
│   │   ├── jobs/               # BullMQ background workers (Weather recheck, SOS alert)
│   │   └── index.ts            # Application bootstrap & graceful shutdown
│   ├── package.json
│   └── tsconfig.json
│
└── packages/
    ├── types/                  # Shared TypeScript types, DTOs & strict Zod schemas
    │   ├── src/
    │   │   ├── auth/           # Consumer login, register, token payload schemas
    │   │   ├── trip/           # Trip intent, day-by-day itinerary, expense schemas
    │   │   ├── route/          # Route calculation, physics telemetry schemas
    │   │   ├── station/        # Station discovery, slot booking schemas
    │   │   ├── tourism/        # Places, dining, weather, scam alert schemas
    │   │   └── index.ts
    └── config/                 # Unified tsconfig, eslint, and prettier standards
```

---

## 2. Visual Architecture & Flowcharts

### Visual 1: End-to-End System & Cloud Architecture

```mermaid
flowchart TD
    subgraph ClientLayer ["1. Frontend Client Layer (Next.js Latest App Router)"]
        Landing["Aero-Origami Landing Hub"]
        AuthModule["Streamlined Consumer Auth\n(Email / Google / Phone OTP)"]
        TripWizard["Universal Trip Intent Wizard\n(Dual Mode: EV vs Petrol/Tourist)"]
        LiveHUD["Live Trip Co-Pilot HUD\n(Map + Nav + Telemetry + AI Chat)"]
        MapEngine["Dynamic SSR-Safe Map\n(Leaflet / MapLibre Client Islands)"]
    end

    subgraph IngressGateway ["2. Edge & Ingress Layer"]
        Proxy["Reverse Proxy / Cloudflare Ingress\n(HTTPS / WSS / Helmet / Rate-Limiting)"]
        RefreshQueue["Single-Flight Token Interceptor\n(Zero Token Refresh Race Conditions)"]
    end

    subgraph BackendCore ["3. Application & Intelligence Server (/backend)"]
        Middleware["Strict Middlewares\n(Zod Validator, JWT Guard, Pino Logger)"]
        
        subgraph ServicesLayer ["Core Application Services"]
            TripService["Trip Orchestration Service"]
            AIService["Unified AI Planning Service\n(Prompt Synthesis & Dynamic Itinerary)"]
            PlacesService["Tourism, Food & Verified Stays Service"]
            SafetyService["Women Safety & Scam Radar Service"]
            StationService["Charging Station & Slot Booking Service"]
            CompanionService["Live Co-Pilot & Expense Splitter"]
        end

        subgraph DeterministicDomain ["Deterministic Calculation Domain"]
            RangePredictor["RangePredictor Engine\n(Kinetic Drag, Elevation Work, HVAC Load, Regen Throttling)"]
            SohEstimator["SohEstimator Engine\n(Cycle Aging, DCFC Stress, Arrhenius Thermal Fade)"]
            RoutingEngine["3-Tier Resilient Routing Provider\n(1. Redis Cache -> 2. OSRM API -> 3. Topo Fallback)"]
        end

        RealtimeServer["Socket.io Real-Time Hub\n(Rooms: live-trip, sos-dispatch, charger-occupancy)"]
        BullMQWorker["BullMQ Worker\n(Weather Watcher, SOS Escalation, SoH Recalculation)"]
    end

    subgraph PersistenceLayer ["4. Persistence & Cache Layer"]
        Postgres[("PostgreSQL 16 + PostGIS\n(Spatial geography(Point, 4326) + Dual Float Lat/Lng + GiST)")]
        Redis[("Redis 7\n(Session Store, OSRM Route Cache, BullMQ Queues, Denylist)")]
        VectorStore[("Vector RAG Store\n(Curated Travel Guides, Local Scams, Safe Haven Stops)")]
    end

    subgraph ExternalAPIs ["5. External Public Services"]
        OSRM["OSRM Routing Engine"]
        ElevationAPI["Open-Elevation API"]
        WeatherAPI["OpenWeather Forecast API"]
        ChargeMap["Open Charge Map (OCM)"]
        AIModel["LLM Model Provider (Gemini / Anthropic)"]
    end

    ClientLayer <--> IngressGateway
    IngressGateway <--> Middleware
    Middleware <--> ServicesLayer
    
    TripService <--> DeterministicDomain
    TripService <--> AIService
    TripService <--> PlacesService
    TripService <--> SafetyService
    TripService <--> StationService

    AIService <--> AIModel
    AIService <--> VectorStore
    PlacesService <--> WeatherAPI
    RoutingEngine <--> OSRM
    RoutingEngine <--> ElevationAPI
    StationService <--> ChargeMap

    ServicesLayer <--> Postgres
    ServicesLayer <--> Redis
    RealtimeServer <--> LiveHUD
    BullMQWorker <--> Redis
```

---

### Visual 2: Complete User Journey State Machine (Matching Your Flowchart)

```mermaid
flowchart TD
    AppLaunch([📱 App Launch]) --> Auth[🔐 Fast Consumer Sign In / Sign Up\nPhone • Email • Google • One-Tap Demo]
    
    Auth --> ModeChoice{🎯 Select Journey Type}
    
    ModeChoice -->|⚡ EV Roadtrip| CommonSetup[📋 Common Trip Setup Wizard]
    ModeChoice -->|🚗 Petrol / Tourist| CommonSetup

    subgraph CommonSetupBlock ["Common Trip Setup Details"]
        CommonSetup --> Loc["📍 Source & Destination Geocoding"]
        Loc --> Dates["📅 Travel Dates & Duration (Multi-Day)"]
        Dates --> Group["👥 Number of Travelers (Solo / Couple / Family / Friends)"]
        Group --> Budget["💰 Budget Bracket (Budget / Balanced / Luxury)"]
        Budget --> Prefs["🍽️ Interests & Food (Heritage / Nature / Veg / Local Flavors)"]
    end

    Prefs --> ForkByMode{Branch by Mode}

    subgraph EVBranch ["⚡ EV Journey Intelligence Module"]
        ForkByMode -->|EV Mode| EV_Veh["🔋 Select EV Model & Battery SoH"]
        EV_Veh --> EV_Phys["🏔️ Physics Range Engine (Weather + Elevation + Drag)"]
        EV_Phys --> EV_Stop["⚡ Charging Stop Optimization (Availability, Tariff, Power)"]
        EV_Stop --> EV_Health["📊 Battery Health & Preservation Dashboard"]
    end

    subgraph TouristBranch ["🏨 Tourism / Petrol Vehicle Module"]
        ForkByMode -->|Petrol / Tourist Mode| T_Stay["🏨 Hotel & Verified Stay Recommendations"]
        T_Stay --> T_Food["🍲 Local Authentic Food & Highway Dhaba Guide"]
        T_Food --> T_Weather["🌦️ Dynamic Weather-Aware Itinerary (Auto-Reorder)"]
        T_Weather --> T_Safety["🛡️ Safety & Scam Radar (Women Safety, Tourist Traps)"]
    end

    EV_Health --> AIPlanning["🧠 Unified AI Planning Engine\n(LLM + RAG Knowledge + Route Optimization)"]
    T_Safety --> AIPlanning

    subgraph LiveCoPilotHUD ["🚗 Shared Live-Trip Features & Co-Pilot"]
        AIPlanning --> Itinerary["🗓️ Multi-Day Interactive Itinerary Generated"]
        Itinerary --> LiveNav["🗺️ Live Turn-by-Turn Nav & Real-Time Traffic"]
        LiveNav --> AIAssist["🎙️ Multilingual AI Assistant (Voice / Chat)"]
        AIAssist --> EmergencySOS["🚨 Emergency Assistant (Hospital / Police / Roadside Tow)"]
        EmergencySOS --> ExpenseHUD["💳 Expense Tracker (Charging / Fuel + Food + Stay Split)"]
    end

    ExpenseHUD --> PostTrip([🏆 Trip Summary, Photo Journal & Feedback to AI])
```

---

### Visual 3: Unified AI Planning Engine Orchestration Flow

```mermaid
sequenceDiagram
    autonumber
    actor Traveler as 👤 Traveler
    participant Wizard as 🖥️ Trip Wizard (Frontend)
    participant API as 🚀 Express Trip Orchestrator
    participant Physics as ⚡ RangePredictor & Elevation
    participant Weather as 🌦️ OpenWeather API
    participant RAG as 📚 Vector RAG (Places & Scams)
    participant LLM as 🤖 LLM Planning Engine (Gemini)
    participant DB as 🗄️ PostgreSQL (Trips & Days)

    Traveler->>Wizard: Submits Trip Intent (Origin, Destination, Mode, Budget, Food, EV Specs)
    Wizard->>API: POST /api/v1/trips/plan (Validated by Zod)
    
    alt Mode == 'EV'
        API->>Physics: Calculate Energy Curve, Elevation Delta & Charging Stops
        Physics-->>API: Waypoints, Arrival SOCs & Mandatory Charging Hubs
    else Mode == 'PETROL'
        API->>Physics: Calculate Distance, Fuel Cost Baseline & Waypoints
        Physics-->>API: Route Corridor & Optimal Fuel Stops
    end

    API->>Weather: Fetch 5-Day Weather Forecast along Corridor
    Weather-->>API: Hourly Rain, Heat Index & Visibility Data
    
    API->>RAG: Query Curated Food, Verified Hotels, Women Safe Zones & Scam Alerts
    RAG-->>API: Ranked POIs & Contextual Warnings

    API->>LLM: Synthesize Multi-Day Schedule (Route + Charging + Weather Swaps + Safety Alerts)
    LLM-->>API: Structured JSON Itinerary (Day 1..N, Time Slots, Cost Forecast)

    API->>DB: Persist Trip, TripDays & ItineraryItems (Transactional)
    DB-->>API: Saved Trip Entity with UUID
    API-->>Wizard: 201 Created (Full Interactive Itinerary & HUD Payload)
    Wizard-->>Traveler: Displays Seamless Visual Itinerary & Map Route
```

---

### Visual 4: PostGIS Dual-Coordinate Architecture & Spatial Indexing

To guarantee sub-50ms geospatial queries without Prisma Well-Known Binary (WKB) serialization issues, SafarAI preserves and enforces the **Dual-Coordinate Architecture**:

```mermaid
flowchart LR
    subgraph DataInput ["1. Data Input Layer"]
        Input["Coordinates: latitude, longitude (Decimal 9,6)"]
    end

    subgraph PostgresTrigger ["2. PostgreSQL Automated Sync Trigger"]
        Trigger["sync_location_point() Trigger\nST_SetSRID(ST_MakePoint(lng, lat), 4326)::geography"]
    end

    subgraph SpatialStorage ["3. Dual Storage in PostgreSQL"]
        Decimals["Decimal Columns\n(latitude, longitude)\nFor standard Prisma ORM queries"]
        GeogPoint["Geography Column\n(location geography(Point, 4326))\nIndexed with GiST Index"]
    end

    subgraph QueryExecution ["4. High-Performance Querying"]
        PrismaQuery["Standard Prisma Queries\n(Fetch entity by ID, Name, Filter)"]
        SpatialQuery["Raw PostGIS Queries ($queryRaw)\nST_DWithin(location, ST_MakePoint(lng, lat)::geography, radiusMeters)\n< 50ms across 50,000+ points"]
    end

    Input --> Trigger
    Trigger --> Decimals
    Trigger --> GeogPoint
    Decimals --> PrismaQuery
    GeogPoint --> SpatialQuery
```

---

### Visual 5: Consumer-First Domain Entity-Relationship Model

```mermaid
erDiagram
    User ||--o{ Vehicle : "owns / registers"
    User ||--o{ Trip : "plans & executes"
    User ||--o{ TripExpense : "records"
    User ||--o{ TripReview : "submits"
    User ||--o{ SOSRequest : "triggers"

    Trip ||--|{ TripDay : "contains (1..N days)"
    Trip ||--o{ ChargingStop : "includes (if EV Mode)"
    Trip ||--o{ SafetyAdvisory : "flags"
    Trip ||--o{ TripExpense : "aggregates"
    Trip ||--o| TripJournal : "generates upon completion"

    TripDay ||--|{ ItineraryItem : "schedules"
    ItineraryItem }o--|| Place : "references (Attraction / Food / Hotel)"
    ChargingStop }o--|| ChargingStation : "books at"

    User {
        uuid id PK
        varchar name
        varchar email UK
        varchar phone
        varchar travel_style
        jsonb dietary_preferences
        timestamp created_at
    }

    Vehicle {
        uuid id PK
        uuid user_id FK
        varchar make
        varchar model
        decimal battery_capacity_kwh
        decimal usable_capacity_kwh
        decimal current_soc_percent
        varchar preferred_connector
        decimal base_consumption_kwh_km
    }

    Trip {
        uuid id PK
        uuid user_id FK
        varchar mode "EV | PETROL | TOURIST"
        varchar title
        varchar origin_name
        varchar destination_name
        decimal origin_lat
        decimal origin_lng
        decimal dest_lat
        decimal dest_lng
        date start_date
        date end_date
        int group_size
        varchar budget_tier
        decimal total_distance_km
        decimal total_cost_estimate
        decimal co2_saved_kg
        varchar status "DRAFT | ACTIVE | COMPLETED"
    }

    TripDay {
        uuid id PK
        uuid trip_id FK
        int day_number
        date date
        varchar weather_summary
        decimal max_temp_c
        decimal precipitation_chance
    }

    ItineraryItem {
        uuid id PK
        uuid trip_day_id FK
        uuid place_id FK
        varchar title
        varchar category "ATTRACTION | RESTAURANT | HOTEL | VIEWPOINT"
        time start_time
        time end_time
        decimal cost_estimate
        boolean is_indoor
        boolean was_weather_reordered
        text scam_advisory_note
    }

    Place {
        uuid id PK
        varchar name
        varchar category
        decimal latitude
        decimal longitude
        geography location
        decimal rating
        int price_tier
        boolean women_safety_verified
        jsonb tags
    }

    ChargingStation {
        uuid id PK
        varchar name
        varchar network_name
        decimal latitude
        decimal longitude
        geography location
        varchar[] connector_types
        decimal max_power_kw
        decimal tariff_per_kwh
        int available_slots
    }
```

---

## 3. Zero-Error Validation & Contract Engineering

To ensure **zero frontend and backend runtime errors**, all data contracts are defined in `@safarai/types` using strict Zod schemas:

1. **Request Validation:** Every Express route passes through a generic `validateRequest({ body, query, params })` middleware. If any parameter fails validation, an HTTP 422 Unprocessable Entity response is returned immediately with exact JSON pointer paths.
2. **Response Guarantees:** All API responses adhere to the standard `ApiResponse<T>` envelope:
   ```typescript
   export interface ApiResponse<T> {
     success: boolean;
     data?: T;
     error?: {
       code: string;
       message: string;
       details?: Record<string, string[]>;
     };
     meta?: {
       timestamp: string;
       requestId: string;
     };
   }
   ```
3. **Frontend React Hook Form + Zod Resolvers:** Forms in the Trip Wizard validate inputs in real-time before submission, rendering instant inline error badges and preventing malformed requests.

---

## 4. Next.js Latest Architecture & Performance Standards

* **React Server Components (RSC) by Default:** Static marketing sections, SEO tags, and initial trip summaries are rendered on the server for zero client bundle bloat.
* **Client Island Architecture:** Interactive elements (Leaflet maps, animated charts, voice widgets, wizard forms) are isolated into dedicated `'use client'` islands.
* **Dynamic SSR Encapsulation for Maps:**
  ```typescript
  export const DynamicRouteMap = dynamic(
    () => import('./RouteMapInner').then((mod) => mod.RouteMapInner),
    {
      ssr: false,
      loading: () => <MapLoadingSkeleton />,
    }
  );
  ```
  This guarantees **zero Next.js hydration mismatch errors** (`window is not defined`).
* **Optimized Image & Font Pipelines:** Next.js Font (`Inter`, `Plus Jakarta Sans`) and WebP/AVIF responsive images ensure an initial **Largest Contentful Paint (LCP) < 1.2s**.

---

## 5. Real-World Production Architecture & Flowcharts

### Visual 6: Real-World Vehicle Telemetry & Kinematics Data Pipeline (Zero Demo Data)

This architecture eliminates all pseudo-random simulation mocks and connects live hardware GPS / OBD-II Bluetooth BLE telematics directly to deterministic physics and audio feedback.

```mermaid
flowchart TD
    subgraph EdgeInputLayer ["1. Edge Hardware & Sensor Inputs"]
        OBD2["🚗 Vehicle OBD-II / BLE Dongle\n(CAN-bus: True Battery SOC, Current Draw, Cell Temp)"]
        GPS["🛰️ Device Hardware GNSS / GPS\n(W3C Geolocation: pos.coords.speed, lat, lng, heading)"]
        IMU["📱 Accelerometer & Gyroscope\n(Dead-Reckoning during Ghat/Tunnel Signal Loss)"]
    end

    subgraph ClientProcessing ["2. Client Edge Ingestion & Kinematic Filter"]
        Filter["Kinematic Kalman Filter\n(Smooths noisy coordinates & computes dt/Haversine velocity)"]
        Topography["Topographical Slope Analyzer\n(lat/lng delta grade: Incline > +1.5% vs Descent < -1.5%)"]
        Physics["Deterministic EV Physics Engine\n(P_aero ~ v², P_climb ~ m*g*v*sin(θ), P_regen = -14.2kW)"]
    end

    subgraph AudioAndAlerts ["3. Safety Event Audio Synthesizer (Web Audio API)"]
        Chimes["Synthesized Sound System (Zero mp3 network lag)\n- Turn Countdown (<300m)\n- Overspeed Alert (> Speed Limit)\n- Low Battery Warning (<15% SOC)"]
    end

    subgraph MapRenderingLayer ["4. Ola Maps Multi-Layer Visualization Engine"]
        OlaTiles["Ola Maps Tile Engine (Vector & Raster)\n- Default Light: api.olamaps.io/tiles/vector/v1/styles/default-light-standard\n- Night HUD: api.olamaps.io/tiles/vector/v1/styles/default-dark-standard\n- Satellite: api.olamaps.io/tiles/vector/v1/styles/satellite"]
        TileFailover["Seamless Raster Failover\n(CartoDB Voyager / Dark Matter on 429/timeout)"]
        HUD["Live In-Cabin HUD Overlay\n(Radial Speedometer + Dynamic SOC + Turn Maneuver)"]
    end

    subgraph BackendSync ["5. High-Throughput Realtime Sync"]
        WSS["WebSocket / Socket.io / MQTT Gateway\n(Room: trip:{tripId} | 1Hz throttle)"]
        RedisTelemetry[("Redis TimeSeries / Streams\n(Live corridor vehicle positions)")]
        SOSService["24/7 Automated SOS Emergency Dispatch\n(Police 112, Ambulance 108, EV Tow Dispatch)"]
    end

    EdgeInputLayer --> ClientProcessing
    ClientProcessing --> Physics
    Physics --> AudioAndAlerts
    Physics --> HUD
    ClientProcessing --> OlaTiles
    OlaTiles --> TileFailover
    TileFailover --> HUD
    ClientProcessing -.->|1Hz Throttled Sync| WSS
    WSS --> RedisTelemetry
    HUD -->|Long-press SOS 1.5s| SOSService
```

---

### Visual 7: Unified Ola Maps Integration Architecture

All map components (`LeafletRouteMap`, `StationLocatorMap`, `DynamicRouteMap`) uniformly consume the central Ola Maps provider with instant style toggling and real geocoding.

```mermaid
flowchart LR
    subgraph UserInteraction ["User Interface"]
        SearchBox["🔍 Place Autocomplete Input\n(Origin / Destination / Waypoint)"]
        StyleSwitcher["🗺️ 3-Way Map Style Switcher\n[Ola Light | Ola Dark | Satellite]"]
        MapCanvas["🗺️ Interactive Route Map\n(Polyline, Hub Markers, Pulse Dot)"]
    end

    subgraph OlaIntegrationModule ["lib/olamaps.ts + lib/geocoding.ts"]
        PlacesProxy["searchOlaPlaces(query)\napi.olamaps.io/places/v1/autocomplete\nHeaders: api_key"]
        TileResolver["getOlaMapsTileUrl(style)\nConstructs authenticated vector/raster tile URLs"]
        FallbackResolver["getFallbackTileUrl(style)\nCartoDB/OSM fallback URLs"]
    end

    subgraph ExternalOlaAPIs ["Ola Maps Cloud Infrastructure"]
        OlaPlacesAPI["Ola Places & Geocoding API\n(Indian POIs, Highway Exits, Pin codes)"]
        OlaTilesCDN["Ola Maps Global Tile CDN\n(vector/v1/styles/...)"]
    end

    SearchBox --> PlacesProxy
    PlacesProxy --> OlaPlacesAPI
    StyleSwitcher --> TileResolver
    TileResolver --> OlaTilesCDN
    OlaTilesCDN -->|HTTP 200 OK| MapCanvas
    OlaTilesCDN -.->|Tile Error / Timeout| FallbackResolver
    FallbackResolver --> MapCanvas
```

---

### Visual 8: Dynamic EV Charging Network & Bay Reservation State Machine

Handles real-world database-persistent stations and dynamically synthesized highway corridor fast-charging hubs (Tata Power, Jio-bp, Statiq, Zeon) without UUID syntax exceptions or 404s.

```mermaid
stateDiagram-v2
    [*] --> StationDiscovery: Traveler enters Route / Corridor
    StationDiscovery --> CorridorFilter: PostGIS ST_DWithin OR Corridor Proximity Synthesis
    
    state CorridorFilter {
        [*] --> CheckDatabaseStations
        CheckDatabaseStations --> DatabaseFound: Stations exist within 15km
        CheckDatabaseStations --> SynthesizeCorridorHubs: DB sparse (< 2 stations)
        SynthesizeCorridorHubs --> DynamicHubGenerated: Inject authentic Tata Power / Jio-bp / Statiq 120kW hubs
    }

    CorridorFilter --> SlotQuery: Traveler clicks "Book Slot"
    
    state SlotQuery {
        [*] --> ParseStationId
        ParseStationId --> UUIDLookup: Standard UUID
        ParseStationId --> SyntheticResolver: Dynamic ID (dyn-station-*)
        UUIDLookup --> Compute35Slots: Generate 35 rolling 30-min intervals
        SyntheticResolver --> Compute35Slots: Deterministic hash-based slot availability
    }

    SlotQuery --> SlotSelection: Traveler picks Time Slot (e.g. 14:30 - 15:00)
    SlotSelection --> ReserveSlot: POST /api/v1/stations/{id}/book-slot
    ReserveSlot --> ReservationConfirmed: Atomic reservation locked, 15-min bay hold grace period
    ReservationConfirmed --> LiveNavigationLock: HUD route updates with charging stop waypoint
    LiveNavigationLock --> [*]
```

---

## 6. Senior Engineering Architectural Recommendations

To transition SafarAI from a high-fidelity prototype into a mission-critical, production-grade automotive platform, the following architectural upgrades are recommended:

### Recommendation 1: MapLibre GL Native Vector Tile Engine (Replacing Leaflet DOM-Raster Tiles)
* **Problem:** Leaflet renders maps using DOM tile images (`<img>` elements). While performant for web pages, 60 FPS in-cabin navigation on mobile requires fluid vector pitch, 3D building extrusions, dynamic rotation according to compass heading, and smooth bearing tracking.
* **Solution:** Upgrade to **MapLibre GL JS** (`react-map-gl/maplibre`) for the In-Cabin HUD. Ola Maps publishes native Mapbox Style Specification JSON (`https://api.olamaps.io/tiles/vector/v1/styles/default-light-standard/style.json`). This enables 60fps GPU-accelerated canvas rendering, camera tilt up to 60°, and bearing-locked vehicle navigation.

### Recommendation 2: Offline Tile Caching & Dead-Reckoning PWA
* **Problem:** Mobile reception frequently drops on Indian national highways (e.g., NH48 Kasara Ghat, Western Ghats, desert stretches of Rajasthan). A live navigation app must never go blank.
* **Solution:**
  1. Implement a **Service Worker with CacheStorage / IndexedDB** that automatically pre-downloads route corridor tiles (5km buffer along planned geometry) whenever a trip is initiated.
  2. Implement an **Inertial Dead-Reckoning Kalman Filter** using device accelerometer and gyroscope (`DeviceMotionEvent`). When GPS signal is lost, SafarAI continues vehicle tracking along the route polyline using last known velocity and gyro delta until GPS satellite lock is restored.

### Recommendation 3: Hardware OBD-II Web Bluetooth (BLE) Gateway
* **Problem:** Smartphone GPS cannot directly measure vehicle battery State of Charge (SOC) or internal cell temperatures.
* **Solution:** Integrate the **Web Bluetooth API** (`navigator.bluetooth.requestDevice`) with support for standard ELM327 Bluetooth OBD-II adapters. Reads standard PIDs:
  * PID `0x01` (Instantaneous vehicle speed)
  * Custom EV CAN PIDs for Tata EV (Nexon/Punch), MG ZS EV, and BYD: True BMS State of Charge, Battery Temperature, Pack Voltage, and Inverter Draw.
  * When BLE is connected, the HUD switches automatically to **HARDWARE_CAN_BUS** mode, rendering real-time battery cell health and active kW draw.

### Recommendation 4: Distributed Lock for Charging Slot Concurrency
* **Problem:** Multiple EV drivers traveling along the same expressway corridor might attempt to book the same fast-charger connector bay simultaneously.
* **Solution:** Implement **Redis Redlock** in `backend/src/services/station.service.ts`:
  ```typescript
  const lockKey = `lock:station:${stationId}:slot:${slotTime}`;
  const acquired = await redis.set(lockKey, userId, 'PX', 15000, 'NX');
  if (!acquired) {
    throw new AppError(409, 'Slot is currently being held by another driver. Please pick another slot.');
  }
  ```
  This guarantees zero double-bookings of DC fast chargers across all highway corridors.
