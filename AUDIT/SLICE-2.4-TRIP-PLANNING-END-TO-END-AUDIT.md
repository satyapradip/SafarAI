# SafarAI — Slice 2.4: Trip Planning End-to-End Reliability Audit

> Historical engineering record. Findings, paths and test results reflect the snapshot below. See the [final release report](FINAL-SAFARAI-MAIN-READY-REPORT.md) for the later release candidate.

**Auditor:** Staff Backend Engineer, Senior Full-Stack Engineer, and QA Architect\
**Audit Date:** 2026-11-21\
**Repository:** `E:\SafarAI`\
**Branch:** `feat/ui-foundation`\
**Commit HEAD:** `e947307c59e005e2bc0566dd0a8f8da2e835eb43`\
**Deliverable File:** `AUDIT/SLICE-2.4-TRIP-PLANNING-END-TO-END-AUDIT.md`\

---

## 1. Executive Summary & Verdict

### Executive Verdict: **PASS WITH LIMITATIONS**

This audit performed an exhaustive, end-to-end trace and reliability inspection of SafarAI's Trip Planning pipeline across both backend and frontend architectures. The audit evaluated whether the complete system produces accurate, internally consistent, honest, and actionable itineraries without inventing data or presenting ungrounded assumptions as facts.

### Primary Audit Conclusions
1. **Deterministic Backend Ownership is Ironclad:**
   The deterministic planner retains strict ownership over all quantitative and factual fields (distances, durations, coordinates, turn-by-turn maneuvers, battery SOC, charging notice, and day partitioning). Gemini is constrained exclusively to narrative enhancement (`day.narrative`, `theme`, and `title`). `day.summary` is always backend-owned. Any violation of the narrative boundary completely discards the AI output and seamlessly falls back to the deterministic plan.
2. **Day Partitioning & Route Axis Mathematics are Rigorous:**
   Day segments maintain strict spatial and temporal continuity ($startKm = 0$, $endKm = totalKm$, $\Delta \text{km} \ge 0.1\text{ km}$, monotonic knots). Driving days are planned around 6-hour targets ($360$ min) and capped before excessive thresholds ($600$ min). Remaining calendar days become honest `NO_DRIVING` free destination days.
3. **Honest Failure Modes for Terrain & Stations:**
   When elevation data is unavailable, the energy assessment reports `terrain: 'NOT_MODELLED'`, the charging requirement is marked `UNKNOWN`, and charging stops are omitted rather than guessed. In production, unverified station access (`UNVERIFIED_ACCESS`) prevents phantom charging stops from being confirmed.
4. **Actionability Limitation Identified (DEF-TP-01):**
   When an EV plan runs out of battery (`projectedArrivalSocPercent <= 0`, `arrival.kind === 'RUNS_OUT'`) or when charging is required but 0 charging stations are reachable, the frontend summary facts prominently display a warning (`"Battery on arrival: Runs out"`), yet the `"Start live trip"` action button remains enabled.
5. **Provider Failover Transparency Limitation (DEF-TP-02):**
   When the primary commercial provider (Ola Maps) times out or fails, the routing service fails over to OSRM. The provenance line displays `"Route by OSRM"`, but no prominent notice informs the user that a fallback occurred.

---

## 2. Complete Request Lifecycle Flow

The diagram below illustrates the exact runtime trace across frontend components, HTTP boundary, persistence layers, domain services, AI boundary, and return rendering.

