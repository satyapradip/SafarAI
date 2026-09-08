# SafarAI — Engineering Rules & Quality Standards

**Document Version:** 2.0.0 (Strict Full-Stack Quality & Zero-Error Protocol)  
**Status:** Approved Engineering Baseline  
**Governing Standard:** Production-Grade Modular TypeScript, Next.js Latest & Node.js  
**Location:** `/DOCS/RULES.md`  

---

## 1. Universal Monorepo Standards (Shared Across All Packages)

### 1.1 100% Strict TypeScript — Zero Untyped Code
* **No JavaScript:** Every source file in `/frontend`, `/backend`, and `/packages` must be strictly `.ts` or `.tsx`.
* **Zero `any` Allowance:** Explicit `any` is prohibited. Use `unknown` with type guards, generics, or Zod schemas.
* **No Unchecked Non-Null Assertions:** `foo!` is banned unless paired with an inline mathematical proof comment (`// Safety: bounded by array length check above`).
* **Strict tsconfig:** All workspaces extend `@safarai/config/tsconfig` with:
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

### 1.2 Clean Code & Commenting Philosophy
* **Short, Concise Comments:** Do not write paragraphs explaining what obvious code does. Write 1-line intention-revealing comments explaining *why* a specific business rule, formula, or safety margin exists:
  ```typescript
  // Apply 12% Arrhenius thermal resistance penalty for ambient temperatures > 38°C
  const thermalMultiplier = ambientTempC > 38 ? 1.12 : 1.0;
  ```
* **Single Responsibility Principle (SRP):** Functions must not exceed 40 lines. Split orchestration from pure calculation.

### 1.3 Conventional Commits
All commits must follow the Conventional Commits specification:
`feat(<scope>): <short description in present imperative tense>`
* Scopes: `frontend`, `backend`, `types`, `wizard`, `copilot`, `physics`, `tourism`, `safety`, `db`.

---

## 2. Frontend Engineering Rules (`/frontend`)

### 2.1 Next.js Latest (15+/16 Canary Ready) App Router Conventions
* **Server Components by Default:** Keep components as React Server Components (RSC) unless they require client interactivity, browser APIs, or React state hooks.
* **Client Islands:** Mark interactive widgets with `'use client'` at the very top. Keep client islands small and focused at the leaves of the component tree.
* **SSR-Safe Dynamic Encapsulation for Heavy Maps:**
  Leaflet and browser-dependent mapping libraries must **NEVER** be rendered directly during SSR:
  ```typescript
  // Correct Dynamic Import Pattern
  export const DynamicRouteMap = dynamic(
    () => import('./RouteMapInner').then((mod) => mod.RouteMapInner),
    {
      ssr: false,
      loading: () => <MapLoadingSkeleton />,
    }
  );
  ```
  Violation of this rule causes hydration mismatch crashes and is strictly blocked.

### 2.2 Modern Aesthetic Standards: Glassmorphism & Neo-Brutalism
* **Curated Color Tokens:** Always use defined Tailwind palette tokens (`sky-*`, `azure-*`, `energy-emerald`, `energy-amber`, `energy-crimson`, `slate-*`). Avoid generic raw browser colors.
* **Glassmorphic Panels:** Use semi-transparent frosted backgrounds with multi-layer blur:
  `bg-white/85 backdrop-blur-xl border border-white/60 shadow-soft-float dark:bg-slate-900/80`
* **Tactile Neo-Brutalist Accents:** Interactive buttons and key cards feature crisp high-contrast outlines and tactile press-depth:
  `border-2 border-slate-900 shadow-neo-sm hover:shadow-neo active:translate-x-0.5 active:translate-y-0.5 transition-all`
* **Fluid Micro-Animations:** Use subtle GSAP / CSS spring transitions (`duration-200 ease-out`) on hover, focus, and state shifts. Never leave interactive elements static.

### 2.3 Bulletproof Client-Side Validation
* **React Hook Form + Zod Resolver:** Every form must be bound to a Zod schema imported from `@safarai/types`.
* **Instant Inline Feedback:** Validate inputs on blur/change and display contextual error messages immediately below the input. Never let a user submit a form only to discover field errors.
* **Disabled Pending States:** Action buttons must show a spinner and disabled state during in-flight network mutations to prevent double-submissions.

### 2.4 Performance & Asset Optimization
* **Sub-Second LCP (< 1.2s):** Use Next.js `<Image>` with priority loading for hero banners. All static images must be WebP/AVIF.
* **Zero Layout Shift (CLS < 0.05):** Always supply explicit `width` and `height` or aspect-ratio wrappers for dynamic content and map containers.

