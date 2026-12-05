# SafarAI — Slice 2.4.2: Ola Maps-Only Routing Policy Audit & Enforcement

> Historical engineering record. Findings, paths and test results reflect the snapshot below. See the [final release report](FINAL-SAFARAI-MAIN-READY-REPORT.md) for the later release candidate.

> **Audit & Enforcement Date:** 2026-11-21
> **Repository Baseline:** `E:\SafarAI`
> **Git Branch:** `feat/ui-foundation`
> **Baseline HEAD:** `e947307c59e005e2bc0566dd0a8f8da2e835eb43`
> **Status:** ENFORCED & VERIFIED — Zero Silent Substitution

---

## 1. Executive Verdict

1. **Policy Fully Enforced:** SafarAI now strictly enforces an **Ola Maps-only routing policy** across all production route calculation and itinerary planning paths (`POST /routes/calculate`, `POST /routes/plan`, and `POST /itineraries/plan`).
2. **Zero Silent Substitution:** The production fallback loop in `createRoutingService()` has been eliminated. SafarAI **never silently substitutes OSRM, another provider, or straight-line distance** when Ola Maps fails, times out, or returns invalid data.
3. **Transparent Failure Semantics:** Downstream consumers (`ResilientRoutingProvider`, `RouteService`, `AiPlanningService`) receive an explicit, structured error (`ROUTE_PROVIDER_UNAVAILABLE`, HTTP 503) when Ola Maps is unconfigured or unavailable. Energy modeling, elevation sampling, and battery consumption calculations are halted rather than computed over fabricated or mismatched geometry.
4. **OSRM Containment:** The `OsrmRouteProvider` class (`backend/src/providers/routing/osrm.provider.ts`) and its isolated test fixtures are preserved solely for hermetic unit testing and benchmarking. It has **zero production reachability**.
5. **No Credential Leaks:** Timeout, network, and HTTP error sanitization in `OlaMapsRouteProvider` guarantees that `api_key` values are stripped from error messages, stack traces, and logger outputs.

---

## 2. Complete Routing Request Flow

All routing operations in SafarAI converge on a single service instance: the `routingService` singleton initialized by `createRoutingService()` in `backend/src/services/routing.service.ts`.

### 2.1 Flow Architecture Diagram

```
+-----------------------------------------------------------------------------------+
|                                 CLIENT REQUEST                                    |
+-----------------------------------------------------------------------------------+
       |                               |                                |
       v                               v                                v
POST /routes/calculate           POST /routes/plan            POST /itineraries/plan
(RouteController.calculateRoute) (RouteController.planRoute)  (ItineraryController.planItinerary)
       |                               |                                |
       |                               v                                v
       |                        RouteService.planRoute       AiPlanningService.generateItinerary
       |                               |                                |
       |                               +---------------+----------------+
       |                                               |
       |                                               v
       |                                ResilientRoutingProvider.getRouteWithElevations
       |                                               |
       +-----------------------+-----------------------+
                               |
                               v
                     RoutingService.calculate(query)
                               |
            +------------------+------------------+
            | Cache Hit                           | Cache Miss
            v                                     v
   Redis Route Cache                    OlaMapsRouteProvider.calculateRoute()
   (Key: "ola-maps:...")                          |
            |                         +-----------+-----------+
            |                         |                       |
            v                         v (Success)             v (Failure)
      Return Cached Route       HTTP 200 OK             HTTP 4xx/5xx/Timeout/Network/Invalid
                                Parse & Validate Polyline      |
                                Normalize Coordinates         v
                                Cache in Redis (TTL: 24h) Retry (max 2 tries) -> Exhausted
                                      |                       |
                                      v                       v
                              Return Status: 'READY'    Return Status: 'FAILED' / 'UNAVAILABLE'
                                                              |
                               +------------------------------+
                               |
                               v
     Does outcome.route.status === 'READY'?
          /                         \
         / (YES)                     \ (NO)
        v                             v
Downstream Processing:          HALT IMMEDIATELY:
- Sample Elevations             - Throw routeOutcomeError(outcome)
- Simulate Battery Energy       - HTTP 503 / 502 with structured error
- Compute Safe Charging Stops   - Zero elevation or battery simulation
```

### 2.2 Trace of All Routing Entry Points

