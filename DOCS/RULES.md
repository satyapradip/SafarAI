# SafarAI — Engineering Rules & Conventions

**Document Version:** 1.0.0  
**Status:** Approved for Implementation Baseline  
**Governing Standard:** Production-Grade Full-Stack TypeScript Guidelines  
**Location:** `/DOCS/RULES.md`  

---

## 1. TypeScript & Language Standards

### 1.1 Strict Mode & Type Safety
* **Zero JavaScript:** Every file in `/frontend`, `/backend`, and `/packages` must be `.ts` or `.tsx`. No `.js` or `.jsx` files are permitted.
* **Compiler Configuration:** All `tsconfig.json` files must extend `@safarai/config/tsconfig` with:
  ```json
  {
    "compilerOptions": {
      "strict": true,
      "noImplicitAny": true,
      "strictNullChecks": true,
      "strictFunctionTypes": true,
      "noUnusedLocals": true,
      "noUnusedParameters": true,
      "noImplicitReturns": true,
      "noFallthroughCasesInSwitch": true
    }
  }
  ```
* **No `any` Policy:** Explicit `any` is strictly prohibited. Use `unknown` with runtime type narrowing, generics, or dedicated Zod schemas.
* **Non-Null Assertions (`!`):** Unchecked non-null assertions (`foo!`) are banned unless accompanied by an explicit inline comment explaining mathematical or architectural safety (e.g., `// Safety: index checked by loop bounds above`).

### 1.2 Naming Conventions
* **Types & Interfaces:** PascalCase prefixed with descriptive intent (`UserDto`, `RoutePlanRequest`, `ChargingStationEntity`). Do NOT use Hungarian notation prefixes (`IUser`).
* **Enums & Constants:** UPPER_SNAKE_CASE (`MAX_FAST_CHARGE_KW`, `SAFETY_SOC_MARGIN_PERCENT`).
* **Zod Schemas:** camelCase suffixed with `Schema` (`loginRequestSchema`, `createStationSchema`). Inferred types use `z.infer<typeof ...>` and export as PascalCase (`LoginRequest`).
* **Files & Directories:**
  * Backend & Packages: `kebab-case.ts` (e.g., `range-predictor.ts`, `auth.controller.ts`).
  * Frontend Components: `PascalCase.tsx` (e.g., `StationCard.tsx`, `RouteElevationChart.tsx`).
  * Frontend Utilities/Hooks: `camelCase.ts` (e.g., `useStations.ts`, `formatters.ts`).

---

## 2. Git & Version Control Conventions

### 2.1 Branch Naming
* Feature branches: `feat/<phase-or-fr-id>-<short-description>` (e.g. `feat/p1-range-predictor`, `feat/p2-slot-booking`)
* Fix branches: `fix/<issue-description>` (e.g. `fix/elevation-profile-clamping`)
* Chore/Refactor branches: `chore/<description>` (e.g. `chore/monorepo-turbo-setup`)

### 2.2 Conventional Commits
All commit messages must adhere to the Conventional Commits specification:
```
<type>(<scope>): <short description in present imperative tense>

[optional body explaining motivation and architectural context]
[optional footer referencing FR-IDs or PRD items]
```

* **Types:** `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`, `build`, `ci`, `chore`.
* **Scopes:** `backend`, `frontend`, `types`, `prediction`, `auth`, `routing`, `stations`, `battery`, `sos`, `fleet`, `db`.
* **Examples:**
  * `feat(prediction): implement kinetic drag and regenerative braking in RangePredictor`
  * `feat(stations): add PostGIS ST_DWithin query with GiST index support`
  * `fix(auth): invalidate previous refresh token JTI on rotation`

---

## 3. Backend Architecture Conventions (`/backend`)

### 3.1 Layered Architecture Pattern
The Express backend strictly enforces a 3-tier Layered Architecture:
```
[Route Definition]
       │
       ▼
[Controller Layer]       ─── Validates Request Body via Zod (@safarai/types)
       │                 ─── Extracts user context from req.user
       ▼
[Service / Domain Layer] ─── Executes business rules & calls RangePredictor/SohEstimator
       │                 ─── Emits Socket.io real-time events / BullMQ jobs
       ▼
[Repository / ORM Layer] ─── Executes Prisma CRUD & PostGIS Raw SQL queries
       │
       ▼
[PostgreSQL Database]
```

* **Controllers:** Only translate HTTP requests to service calls and return standard `ApiResponse<T>` envelopes. No business logic or database queries inside controllers.
* **Services:** Pure business logic. Must not know about `req` or `res` Express objects.
* **Repositories:** Data access layer. Manages Prisma Client and PostGIS parameterized `$queryRaw` statements.

### 3.2 Error Handling & Custom Exceptions
All errors must throw specialized `AppError` subclasses. Never use raw `res.status(500).json(...)` inside services:

```typescript
export class AppError extends Error {
  constructor(
    public readonly code: string,
    public readonly statusCode: number,
    message: string,
    public readonly details?: unknown
  ) {
    super(message);
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export class NotFoundError extends AppError {
  constructor(resource: string, id?: string) {
    super('NOT_FOUND', 404, id ? `${resource} with id ${id} not found` : `${resource} not found`);
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = 'Authentication required') {
    super('UNAUTHORIZED', 401, message);
  }
}

export class ForbiddenError extends AppError {
  constructor(message = 'You do not have permission to perform this action') {
    super('FORBIDDEN', 403, message);
  }
}

export class ValidationError extends AppError {
  constructor(details: unknown) {
    super('VALIDATION_ERROR', 400, 'Invalid request parameters', details);
  }
}
```

* Centralized `errorHandler` middleware catches all unhandled exceptions, logs them with `pino`, and formats standard `ApiErrorResponse` JSON without leaking stack traces in production.

### 3.3 Logging Standard (`pino`)
* Use structured JSON logging via `pino` with child context loggers (`logger.child({ module: 'RangePredictor', userId })`).
* Log levels:
  * `error`: Caught exceptions, external API failures, database connection errors.
  * `warn`: Rate limit hits, token replay attempts, unassigned SOS timeouts.
  * `info`: Server startup, job completions, booking transactions, user registrations.
  * `debug`: Route calculation intermediate values, spatial query bounding boxes.

---

## 4. Frontend Architecture Conventions (`/frontend`)

### 4.1 Next.js App Router & Component Hierarchy
* **App Router Layout:** Grouped routes with clean layout nesting:
  * `(auth)/login`, `(auth)/register`
  * `(dashboard)/routes/planner`
  * `(dashboard)/stations`
  * `(dashboard)/battery`
  * `(dashboard)/trips`
  * `(dashboard)/community`
  * `(dashboard)/fleet`
  * `(dashboard)/support`
* **Server vs. Client Components:**
  * Default to **React Server Components (RSC)** for initial data rendering, SEO headers, and static layouts.
  * Use `'use client'` explicitly for interactive widgets, Leaflet map viewports, form handling, and TanStack Query / Socket.io listeners.

### 4.2 State Management & Data Fetching
* **Server State:** **TanStack Query (React Query v5)** is mandatory for all server data fetching, mutations, optimistic updates, and cache invalidation.
* **Client / UI State:** React Context or Zustand for pure client-side state (e.g., active map filters, selected route draft, in-memory access token).
* **Form Handling:** `react-hook-form` paired with `@hookform/resolvers/zod` using shared schemas from `@safarai/types`.

### 4.3 RBAC UI Gating Strategy
* **Server-Side Gate:** Middleware checks JWT cookies on navigation; unauthorized access redirects to `/login` or `/unauthorized`.
* **Client-Side Gate:**
  * If a user role is not permitted to see an entire section (e.g. Driver attempting to see `/fleet`), the page immediately redirects.
  * If a user role can view a page in read-only mode (e.g. Fleet Manager viewing Route Planner), mutation controls are **disabled with an explanatory tooltip**, not hidden, preserving workflow visibility.

### 4.4 Design System & Aesthetic Standard
* **Tailwind CSS:** Modern dark/light theme tokens with smooth transitions.
* **Component Library Convention:** Custom accessible components built with Radix UI primitives and Tailwind CSS.
* **Visual Polish:** Glassmorphism accents, smooth gradients for SOC bars, high-contrast accessible map pins, and fluid micro-animations on telemetry updates.

---

## 5. Database & Migration Conventions

### 5.1 Schema & Table Naming
* Table names: **Plural, snake_case** (`users`, `vehicles`, `charging_stations`, `trips`, `sos_requests`).
* Column names: **snake_case** (`battery_capacity_kwh`, `current_soc_percent`, `created_at`).
* Foreign Keys: `<singular_table_name>_id` (`user_id`, `station_id`, `vehicle_id`).
* Timestamps: Every entity must include `created_at TIMESTAMPTZ DEFAULT NOW()` and `updated_at TIMESTAMPTZ DEFAULT NOW()`.

### 5.2 Migration Workflow
* Never edit production schema directly. All database changes must be executed via Prisma migrate: `pnpm --filter backend prisma migrate dev --name <descriptive_name>`.
* Raw SQL migrations for PostGIS extensions or GiST indices must reside in explicit Prisma migration folders.

### 5.3 Deterministic Demo Seeding Strategy
Database seeders (`pnpm --filter backend seed`) must create a complete, self-contained test environment with realistic geo-coordinates:
1. **Demo Users for all 4 Roles:**
   * Driver: `driver@safarai.io` / `Password123!`
   * Fleet Manager: `fleet@safarai.io` / `Password123!`
   * Station Admin: `admin@safarai.io` / `Password123!`
   * Support Staff: `support@safarai.io` / `Password123!`
2. **Demo Vehicles:** 3+ vehicle models (Tata Nexon EV 40.5kWh, Tesla Model 3 60kWh, Hyundai Ioniq 5 72.6kWh) with realistic battery logs.
3. **Demo Stations:** 20+ realistic charging stations across an urban corridor with diverse connector types (CCS2, Type 2, CHAdeMO) and varied tariffs.
4. **Historical Data:** Seeded past trips, battery degradation logs spanning 12 months, station reviews, and active SOS incident tickets.

