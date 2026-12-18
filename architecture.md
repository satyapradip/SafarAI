# SafarAI — System Architecture Reference

Start with the [implemented system and diagrams](DOCS/ENGINEERING/01-system-architecture.md) and [current API](DOCS/ENGINEERING/02-api-contracts.md). The following overview preserves the earlier design.


> **Authoritative Specification:** Please refer to the complete system architecture document at [DOCS/ARCHITECTURE.md](DOCS/ARCHITECTURE.md).

> **Legacy overview (2026-10-07):** This file predates the Master Architecture migration. `DOCS/ARCHITECTURE.md` v3.0.0 is the authority and supersedes this overview wherever they differ. The flowcharts below (for example OBD-II/CAN-bus SOC, client-side kinematic filtering and dead reckoning, and the Topographic Synthesizer fallback) describe earlier intent, are not verified as implemented, and must not be treated as current architecture.

## Quick Overview & Real-World Flowcharts

### 1. Real-World Vehicle Telemetry & Kinematics Data Pipeline (Zero Demo Data)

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

### 2. Unified Ola Maps Integration Architecture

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

### 3. Dynamic EV Charging Network & Bay Reservation State Machine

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

### 4. Senior Engineering Architecture Recommendations

1. **MapLibre GL Vector Engine**: Upgrade from Leaflet raster tiles to MapLibre GL JS vector tiles (`react-map-gl/maplibre`) for in-cabin HUD to achieve 60fps tilt, rotation, and hardware GPU acceleration.
2. **Offline Tile Cache & Dead-Reckoning PWA**: ServiceWorker IndexedDB tile cache along planned corridors + IMU (gyro/accelerometer) dead-reckoning during highway tunnel/ghat GPS drops.
3. **Web Bluetooth BLE OBD-II Integration**: Direct CAN-bus reading of EV battery pack BMS (State of Charge, cell temperature, battery degradation) via ELM327 BLE dongle.
4. **Distributed Redis Redlock for Slot Concurrency**: Guaranteed zero double-booking on fast charging bays along high-density expressway corridors.