### 2.5 Multi-Device Responsive Engineering Rules & Device Priority Hierarchy
* **Priority 1 (Absolute Highest): Mobile Phones (`< 640px`)**
  * **Mobile-First Zero-Tolerance Standard:** Every single screen, modal, card, and map view MUST be developed and validated mobile-first. Any horizontal scroll spill or unreadable viewport on mobile (<640px, e.g. 360px–430px iPhone 14/15, Samsung Galaxy) is considered a critical blocking defect.
  * **Ergonomics & Touch Safety:** Features single-column flows, thumb-friendly sticky bottom navigation (`<MobileBottomNav />`), swipeable bottom sheets for filters, minimum 44px $\times$ 44px tap targets, and touch-scroll map height clamping (`h-[40vh]`) or floating "Map / List" pill switcher.
* **Priority 2 (Secondary Core): PC, Laptops & Tablets (`>= 640px`)**
  * **Tablets (`640px - 1024px`):** Target 768px–1024px (iPad, Android tablets). Features 2-column adaptive grids, collapsible slide-out drawers, and touch-optimized controls.
  * **Desktop PCs & Laptops (`> 1024px`):** Target 1280px–1920px+. Features rich split-screen layouts (e.g. left multi-day itinerary timeline + right sticky Leaflet map HUD), expanded navigation header, data tables, and hover micro-animations.
* **Mobile-First CSS Architecture:** Every component must be designed and styled mobile-first by default (`w-full`, single column), then progressively enhanced using Tailwind's responsive prefixes (`sm:`, `md:`, `lg:`, `xl:`).
* **Zero Horizontal Scroll Leak:**
  * Root layout enforces `overflow-x-hidden`.
  * No fixed pixel widths (`w-[600px]` is banned unless wrapped in max-w/responsive classes; use `w-full max-w-xl mx-auto`).
  * Data tables and wide telemetry views must collapse into vertical card decks or use smooth horizontal momentum scrolling (`overflow-x-auto scrollbar-none`).
* **Fluid Typography & Ergonomic Spacing:**
  * Headings use fluid scale: `text-2xl sm:text-3xl md:text-4xl lg:text-5xl font-black`.
  * Padding & Margins scale adaptively: `px-4 sm:px-6 lg:px-8 py-6 md:py-12`.
* **Adaptive Map Canvas Layout & Touch Scroll Safety:**
  * **Mobile (Priority 1):** Map height clamped to `h-[40vh]` or toggled via a floating "Map / List" pill switcher so travelers never get trapped in touch-scroll traps while browsing telemetry cards.
  * **Desktop / PC (Priority 2):** Sticky split-screen `h-[calc(100vh-5rem)]` with synchronized pin focus and card scrolling.

### 2.6 Production-Grade UI/UX, Design & Component Standard
* **Modern 3D Hero Centerpiece:**
  * Every major landing and cockpit page must feature spatial depth, 3D perspective layers (`perspective: 1200px`), layered depth planes, and floating telemetry cards.
  * High-impact typography with fluid gradients, drop shadows, and live pulsing status chips (`● Live Telemetry Active`).
* **Tactile Button Design System:**
  * Strict physics hierarchy: subtle hover lift (`-translate-y-0.5`), defined neo-brutalist shadow, active click displacement (`active:translate-x-0.5 active:translate-y-0.5 active:scale-[0.98]`).
  * In-flight loading state with spinning icon, fixed min-width to prevent CLS, and disabled interaction.
* **Smooth Scrolling, Anchor Padding & Back-to-Top:**
  * Enforce `html { scroll-behavior: smooth; }`.
  * All anchor target sections must have scroll margin (`scroll-mt-24 sm:scroll-mt-28`).
  * Floating Back-to-Top button fades in when `scrollY > 300` with smooth scroll behavior.
* **Skeleton Loading Standard:**
  * Content-shaped shimmer skeletons matching exact dimensions of upcoming content (cards, tables, telemetry rings). Zero generic spinners or layout shifts.
* **Sticky Glassmorphic Header & Mobile Bottom Dock:**
  * **Desktop:** `sticky top-0 z-50 backdrop-blur-xl bg-white/80 dark:bg-slate-900/80 border-b border-slate-200/50 dark:border-slate-800/50` with dynamic scroll elevation shadow when `scrollY > 20`.
  * **Mobile:** `fixed bottom-0 inset-x-0 z-50 sm:hidden` dock with safe area padding (`pb-safe`), active glowing pills, and slide-up drawer for secondary items.