```mermaid
sequenceDiagram
    autonumber
    actor User as Traveler
    participant UI as TripPlannerForm (/trips/plan)
    participant Storage as LocalStorage & URL
    participant TC as TripController (/trips/intent)
    participant DB as Redis (Intent Session)
    participant RC as RoutePlan API (/routes/plan)
    participant IC as ItineraryController (/itinerary/plan)
    participant APS as AiPlanningService
    participant RRP as ResilientRoutingProvider
    participant OLA as Ola Maps API / OSRM
    participant ELEV as ElevationClient
    participant RP as RangePredictor (Physics)
    participant CF as CorridorFinder (Stations)
    participant DP as DayPlanner (RouteAxis)
    participant GEMINI as Gemini API (Flash Lite)
    participant BOUNDARY as Narrative Boundary Guard
    participant RES as TripResultsPage (/trips/[id])

    User->>UI: Enter Origin, Destination, Vehicle, Battery SOC, Conditions
    UI->>UI: validatePlannerForm() [Zod + Physical Limits]
    UI->>TC: POST /api/v1/trips/intent (TripIntentRequest)
    TC->>DB: Save session for 24h (intent_<UUID>)
    TC-->>UI: 201 Created (sessionId)
    UI->>Storage: Save TripConditions & Active Trip
    UI->>RES: Navigate /trips/intent_<UUID>?conditions...

    par Fetch Plan & Route
        RES->>RC: POST /routes/plan (intent + conditions)
        RC-->>RES: RoutePlanResponse (Energy + Charging)
        RES->>TC: POST /routes/calculate (Intent coords)
        TC-->>RES: RouteResult (Provider route + Provenance)
    end

    User->>RES: Click "Show the day-by-day plan"
    RES->>IC: POST /api/v1/itinerary/plan (intentSessionId + conditions)
    IC->>DB: getAccessibleIntent(intentSessionId)
    IC->>APS: planItinerary(validatedRequest)

    APS->>RRP: getRouteWithElevations(origin, destination)
    RRP->>OLA: calculateRoute(origin, dest) [Ola Maps -> OSRM fallback]
    OLA-->>RRP: RouteResult (LineString, distanceMeters, durationSeconds)
    RRP->>ELEV: fetchElevations(boundaryCoords)
    ELEV-->>RRP: elevations[] (or null if unavailable)

    APS->>RP: simulateRoute(vehicleInputs, conditions, steps)
    RP-->>APS: SimulationResult (Net kWh, arrivalSoc, energyAssessment)

    APS->>CF: findChargingStops() [Corridor Stations]
    CF-->>APS: ChargingSection (NOT_REQUIRED | STOPS_PLANNED | COMPATIBILITY_UNKNOWN)

    APS->>DP: RouteAxis(geometry, steps) & planDaySegments(axis, days)
    DP-->>APS: DaySegment[] (DRIVING / NO_DRIVING stretches)

    APS->>APS: synthesizeHeuristicItinerary() [Deterministic Baseline]

    opt Gemini API Key Configured
        APS->>GEMINI: generateContent(systemInstruction, deterministicPlan)
        GEMINI-->>APS: AI JSON candidate (title, theme, summary)
        APS->>BOUNDARY: validateItineraryNarrative(candidate)
        alt Narrative Valid
            APS->>APS: withAiNarrative() [Sets day.narrative]
        else Narrative Invalid (Figures, Booking Claims, Ungrounded Places)
            APS->>APS: Suppress narrative -> Fallback to Heuristic
        end
    end

    APS->>APS: applyOwnedFacts() [Overwrite all facts with deterministic truth]
    APS-->>IC: TripItineraryResponse
    IC-->>RES: 200 OK (ApiResponse<TripItineraryResponse>)
    RES->>User: Render Day-by-Day Itinerary, Map, Notices
```

---

## 3. Data Ownership and Provenance Matrix

The table below catalogs every critical data field across the planning pipeline, documenting origin, ownership, validation, and failure modes.

