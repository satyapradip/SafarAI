# SafarAI — Independent Review of Slice 2.4.3: Elevation Reliability

> Historical engineering record. Findings, paths and test results reflect the snapshot below. See the [final release report](FINAL-SAFARAI-MAIN-READY-REPORT.md) for the later release candidate.

> **Audit Date:** 2026-11-21
> **Auditor:** Independent Senior Backend Architect & Reliability Auditor
> **Repository Baseline:** `E:\SafarAI`
> **Git Branch:** `feat/ui-foundation`
> **Verified HEAD:** `e947307c59e005e2bc0566dd0a8f8da2e835eb43`
> **Target Slice:** Slice 2.4.3 — Elevation Reliability Audit and Improvement

---

## 1. Executive Verdict

### **VERDICT: PASS WITH LIMITATIONS**

The Slice 2.4.3 implementation significantly improves the reliability, data integrity, and defensive resilience of SafarAI's elevation pipeline. It strictly upholds the core invariant: **missing or corrupted elevation data is never fabricated or defaulted to zero; terrain degrades cleanly to `NOT_MODELLED`, keeping the EV charging requirement honest and transparent (`UNKNOWN`).**

### Key Verified Capabilities:
1. **Plausible Bounds & DEM Sentinel Defense:** Terrestrial elevation values outside $[-500, 9000]$ metres are rejected, eliminating SRTM/DEM nodata sentinels (`-9999`, `-32768`, `99999`).
2. **Valid Sea-Level Preservation:** Genuine sea-level elevation of `0.0` metres (coastal corridors) is parsed as a valid numeric measurement and distinguished from missing data (`null`).
3. **In-Memory Caching:** 5,000-point FIFO cache with 24-hour TTL eliminates redundant network calls for identical coordinates along frequently queried corridors.
4. **Stampede Prevention:** In-flight request deduplication prevents concurrent identical batches from dispatching duplicate outbound HTTP requests.
5. **Circuit-Breaker Cooldown:** 2 consecutive failures or an HTTP 429 triggers a 30-second cooldown window, preventing retry storms and upstream rate-limit amplification.
6. **Downstream Safety:** RangePredictor strictly requires 100% of route steps to carry valid elevations; a single missing value degrades the route to `NOT_MODELLED`.

### Limitations Identified:
- **Coordinate Correspondence Tolerance ($0.01^\circ$):** The response alignment check uses an independent coordinate difference of $\le 0.01^\circ$, which permits an offset of $\approx 1.1\text{ to }1.5$ km. While sufficient to catch catastrophic swaps or reorderings, it does not guarantee fine-grained road-corridor alignment.

---

## 2. Coordinate Validation & Tolerance Analysis

### 2.1 Input Coordinate Validation
Inspected in `backend/src/domain/routing/elevation-client.ts:130-146`:
- Verifies each element is an array of length 2: `[lon, lat]`.
- Enforces `typeof lon === 'number' && typeof lat === 'number' && Number.isFinite(lon) && Number.isFinite(lat)`.
- Validates terrestrial geographic ranges: $-90 \le \text{lat} \le 90$ and $-180 \le \text{lon} \le 180$.
- Non-finite numbers (NaN, Infinity) and out-of-bounds coordinates return `null` immediately prior to any network call.

### 2.2 Critical Investigation: Coordinate Tolerance ($0.01^\circ$)
In `elevation-client.ts:255-257`:
```typescript
const latDiff = Math.abs(res.latitude - locations[i].latitude);
const lonDiff = Math.abs(res.longitude - locations[i].longitude);
if (latDiff > 0.01 || lonDiff > 0.01) {
  logger.warn('Open-Elevation API returned misaligned coordinates; elevation UNAVAILABLE');
  return null;
}
```

#### Ground Distance Calculation:
1. **Latitude Ground Distance (Constant Globally):**
   $$1^\circ \text{ latitude} \approx 111.13 \text{ km} \implies 0.01^\circ \approx 1,111 \text{ metres } (1.11 \text{ km})$$
