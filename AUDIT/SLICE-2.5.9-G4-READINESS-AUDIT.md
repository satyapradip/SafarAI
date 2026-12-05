# SafarAI — Slice 2.5.9: Group G4 Routing & Elevation Read-Only Readiness Audit

> **Role:** Senior Backend & Geospatial Systems Auditor, Production Release Engineer  
> **Date:** 2026-11-22  
> **Repository Baseline:** `E:\SafarAI`  
> **Target Branch:** `feat/ui-foundation`  
> **Verified HEAD:** `c98f8c70fe5f7be3eb3f7eb71d896ca88d4563b0`  
> **Target Group:** Group G4 (Backend Routing & Elevation Reliability, 6 files)  
> **Mode:** STRICTLY READ-ONLY AUDIT (Zero staging, zero commits, zero pushes, zero edits)  
> **Deliverable File:** `AUDIT/SLICE-2.5.9-G4-READINESS-AUDIT.md` (Untracked)  
> **Commit Readiness Verdict:** **APPROVE**  

---

## 1. Mandatory Baseline Verification

All mandatory baseline checks have been verified against the repository:

| Check | Expected | Actual | Status |
|---|---|---|:---:|
| **Current Branch** | `feat/ui-foundation` | `feat/ui-foundation` | **PASS** |
| **Commit HEAD** | `c98f8c70fe5f7be3eb3f7eb71d896ca88d4563b0` | `c98f8c70fe5f7be3eb3f7eb71d896ca88d4563b0` | **PASS** |
| **Commit Parent** | `e947307c59e005e2bc0566dd0a8f8da2e835eb43` | `e947307c59e005e2bc0566dd0a8f8da2e835eb43` | **PASS** |
| **Index Cleanliness** | 0 staged files | 0 staged files (`git diff --cached` empty) | **PASS** |
| **Push Status** | No push / No upstream | `fatal: no upstream configured` (0 pushes) | **PASS** |
| **Worktree Preservation** | 118 tracked modified/deleted | Exactly 118 (99 modified, 19 deleted) | **PASS** |

---

## 2. Exact G4 Scope & Git Status

The G4 scope matches the previously approved Slice 2.5.3 manifest (exactly 6 files):

| # | Exact File Path | Git Status | Classification | Purpose |
|---|---|:---:|:---:|---|
| 1 | `backend/src/domain/routing/elevation-client.ts` | ` M` | Tracked Modified | Input validation, in-memory cache, in-flight dedup, circuit breaker |
| 2 | `backend/src/domain/routing/elevation-client.test.ts` | `??` | Untracked New | 20 comprehensive unit tests for elevation reliability & fallbacks |
| 3 | `backend/src/domain/routing/resilient-routing-provider.test.ts` | ` M` | Tracked Modified | Cache reset and circuit breaker isolation after each test |
| 4 | `backend/src/providers/routing/ola-maps.provider.test.ts` | ` M` | Tracked Modified | Tests for timeout handling, credential masking, out-of-range coords |
| 5 | `backend/src/services/routing.service.ts` | ` M` | Tracked Modified | Exclusive Ola Maps provider policy; OSRM fallback disabled |
| 6 | `backend/src/services/routing.service.test.ts` | ` M` | Tracked Modified | Tests enforcing Ola Maps-only policy & explicit failure propagation |

---

## 3. Technical Review: Routing Subsystem