| Stage / Field | Source / Function | Provenance Type | Validation & Bounds | Failure / Default Behavior |
| :--- | :--- | :--- | :--- | :--- |
| **Origin & Destination** | `PlaceSearchField.tsx` / `place-selection.ts` | **User-Selected** | Lat: -90..90, Lng: -180..180, Name $\ge 2$ chars | Missing/Same place blocks form submission with UI error. |
| **Mode** | `TripPlannerForm.tsx` | **User-Selected** | `'EV' \| 'PETROL'` | Defaults to `'EV'`. Non-EV trips bypass energy pipeline. |
| **Start Date** | `TripPlannerForm.tsx` | **User-Selected** | ISO `YYYY-MM-DD`, $\ge \text{today}$ | Blocks submission if in past. |
| **Departure Time** | `TripPlannerForm.tsx` | **User-Entered or Planning Assumption** | `"HH:mm"` 24-hr format | If omitted, defaults to `'08:00'` labelled as `PLANNING_ASSUMPTION`. |
| **Battery Capacity** | `TripPlannerForm.tsx` / `VehicleService` | **User-Entered or Saved Vehicle** | 5.0 to 250.0 kWh finite float | Required for EV. Missing throws 400 `EV_INPUT_REQUIRED`. Never defaulted. |
| **Usable Capacity** | `ai-planning.service.ts` line 241 | **Planning Assumption** | Hardcoded $0.90 \times \text{rated}$ | Stamped as `PLANNING_ASSUMPTION (90% of rated)`. |
| **Starting Battery SOC** | `TripPlannerForm.tsx` | **User-Entered** | 5% to 100% | Required for EV. Missing blocks form submission. |
| **Driving Conditions** | `trip-plan.ts` / `parseConditions` | **User-Entered** | Ambient: -30..60°C, Payload: 0..1000 kg, Cabin: 16..30°C | If omitted on itinerary request, energy run is marked unconfirmed. |
| **Base Consumption** | `trip-plan.ts` / `ai-planning.service.ts` | **User-Entered or Planning Estimate** | kWh/km $> 0$ | If omitted, uses 0.16 kWh/km stamped as `PLANNING_ESTIMATE`. |
| **Route Geometry** | `OlaMapsRouteProvider` / `polyline.ts` | **Provider-Sourced** | Decoded Google precision-5 polyline, GeoJSON LineString | Malformed/empty geometry throws `INVALID_PROVIDER_RESPONSE` (502). |
| **Total Distance & Duration** | `OlaMapsRouteProvider` line 204 | **Provider-Sourced** | Sum of provider leg distances (m) and durations (s) | Directly derived from provider; never estimated or fixture-based. |
| **Elevation Profile** | `ElevationClient.fetchElevations` | **External Provider (Open-Elevation)** | Max 50 points, finite meters | If lookup fails or returns null, `elevationAvailable = false`, terrain `NOT_MODELLED`. |
| **Net Energy & Arrival SOC** | `RangePredictor.simulateRoute` | **Deterministic Physics Estimate** | Multi-factor physics model (drag, speed, HVAC, regen) | If terrain not modelled, charging requirement becomes `UNKNOWN`. |
| **Charging Stations** | `CorridorFinder.findChargingStops` | **Repository / Seed** | Spatial search along corridor | In production, access is `UNVERIFIED_ACCESS`, so candidates remain unconfirmed stops. |
| **Charging Notice** | `itinerary-charging-notice.ts` | **Deterministic Projection** | Validated against `chargingSection` & `energyAssessment` | Fully deterministic. Never modified by AI. |
| **Day Segments** | `day-planner.ts` (`planDaySegments`) | **Deterministic Algorithm** | 360 min target, continuous km, exact endpoint match | Validated by `validateDaySegments()`. Throws if discontinuous. |
| **Day Summary** | `ai-planning.service.ts` line 411 | **Backend-Owned** | Generated by heuristic day planner | Stamped into `day.summary`. **Never overwritten by AI.** |
| **AI Note / Narrative** | `ai-planning.service.ts` (`withAiNarrative`) | **Gemini AI Output** | Validated by `itinerary-narrative-boundary.ts` | If invalid (contains figures, booking claims, ungrounded places), left `undefined`. |
| **Safety Score** | `ai-planning.service.ts` line 545 | **Explicitly Unavailable** | Always `null` (UNKNOWN) | Live safety source not integrated. Zero score fabrication. |

---

## 4. Route-Provider Integrity (Ola Maps)

### 4.1 Implementation Inspection
- **Provider Architecture (`RoutingService`):**
  Orchestrates routing via:
  1. Fresh Cache (`RedisRouteCacheStore`, TTL 24h).
  2. Primary Provider: `OlaMapsRouteProvider`.
  3. Secondary Fallback Provider: `OsrmRouteProvider`.
- **Ola Maps Endpoint & Authentication:**
  - Base URL: `config.OLA_MAPS_BASE_URL` (typically `https://api.olamaps.io/routing/v1`).
  - Endpoint: `POST /directions?origin=lat,lng&destination=lat,lng&mode=driving&alternatives=false&steps=true&api_key=...`.
  - Secret Handling: `safeTarget: 'Ola Maps directions'` ensures URL query parameters and API keys are scrubbed from log outputs.
- **Coordinate Handling & Geometry:**
  - Input query uses `lat,lng` string formatting as required by Ola Maps API.
  - Geometry decoding in `polyline.ts` unpacks precision-5 polyline into standard GeoJSON `[longitude, latitude]` coordinates (`LngLat`).
  - Geometry is strictly validated by `validateRouteGeometry()`: requires $\ge 2$ points, bounds $[-180..180, -90..90]$, and non-zero distance.