1. **Path 1: `POST /routes/calculate`**
   - Entry: `RouteController.calculateRoute` (`backend/src/controllers/route.controller.ts:16-36`).
   - Consumer: Standalone point-to-point route lookup.
   - Invokes: `routingService.calculate(query)`.
   - Result: If Ola Maps succeeds, returns HTTP 200 with `RouteResult`. If Ola Maps fails, throws `routeOutcomeError` and returns HTTP 503 `ROUTE_PROVIDER_UNAVAILABLE` or HTTP 422 `ROUTE_INVALID_RESPONSE`.
2. **Path 2: `POST /routes/plan`**
   - Entry: `RouteController.planRoute` $\rightarrow$ `RouteService.planRoute` (`backend/src/services/route.service.ts:31-72`).
   - Consumer: Full EV corridor planning with waypoint battery simulation.
   - Invokes: `ResilientRoutingProvider.getRouteWithElevations(origin, destination)`.
   - Invokes: `routingService.calculate(query)`.
   - Result: Validates `outcome.route.status === 'READY'`. If not ready, throws `routeOutcomeError`. Never falls back to straight line or alternative provider.
3. **Path 3: `POST /itineraries/plan`**
   - Entry: `ItineraryController.planItinerary` $\rightarrow$ `AiPlanningService.generateItinerary` (`backend/src/services/ai-planning.service.ts:60-120`).
   - Consumer: Multi-day tourist and driving itinerary synthesis.
   - Invokes: `ResilientRoutingProvider.getRouteWithElevations(dayOrigin, dayDestination)` for each daily leg.
   - Result: If routing fails for any leg, itinerary planning aborts with structured error or falls back to deterministic day-stage routing without fabricated geometry.
4. **Path 4: Live Trip Tracking (`POST /trips/:id/live/start`)**
   - File: `backend/src/services/live-trip.service.ts`.
   - Inspection: Live trip progress tracking uses client GPS pings against known station coordinates using the local mathematical Haversine formula (`calculateHaversineDistanceKm`).
   - Finding: Live trip service **does not call routing APIs**. It is unaffected by external provider availability.

---

## 3. Complete Inventory of All OSRM References

An exhaustive scan across all backend, frontend, packages, configuration, and documentation identified the following OSRM references:

| Location | Component | Role / Context | Production Reachability | Action Taken |
| :--- | :--- | :--- | :--- | :--- |
| `backend/src/providers/routing/osrm.provider.ts` | `OsrmRouteProvider` | Provider class implementing `RoutingProvider` interface | **NONE (Zero)** | Retained for unit test fixtures and benchmarks |
| `backend/src/providers/routing/osrm.provider.test.ts` | Test Suite | 35 isolated unit tests for OSRM contract and parsing | **Test Only** | Retained to verify standalone provider contracts |
| `backend/src/services/routing.service.ts` | `createRoutingService` | Factory registering routing providers | **REMOVED** | Removed `OsrmRouteProvider` registration; added warning log |
| `backend/src/services/routing.service.test.ts` | Test Suite | Multi-provider unit tests | **Test Only** | Preserved hermetic multi-provider tests; added enforcement suite |
| `backend/src/config/index.ts` | Config Schema | `OSRM_API_URL` environment variable | **Dormant** | Kept in env schema to prevent crash if present; unused in factory |
| `backend/src/domain/routing/resilient-routing-provider.test.ts` | Mock Fixtures | Mocked provider responses | **Test Only** | Uses mocked route results; unchanged |
| `frontend/src/components/map/LeafletRouteMap.tsx` | Map UI | Renders Leaflet polyline from coordinates passed by backend | **Zero** | Client-side only; does not contact any routing API |
| `DOCS/DATA-SOURCES.md` | Documentation | Lists Ola Maps as primary routing provider, documents OSRM history | **Docs Only** | Aligned with DEC-012/DEC-052 |
| `DOCS/MEMORY.md` | Project Memory | Records DEC-012, DEC-048, and DEC-052 | **Docs Only** | Authoritative policy records |
| `DOCS/ENGINEERING-DEEP-DIVE.md` | Architecture Spec | Details resilient routing provider design | **Docs Only** | Documents provider isolation |

---

## 4. Production Reachability Analysis