* **Actionable Undo Toasts & Dynamic Progress Bars:**
  * Critical state changes trigger non-blocking toasts with a 5-second draining countdown bar and immediate "Undo" action.
  * Multi-step wizards feature animated percentage progress bars, checkmarked step nodes, and time estimates.
* **High-Contrast Focus Rings & Form Validation Feedback:**
  * Accessible focus rings on all interactive elements (`focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2`).
  * Instant inline error states with `border-rose-500`, warning icon, and clear explanation. Validated states show `border-emerald-500` with checkmark.
* **Optimized Media & WebP Pipeline:**
  * All images must be `.webp` or `.avif` with explicit aspect ratios, `priority` on above-the-fold heroes, and blur placeholders. Zero CLS.
* **Temporal Freshness & Production 404:**
  * Dynamic year computation (`new Date().getFullYear()`) and relative timestamps ("Updated 2 mins ago").
  * Curated `/not-found.tsx` with neo-brutalist glass styling, travel illustration, bold 404, and "← Return to SafarAI" navigation.

### 2.7 UI De-Cluttering & Dead-Link Elimination Standard
* **Zero Dead Links in Navigation:** Any route or portal link without a concrete, completed implementation (e.g. placeholder `/community` or incomplete enterprise desks) must NOT be exposed in consumer navigation or sidebars.
* **Consumer-First Purity:** De-clutter administrative and B2B features (`/fleet`, `/admin`) from primary consumer user flows. Consumer navigation must remain lightweight and focused strictly on:
  1. Travel Setup & Trip Wizard (`/trips/plan`)
  2. Route & Range Intelligence Planner (`/routes/planner`)
  3. Live Charging Station Locator (`/stations`)
  4. Battery Health & Degradation HUD (`/battery`)
  5. Emergency SOS Assistance (`/sos`)
* **Dynamic Location Input over Static Presets:** Static preset cards must NEVER replace or overpower dynamic origin/destination search inputs. Presets must always be secondary quick-pill helpers, while dynamic search autocompletion remains the primary entry method.

---

## 3. Backend Engineering Rules (`/backend`)

### 3.1 Strict 3-Tier Layered Architecture
```
[Route Definition]       ── Validates HTTP schemas via Zod middleware
       │
       ▼
[Controller Layer]       ── Translates req/res, extracts user context, returns ApiResponse<T>
       │
       ▼
[Service Layer]          ── Pure business logic, orchestrates domain engines & repositories
       │
       ▼
[Domain Engine]          ── Pure deterministic math (RangePredictor, SohEstimator)
       │
       ▼
[Repository Layer]       ── Prisma ORM & raw PostGIS GiST queries
```
* **No Database Calls in Controllers:** Controllers must never import Prisma directly.
* **No HTTP Objects in Services:** Services must not accept or touch Express `Request` or `Response` objects.

### 3.2 Dual-Coordinate PostGIS Pattern (Preserved & Enforced)
To avoid Prisma Well-Known Binary (WKB) bugs while maintaining sub-50ms geographic searches:
1. Always store explicit `latitude` and `longitude` (`DECIMAL(9,6)`).
2. The PostgreSQL `sync_location_point()` trigger automatically synchronizes the PostGIS `location geography(Point, 4326)` column.
3. Spatial radius searches must use parameterized raw queries:
   ```typescript
   await prisma.$queryRaw<StationRecord[]>`
     SELECT id, name, latitude, longitude,
            ST_Distance(location, ST_SetSRID(ST_MakePoint(${lng}, ${lat}), 4326)::geography) AS distance_meters
     FROM charging_stations
     WHERE ST_DWithin(location, ST_SetSRID(ST_MakePoint(${lng}, ${lat}), 4326)::geography, ${radiusMeters})
     ORDER BY distance_meters ASC
     LIMIT ${limit};
   `;
   ```

### 3.3 Deterministic Math & Transparent Physics
* All EV range equations and battery degradation calculations must reside in `backend/src/domain/prediction/`.
* No black-box magic numbers. Every physical constant (air density $\rho = 1.225$, gravity $g = 9.81$, drivetrain efficiency $\eta = 0.90$) must be exported as a named constant with units documented.

### 3.4 Concurrency & Atomic Slot Reservations
* Charging slot bookings and trip creations must execute within PostgreSQL transactions with `REPEATABLE READ` isolation level to mathematically eliminate double-booking race conditions.

### 3.5 Centralized Error Handling
* Services must throw specialized `AppError` subclasses:
  * `ValidationError` (422)
  * `UnauthorizedError` (401)
  * `ForbiddenError` (403)
  * `NotFoundError` (404)
  * `ConflictError` (409)