### 4.2 Failover & Resilience Findings
- **Failover Behavior:** When Ola Maps returns an HTTP 5xx, rate limit (429), or deadline timeout, `RoutingService` catches the failure, records the attempt in `attempts[]`, and calls `OsrmRouteProvider`.
- **Provenance Tracking:** `RouteResult` records `provider: 'osrm'` and `sourceType: 'OPEN_SOURCE_HOSTED'`. The frontend renders `"Route by OSRM · fetched HH:MM"`.
- **Limitation (DEF-TP-02):** The frontend does not surface an explicit warning notice that primary routing failed and a fallback provider was used.

---

## 5. Energy and Charging Correctness

### 5.1 Physics Simulation Integrity
`RangePredictor.simulateRoute()` models:
1. **Aerodynamic Drag:** Scales non-linearly with speed ($v^2$ to $v^{2.2}$ above 60 km/h) via `calculateSpeedDragFactor()`.
2. **Electrochemical Temperature Multiplier:** Increases internal resistance below 20°C (+1.2% per °C drop) and cooling load above 30°C (+0.6% per °C rise).
3. **Regenerative Braking Throttling:** Throttles regeneration linearly from 100% at $\le 85\%$ SOC down to 0% at $100\%$ SOC to prevent cell overvoltage.
4. **HVAC Auxiliary Load:** Calculated dynamically from ambient temperature and cabin target temperature.

### 5.2 Terrain & Elevation Dependency
- **Elevation Available:** When Open-Elevation returns valid point elevations, potential energy $\Delta PE = m \cdot g \cdot \Delta h$ and regenerative descent are calculated. `energyAssessment.terrain` is stamped `'MODELLED'`.
- **Elevation Unavailable:** When Open-Elevation fails or is unconfigured, elevations are `null`. The engine sets `energyAssessment.terrain = 'NOT_MODELLED'` and `energyAssessment.chargingRequirement = 'UNKNOWN'`.
- **Honest Fail-Safe:** The charging section returns `UNAVAILABLE` (`DEPENDENCY_UNAVAILABLE` on energy). No charging stops are placed. Notices inform the traveler: *"SafarAI could not confirm whether this trip needs charging, because elevation data was unavailable... Check your range before you set off."*

### 5.3 Station Data & Actionability Findings
- **Zero Hallucination of Stations:** In production, `UNVERIFIED_ACCESS` treats all corridor stations as candidate access points (`COMPATIBILITY_UNKNOWN`), never claiming guaranteed road access.
- **Missing Station Behavior:** If an EV trip consumes more energy than usable capacity allows, and no compatible charging stations exist along the corridor:
  - `outcome = NO_COMPATIBLE_REACHABLE_STATION`.
  - Stamped with notice: *"This trip needs charging on the way, but no charging stop could be placed on the plan."*
- **Actionability Gap (DEF-TP-01):** The UI presents a `"Start live trip"` button even when `facts.arrival.kind === 'RUNS_OUT'` or when charging is required but 0 stops are available.

---

## 6. Day-Wise Planning Numerical Correctness

### 6.1 Route Axis & Distance Continuity
`RouteAxis` maps the provider's polyline into a 1D continuous distance coordinate $[0 \dots \text{totalKm}]$.
- Vertex distance is derived via Haversine and scaled to the provider's exact road distance: $\text{scale} = \text{totalKm} / \text{cumulativeHaversine}$.
- Day boundaries strictly advance ($startKm < endKm$).
- Boundary snapping snaps to step junctions only if monotonicity and daily minimums ($\ge 0.1$ km, $\ge 1$ min) are preserved.
- `validateDaySegments()` enforces that segment 0 starts at km 0, segment $N$ ends at `totalKm`, and $\sum \text{driveMinutes} = \text{totalMinutes}$.

### 6.2 Numerical Proof: Pune to Nashik (2-Day EV Itinerary)
- Total Distance: $212.5$ km | Total Drive Time: $274$ min ($4$h $34$m).
- Target Daily Drive: $360$ min ($6$h).
- Calculated Driving Days: $\lceil 274 / 360 \rceil = 1$ driving day.
- User Requested Duration: $2$ days.
- **Result:**
  - Day 1: `DRIVING` from km 0.0 to km 212.5 ($274$ min drive time).
  - Day 2: `NO_DRIVING` at km 212.5 ($0$ km, $0$ min).
  - Pace: `COMFORTABLE` ($0$ long days, $1$ free destination day).
  - Notice emitted: *"The planned drive completes in 1 day; the remaining 1 day is a free destination day."*
