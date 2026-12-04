# SafarAI — Independent Review of Slice 2.4.2: Ola Maps-Only Routing

> Historical engineering record. Findings, paths and test results reflect the snapshot below. See the [final release report](FINAL-SAFARAI-MAIN-READY-REPORT.md) for the later release candidate.

> **Audit Date:** 2026-11-21
> **Auditor Role:** Independent Senior Backend Architect & Reliability Auditor
> **Repository:** `E:\SafarAI`
> **Git Branch:** `feat/ui-foundation`
> **Expected & Verified HEAD:** `e947307c59e005e2bc0566dd0a8f8da2e835eb43`
> **Scope:** Independent source-level verification of Slice 2.4.2 (Ola Maps-Only Routing Policy Enforcement)

---

## 1. Executive Verdict

### **VERDICT: PASS**

The claim that production routing uses Ola Maps exclusively and that OSRM fallback has been eliminated is **verified and accurate** in the actual codebase.

1. **Production Provider Registration:** `createRoutingService()` in `backend/src/services/routing.service.ts` exclusively instantiates `OlaMapsRouteProvider`. The import and registration of `OsrmRouteProvider` have been completely removed from production runtime wiring.
2. **Elimination of Silent Fallback:** The loop over providers in `RoutingService.calculateWith` now evaluates only the registered Ola Maps provider. If Ola Maps encounters an error, timeout, or rate-limit, no secondary provider exists to fall back to. An explicit, structured error is returned.
3. **Fail-Safe Propagation:** `ResilientRoutingProvider.getRouteWithElevations` strictly validates `outcome.route.status === 'READY'`. On failure, it throws `routeOutcomeError` immediately. Elevation sampling, RangePredictor battery simulation, and charging stop planning are completely prevented from executing.
4. **No Straight-Line Fabrication:** Zero driving distances or geometries are fabricated using Haversine straight-line distance. Total distance and duration originate exclusively from the validated provider response.
5. **Credential Leak Prevention:** Timeout, abort, network, and HTTP error sanitization in `OlaMapsRouteProvider` and `http.ts` prevents `api_key` values from appearing in error messages or logs.
6. **OSRM Isolation:** The `OsrmRouteProvider` class exists purely in isolation for unit tests and benchmarks, with zero production reachability.

---

## 2. Production Provider Registration Proof

### 2.1 Factory Implementation
Inspection of `backend/src/services/routing.service.ts:239-263`:
```typescript
export interface CreateRoutingServiceOptions {
  apiKey?: string;
  baseUrl?: string;
}

export function createRoutingService(
  runtime: RoutingRuntime = defaultRoutingRuntime,
  overrides?: CreateRoutingServiceOptions,
): RoutingService {
  const settings = {
    ttlSeconds: config.ROUTE_CACHE_TTL_SECONDS,
    endpointToleranceMeters: config.ROUTE_ENDPOINT_TOLERANCE_METERS,
  };
  const apiKey = overrides?.apiKey ?? config.OLA_MAPS_API_KEY;
  const baseUrl = overrides?.baseUrl ?? config.OLA_MAPS_BASE_URL;
  if (config.OSRM_API_URL && config.OSRM_API_URL.trim() !== '') {
    logger.warn('OSRM_API_URL is configured, but SafarAI operates under an Ola Maps-only routing policy. OSRM fallback is disabled.');
  }
  return new RoutingService({
    providers: [
      new OlaMapsRouteProvider({ apiKey, baseUrl, settings, runtime }),
    ],
    cache: redisRouteCacheStore,
    ...settings,
    deadlineMs: config.ROUTE_DEADLINE_MS,
    now: runtime.now,
  });
}

export const routingService = createRoutingService();
```

### 2.2 Proof of Single-Provider Convergence
1. **Default Provider:** Only `OlaMapsRouteProvider` is passed in `providers: [...]`.
2. **No Other Factories:** A repository-wide search confirms `createRoutingService` is the sole routing service factory.
3. **No DI Hijacking:** There is no dynamic dependency injection container (Inversify/NestJS). SafarAI uses static ESM singleton exports (`routingService`).
4. **Environment Immunity:** Even if `OSRM_API_URL` is set in `.env`, the factory logs a structured warning (`logger.warn`) and ignores it. No environment variable can re-enable OSRM in production.
5. **Call Site Convergence:** All routing paths converge on `routingService`:
   - `POST /routes/calculate` $\rightarrow$ `backend/src/controllers/route.controller.ts:31` calls `routingService.calculate()`.
   - `POST /routes/plan` $\rightarrow$ `backend/src/services/route.service.ts:97` calls `ResilientRoutingProvider.getRouteWithElevations()`, which calls `routingService.calculate()`.
   - `POST /itineraries/plan` $\rightarrow$ `backend/src/services/ai-planning.service.ts:200` calls `ResilientRoutingProvider.getRouteWithElevations()`, which calls `routingService.calculate()`.
   - `LiveTripService` (`backend/src/services/live-trip.service.ts`) does not call routing services (uses local Haversine distance against known station coordinates).

