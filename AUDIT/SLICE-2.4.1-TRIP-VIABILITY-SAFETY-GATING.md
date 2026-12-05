# SafarAI — Slice 2.4.1: Trip Viability & Live Trip Start Safety Gating

> Historical engineering record. Findings, paths and test results reflect the snapshot below. See the [final release report](FINAL-SAFARAI-MAIN-READY-REPORT.md) for the later release candidate.

## Executive Summary

| Item | Details |
| :--- | :--- |
| **Slice ID** | Slice 2.4.1 |
| **Defect Reference** | DEF-TP-01 (Unconditional Live Trip Start on Non-Viable Itineraries) |
| **Repository Baseline** | `E:\SafarAI`, branch `feat/ui-foundation`, HEAD `e947307c59e005e2bc0566dd0a8f8da2e835eb43` |
| **Implementation Scope** | `frontend/src/lib/trip-viability.ts`, `frontend/src/lib/trip-viability.test.ts`, `frontend/src/app/trips/[id]/page.tsx` |
| **Verification** | Vitest (11 viability tests, 29 total results tests passing), `tsc --noEmit` (0 errors), ESLint (0 errors) |
| **Git Safety Compliance** | 0 staged files, 0 commits, 0 branch changes, 100% existing working-tree changes preserved |

---

## 1. Safety Gap & Root Cause Analysis (DEF-TP-01)

### The Problem
Prior to this slice, `frontend/src/app/trips/[id]/page.tsx` rendered the primary toolbar CTA:
```tsx
{liveHref && (
  <ButtonLink href={liveHref} variant="primary" size="sm">
    <Navigation className="h-4 w-4" aria-hidden="true" />
    Start live trip
  </ButtonLink>
)}
```
Because `liveHref` is constructed purely from endpoint coordinates and distance/duration (`plannerLiveHref`), this primary CTA was rendered **unconditionally** whenever route facts were computed.