- Mathematical continuity is 100% verified. Zero phantom miles or gaps.

### 6.3 Driving Rest Policy vs. Vehicle Charging
In `day-planner.ts` lines 710–730:
- A mandatory rest break ($20$ min) is inserted when continuous driving reaches $150$ min.
- **Critical Invariant:** A vehicle `CHARGING` stop **does not reset** the driver's continuous driving timer unless explicitly flagged with `qualifiesAsRest: true`. Charging is recognized as vehicle replenishment, not driver physiological rest.

---

## 7. AI Narrative and Factual Ownership (Slice 2.3 Verification)

The audit verified the operational behavior of the Slice 2.3 narrative boundary in the live planning pipeline:

| Factual Guard | Pipeline Location | Mechanism | Verification Result |
| :--- | :--- | :--- | :--- |
| **Day Summary Ownership** | `ai-planning.service.ts` L411 & L605 | Backend generates `day.summary`; `applyOwnedFacts` unconditionally re-asserts it. | **PASS** — Gemini text never touches `day.summary`. |
| **Numerical Fact Protection** | `itinerary-narrative-boundary.ts` | `detectNarrativeFigure` strips narrative if it mentions numbers, currency, or units. | **PASS** — AI cannot invent prices, times, or distances. |
| **Ungrounded Place Filtering** | `itinerary-narrative-boundary.ts` | `detectNarrativeUngroundedPlace` rejects venues not present in `allowedPlaceNames`. | **PASS** — AI cannot fabricate hotels, resorts, or dhabas. |
| **Operational Claim Filtering** | `itinerary-narrative-boundary.ts` | `detectProhibitedOperationalClaim` blocks bookings, reservations, and completion claims. | **PASS** — DEF-10 fix blocks completed claims. |
| **Pace Contradiction Filtering** | `itinerary-narrative-boundary.ts` | `detectPaceContradiction` rejects "easy/breeze" text on demanding/excessive days. | **PASS** — Narrative cannot contradict pace status. |
| **Deterministic Fallback** | `ai-planning.service.ts` L1032 | If any rule fails, `day.narrative` is left undefined; heuristic plan stands alone. | **PASS** — Fails closed seamlessly. |
| **Lookbehind Limitation** | Slice 2.3.8 Audit | Multi-word indirect inquiries (`"whether my hotel..."`) trigger false rejection. | **LIMITATION** — Documented fail-safe rejection. |

---

## 8. Frontend Contract and Rendering

### 8.1 Contract Alignment
- Response schema `TripItineraryResponseSchema` matches frontend consumer in `ItinerarySection.tsx`.
- Dates formatted via `formatItineraryDate` in `frontend/src/lib/trip-results.ts`: uses `Date.UTC` with `timeZone: 'UTC'` to prevent date shifts caused by browser local timezone differences.
- Day numbering starts at 1 and maps monotonically to calendar dates.

### 8.2 State Handling & Edge Cases
- **Loading State:** `TripResultsContent` displays `Loader2` animated spinner with `aria-busy="true"` and single `h1` ("Loading your trip plan").
- **Missing / Expired Session:** Session IDs not matching `^intent_[0-9a-f-]{36}$` or returning 404/401 render honest `StateScreen` with recovery action ("Plan this trip again").
- **Stale State Prevention:** Keyed by `key={JSON.stringify(conditions)}` in `TripResultsContent`, ensuring changing conditions forces a clean re-mount rather than showing stale planner state.

---

## 9. Reproducible Defects & Limitations

The following limitations were identified during the audit:

### DEF-TP-01: Actionable "Start Live Trip" on Unviable or Depleted EV Trips
- **File:** `frontend/src/app/trips/[id]/page.tsx` (lines 202–245)
- **Severity:** **Medium** (Actionability / Driving Safety Invariant)
- **Description:** When an EV plan projects that the battery runs out (`facts.arrival.kind === 'RUNS_OUT'`) or when `chargingRequirement === 'REQUIRED'` with 0 charging stops available, the page renders warnings, but the `"Start live trip"` button remains visible and clickable.
- **Impact:** A traveler could initiate navigation for an unviable itinerary that is mathematically guaranteed to strand the vehicle.