* Uncaught errors are intercepted by `error.middleware.ts`, logged with Pino structured metadata, and returned as a clean `ApiResponse<null>` envelope. Never leak raw stack traces in production.

---

## 4. Zero-Error Validation Matrix

To ensure zero frontend or backend runtime crashes:

| Layer | Validation Mechanism | Failure Action | Guaranteed Outcome |
| :--- | :--- | :--- | :--- |
| **API Contract** | Shared Zod schemas in `@safarai/types` | Compilation error if types mismatch | Synchronized contracts between client and server |
| **Client Form Input** | React Hook Form + Zod resolver | Inline field error + disabled button | Malformed payloads never reach the network |
| **Server Ingress** | `validateRequest()` Express middleware | HTTP 422 with exact field pointer | Invalid data rejected before entering services |
| **Database Boundary** | Prisma schema checks + PostgreSQL constraints | Transaction rollback with 409/400 | Database integrity never corrupted |
| **Dynamic Imports** | `next/dynamic` with `ssr: false` | Fallback skeleton rendered | Zero SSR hydration crashes on window/document |

---

## 5. Multi-Method Verification Protocols

Before marking any sub-phase or pull request complete, the following four verification protocols must pass:

```mermaid
flowchart LR
    V1["1. Automated Tests\n(Vitest / Jest)\nUnit & Math Coverage"] --> V2["2. API Contract Check\n(Curl / Postman)\nSchema & Headers"]
    V2 --> V3["3. Browser Smoke Test\n(Responsive UI)\nZero Console Errors"]
    V3 --> V4["4. Boundary Stress Test\n(Null, Min/Max, Latency)\nResiliency Confirmed"]
```

1. **Protocol 1 — Automated Unit & Integration Tests:**
   * Run `pnpm test` across all workspaces. Prediction calculations must have 100% mathematical coverage.
2. **Protocol 2 — API Contract & Header Verification:**
   * Verify HTTP response envelopes, status codes, and `Set-Cookie` httpOnly headers via scripted curl commands.
3. **Protocol 3 — Browser UI & Responsive Smoke Test:**
   * Verify component rendering on Desktop (1440px), Tablet (768px), and Mobile (390px). Confirm zero warnings in browser console.
4. **Protocol 4 — Edge Case & Stress Testing:**
   * Test zero-state boundaries (e.g. 0% SOC, empty corridor search, offline network disconnection). Ensure graceful recovery.

---

## 6. Authentication, Cryptography & Security Engineering Rules

### 6.1 Password Hashing & Secret Management (OWASP Hardened Standard)
* **Zero Plain-Text Storage:** Plain-text passwords must NEVER be saved to the database, logged to console, or retained in persistent memory.
* **Argon2id Memory-Hard Algorithm:** All passwords must be hashed using `argon2id` with the following parameters:
  * `type: argon2.argon2id` (defends against both side-channel cache attacks and GPU cracking).
  * `memoryCost: 65536` (64 MB of RAM required per hash computation, making ASIC/GPU brute-force attacks infeasible).
  * `timeCost: 3` (3 hashing iterations).
  * `parallelism: 1` (1 compute thread).
* **Constant-Time Verification:** Passwords must be verified via `argon2.verify()`, eliminating timing attack vulnerabilities.
* **Transient Memory Hygiene:** Raw passwords must be released to garbage collection immediately after hash generation.

### 6.2 Dual-Token Session Architecture & Defense in Depth
* **Access Tokens (In-Memory Only):**
  * 15-minute expiration (`JWT_ACCESS_EXPIRES_IN=15m`).
  * Stored strictly in-memory in client state (`currentAccessToken`).
  * **Strictly banned from `localStorage` and `sessionStorage`** to ensure total immunity against Cross-Site Scripting (XSS) credential exfiltration.
* **Refresh Tokens (httpOnly Secure Cookies):**
  * 7-day expiration (`JWT_REFRESH_EXPIRES_IN=7d`).
  * Transmitted exclusively via `httpOnly`, `Secure` (in production), `SameSite=Strict` cookies restricted to path `/api/v1/auth`.
  * Inaccessible to browser JavaScript via `document.cookie`.
* **Single-Use Rotation & Redis Revocation Denylist:**
  * Every refresh cycle issues a new cryptographic `jti` (JWT ID) and rotates both tokens.
  * The consumed `jti` is stored in Redis with a TTL equal to the refresh token lifetime.
  * If a revoked `jti` is submitted, it indicates token theft: the entire session family is immediately invalidated in Redis.
* **Single-Flight Refresh Queue:**
  * Frontend API client must enqueue concurrent 401 requests into a single promise queue (`processQueue`) to prevent duplicate refresh race conditions.