2. **Longitude Ground Distance (Scales with $\cos(\text{latitude})$):**
   - **At the Equator ($0^\circ$):**
     $$1^\circ \text{ longitude} \approx 111.32 \text{ km} \implies 0.01^\circ \approx 1,113 \text{ metres } (1.11 \text{ km})$$
     $$\text{Maximum diagonal offset} = \sqrt{1111^2 + 1113^2} \approx 1,573 \text{ metres } (1.57 \text{ km})$$
   - **At Kolkata / Central India ($22.57^\circ\text{ N}$):**
     $$\cos(22.57^\circ) \approx 0.9234 \implies 1^\circ \text{ lon} \approx 102.8 \text{ km} \implies 0.01^\circ \approx 1,028 \text{ metres}$$
     $$\text{Maximum diagonal offset} = \sqrt{1111^2 + 1028^2} \approx 1,514 \text{ metres } (1.51 \text{ km})$$
   - **At High Latitudes ($60^\circ\text{ N}$):**
     $$\cos(60^\circ) = 0.5 \implies 1^\circ \text{ lon} \approx 55.66 \text{ km} \implies 0.01^\circ \approx 557 \text{ metres}$$
     $$\text{Maximum diagonal offset} = \sqrt{1111^2 + 557^2} \approx 1,243 \text{ metres } (1.24 \text{ km})$$

#### Assessment of Tolerance:
- The check compares latitude and longitude independently as an axis-aligned bounding box rather than calculating true geodesic Haversine distance.
- Ground offset of $\sim 1.5$ km is larger than typical road right-of-ways. In steep terrain (e.g. Western Ghats), elevation can change by 300–500m across a 1.5 km horizontal distance.
- **Why this is acceptable for now:** Open-Elevation processes requests sequentially in the order received and does not reorder outputs. The check's actual function in this implementation is a coarse sanity check against provider bugs that invert, reorder, or swap the array. However, a tighter tolerance (e.g. $0.002^\circ \approx 200\text{m}$) would be better suited for mountain corridors.

---

## 3. Cache Correctness

### 3.1 Key Construction & Coordinate Rounding
- In `elevation-client.ts:55-57`:
  ```typescript
  private static coordKey(lon: number, lat: number): string {
    return `${lat.toFixed(5)},${lon.toFixed(5)}`;
  }
  ```
- **Rounding Precision ($0.00001^\circ$):**
  - Ground distance: $111,320 \times 0.00001 \approx 1.11 \text{ metres}$.
  - Maximum rounding truncation error: $\pm 0.55 \text{ metres}$.
  - **Verdict:** Completely negligible for route-energy modeling. SRTM DEM pixels themselves are 30m to 90m in resolution; 1.1m coordinate rounding introduces zero measurable topographic error.
- **Parameter Ordering:**
  - `coordKey(lon, lat)` takes `lon` first, `lat` second, formatting as `"<lat>,<lon>"`.
  - All call sites (`batchSignature:61`, `setCache:94`, `getCache:103`, `executeFetch:270`) consistently pass `(lon, lat)`.

### 3.2 Eviction and Expiry
- **FIFO Eviction:** `this.cache.keys().next().value` deletes the oldest inserted key when `this.cache.size >= MAX_CACHE_ENTRIES` (5,000).
- **TTL Enforcement:** `Date.now() - entry.fetchedAt > CACHE_TTL_MS` (24h). Expired entries are deleted on read and return `null`.
- **Atomic Batch Write:** Cache population occurs only after the entire response has been validated and parsed (`parsed.data.results.length === coordinates.length`). Partial or corrupt responses never pollute the cache.
- **Cache Read Precedence:** Fast-path cache lookup occurs **before** the circuit-breaker check. If a route's coordinates are already cached, it succeeds during an upstream outage. Because topography is static, serving valid cached elevation during an external API outage is safe and desirable.

---

## 4. Request Deduplication