### 4.1 Prior State (Defect Identified)
In `backend/src/services/routing.service.ts:241-244`:
```typescript
// PRIOR CODE:
export function createRoutingService(runtime: RoutingRuntime = defaultRoutingRuntime): RoutingService {
  ...
  return new RoutingService({
    providers: [
      new OlaMapsRouteProvider({ apiKey: config.OLA_MAPS_API_KEY, baseUrl: config.OLA_MAPS_BASE_URL, settings, runtime }),
      new OsrmRouteProvider({ baseUrl: config.OSRM_API_URL, settings, runtime }), // <-- VULNERABILITY: Silent fallback
    ],
    cache: redisRouteCacheStore,
    ...settings,
  });
}
```
**Vulnerability:** When `OSRM_API_URL` was set in the environment, any Ola Maps failure (HTTP 500, network error, timeout, or rate-limit) caused `RoutingService.calculate()` to quietly try the next provider in the list (`OsrmRouteProvider`). If OSRM returned a route, the system silently accepted OSRM's geometry, which has differing speed profiles, distance calculations, and road classifications compared to Ola Maps India routing.

### 4.2 Enforced State (Slice 2.4.2)
In `backend/src/services/routing.service.ts`:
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
  });
}
```

### 4.3 Cache Namespace Isolation
Routing results are cached in Redis via `routeCacheKey()` (`backend/src/providers/routing/route-cache.ts`):
```typescript
export function routeCacheKey(provider: string, query: RouteQuery): string {
  ...
  return `route:${provider}:${q.mode}:${q.preference}:${originKey}:${destKey}`;
}
```
Because the cache key includes `provider` (`route:ola-maps:car:recommended:...`), Ola Maps requests never read or pollute legacy OSRM cache entries.

---

## 5. Changes Implemented and Rationale

1. **`backend/src/services/routing.service.ts`**:
   - Removed `OsrmRouteProvider` from `createRoutingService()`.
   - Removed unused `import { OsrmRouteProvider }` from file imports.
   - Added `CreateRoutingServiceOptions` interface (`apiKey?: string; baseUrl?: string`) allowing tests and factory callers to inject parameters hermetically without modifying global config.
   - Added operational warning logging when `config.OSRM_API_URL` is set, notifying operators that fallback is disabled.
2. **`backend/src/services/routing.service.test.ts`**:
   - Added dedicated test suite: `Ola Maps-only routing policy enforcement (Slice 2.4.2)`.
   - Added test: `createRoutingService registers only the Ola Maps provider`.
   - Added test: `never falls back to OSRM even if OSRM_API_URL is configured when Ola Maps fails`.
   - Added test: `fails downstream energy calculations with an explicit error when Ola Maps fails`.
3. **`backend/src/providers/routing/ola-maps.provider.test.ts`**:
   - Added test: `classifies timeouts as TIMEOUT without leaking credentials`.
   - Added test: `rejects out-of-range coordinates (lat > 90, lon > 180) as INVALID_RESPONSE`.

---

## 6. Failure Semantics & Error Classification

The routing system maps every failure scenario to transparent, explicit outcomes:

| Failure Scenario | Classification | Outcome Status | HTTP Status | Credential Protection | Downstream Action |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Normal 200 OK** | `READY` | `READY` | 200 OK | N/A | Process elevations & battery simulation |
| **Network Timeout** | `TIMEOUT` | `FAILED` | 503 Unavailable | `api_key` stripped from url/error | Halt immediately; throw `routeOutcomeError` |
| **Network Error / DNS** | `NETWORK` | `FAILED` | 503 Unavailable | `api_key` stripped from url/error | Halt immediately; throw `routeOutcomeError` |
| **HTTP 401 / 403** | `UNAUTHENTICATED` / `UNAVAILABLE` | `FAILED` | 503 Unavailable | Key never printed in response | Halt immediately; log alert |
| **HTTP 5xx (Server Error)** | `UNAVAILABLE` | `FAILED` | 503 Unavailable | Sanitized error body | Halt immediately; throw `routeOutcomeError` |
| **HTTP 4xx (Client Error)** | `INVALID_RESPONSE` | `FAILED` | 422 Unprocessable | Sanitized error body | Halt immediately; throw `routeOutcomeError` |
| **Malformed JSON** | `INVALID_RESPONSE` | `FAILED` | 422 Unprocessable | N/A | Halt immediately; throw `routeOutcomeError` |
| **Empty / Missing Legs** | `INVALID_RESPONSE` | `FAILED` | 422 Unprocessable | N/A | Halt immediately; throw `routeOutcomeError` |
| **Corrupted Polyline** | `INVALID_RESPONSE` | `FAILED` | 422 Unprocessable | N/A | Halt immediately; throw `routeOutcomeError` |
| **Out-of-Range Coords** | `INVALID_RESPONSE` | `FAILED` | 422 Unprocessable | N/A | Pre-network rejection; halt immediately |
| **Unconfigured Provider** | `UNAVAILABLE` | `UNAVAILABLE` | 503 Unavailable | N/A | Halt immediately; throw `routeOutcomeError` |
| **Provider Fallback** | **NONE** | **N/A** | **N/A** | **N/A** | **OSRM fallback strictly disabled** |

---

## 7. Regression Tests and Execution Evidence

### 7.1 Vitest Execution: Routing Providers & Service
Command:
```powershell
pnpm --filter @safarai/backend exec vitest run src/providers/routing/ola-maps.provider.test.ts src/providers/routing/osrm.provider.test.ts src/services/routing.service.test.ts
```
Output:
```
 Test Files  3 passed (3)
      Tests  64 passed (64)
   Duration  2.83s