### DEF-TP-02: Silent Routing Provider Failover in UI
- **File:** `backend/src/services/routing.service.ts` (lines 137–156) & `frontend/src/lib/trip-results.ts` (lines 26–32)
- **Severity:** **Low** (Transparency / User Notice)
- **Description:** When Ola Maps fails and the system fails over to OSRM, the provenance line reads `"Route by OSRM"`, but no notice indicates that primary routing was unavailable and a fallback was utilized.
- **Impact:** Minor transparency limitation; user is informed of the provider, but not of the failover event.

### DEF-TP-03: External Elevation API Availability Risk
- **File:** `backend/src/domain/routing/elevation-client.ts`
- **Severity:** **Medium** (Operational Dependency / Availability)
- **Description:** `ElevationClient` relies on public Open-Elevation lookup. If the service experiences latency or downtime, the terrain assessment falls back to `NOT_MODELLED`, causing charging requirements to become `UNKNOWN` and omitting charging stops.
- **Impact:** External provider instability degrades EV charging planning into unconfirmed states.

---

## 10. Test and Evidence Quality Classification

Every verified component in this audit is classified according to the audit framework:

- **Class A (Unit-tested):**
  - `day-planner.test.ts` (65 tests): Day partitioning, continuity, rest timer, pace.
  - `itinerary-narrative-boundary.test.ts` (95 tests): Regex rules, operational claims, ungrounded places.
  - `route-geometry.test.ts` (34 tests): Spherical geometry, polyline projection, Haversine.
  - `range-predictor.ts` (Physics unit assertions): Speed drag, temperature, regen throttling.
  - `trip-planner-form.test.ts` (17 tests), `trip-plan.test.ts` (15 tests), `trip-results.test.ts` (18 tests), `trip-session.test.ts` (14 tests).
- **Class B (Integration-tested with mocks):**
  - `ai-planning.test.ts` (230 tests): End-to-end planning with mocked Gemini and routing providers.
  - `routing.service.test.ts` (23 tests): Failover from Ola Maps to OSRM, retry logic, cache hits/misses.
  - `corridor-finder.test.ts` & `charging-section.test.ts`: Corridor station search with mocked database.
- **Class C (Verified against real external provider):**
  - **Not verified in CI/local runs:** Live Ola Maps API key, live Gemini API, and live OpenWeather API calls were not executed during this audit turn (safety rule against unmetered network calls and secret leakage).
- **Class D / E (Browser & Live Production):**
  - **Class E (Not verified in live browser during this turn):** Automated Vitest tests verify DOM output, but live browser visual interaction remains unexecuted in this turn.

---

## 11. Prioritized Corrective Slices

To address the findings in this audit without broad refactoring, the following narrow slices are recommended:

### Slice 2.4.1: Live Trip Gating on Depleted / Unreachable EV Plans
- **Scope:** `frontend/src/app/trips/[id]/page.tsx`
- **Objective:** Disable or conditionally gate the `"Start live trip"` button when `facts.arrival?.kind === 'RUNS_OUT'` or when `facts.chargingRequirement === 'REQUIRED'` with 0 charging stops. Replace with an alert modal or require explicit user confirmation.

### Slice 2.4.2: Routing Provider Failover Transparency
- **Scope:** `backend/src/services/routing.service.ts` & `frontend/src/lib/trip-results.ts`
- **Objective:** Add a `fallbackUsed: boolean` field to `RouteResult.provenance` so that when failover occurs, the frontend renders an informative badge or notice: *"Route calculated using secondary provider (OSRM) due to primary service unavailability."*

### Slice 2.4.3: Resilient Elevation Provider with Circuit Breaker
- **Scope:** `backend/src/domain/routing/elevation-client.ts`
- **Objective:** Implement a local topographic elevation cache or secondary provider fallback for Open-Elevation to prevent transient elevation outages from marking terrain as `NOT_MODELLED`.

---

## 12. Single Highest-Priority Engineering Recommendation

> **Highest-Priority Recommendation:**
> **Implement safety gating on the "Start live trip" action in `frontend/src/app/trips/[id]/page.tsx` (Slice 2.4.1).**
> If an EV trip's deterministic energy calculation proves the vehicle will run out of battery (`arrival.kind === 'RUNS_OUT'`) or requires charging where no charging stops can be placed, SafarAI must not present the trip as an actionable, ready-to-navigate journey. The primary navigation action must be blocked or require explicit driver acknowledgement of unconfirmed charging viability.