Inspected in `elevation-client.ts:164-177`:
```typescript
const batchKey = this.batchSignature(coordinates);
const existing = this.inFlight.get(batchKey);
if (existing) {
  return existing;
}

const promise = this.executeFetch(coordinates);
this.inFlight.set(batchKey, promise);
try {
  return await promise;
} finally {
  this.inFlight.delete(batchKey);
}
```
1. **Promise Sharing:** Identical concurrent batches share the same pending Promise.
2. **Batch Signature:** `coordinates.map(([lon, lat]) => this.coordKey(lon, lat)).join('|')`. Different batches produce distinct keys and do not collide.
3. **Lifecycle Cleanup:** Guaranteed cleanup in the `finally` block ensures resolved or rejected promises are removed, preventing memory leaks.
4. **Cancellation Safety:** If one consumer unmounts or cancels, the underlying Promise remains in flight and resolves for other consumers.

---

## 5. Circuit-Breaker Behavior

Inspected in `elevation-client.ts:183-190, 291-300`:
- **Counter Increment:**
  - HTTP 429: Immediately sets `this.cooldownUntil = Date.now() + 30000`.
  - HTTP 5xx: If retries are exhausted, calls `handleFailure(false)`.
  - Network / Abort Timeout: If retries are exhausted, calls `handleFailure(false)`.
  - Response parse / validation failure: Calls `handleFailure(false)`.
- **Threshold:** `CONSECUTIVE_FAILURES_THRESHOLD = 2`. When reached, activates 30-second cooldown.
- **Recovery:** Any HTTP 200 response with valid, verified elevations resets `consecutiveFailures = 0` and `cooldownUntil = 0`.
- **Scope:** Process-local in-memory state. Fits within the single-node deployment boundary without requiring an external Redis infrastructure dependency.

---

## 6. Retry Policy

- **Attempts:** `MAX_TRIES = 2` (1 initial attempt + 1 retry).
- **Backoff:** Fixed 250ms delay between attempts (`BACKOFF_MS = 250`).
- **Selective Retries:**
  - Retried: HTTP 5xx, network drops, timeouts.
  - Not retried: HTTP 429 (immediate cooldown), HTTP 400 (client error).
- **Bounded Duration:** 3500ms timeout per attempt $\implies$ maximum execution time of $\approx 7.25\text{s}$ per batch.
- **Storm Prevention:** Consecutive failures trigger the 30s cooldown, during which all subsequent requests fast-fail with zero outbound network calls.

---

## 7. Downstream Numerical Safety

The end-to-end trace confirms no fabricated or misleading values reach the user:
1. **`ResilientRoutingProvider.getRouteWithElevations` (`resilient-routing-provider.ts:57`):**
   ```typescript
   const elevations = fetched !== null && fetched.length === boundaries.length ? fetched : null;
   const elevationAvailable = elevations !== null;
   ```
   If `fetched` is `null`, `elevationAvailable` is strictly `false`.
2. **`RangePredictor.simulateRoute` (`range-predictor.ts:293, 391`):**
   ```typescript
   const elevationAvailable = params.steps.every(
     (s) => s.startElevationMeters !== null && s.endElevationMeters !== null
   );
   const terrainModelled = elevationAvailable && params.steps.length > 0;
   const energyAssessment: EnergyAssessment = terrainModelled
     ? { terrain: 'MODELLED', chargingRequirement: belowReserveEstimate ? 'REQUIRED' : 'NOT_REQUIRED' }
     : { terrain: 'NOT_MODELLED', chargingRequirement: 'UNKNOWN' };
   ```
3. **Zero-Metre Handling:** When `elevation === 0`, it is a finite number, passes `s.startElevationMeters !== null`, and is modelled as 0m elevation. Missing data is `null`.
4. **Summary & Breakdown:** When `terrain` is `NOT_MODELLED`:
   - `elevationSummary` is `null`.
   - `breakdown.elevationNetEnergyKwh` is `null`.
   - `breakdown.regenerativeRecoveryKwh` is `null`.
   - `chargingRequirement` is `'UNKNOWN'`.

