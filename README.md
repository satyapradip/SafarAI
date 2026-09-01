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

**SafarAI** is a unified Electric Vehicle intelligence and infrastructure platform engineered to eliminate range anxiety, charging queue uncertainty, and battery degradation obscurity. 

Powered by **deterministic physics-based range modeling**, **PostGIS spatial indexing**, and **real-time WebSocket telemetry**, SafarAI serves four specialized personas: **EV Drivers**, **Commercial Fleet Managers**, **Charge Point Operators (CPOs)**, and **Roadside Support Teams**.

---

## 🚀 Core Feature Pillars

### 1. 🏔️ Topographic EV Range & Route Prediction Engine
* **Multivariable Energy Physics Engine:** Computes net energy consumption ($E_{\text{net}}$) factoring in aerodynamic drag, rolling resistance, gravitational potential energy across topographic elevation gain/loss ($\Delta h$), regenerative braking recovery ($80\%$ efficiency), and HVAC auxiliary thermal cabin load.
* **3-Tier Resilient Routing Pipeline:** Primary Redis cached routes $\rightarrow$ Live OSRM + Open-Elevation APIs $\rightarrow$ Fallback Topographic Synthesizer for $100\%$ offline demo resilience.
* **Elevation & SOC Graph:** Interactive Recharts profile plotting route altitude against projected vehicle State of Charge (SOC%).

$$\Delta E = \left( F_{\text{drag}} + F_{\text{rolling}} + m g \sin\theta \right) \cdot d + P_{\text{aux}} \cdot t - E_{\text{regen}}$$

### 2. ⚡ PostGIS Charging Station Locator & Atomic Slot Reservation
* **Geospatial Proximity Queries:** Sub-50ms radius search powered by PostgreSQL PostGIS spatial `geography(Point, 4326)` with GiST indices.
* **Multi-Criteria Filtering:** Filter by connector standard (`CCS2`, `Type 2`, `CHAdeMO`), power threshold (`50 kW+`, `120 kW+`, `350 kW`), maximum tariff, and live bay availability.
* **Atomic 30-Minute Guaranteed Slot Locks:** `REPEATABLE READ` transactional locks prevent double-booking race conditions. Generates dynamic cost estimates and printable SVG QR confirmation passes.
* **Real-time Occupancy Broadcasting:** Socket.io server broadcasts `station:occupancy_changed` events to instantly update map pins and bay meters across all connected clients.

### 3. 🔋 Electrochemical Battery Health & SOH Degradation Analytics
* **Predictive SOH Engine:** Calculates State of Health ($0-100\%$) based on charge cycle aging, DC fast-charging stress, high-temperature thermal exposure ($>35^\circ\text{C}$), and extreme SOC dwell habits.
* **8-Year Warranty Benchmark Forecast:** Visualizes forward linear degradation regression against the standard $70\%$ 8-year / 160,000 km manufacturer warranty threshold.
* **AI Battery Preservation Coaching:** Quantified coaching advice (e.g. *"Cap daily charging to 80%"*, *"Shift 20% sessions to AC Type-2"*) yielding up to $+2.4\text{ years}$ pack lifespan extension.
* **Interactive Lifestyle Simulator:** Drag-and-drop sliders to simulate how weekly DCFC sessions and climate temperature impact 5-year SOH retention.

### 4. 🏢 Multi-Role Enterprise Portals
* **EV Pilot (Driver):** Route planner, live charger booking, battery health HUD, emergency SOS dispatch.
* **Commercial Fleet Manager:** Fleet-wide vehicle telemetry, average SOH degradation ranking matrix, high-risk thermal alert flags, and 1-click CSV asset auditing.
* **Charge Point Operator (CPO):** Station fleet management console, live hardware occupancy, 1-click maintenance mode toggles, and dynamic tariff controls.
* **Roadside Support Staff:** High-priority SOS dispatch queue with GPS victim tracking and emergency response coordination.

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
* **Node.js**: `v20.x` or higher
* **pnpm**: `v9.x` or higher (`npm install -g pnpm`)
* **PostgreSQL**: PostgreSQL 16 with **PostGIS** extension enabled
* **Redis**: Redis 7.x (local or cloud instance)