---

## 6. Testing Strategy & Coverage Requirements

### 6.1 Layer-by-Layer Testing Rules
1. **Domain Prediction Engine (`backend/src/domain/prediction/`):**
   * **100% Unit Test Coverage (Vitest):** Every mathematical edge case must have automated tests (zero battery, 100% battery, sub-zero temperatures, steep uphill climb, downhill maximum regeneration, high fast-charge degradation curves).
2. **API Controllers & Services:**
   * Integration tests with Supertest against test PostgreSQL/PostGIS and Redis instances.
   * Tests for RBAC access denials (e.g. verifying Driver gets `403 Forbidden` on `/api/v1/fleet/overview`).
3. **Frontend End-to-End Smoke Tests (Playwright):**
   * Core flow for each of the 4 roles:
     * Driver: Login -> Plan Route -> Search Chargers -> Book Slot -> Trigger SOS.
     * Fleet Manager: Login -> View Fleet SOC Map -> Audit ESG Report.
     * Station Admin: Login -> Update Station Tariff -> Toggle Charger Status.
     * Support Staff: Login -> Receive Live SOS -> Assign & Resolve Ticket.

---

## 7. Definition of Done (DoD) Checklist

A feature, module, or phase is considered **DONE** only when ALL of the following criteria are satisfied:
- [ ] Code is 100% TypeScript with zero compiler errors under `strict: true`.
- [ ] No explicit `any` types and no unchecked non-null assertions without safety comments.
- [ ] Request and response contracts use Zod schemas in `packages/types`.
- [ ] Express endpoints enforce RBAC middleware and DB query scoping.
- [ ] All PostGIS spatial queries utilize indexed `geography(Point, 4326)` columns.
- [ ] Real-time updates emit Socket.io events and trigger TanStack Query cache invalidations.
- [ ] Unit tests pass with required coverage (100% on prediction math).
- [ ] Seed data scripts succeed cleanly on a fresh database.
- [ ] UI is fully responsive, accessible, and free of console errors.
- [ ] `DOCS/MEMORY.md` is updated with all architectural decisions and current phase progress.

---

## 8. "When to Stop and Ask the Human" Rule

The agent MUST pause execution, document open questions in `DOCS/MEMORY.md`, and await explicit user guidance under the following mandatory conditions:
1. **Ambiguity in Requirements:** Any contradiction or unaddressed business logic in user requests.
2. **Architectural Deviation:** Any proposal to change the locked tech stack (e.g., swapping Prisma for Drizzle, adding Python, introducing client-side storage for JWT access tokens).
3. **New Dependencies:** Introducing any third-party npm package not already specified in `DOCS/ARCHITECTURE.md`.
4. **Breaking Changes:** Modifying previously approved database schemas, API response contracts, or permission boundaries.

---

## 9. Web Performance, Neo-Brutalism + Glassmorphism & Code Quality Standard

### 9.1 Fast Loading & Optimization Rules
* **SSR-Safe Lazy Loading:** Geospatial maps (`leaflet`) and data charts (`recharts`) must use `next/dynamic` with `ssr: false` and lightweight skeletons to prevent hydration mismatches and minimize initial bundle size.
* **Hardware-Accelerated Micro-Animations:** Animations must leverage GPU compositing (`will-change: transform`, `transform: translate3d(...)`, `opacity`). Expensive continuous layout recalculations are prohibited.
* **Fast Time-to-Interactive:** Optimize asset delivery and avoid blocking dependencies so all main pages load under 1.2s.

### 9.2 Neo-Brutalist Glassmorphism & Beige Aesthetic
* **Warm Beige & Sand Palette:** Base canvas uses curated warm beige (`#fbfbfa`, `#f5f4ed`, `#eeeae1`) paired with obsidian charcoal (`#18181b`) and vivid electric accents (`#0a84ff`, `#10b981`).
* **Tactile Neo-Brutalist Geometry:** Crisp defined borders (`border-2 border-slate-900/10` or `border-slate-900`), hard offset shadow depth (`shadow-neo`), and tactile click-press physics (`active:translate-x-[2px] active:translate-y-[2px] active:shadow-none`).
* **Frosted Glass Depth:** Translucent spatial overlays (`backdrop-blur-xl bg-white/80` or `bg-slate-900/80`) with inner specular highlights.
* **100% WCAG AA Contrast:** Dark readable text on light/beige cards; high-contrast luminous text on dark panels. Zero washed-out text.
* **Universal Back Navigation:** Sub-pages and auth routes (`/login`, `/register`, etc.) must include an intuitive **"← Back to SafarAI"** navigation button.

### 9.3 Code Commenting & Maintainability
* Every component, hook, and controller must include clear architectural header docstrings and inline commentary explaining state lifecycles and mathematical formulas.
