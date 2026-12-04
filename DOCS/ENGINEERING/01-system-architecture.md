# System architecture

This document preserves an earlier engineering snapshot. See the [engineering index](README.md) for the current architecture and release evidence.

## Product

SafarAI plans road trips in India, mainly for EV drivers. A traveler enters a route, vehicle, battery level and
driving conditions, and gets the provider's route, an energy estimate, a charging assessment and a day-by-day plan.
Unknown real-world data stays `UNKNOWN`: stations, availability, weather and safety facts are never invented, and
AI never owns a deterministic fact (`CLAUDE.md`).

## System map

```mermaid
flowchart LR
  subgraph Browser
    UI["Next.js pages<br/>frontend/src/app"]
    LS[("localStorage<br/>draft, trip conditions")]
  end
  subgraph API["Express backend"]
    R["Routes and auth<br/>rate limits"]
    S["Services"]
    D["Domain engines<br/>routing, day planner,<br/>energy, charging"]
    RT["Socket.IO"]
  end
  PG[("PostgreSQL + PostGIS")]
  RD[("Redis<br/>intents, route cache,<br/>session revocation")]
  MEM[("Process memory<br/>SOS, expenses, summaries")]
  OLA["Ola Maps<br/>routing + browser places"]
  OSRM["OSRM fallback"]
  ELEV["Open-Elevation"]
  OW["OpenWeather<br/>no key configured here"]
  GEM["Gemini"]

  UI --> R --> S --> D
  UI <--> RT
  UI <--> LS
  S --> PG
  S --> RD
  S --> MEM
  D --> OLA
  D --> OSRM
  D --> ELEV
  S --> OW
  S --> GEM
```

Packages: `frontend/` (Next.js), `backend/` (Express, Prisma, Redis, Socket.IO), `packages/types` (shared types and
Zod), `packages/config`.

## End-to-end flow of a planned trip

1. `/trips/plan` validates the form (`lib/trip-planner-form.ts`) and posts the intent to `POST /trips/intent`.
2. The backend validates it (`tripIntentSchema`) and stores it in Redis for 24 hours, owned by the signed-in user or
   reachable only by its unguessable id for a guest.
3. `/trips/[id]` loads the intent. Driving conditions come from the URL or this device's storage, never from a default.
4. An EV trip calls `POST /routes/plan` (route, energy, charging). Any trip calls `POST /routes/calculate` (provider route).
5. On request, `POST /itinerary/plan` builds the day-by-day plan. See [03-trip-planning.md](03-trip-planning.md).
6. A signed-in traveler can start a Live Trip, which creates a `Trip` row. REST state is authoritative; socket events only prompt a reload.

## Database relationships

Core models only. Source: `backend/prisma/schema.prisma`.

```mermaid
erDiagram
  Fleet ||--o{ User : "groups"
  User ||--o{ Session : "signs in with"
  User ||--o{ Vehicle : "owns"
  User ||--o{ Trip : "owns"
  User ||--o{ ChargingSession : "books"
  User ||--o{ SosRequest : "raises"
  User ||--o{ StationReview : "writes"
  Vehicle ||--o{ Trip : "drives"
  Vehicle ||--o{ BatteryHealthLog : "records"
  ChargingStation ||--o{ StationConnector : "has"
  ChargingStation ||--o{ StationAvailability : "observed as"
  ChargingStation ||--o{ ChargingSession : "hosts"
  ChargingStation ||--o{ StationReview : "receives"
```

Trip intents and generated itineraries are not database rows: they live in Redis for 24 hours. A `SosRequest` model
exists, but `sos.service.ts` stores incidents in process memory. `Route` and `Place` models exist, but the planner
reads neither for itineraries.

## External providers

| Provider | Used for | Failure behaviour | Status on 2026-11-07 |
|---|---|---|---|
| Ola Maps Routing (server key) | Primary route: geometry, steps, totals | OSRM fallback, then an explicit error | **Real calls succeeded.** Adapter sets `roadName: null`: no road-name field is known for Ola steps |
| OSRM | Route fallback | Explicit error | Mocked only in this session |
| Ola Maps Places (browser key) | Place search | Photon fallback (DEC-066), labelled | Not run in this session |
| Open-Elevation | Terrain for energy | Terrain `NOT_MODELLED`, charging need `UNKNOWN` | **503 on all 3 real runs** |
| OpenWeather | Forecast | `UNAVAILABLE`, omitted | Key not configured in `backend/.env`, so never run |
| Gemini | Optional day notes, Copilot | Plan stands alone without AI | **Real calls:** 2 accepted, 1 HTTP 503 handled |
| Open Charge Map | None | - | Config key only: **no adapter exists** |
| Places or safety provider | None | Production answers 503 or names none | **Not integrated** |

The map renders OpenStreetMap tiles through Leaflet (DEC-066). Decisions D4 and D5 on an Ola-only renderer remain open.