### 1. Clone & Install Dependencies
```bash
git clone https://github.com/satyapradip/SafarAI.git
cd SafarAI
pnpm install
```

### 2. Configure Environment Variables
Copy `.env.example` in both `backend` and `frontend`:
```bash
# Backend Environment
cp backend/.env.example backend/.env

# Frontend Environment
cp frontend/.env.example frontend/.env
```

Ensure `backend/.env` contains your PostgreSQL PostGIS connection string:
```env
DATABASE_URL="postgresql://postgres:password@localhost:5432/safarai_db?schema=public"
REDIS_URL="redis://localhost:6379"
JWT_ACCESS_SECRET="your-256-bit-access-secret"
JWT_REFRESH_SECRET="your-256-bit-refresh-secret"
PORT=5000
FRONTEND_URL="http://localhost:3000"
```

### 3. Database Migration & Seeding
Generate Prisma client and seed verified demo data (stations, vehicles, battery logs):
```bash
# Push database schema & PostGIS triggers
pnpm --filter @safarai/backend prisma db push

# Seed initial charging hubs, demo vehicles, and telemetry
pnpm --filter @safarai/backend db:seed
```

### 4. Launch Development Servers
Start both Next.js frontend and Express backend concurrently:
```bash
pnpm dev
```

* **Frontend:** [http://localhost:3000](http://localhost:3000)
* **Backend API:** [http://localhost:5000/api/v1](http://localhost:5000/api/v1)
* **Health Endpoint:** [http://localhost:5000/api/v1/health](http://localhost:5000/api/v1/health)

---

## 🔑 Demo Role Credentials

You can test all 4 personas using the built-in **1-Click Demo Switcher** on the dashboard or sign in directly:

| Role | Email | Password | Access Scope |
| :--- | :--- | :--- | :--- |
| **Driver (EV Pilot)** | `driver@safarai.com` | `Password123!` | Route Planner, Station Booking, Battery Health HUD |
| **Fleet Manager** | `fleet@safarai.com` | `Password123!` | Fleet Telemetry, Multi-Vehicle SOH Matrix, CSV Export |
| **Station Admin (CPO)** | `cpo@safarai.com` | `Password123!` | CPO Station Console, Hardware Status Toggles, Tariffs |
| **Support Staff** | `support@safarai.com` | `Password123!` | Emergency Roadside SOS Dispatch Queue |

---

## 📡 API Endpoints Reference

### Routes & Prediction
* `POST /api/v1/routes/plan` — Generate energy-aware topographic route with charging stops.

### Charging Stations & Reservations
* `GET /api/v1/stations` — Search stations with spatial radius and connector/power filters.
* `GET /api/v1/stations/:id` — Retrieve station specs, inventory, and reviews.
* `GET /api/v1/stations/:id/slots` — 30-minute interval availability grid.
* `POST /api/v1/stations/:id/book` — Atomic 30-minute slot reservation.
* `DELETE /api/v1/stations/bookings/:id` — Cancel booking and release bay.
* `GET /api/v1/stations/admin/mine` — CPO managed station list.
* `PATCH /api/v1/stations/:id/status` — Toggle hardware operational status.

### Battery Health & Degradation
* `GET /api/v1/battery/my` — Driver primary vehicle SOH analytics and coaching tips.
* `GET /api/v1/battery/vehicle/:id` — Specific vehicle SOH and degradation logs.
* `POST /api/v1/battery/vehicle/:id/logs` — Ingest telemetry log from BMS / OBD-II.
* `GET /api/v1/battery/fleet/:fleetId` — Fleet Manager multi-vehicle SOH ranking matrix.

---

## 📄 License

This project is licensed under the **MIT License** — see the [LICENSE](LICENSE) file for details.

---

<div align="center">
  <sub>Engineered with precision for the next generation of Electric Mobility.</sub>
</div>