---

## 8. Test Evidence & Coverage Gaps

### 8.1 Test Execution Evidence
Ran full elevation and routing test suites:
```powershell
pnpm --filter @safarai/backend exec vitest run src/domain/routing/elevation-client.test.ts src/domain/routing/resilient-routing-provider.test.ts src/domain/prediction/range-predictor.test.ts src/services/route.service.test.ts src/routes/route.routes.test.ts src/middleware/log-safety.test.ts
```
**Results:** `6 passed (6), 194 passed (194 tests), Duration: 3.96s, Exit code: 0`
- `elevation-client.test.ts`: **20 passed**
- `resilient-routing-provider.test.ts`: **23 passed**
- `range-predictor.test.ts`: **53 passed**
- `route.service.test.ts`: **31 passed**
- `route.routes.test.ts`: **24 passed**
- `log-safety.test.ts`: **43 passed**

### 8.2 Coverage Gaps & Live Environment Note
- All automated tests run against mocked HTTP responses (`vi.spyOn(globalThis, 'fetch')`).
- The public `api.open-elevation.com` server has known operational instability in real-world conditions. While our circuit breaker and `NOT_MODELLED` fallback protect the app from crashing, production deployment should consider pointing `OPEN_ELEVATION_API_URL` to a self-hosted container instance (available in repo's docker configuration).

---

## 9. Findings Classified by Severity

| Severity | Count | Details |
| :--- | :--- | :--- |
| **CRITICAL** | 0 | None. |
| **HIGH** | 0 | None. |
| **MEDIUM** | 1 | **Coarse Coordinate Tolerance:** The response coordinate correspondence check uses $\Delta \le 0.01^\circ$ ($\approx 1.1\text{--}1.5$ km). While adequate as an inverted-array detector, it does not guarantee road-corridor precision. (Recommend tightening to $\le 0.002^\circ$ in a future refinement). |
| **LOW** | 1 | **Process-Local Breaker State:** Cache and circuit-breaker state are held in Node.js process memory. In a multi-worker cluster, breaker trips are not shared between instances (acceptable under the "no Redis for caching" constraint). |

---

## 10. Exact File & Line References

- `backend/src/domain/routing/elevation-client.ts`:
  - Lines 6–7: `MIN_PLAUSIBLE_ELEVATION_M = -500`, `MAX_PLAUSIBLE_ELEVATION_M = 9000`.
  - Lines 9–16: Zod refinement rejecting nodata sentinels.
  - Lines 55–57: `coordKey` coordinate formatting (5 decimal places).
  - Lines 86–99: In-memory cache set with FIFO eviction.
  - Lines 130–146: Input coordinate validation loop.
  - Lines 164–177: In-flight deduplication map.
  - Lines 217–232: 429 immediate cooldown and 5xx bounded retry.
  - Lines 252–263: Coordinate correspondence check ($\le 0.01^\circ$).
  - Lines 291–300: `handleFailure` consecutive failure tracking and cooldown.
- `backend/src/domain/routing/elevation-client.test.ts`:
  - Lines 1–280: 20 comprehensive unit tests covering all failure and recovery scenarios.
- `backend/src/domain/routing/resilient-routing-provider.test.ts`:
  - Lines 35–38: Test isolation cleanup (`clearCache()`, `resetCircuitBreaker()`).

---

## 11. Safe to Close Determination

**Slice 2.4.3 is SAFE TO CLOSE (with the recorded Medium limitation noted for future refinement).**

- Missing elevation is strictly treated as unknown (`null`), never zero.
- Terrestrial elevation bounds and DEM nodata sentinels are enforced.
- Caching, deduplication, and circuit breaking prevent network amplification.
- Git baseline remains completely clean and intact (0 staged files, 0 commits, HEAD unchanged).
- Work has stopped per instructions. Slice 2.4.4 has not been started.