### Safety Impact
- If an EV itinerary was physically impossible (e.g., `facts.arrival.kind === 'RUNS_OUT'`, indicating the vehicle's battery will hit 0% before reaching the destination), the driver was still presented with an inviting blue `"Start live trip"` button.
- If charging was required to maintain minimum battery reserve but no charging stops were planned (due to no compatible stations, missing live charger feeds, or unverified connectors), the driver was likewise permitted to launch live navigation with zero warnings.
- Although live tracking (`/trips/[id]/live`) is a telematics session designed for GPS telemetry and emergency SOS, presenting `"Start live trip"` on a physically non-viable plan gave the driver a false sense of security that SafarAI had validated the route as drivable. This exposed EV drivers to stranding risks.

---

## 2. Domain-Aligned Trip Viability States

In `frontend/src/lib/trip-viability.ts`, we introduced the canonical `deriveTripViability` model that categorizes any planned itinerary into one of four mutually exclusive, domain-aligned states:

```mermaid
flowchart TD
    Start["Planned Itinerary"] --> CheckMode{"EV Mode?"}
    CheckMode -- "No" --> Viable["VIABLE<br/>(Direct Start Allowed)"]
    CheckMode -- "Yes" --> CheckFacts{"Facts Loaded?"}
    CheckFacts -- "No" --> UnknownEnergy["UNKNOWN_ENERGY<br/>(Safety Gated)"]
    CheckFacts -- "Yes" --> CheckRange{"Arrival Battery<br/>= RUNS_OUT?"}
    CheckRange -- "Yes" --> Insufficient["INSUFFICIENT_RANGE<br/>(Critical Gating)"]
    CheckRange -- "No" --> CheckStops{"Stops Planned or<br/>Charging Not Required?"}
    CheckStops -- "No" --> Unresolved["CHARGING_UNRESOLVED<br/>(Warning Gating)"]
    CheckStops -- "Yes" --> CheckTerrain{"Terrain<br/>Modelled?"}
    CheckTerrain -- "No" --> UnknownEnergy
    CheckTerrain -- "Yes" --> Viable
```

### Detailed State Specifications

| Viability State | Severity | Trigger Conditions | UX Presentation | Gating Action |
| :--- | :--- | :--- | :--- | :--- |
| **`INSUFFICIENT_RANGE`** | `critical` | `facts.arrival.kind === 'RUNS_OUT'` or `plan.projectedArrivalSocPercent <= 0` | Red alert banner; toolbar button `variant="danger"` with `OctagonAlert` icon: `"Review range warning"` | Opens modal dialog. Focuses `"Back to plan"` by default. Requires explicit acknowledgement: `"Acknowledge range warning & start tracking only"` |
| **`CHARGING_UNRESOLVED`** | `warning` | `facts.chargingRequirement === 'REQUIRED'` or `requiredWithoutStop === true`, with no confirmed stops (`NO_COMPATIBLE_STATION`, `COMPATIBILITY_UNKNOWN`, `CHARGER_DATA_UNAVAILABLE`, `NEED_UNDETERMINED`, `VEHICLE_INPUTS_UNCONFIRMED`, `ENGINE_ERROR`) | Amber warning banner; toolbar button `variant="secondary"` with `AlertTriangle` icon: `"Review charging notice"` | Opens modal dialog disclosing specific charging bottleneck and requiring independent third-party charging acknowledgement. |
| **`UNKNOWN_ENERGY`** | `warning` | `facts.chargingRequirement === 'UNKNOWN'` or `plan.energyAssessment.terrain !== 'MODELLED'` | Amber warning banner; toolbar button: `"Review energy warning"` | Opens modal dialog explaining that elevation/terrain was unmodelled and climbs may deplete battery faster than estimated. |
| **`VIABLE`** | `none` | Non-EV trips, OR EV trips with `facts.chargingRequirement === 'NOT_REQUIRED'`, OR EV trips with confirmed `STOPS_PLANNED` | Standard toolbar CTA `variant="primary"`: `"Start live trip"` | Direct link to `liveHref` without modal interruption. |

---

## 3. UI/UX & Accessible Modal Implementation

### 1. Trip Results Toolbar Gating
In `frontend/src/app/trips/[id]/page.tsx`, the action button dynamically adapts:
- **Viable Trips:** Renders `<ButtonLink href={liveHref} variant="primary">Start live trip</ButtonLink>`.
- **Non-Viable / Unresolved Trips:** Renders `<Button variant="danger" | "secondary" onClick={() => setIsViabilityDialogOpen(true)}>`. Direct navigation is blocked.

### 2. Prominent Page Banner
When `isEv && !viability.isDirectStartAllowed`, a high-visibility `<Notice>` banner is rendered at the top of the trip results page:
- Displays viability title, summary, and risk description.
- Provides immediate shortcut actions: `"Edit plan"` and `"Review safety notice"`.

### 3. Accessible Modal Dialog (`<Dialog>`)
The confirmation modal implements full accessibility according to SafarAI design principles (`DESIGN.md` §§28–32):
- **Role & Labels:** `role="dialog"`, `aria-modal="true"`, `aria-labelledby="viability-dialog-title"`, `aria-describedby="viability-dialog-desc"`.
- **Focus Trap & Default Focus:** Uses `initialFocusRef={dialogBackRef}` to focus `"Back to plan"` by default, preventing accidental confirmation on keypress.
- **Escape & Backdrop Handling:** Closes safely on `Escape` key or backdrop click, returning focus to the triggering element.
- **Explicit Safety Notice:** Explicitly discloses that starting a live session initiates telemetry tracking and SOS only, and does *not* make the trip physically reachable without independent charging.
- **Acknowledge & Proceed:** Secondary action `<ButtonLink href={liveHref}>` enables informed drivers to proceed to tracking mode with full awareness.

### 4. Non-EV Trip Isolation
Non-EV trips bypass all range checks and modal gating entirely. They continue to render the default `"Start live trip"` button directly.

---

## 4. Test Suite Verification

### Vitest Unit Tests (`frontend/src/lib/trip-viability.test.ts`)
All 7 required scenarios from the prompt plus 4 edge cases were verified:

```
 ✓ src/lib/trip-viability.test.ts (11 tests)
   ✓ scenario 1: projected arrival charge < 0 (RUNS_OUT) yields INSUFFICIENT_RANGE
   ✓ scenario 2: charging required with zero stops yields CHARGING_UNRESOLVED
   ✓ scenario 3: charging status UNKNOWN yields UNKNOWN_ENERGY
   ✓ scenario 4: compatibility UNKNOWN yields CHARGING_UNRESOLVED
   ✓ scenario 5: verified compatible station present yields VIABLE
   ✓ scenario 6: trip not requiring charging yields VIABLE
   ✓ scenario 7: unknown energy result (terrain unmodelled) yields UNKNOWN_ENERGY
   ✓ handles non-EV trips as VIABLE unconditionally
   ✓ handles live charger data unavailable as CHARGING_UNRESOLVED
   ✓ handles unconfirmed vehicle inputs as CHARGING_UNRESOLVED
   ✓ handles missing facts as UNKNOWN_ENERGY
```

### Full Frontend Suite Validation
```bash
pnpm --filter @safarai/frontend exec vitest run src/lib/trip-viability.test.ts src/lib/trip-results.test.ts src/lib/trip-plan.test.ts src/lib/trip-navigation.test.ts
# Result: 4 test files passed (63 tests passed), 0 failures

pnpm --filter @safarai/frontend exec tsc --noEmit
# Result: Exit code 0, 0 type errors across frontend

pnpm --filter @safarai/frontend exec eslint src/lib/trip-viability.ts src/lib/trip-viability.test.ts src/app/trips/[id]/page.tsx
# Result: Exit code 0, 0 lint warnings/errors
```

---

## 5. Git Baseline & Worktree Integrity

| Check | Expected | Actual | Status |
| :--- | :--- | :--- | :--- |
| **Branch** | `feat/ui-foundation` | `feat/ui-foundation` | PASS |
| **HEAD** | `e947307c59e005e2bc0566dd0a8f8da2e835eb43` | `e947307c59e005e2bc0566dd0a8f8da2e835eb43` | PASS |
| **Staged Files** | `0` | `0` | PASS |
| **Modified Tracked Files** | Preserved from prior slices | 118 files preserved | PASS |
| **New Untracked Files** | Slice 2.4.1 files only | `src/lib/trip-viability.ts`, `src/lib/trip-viability.test.ts`, `AUDIT/SLICE-2.4.1-TRIP-VIABILITY-SAFETY-GATING.md` | PASS |

---

## 6. Conclusion
Slice 2.4.1 resolves DEF-TP-01 cleanly and strictly within frontend scope without breaking backend API contracts or disrupting valid viable journeys. Non-viable EV trips are now safely gated behind clear warning banners and accessible confirmation dialogs.
