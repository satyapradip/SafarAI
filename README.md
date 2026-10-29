# ⚡ SafarAI — Unified EV Journey Intelligence Platform

<div align="center">

[![TypeScript](https://img.shields.io/badge/TypeScript-5.4-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Next.js](https://img.shields.io/badge/Next.js-14.2-000000?style=for-the-badge&logo=next.js&logoColor=white)](https://nextjs.org/)
[![Express.js](https://img.shields.io/badge/Express.js-4.19-000000?style=for-the-badge&logo=express&logoColor=white)](https://expressjs.com/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16_PostGIS-4169E1?style=for-the-badge&logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![Prisma](https://img.shields.io/badge/Prisma-ORM-2D3748?style=for-the-badge&logo=prisma&logoColor=white)](https://www.prisma.io/)
[![Socket.io](https://img.shields.io/badge/Socket.io-4.7-010101?style=for-the-badge&logo=socket.io&logoColor=white)](https://socket.io/)
[![Redis](https://img.shields.io/badge/Redis-Cache_%26_BullMQ-DC382D?style=for-the-badge&logo=redis&logoColor=white)](https://redis.io/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-3.4-06B6D4?style=for-the-badge&logo=tailwind-css&logoColor=white)](https://tailwindcss.com/)
[![Turborepo](https://img.shields.io/badge/Turborepo-Monorepo-EF4444?style=for-the-badge&logo=turborepo&logoColor=white)](https://turbo.build/)

<p align="center">
  <strong>Production-grade EV journey intelligence platform with elevation-aware range prediction, PostGIS charging station locator with atomic 30-minute slot locks, electrochemical SOH battery health analytics, and multi-role operations management.</strong>
</p>

[Explore Documentation](DOCS/DESIGN.md) • [Features](#-core-feature-pillars) • [Architecture](#-system-architecture) • [Getting Started](#-getting-started) • [API Reference](#-api-endpoints-reference)

</div>

---

## 📖 Overview

**SafarAI** is a unified Electric Vehicle intelligence and consumer-first travel platform engineered to eliminate range anxiety, charging queue uncertainty, highway fraud, and battery degradation obscurity.

SafarAI is engineered around a **dual-journey engine** architecture serving roadtrippers across two modes:
1. **⚡ Electric Odyssey (EV):** Deterministic multivariable physics modeling factoring aerodynamic drag, rolling resistance, gravitational potential energy across topographic elevation gain/loss, regenerative braking recovery, and HVAC auxiliary thermal cabin load, paired with PostGIS spatial charging hub discovery and two-stage BMS non-linear charging taper modeling.
2. **🚗 Scenic Explorer (Petrol / Tourist):** Corridor discovery of authentic highway dhabas, verified stays, scenic viewpoints, strict pure-veg dietary guarantees, verified clean washrooms, and real-time localized women safety & scam radars.

---

## 🚀 Core Feature Pillars

### 1. 🏔️ Topographic EV Range & Route Prediction Engine
* **Multivariable Energy Physics Engine:** Computes net energy consumption ($E_{\text{net}}$) factoring in aerodynamic drag, rolling resistance, gravitational potential energy across topographic elevation gain/loss ($\Delta h$), regenerative braking recovery ($80\%$ efficiency), and HVAC auxiliary thermal cabin load.
* **3-Tier Resilient Routing Pipeline:** Primary Redis cached routes $\rightarrow$ Live Ola Maps + OSRM + Open-Elevation APIs $\rightarrow$ Fallback Topographic Synthesizer for $100\%$ offline demo resilience.
* **Elevation & SOC Graph:** Interactive Recharts profile plotting route altitude against projected vehicle State of Charge (SOC%).

$$\Delta E = \left( F_{\text{drag}} + F_{\text{rolling}} + m g \sin\theta \right) \cdot d + P_{\text{aux}} \cdot t - E_{\text{regen}}$$

### 2. ⚡ PostGIS Charging Station Locator & BMS Corridor Optimizer
* **Geospatial Proximity Queries:** Sub-50ms radius and corridor search powered by PostgreSQL PostGIS spatial `geography(Point, 4326)` with GiST indices.
* **Two-Stage BMS Non-Linear Charging Taper:** Accurately models fast bulk charging up to 60% SOC and electrochemical polarization slowdown from 60% to 80% with 5-minute handshake overhead.
* **Automatic Highway Stop Insertion:** Automatically suggests high-speed DC fast chargers along travel corridors when arrival SOC drops below 15%.
* **Atomic 30-Minute Guaranteed Slot Locks:** `REPEATABLE READ` transactional locks prevent double-booking race conditions with printable SVG QR confirmation passes.

### 3. 🔋 Electrochemical Battery Health & SOH Degradation Analytics
* **Predictive SOH Engine:** Calculates State of Health ($0-100\%$) based on charge cycle aging, DC fast-charging stress, high-temperature thermal exposure ($>35^\circ\text{C}$), and extreme SOC dwell habits.
* **8-Year Warranty Benchmark Forecast:** Visualizes forward linear degradation regression against the standard $70\%$ 8-year / 160,000 km manufacturer warranty threshold.
* **AI Battery Preservation Coaching:** Quantified coaching advice (e.g. *"Cap daily charging to 80%"*, *"Shift 20% sessions to AC Type-2"*) yielding up to $+2.4\text{ years}$ pack lifespan extension.

### 4. 🛡️ Women Safety & Local Highway Scam Radar
* **Corridor Safety Index (0–100):** Empirical safety scoring factoring street lighting coverage, highway patrol frequency, cellular coverage, and 24/7 verified safe havens.
* **Verified Safe-Haven Network:** Monitored toll plazas, highway police checkposts, and certified 24/7 rest stops with 1-tap emergency dialers (`112`, `1091`, `1033`).
* **Real-Time Highway Scam Radar:** Documented tourist trap and highway fraud alerts (ghat puncture extortion, fake FASTag booths, unauthorized toll touts) with actionable prevention advice.

### 5. 🍛 Curated Highway Dhabas, Viewpoints & Stays Discovery
* **Corridor POI Engine:** Haversine cross-track corridor proximity filtering (15–25 km buffer) for authentic dhabas, family restaurants, and scenic viewpoints along major national highways.
* **Dietary Integrity:** Strict `PURE_VEG` and `JAIN_FRIENDLY` filtering guarantees.
* **Family Travel Guarantees:** 4.0+ rated clean washroom filters and verified parking amenities.

---

## 🏛️ System Architecture

```mermaid
flowchart TB
    subgraph Client Layer ["Client Tier (Next.js Latest App Router)"]
        Landing["Landing Horizon & Pricing Matrix"]
        RouterUI["Physics Route & Range Planner"]
        StationUI["PostGIS Station Map & Slot Locks"]
        BatteryUI["SOH Degradation & AI Coach"]
        FleetUI["Fleet Matrix & Live Map Portal"]
        AdminUI["CPO Station Management Desk"]
        SOSUI["Support Emergency SOS Dispatch"]
    end
    subgraph Gateway ["API Gateway & Middleware"]
        Auth_MW["JWT & Refresh Token Rotation"]
        RBAC_MW["Role-Based Access Control (4 Roles)"]
        Zod_MW["Zod Schema Contract Validation"]
    end

    subgraph Backend ["Express.js API Layer"]
        Srv_Route["Route & Prediction Service"]
        Srv_Station["Station & Booking Service"]
        Srv_Battery["Battery Health Service"]
        Srv_Trip["Trip Analytics Service"]
        Srv_Socket["Socket.io Real-time Broadcast"]
    end

    subgraph Domain Engines ["Deterministic Domain Engines"]
        Eng_Physics["RangePredictor (Physics & HVAC)"]
        Eng_SOH["SohEstimator (Electrochemistry)"]
        Eng_Fallback["Topographic Synthesizer"]
    end

    subgraph Persistence ["Persistence & Cache Tier"]
        DB[(PostgreSQL 16 + PostGIS)]
        Redis[(Redis Cache & BullMQ Queue)]
    end

    Client Layer <--> Gateway
    Gateway <--> Backend
    Backend <--> Domain Engines
    Backend <--> DB
    Backend <--> Redis
    Srv_Socket -. Real-time Bay Updates .-> Client Layer
```

---

## 🛠️ Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend Framework** | [Next.js (Latest App Router)](https://nextjs.org/) (React, Server/Client Components) |
| **State & Data Fetching** | [TanStack React Query v5](https://tanstack.com/query/latest) (Cache invalidation, optimistic updates) |
| **Styling & UI Tokens** | [Tailwind CSS v3.4](https://tailwindcss.com/) + Antigravity Glassmorphism Design System |
| **Interactive Maps** | [Leaflet](https://leafletjs.com/) + [React-Leaflet](https://react-leaflet.js.org/) (OpenStreetMap basemaps) |
| **Charts & Forecasts** | [Recharts](https://recharts.org/) (Elevation gradients, 8-year SOH warranty regression) |
| **Real-Time Client** | [Socket.io Client](https://socket.io/) (Live bay occupancy & SOS dispatch queues) |
| **Iconography** | [Lucide React](https://lucide.dev/) (Aero-origami themed stroke glyphs) |
| **Backend Framework** | [Node.js](https://nodejs.org/), [Express.js 4](https://expressjs.com/), [TypeScript 5.4](https://www.typescriptlang.org/) |
| **Database & GIS** | [PostgreSQL 16](https://www.postgresql.org/) with **PostGIS** extension (`geography(Point, 4326)`) |
| **ORM & Migrations** | [Prisma ORM](https://www.prisma.io/) with parameterized `$queryRaw` spatial extensions |
| **Real-time & Queues** | [Socket.io 4.7](https://socket.io/), [Redis](https://redis.io/), [BullMQ](https://docs.bullmq.io/) |
| **Monorepo Tooling** | [pnpm Workspaces](https://pnpm.io/), [Turborepo](https://turbo.build/) |
| **Validation & Security** | [Zod](https://zod.dev/), Argon2 password hashing, Dual-Token JWT (httpOnly Refresh Cookies) |

---

## 📁 Repository Structure

```
SafarAI/
├── backend/                  # Express.js REST API & Real-time Layer
│   ├── prisma/               # Prisma schema & SQL spatial migrations
│   └── src/
│       ├── controllers/      # Express route controllers with Zod validation
│       ├── db/               # Prisma client & database seeder
│       ├── domain/           # Pure deterministic mathematical engines
│       │   ├── prediction/   # RangePredictor & SohEstimator physics
│       │   └── routing/      # Resilient routing providers & synthesizers
│       ├── middleware/       # JWT Auth, RBAC, error & logging middleware
│       ├── realtime/         # Socket.io server & event broadcasting
│       ├── routes/           # Express API v1 route definitions
│       └── services/         # Business logic layer (Stations, Routes, Battery)
├── frontend/                 # Next.js 14 App Router Web Application
│   └── src/
│       ├── app/              # Next.js route groups: Landing, Dashboard, Stations, Battery
│       ├── components/       # Reusable React components
│       │   ├── battery/      # Circular SOH Gauge, Degradation Chart, AI Coach, Simulator
│       │   ├── landing/      # HeroHorizon, TravelConsole, CorridorsGrid, PricingMatrix
│       │   ├── map/          # SSR-safe Dynamic Leaflet map components
│       │   ├── route/        # Elevation SOC chart, energy breakdown cards
│       │   ├── shared/       # Navbar, Sidebar, ErrorBoundary, DemoRoleSwitcher
│       │   ├── station/      # StationCard, FilterBar, 30-min booking modal
│       │   └── ui/           # Shadcn/UI primitives (Button, Card, Badge, Progress)
│       ├── lib/              # API client, error handlers, and utility helpers
│       └── providers/        # React Query, Auth, and Socket.io Context Providers
├── packages/
│   ├── types/                # Shared TypeScript DTOs, interfaces, and Zod schemas
│   └── config/               # Shared TypeScript and ESLint configurations
└── DOCS/                     # Project memory, system design, and phase roadmap
```

---

## 🚀 Getting Started

### Prerequisites
* **Node.js**: `24.22.1` (Node 24 LTS). The version is pinned in `.nvmrc` (`nvm use` reads it), and `package.json` `engines` requires `>=24 <25`. CI uses the same `.nvmrc`.
* **pnpm**: `11.22.0`, pinned in the root `package.json` `packageManager` field. Enable Corepack once and it uses that exact version:
  ```bash
  corepack enable
  ```
* **PostgreSQL**: PostgreSQL 16 with the **PostGIS** extension
* **Redis**: Redis 7.x

For local development, `docker-compose.yml` provides both (`postgis/postgis:16-3.4-alpine` and `redis:7-alpine`):
```bash
docker compose up -d
```

### 1. Clone & Install Dependencies
```bash
git clone https://github.com/satyapradip/SafarAI.git
cd SafarAI
pnpm install
```

### 2. Configure Environment Variables
```bash
cp backend/.env.example backend/.env
```
Fill in `backend/.env` (database and Redis connection strings, JWT secrets, provider settings) following the comments in the file. The frontend has no example file of its own: put the `NEXT_PUBLIC_*` variables listed in the root `.env.example` in `frontend/.env`. Never put a secret in a `NEXT_PUBLIC_*` variable; those values are shipped to the browser.

### 3. Database
```bash
# Generate the Prisma client (reads backend/prisma/schema.prisma only; it does not connect to a database).
# pnpm build, dev, typecheck and test run this automatically.
pnpm db:generate

# Check, then apply the committed migrations to the database configured in backend/.env
# (guarded CLI: reads DATABASE_URL, DIRECT_URL and SAFARAI_PHASE1_ENDPOINT from backend/.env)
pnpm --filter @safarai/backend db:phase1:check
pnpm --filter @safarai/backend db:phase1:deploy

# Optional: demo data, on a NON-production database only (refuses to run without ALLOW_DEMO_SEED=true)
ALLOW_DEMO_SEED=true pnpm seed:demo
```

### 4. Launch Development Servers
```bash
pnpm dev
```
Turbo first builds `@safarai/types` and generates the Prisma client, then starts the types watcher, the Express backend and the Next.js frontend.

### 5. Verify (the same gates CI runs)
```bash
pnpm build
pnpm typecheck
pnpm lint
pnpm test
```
Tests that need a database are skipped, and reported as skipped, unless you opt in. An ordinary `pnpm test` never connects to a database, even the one in `backend/.env`. To run them against a disposable database (a local one, or the Neon endpoint named by `SAFARAI_PHASE1_ENDPOINT`):
```bash
SAFARAI_INTEGRATION_DB=1 DATABASE_URL=<disposable test database> pnpm test
```
The station repository integration test writes and then deletes its own tagged rows, so never point it at a shared database.

* **Frontend:** [http://localhost:3000](http://localhost:3000)
* **Backend API:** [http://localhost:5000/api/v1](http://localhost:5000/api/v1)
* **Health Endpoint:** [http://localhost:5000/api/v1/health](http://localhost:5000/api/v1/health)

---

## 🔑 Consumer Demo Access
 
 You can immediately test the platform using the built-in **1-Click Demo Explorer** on the login page, or sign in directly:
 
 | Account | Email | Password | Access Scope |
 | :--- | :--- | :--- | :--- |
 | **Demo Explorer** | `explorer@safarai.com` | `Password123!` | Complete Access: Dual-Mode Route Planner, PostGIS Charger Booking, Battery SOH Analytics, Corridor Dhabas & Women Safety Radar |
 
 ---
 
 ## 📡 API Endpoints Reference
 
 ### Routes & Prediction
 * `POST /api/v1/routes/plan` — Generate energy-aware topographic route with charging stop recommendations.
 
 ### Trip Intent Sessions
 * `POST /api/v1/trips/intent` — Cache 5-step trip intent wizard payload and generate an intent session ID.
 * `GET /api/v1/trips/intent/:sessionId` — Retrieve and hydrate route planner from intent session.
 
 ### Tourism, Food & Stays Discovery
 * `GET /api/v1/places/corridor` — Search highway dhabas, viewpoints, and stays along travel corridor with dietary (`PURE_VEG`) and amenity filters.
 
 ### Women Safety & Highway Scam Radar
 * `GET /api/v1/safety/corridor` — Compute empirical corridor safety index (0–100), return 24/7 safe havens, emergency dialers, and real-time fraud alerts.
 
 ### Charging Stations & Reservations
 * `GET /api/v1/stations` — Search stations with spatial radius and connector/power filters.
 * `GET /api/v1/stations/:id` — Retrieve station specs, inventory, and reviews.
 * `GET /api/v1/stations/:id/slots` — 30-minute interval availability grid.
 * `POST /api/v1/stations/:id/book` — Atomic 30-minute slot reservation.
 * `DELETE /api/v1/stations/bookings/:id` — Cancel booking and release bay.
 
 ### Battery Health & Degradation
 * `GET /api/v1/battery/my` — Primary vehicle SOH analytics and coaching tips.
 * `GET /api/v1/battery/vehicle/:id` — Specific vehicle SOH and degradation logs.
 * `POST /api/v1/battery/vehicle/:id/logs` — Ingest telemetry log from BMS / OBD-II.
 
 ---
 
 ## 🧪 Test Suite & Code Quality
 
 * **Unit & Integration Tests:** 57 / 57 passing (100%) across 8 test suites (`range-predictor`, `resilient-routing-provider`, `ola-maps-client`, `trip-intent`, `corridor-finder`, `places`, `safety`, `api-integration`).
 * **TypeScript Diagnostics:** 0 errors across the entire monorepo (`packages/types`, `backend`, `frontend`).
 * **Mobile Ergonomics:** 100% verified on mobile viewports (390px iPhone 14) with zero horizontal overflow.
 
 ---
 
 ## 📄 License
 
 This project is licensed under the **MIT License** — see the [LICENSE](LICENSE) file for details.
 
 ---
 
 <div align="center">
   <sub>Engineered with precision for the next generation of Electric Mobility & Consumer Roadtrips.</sub>
 </div>