---

## 3. Resilient Routing & Cache Findings

### 3.1 Retries vs. Fallback
- In `backend/src/providers/routing/ola-maps.provider.ts:122-135`, retries are handled via `requestWithRetry` against the configured Ola Maps endpoint only (`MAX_TRIES = 2`).
- Transient errors (timeout, network drop, HTTP 5xx) are retried once with exponential backoff and jitter.
- If retries are exhausted, the attempt failure is returned to `RoutingService.calculateWith`.
- Since `this.options.providers` contains only `OlaMapsRouteProvider`, no secondary provider is attempted.

### 3.2 Cache Isolation & Integrity
- **Cache Key Namespacing:** In `backend/src/providers/routing/route-cache.ts:34`, cache keys are generated as:
  `route:v1:${provider}:${endpoint}:${hash}`
  For Ola Maps, the provider component is strictly `'ola-maps'`.
- **Provenance Verification on Read:** In `backend/src/providers/routing/route-cache.ts:107`:
  ```typescript
  if (stored.provenance.sourceName !== options.providerId) {
    return { ok: false, reason: 'provider mismatch' };
  }
  ```
  Even if Redis contained residual keys from earlier OSRM runs, `readCachedRoute` validates that the payload provenance matches `ola-maps`. Any mismatch is discarded as a cache miss.
- **Stale Route Rejection:** Routes with expired TTLs (`expiresAt <= now`), lifetimes exceeding 1800s, or endpoints deviating beyond `ROUTE_ENDPOINT_TOLERANCE_METERS` (5000m) are rejected on read.

---

## 4. Error-Propagation Findings

Every production path was audited for error suppression, try/catch swallowing, default fallback objects, or straight-line distance fabrication:

| Path / Component | Location | Routing Failure Behavior | Swallows Error? | Fabricates Geometry/Distance? |
| :--- | :--- | :--- | :--- | :--- |
| `POST /routes/calculate` | `backend/src/controllers/route.controller.ts:36-38` | Checks `outcome.route.status !== 'READY'`, throws `routeOutcomeError` | **NO** (caught by `catch (err) { next(err); }`) | **NO** |
| `POST /routes/plan` | `backend/src/services/route.service.ts:97-100` | Awaits `ResilientRoutingProvider.getRouteWithElevations` | **NO** (error bubbles unhandled to controller `next(err)`) | **NO** |
| `POST /itineraries/plan` | `backend/src/services/ai-planning.service.ts:200-203` | Awaits `ResilientRoutingProvider.getRouteWithElevations` | **NO** (error bubbles unhandled to controller `next(err)`) | **NO** |
| `ResilientRoutingProvider` | `backend/src/domain/routing/resilient-routing-provider.ts:51` | `if (outcome.route.status !== 'READY') throw routeOutcomeError(...)` | **NO** | **NO** |
| Elevation Sampling | `backend/src/domain/routing/resilient-routing-provider.ts:56` | Only reached if status is `READY` | **NO** (never called on route failure) | **NO** |
| RangePredictor Battery Simulation | `backend/src/services/route.service.ts:103` | Only reached if route output is returned | **NO** (never called on route failure) | **NO** |
| Charging Stop Planning | `backend/src/services/route.service.ts:117` | Only reached if simulation succeeds | **NO** (never called on route failure) | **NO** |

### Distance Integrity
- In `ResilientRoutingProvider.getRouteWithElevations`:
  `totalDistanceKm: Math.round(route.distanceMeters / 10) / 100`
  Distance is sourced directly from `route.distanceMeters` returned by Ola Maps.
- In `OlaMapsRouteProvider.calculateRoute` (`ola-maps.provider.ts:168-171`):
  ```typescript
  if (!coordinates || coordinates.length < 2) {
    // No straight-line substitute: a route without provider geometry is not a route.
    return { ok: false, failure: { kind: 'INVALID_RESPONSE', detail: 'Ola Maps route has no usable geometry' }, tries };
  }
  ```
- Straight-line Haversine distance is used **only** for endpoint proximity checks (`endpointToleranceMeters`), candidate station proximity, and weighting segment pieces when step breakdowns are absent. It is never substituted for driving distance.

---

## 5. OSRM Reference Inventory

Complete classification of every OSRM occurrence across the codebase:

| File | Classification | Details & Production Reachability |
| :--- | :--- | :--- |
| `backend/src/providers/routing/osrm.provider.ts` | **Unused legacy / Test only** | Contains `OsrmRouteProvider` class. **Zero production reachability.** Not imported in any production file. |
| `backend/src/providers/routing/osrm.provider.test.ts` | **Test only** | 35 isolated unit tests for `OsrmRouteProvider`. |
| `backend/src/services/routing.service.ts` | **Production guard / Warning** | Contains warning log if `OSRM_API_URL` is set. Does not import or instantiate OSRM. |
| `backend/src/services/routing.service.test.ts` | **Test only** | Tests multi-provider harness capabilities and proves fallback is disabled. |
| `backend/src/config/index.ts` | **Unused legacy / Config compatibility** | `OSRM_API_URL` Zod schema entry to prevent parse failure if present in legacy env. |
| `backend/src/config/index.test.ts` | **Test only** | Validates default config schema parsing. |
| `backend/.env.example` & `.env.example` | **Development documentation** | Inactive environment variable comment. |
| `DOCS/MEMORY.md` | **Documentation** | Architectural decision records (DEC-012, DEC-048, DEC-052). |

---

## 6. Test Verification and Coverage

### 6.1 Direct Test Execution Evidence
Ran focused test suites:
```powershell
pnpm --filter @safarai/backend exec vitest run src/providers/routing/ola-maps.provider.test.ts src/services/routing.service.test.ts
```
**Result:**
- `src/providers/routing/ola-maps.provider.test.ts`: **17 passed** (including timeout classification and coordinate bounds rejection).
- `src/services/routing.service.test.ts`: **26 passed** (including single-provider registration, no fallback on 500 failure, and downstream halt assertions).
- **Total: 43 passed, 0 failed. Exit code: 0.**

### 6.2 Test Assertions Audit
1. **Single Provider Test:**
   `expect(providers).toHaveLength(1); expect(providers[0].id).toBe('ola-maps');`
   Directly inspects the instantiated providers in `createRoutingService()`.
2. **No Fallback Test:**
   Configures an active `apiKey`, mocks Ola Maps failing with HTTP 500, and verifies `outcome.attempts` has length 1 with provider `'ola-maps'`, and `outcome.attempts.some(a => a.provider === 'osrm') === false`.
3. **Downstream Halting Test:**
   Mocks `routingService.calculate` returning `status: 'FAILED'`, verifies `ResilientRoutingProvider.getRouteWithElevations` rejects with HTTP 503 `ROUTE_PROVIDER_UNAVAILABLE`.
4. **Credential Redaction Test:**
   Simulates abort timeout, verifies `failure.kind === 'TIMEOUT'`, confirms `failure.detail` does NOT contain `TEST_KEY`, and confirms message is `'Ola Maps directions timed out'`.
5. **Coordinate Validation Test:**
   Adversarially feeds coordinates with `latitude > 90` and `longitude > 180`, verifying they are rejected as `INVALID_RESPONSE`.

*Note: All automated tests use deterministic `scriptedRuntime` in-memory mocks to avoid incurring external API billing and network flakiness. Live Ola Maps API execution was not performed, complying with audit restrictions.*

---

## 7. Findings by Severity

| Severity | Count | Details |
| :--- | :--- | :--- |
| **CRITICAL** | 0 | None. |
| **HIGH** | 0 | None. |
| **MEDIUM** | 0 | None. |
| **LOW** | 1 | `OSRM_API_URL` remains defined in `backend/src/config/index.ts` and `.env.example`. While dormant and protected by a logger warning, it can be formally removed during a future config cleanup slice. |
| **INFORMATIONAL** | 1 | Unit tests mock the HTTP layer rather than contacting the live Ola Maps API. Staging smoke tests with real credentials should be scheduled before production deployment. |

---

## 8. Exact File and Line References

- `backend/src/services/routing.service.ts`:
  - Lines 239–261: `createRoutingService()` registers only `OlaMapsRouteProvider`.
  - Lines 249–251: Warning log emitted if `OSRM_API_URL` is set.
  - Line 263: Production singleton export `routingService = createRoutingService()`.
- `backend/src/domain/routing/resilient-routing-provider.ts`:
  - Line 51: Fast-fail check `if (outcome.route.status !== 'READY') throw routeOutcomeError(...)`.
  - Line 56: Elevation lookup only performed on valid route.
  - Line 75: `totalDistanceKm` sourced strictly from `route.distanceMeters`.
  - Lines 168–171: Strict rejection of routes lacking geometry.
- `backend/src/providers/routing/ola-maps.provider.ts`:
  - Lines 122–135: `requestWithRetry` with `safeTarget: 'Ola Maps directions'`.
  - Lines 150–171: Zod schema parsing and coordinate validation.
- `backend/src/providers/routing/http.ts`:
  - Lines 75–80: `attemptOnce` credential redaction in abort/timeout/network errors.

---

## 9. Safe to Close Determination

**Slice 2.4.2 is SAFE TO CLOSE.**

- The objective of establishing and enforcing an Ola Maps-only routing policy has been achieved.
- Silent fallback to OSRM is eliminated.
- Failure semantics are transparent and propagate cleanly as HTTP 503 / 502 / 422 errors without downstream data corruption or straight-line fabrication.
- Git baseline remains completely clean and intact (0 staged files, 0 commits, HEAD unchanged).
- Work is halted. Slice 2.4.3 has not been started.