### 6.3 Sensitive Data Logging Sanitization
* **Pino Redaction Filter:** All structured loggers must redact sensitive keys:
  ```typescript
  redact: ['req.headers.authorization', 'req.headers.cookie', 'req.body.password', 'passwordHash', 'token']
  ```
* **Production Error Masking:** Stack traces and internal database messages must never be leaked to client responses. Return clean, descriptive validation summaries.

### 6.4 Transport & Injection Defenses
* **Parameterized SQL Only:** Direct SQL string interpolation is strictly banned. All spatial and relational queries must use Prisma prepared statements or parameterized `$queryRaw` tagged templates (`ST_MakePoint(${lng}, ${lat})`).
* **HTTP Security Headers (Helmet):** The API must enforce:
  * `X-Content-Type-Options: nosniff`
  * `X-Frame-Options: SAMEORIGIN` (prevents clickjacking)
  * `Strict-Transport-Security` (HSTS: 180 days)
  * `Content-Security-Policy` (CSP)
* **CORS Guard:** Cross-Origin Resource Sharing is strictly locked to trusted domains (e.g. `http://localhost:3000` or production domain) with `credentials: true`.

### 6.5 Rate Limiting & Brute-Force Shields
* Authentication endpoints (`/api/v1/auth/login`, `/api/v1/auth/register`) must be protected by IP-based rate limiting (maximum 10 requests per 15 minutes) to prevent credential stuffing and brute-force attacks.

---

## 7. Mandatory Living Memory & Continuous Documentation Protocol

To guarantee continuous clarity, eliminate cognitive drift, and maintain an authoritative, unbroken engineering trail:

### 7.1 Immediate Post-Task Documentation Sync
* **Trigger:** After **every** task completion or semi-completion (e.g. creating a service, wiring an API, refactoring a component, or executing a test suite).
* **Mandatory Action:** Update both `/DOCS/MEMORY.md` and `/DOCS/PHASES.md` before concluding any turn or declaring work done.
* **Content Requirement:**
  1. **Current State:** Explicitly mark the status as `COMPLETED`, `SEMI-COMPLETE`, or `IN-PROGRESS`.
  2. **Deliverables & Verification Log:** Document what was implemented, files modified, and exact verification checks performed (unit tests, API curls, console logs).
  3. **Crystal-Clear Next Step:** State the single immediate next action with specific file paths, parameters, and deliverables so anyone picking up the project can proceed without ambiguity.

### 7.2 Synchronization Across Governing Docs
* If a task introduces a new route or alters UI specs, update `/DOCS/PAGES.md`.
* If a task alters architectural boundaries or data contracts, update `/DOCS/ARCHITECTURE.md` and `/packages/types`.
* Documentation is treated with the same rigor as production code: zero stale documentation allowed.

---

## 8. Feature-Based Architecture & Micro-Task Quality Protocol

### 8.1 Modular Feature Separation
* **Domain Feature Isolation:** Backend capabilities must be organized into clean feature clusters:
  - `routing/`: Dynamic directions, Ola Maps adapter, OSRM fallback, terrain elevation integration.
  - `prediction/`: Deterministic physics simulation, battery SOH estimation, Arrhenius degradation.
  - `stations/`: PostGIS corridor buffering, charging hub inventory, connector matching.
  - `places/`: Highway dhabas, verified hotels, tourism points of interest.
  - `safety/`: Women safety radar, scam advisories, emergency dispatch.
  - `weather/`: Highway corridor precipitation, temperature, and wind vector feeds.
* **Provider Adapter Pattern:** External third-party dependencies (e.g. Ola Maps, OpenWeather) must implement abstract provider interfaces (`IRoutingProvider`, `IWeatherProvider`) with resilient fallbacks (OSRM, TopographicSynthesizer). Third-party outages must never crash the platform.

### 8.2 Atomic Micro-Task Execution Protocol
To prevent defects, regressions, or unexpected side-effects:
1. **Scope Definition:** Every sub-phase is divided into 3–4 micro-tasks with explicit inputs and outputs.
2. **Strict Verification at Each Micro-Step:**
   - Run `pnpm --filter @safarai/frontend exec tsc --noEmit` after every frontend change.
   - Run backend test suite (`pnpm --filter @safarai/backend test`) after every backend domain or service change.
   - Zero compilation warnings or unhandled exceptions allowed between micro-tasks.
3. **Continuous Living Memory Sync:** Synchronize `/DOCS/MEMORY.md` and `/DOCS/PHASES.md` immediately upon completing each micro-task.