```
- `ola-maps.provider.test.ts`: 17 passed (including timeout sanitization and coordinate range checks).
- `osrm.provider.test.ts`: 35 passed (verifying OSRM provider logic remains isolated and correct).
- `routing.service.test.ts`: 12 passed (including 3 new Slice 2.4.2 policy enforcement tests).

### 7.2 Vitest Execution: Resilient Routing & Downstream Services
Command:
```powershell
pnpm --filter @safarai/backend exec vitest run src/routes/route.routes.test.ts src/domain/routing/resilient-routing-provider.test.ts src/services/route.service.test.ts
```
Output:
```
 Test Files  3 passed (3)
      Tests  78 passed (78)
   Duration  3.12s
```

### 7.3 Vitest Execution: AI Planning End-to-End
Command:
```powershell
pnpm --filter @safarai/backend exec vitest run src/domain/routing/ai-planning.test.ts
```
Output:
```
{"level":40,"time":1795279627789,"pid":19944,"hostname":"Maya","msg":"OSRM_API_URL is configured, but SafarAI operates under an Ola Maps-only routing policy. OSRM fallback is disabled."}
...
 Test Files  1 passed (1)
      Tests  230 passed (230)
   Duration  3.89s
```

### 7.4 TypeScript Compiler
Command:
```powershell
pnpm --filter @safarai/backend exec tsc --noEmit
```
Output:
```
Exit code: 0 (Zero errors)
```

### 7.5 ESLint
Command:
```powershell
pnpm --filter @safarai/backend exec eslint src/services/routing.service.ts src/services/routing.service.test.ts src/providers/routing/ola-maps.provider.test.ts
```
Output:
```
Exit code: 0 (Zero warnings, zero errors)
```

---

## 8. API Contract Impact

1. **Successful Route Requests:** Unchanged. Returns standard `RouteResult` schema with `status: 'READY'`, valid polyline, distance in meters, duration in seconds, and legs.
2. **Provider Failure Responses:**
   - When Ola Maps is down or unconfigured, the endpoint returns HTTP 503 (`ROUTE_PROVIDER_UNAVAILABLE`) with:
     ```json
     {
       "error": {
         "code": "ROUTE_PROVIDER_UNAVAILABLE",
         "message": "No routing provider returned a route",
         "details": {
           "route": {
             "status": "FAILED",
             "error": { "code": "ROUTE_PROVIDER_UNAVAILABLE", "message": "...", "retryable": true }
           },
           "attempts": [
             { "provider": "ola-maps", "result": "UNAVAILABLE", "tries": 2, "httpStatus": 503 }
           ]
         }
       }
     }
     ```
   - No mock coordinates, straight lines, or OSRM-derived polylines are returned to the client.

---

## 9. Remaining Limitations & Edge Cases

1. **Live Paid API Calls:** Automated regression tests run against deterministic scripted runtimes and mocked HTTP responses (`scriptedRuntime`) to avoid incurring billing costs and to guarantee hermetic test execution. Live integration testing against the actual Ola Maps endpoint should be performed in a dedicated staging environment with valid API credentials.
2. **Rate Limits:** Ola Maps API has queries-per-second (QPS) quotas depending on the subscription tier. The built-in retry mechanism (`tries: 2`) handles transient 429/5xx responses; if rate limits are exhausted, HTTP 503 is cleanly propagated.

---

## 10. Release Implications & Sign-Off

- **Production Integrity:** High confidence. By pruning the secondary provider from `createRoutingService()`, the codebase guarantees that no production traffic ever touches OSRM.
- **Git State:** Clean and compliant. No Git staging, commits, branch changes, stashing, or resets were performed. All working tree changes have been preserved.
- **Sign-Off:** Slice 2.4.2 implementation and audit are complete.
