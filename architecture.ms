# SafarAI — System Architecture Reference

> **Authoritative Specification:** Please refer to the complete system architecture document at [DOCS/ARCHITECTURE.md](file:///e:/SafarAI/DOCS/ARCHITECTURE.md) and [architecture.md](file:///e:/SafarAI/architecture.md).

> **Legacy overview (2026-10-07):** This file predates the Master Architecture migration. `DOCS/ARCHITECTURE.md` v3.0.0 is the authority and supersedes this overview wherever they differ. The flowcharts below (for example OBD-II/CAN-bus SOC, client-side kinematic filtering and dead reckoning, and the Topographic Synthesizer fallback) describe earlier intent, are not verified as implemented, and must not be treated as current architecture.

## Real-World Vehicle Telemetry & Kinematics Data Pipeline (Zero Demo Data)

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