### 3.1. Exclusive Ola Maps Policy
- In `backend/src/services/routing.service.ts` ([L239-L260](file:///e:/SafarAI/backend/src/services/routing.service.ts#L239-L260)):
  - `createRoutingService()` registers **only** `OlaMapsRouteProvider`.
  - `OsrmRouteProvider` is completely removed from the active provider list.
  - If `OSRM_API_URL` is set in the environment, a warning is logged:
    `"OSRM_API_URL is configured, but SafarAI operates under an Ola Maps-only routing policy. OSRM fallback is disabled."`
  - Tested in `routing.service.test.ts` (lines 260–278): confirms exactly 1 provider registered (`ola-maps`) and zero fallback to OSRM even on HTTP 500 errors.

### 3.2. Bounded Retry & Failure Propagation
- Bounded to maximum 2 tries on transient failures (HTTP 5xx, network drops).
- Non-transient errors (AUTH, RATE_LIMITED 429, 4xx, INVALID_RESPONSE) fail fast on the first try.
- Downstream energy calculations receive an explicit `ROUTE_PROVIDER_UNAVAILABLE` (HTTP 503) error via `ResilientRoutingProvider.getRouteWithElevations` rather than proceeding with fabricated or default geometries.

### 3.3. Timeout & Credential Sanitization
- Bounded by `AbortSignal` with explicit deadline.
- Tested in `ola-maps.provider.test.ts` (lines 156–166): timeouts classify as `kind: 'TIMEOUT'`, error details do not leak API keys or query params, and detail message contains `'Ola Maps directions timed out'`.

### 3.4. Geometry & Coordinate Range Validation
- Tested in `ola-maps.provider.test.ts` (lines 168–183): coordinates outside terrestrial bounds (`lat > 90`, `lat < -90`, `lon > 180`, `lon < -180`) are rejected as `kind: 'INVALID_RESPONSE'`.

---

## 4. Technical Review: Elevation Subsystem

### 4.1. Coordinate & Range Validation
- Rejects non-finite numbers (`NaN`, `Infinity`) and out-of-range coordinates prior to making any network calls (`elevation-client.test.ts` test 9).
- Caps batch lookups at `MAX_POINTS = 100`.
- Empty requests return `[]` immediately without network dispatch.

### 4.2. Response Validation & Sentinel Rejection
- Zod schema `elevationResultItemSchema` enforces `MIN_PLAUSIBLE_ELEVATION_M = -500` and `MAX_PLAUSIBLE_ELEVATION_M = 9000`.
- Common DEM nodata sentinels (`-9999`, `-32768`, `99999`) fail validation and evaluate to `null` (UNAVAILABLE).
- Coordinate alignment check: detects reordered or misaligned coordinates returned by provider (max drift `0.01` degrees).
- Duplicate coordinates in requests are handled cleanly without misalignment.

### 4.3. Sea-Level Zero & Negative Elevation
- Sea-level `0` is explicitly distinguished from missing data: `elevation: 0` is valid and preserved (`elevation-client.test.ts` test 2).
- Valid terrestrial depressions (e.g. `-12.4` m) are accepted (`elevation-client.test.ts` test 3).

### 4.4. In-Memory Cache & In-Flight Deduplication
- **Cache Key:** Coordinates formatted to 5 decimal places (~1.1 meter resolution: `lat.toFixed(5),lon.toFixed(5)`).
- **TTL:** 24 hours (`CACHE_TTL_MS = 86,400,000` ms).
- **Capacity & Eviction:** Max 5,000 entries with FIFO eviction (`this.cache.keys().next().value`).
- **In-Flight Dedup:** Concurrent identical requests share a single in-flight Promise keyed by batch signature.

### 4.5. Circuit Breaker & Cooldown
- HTTP 429 rate limit triggers immediate 30-second cooldown (`COOLDOWN_MS = 30000`).
- HTTP 5xx errors retry once with backoff (`BACKOFF_MS = 250`). After 2 consecutive failure events, activates 30-second cooldown.
- Fast-fails during cooldown without network calls.

### 4.6. Downstream Safety & Non-Fabrication Invariants
- When elevation lookup fails or is unavailable:
  - `elevationAvailable` is set to `false`.
  - All step elevation points are set to `null` (never fabricated `0`s).
  - `RangePredictor.simulateRoute()` marks `energyAssessment.terrain = 'NOT_MODELLED'`.
  - Downstream charging decisions remain `energyAssessment.chargingRequirement = 'UNKNOWN'`.
  - `elevationNetEnergyKwh` and `elevationSummary` evaluate to `null`.

---

## 5. Shared Contract Compatibility

- **G2 Schema Alignment:** G4 imports `routeResultSchema`, `planSection`, and `RouteResult` directly from `@safarai/types`.
- **Zero Conflict:** No local duplicate definitions or type clashes.
- **TypeScript Verification:** `pnpm --filter backend exec tsc --noEmit` exited with code `0` (clean).
- **Linting Verification:** `pnpm --filter backend lint` exited with code `0` (clean).

---

## 6. Test Suite & Verification Evidence

All 4 test suites covering G4 were executed offline:

```text
pnpm --filter backend test \
  src/domain/routing/elevation-client.test.ts \
  src/domain/routing/resilient-routing-provider.test.ts \
  src/providers/routing/ola-maps.provider.test.ts \
  src/services/routing.service.test.ts
```

### Execution Results:
```text
 ✓ src/providers/routing/ola-maps.provider.test.ts        (17 tests)  66ms
 ✓ src/services/routing.service.test.ts                  (26 tests)  261ms
 ✓ src/domain/routing/resilient-routing-provider.test.ts (23 tests)  561ms
 ✓ src/domain/routing/elevation-client.test.ts           (20 tests)  1612ms

 Test Files  4 passed (4)
      Tests  86 passed (86)
   Duration  3.36s
```

### Mock vs. Live Provider Coverage:
- **Mocked / Scripted (100%):** All 86 tests run offline using `scriptedRuntime` and `vi.spyOn(globalThis, 'fetch')`. Zero external network calls were made.
- **Live Provider Testing:** Live API tests belong to integration audit suites (`backend/src/api-integration.test.ts`).

---

## 7. Findings Classification

### CRITICAL: 0
*None.*

### HIGH: 0
*None.*

### MEDIUM: 1
- **[M1] Process-Local Cache and Circuit Breaker Scope:**  
  `ElevationClient.cache` and circuit breaker state are in-memory process-local static maps. In a horizontal cluster with multiple backend processes, each instance maintains independent cache and cooldown state.  
  *Assessment:* Completely sound and acceptable for current architecture; avoids unnecessary Redis dependencies. Can be backed by Redis if horizontal scaling requires unified cooldown in future phases.

### LOW: 1
- **[L1] Mock-Heavy Test Suites:**  
  All 86 tests use mocked responses. While essential for hermetic unit testing, upstream API schema drift in third-party services is monitored via separate integration smoke suites.

---

## 8. Commit-Readiness Verdict & Proposed Staging Paths

### **FINAL VERDICT: APPROVE**

Group G4 is fully verified, isolated, backwards-compatible, and ready to be staged and committed.

### Exact Proposed Staging Paths (6 Files):
```powershell
git add backend/src/domain/routing/elevation-client.ts backend/src/domain/routing/elevation-client.test.ts backend/src/domain/routing/resilient-routing-provider.test.ts backend/src/providers/routing/ola-maps.provider.test.ts backend/src/services/routing.service.ts backend/src/services/routing.service.test.ts
```

### Recommended Commit Message:
```text
feat(backend): ola maps exclusive routing provider and elevation reliability

- Enforce Ola Maps exclusive routing provider policy and disable OSRM fallback
- Add coordinate bounds validation and credential masking to Ola Maps provider
- Implement coordinate validation, in-memory caching, in-flight dedup, and circuit breaker for Open-Elevation
- Preserve zero elevation while rejecting nodata sentinels (-9999, -32768, 99999)
- Ensure downstream terrain degrades to NOT_MODELLED and charging to UNKNOWN on missing elevation
- Add 20 comprehensive unit tests for elevation reliability and error handling
```

---

## 9. Final Safe Stop

**STOP CONDITION HONORED:**
- This was a READ-ONLY audit.
- No files were staged or unstaged.
- No commits or pushes were executed.
- Awaiting explicit user approval before staging or committing Group G4.
