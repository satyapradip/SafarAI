# SafarAI — Independent Audit: Slice 2.4.1 Trip Viability & Live Trip Safety Gating

> Historical engineering record. Findings, paths and test results reflect the snapshot below. See the [final release report](FINAL-SAFARAI-MAIN-READY-REPORT.md) for the later release candidate.

## Executive Summary

| Audit Field | Status / Finding |
| :--- | :--- |
| **Audit Date** | 2026-11-21 |
| **Auditor Role** | Senior Frontend Engineer, Safety-Critical UX Reviewer, and Test Auditor |
| **Slice ID** | Slice 2.4.1 (Trip Viability & Live Trip Safety Gating) |
| **Defect Reference** | DEF-TP-01 (Unconditional Live Trip Start on Non-Viable Itineraries) |
| **Repository Baseline** | `E:\SafarAI`, branch `feat/ui-foundation`, HEAD `e947307c59e005e2bc0566dd0a8f8da2e835eb43` |
| **Executive Verdict** | **PASS WITH LIMITATIONS** |
| **Safe to Close?** | **YES**, the safety gap is resolved in application code and domain logic; limitations are confined to testing depth. |

---

## 1. Executive Verdict & Core Assessment

### Verdict: PASS WITH LIMITATIONS

The Slice 2.4.1 implementation **successfully eliminates the safety-critical vulnerability DEF-TP-01**. Prior to this slice, the primary toolbar CTA `"Start live trip"` was unconditionally active regardless of battery reachability or unresolved charging dependencies.

Under the Slice 2.4.1 implementation:
1. Physical reachability is evaluated deterministically in `deriveTripViability()`.
2. Any EV itinerary where the battery is projected to deplete before arrival (`RUNS_OUT` or $\le 0\%$) is strictly categorized as `INSUFFICIENT_RANGE` with `critical` severity. Direct trip start is disabled.
3. Any itinerary with unresolved charging dependencies (charger feed offline, no compatible stations, connector compatibility unknown, undetermined charging need) is strictly categorized as `CHARGING_UNRESOLVED` with `warning` severity. Direct trip start is disabled.
4. Trips with unmodelled elevation/terrain are categorized as `UNKNOWN_ENERGY`. Direct trip start is disabled.
5. All non-viable or uncertain trips are gated behind an accessible `<Dialog>` modal. The modal defaults focus to the safe action (`"Back to plan"`), requires active driver acknowledgement, and explicitly discloses that starting Live Trip activates GPS tracking and SOS only—it does not make the physical route reachable.
6. Non-EV trips bypass EV battery checks and continue to allow direct Live Trip start without disruption.

### Justification for "WITH LIMITATIONS"
- **Lack of Component-Level DOM / E2E Tests:** Verification is conducted via pure function unit tests (`trip-viability.test.ts`), static type-checking (`tsc --noEmit`), and linter passes (`eslint`). There are no automated React Testing Library tests mounting `frontend/src/app/trips/[id]/page.tsx` to assert DOM modal mounting, keyboard focus trapping, or click delegation in a browser-like DOM environment.
- **Coverage Gap on Combined Anomaly:** `trip-viability.test.ts` does not include an explicit test case combining `facts.arrival.kind === 'RUNS_OUT'` with a mock payload that also has `chargingUiState.kind === 'STOPS_PLANNED'`. Code inspection confirms that `RUNS_OUT` evaluates first at line 109, but an explicit test is absent.

---

## 2. Actual Implementation Flow

The data flow from backend API responses to the UI is traced below:

```mermaid
sequenceDiagram
    participant API as Backend APIs (/routes/plan, /routes/calculate)
    participant Page as TripResultsPage (page.tsx)
    participant TF as tripFacts() (trip-results.ts)
    participant CUI as deriveChargingUiState() (charging-ui-state.ts)
    participant DTV as deriveTripViability() (trip-viability.ts)
    participant UI as Trip Toolbar & Viability Modal

    API->>Page: plan (RoutePlanResponse), route (RouteResult)
    Page->>TF: tripFacts(plan, route)
    TF-->>Page: facts (arrival, chargingRequirement, distance, duration)
    Page->>CUI: deriveChargingUiState(plan)
    CUI-->>Page: chargingUiState
    Page->>DTV: deriveTripViability({ isEv, facts, chargingUiState, plan })
    DTV-->>Page: viability { kind, level, isDirectStartAllowed, ... }

    alt isDirectStartAllowed == true (VIABLE / Non-EV)
        Page->>UI: Render <ButtonLink href={liveHref} variant="primary">Start live trip</ButtonLink>
    else isDirectStartAllowed == false
        Page->>UI: Render <Button variant="danger"|"secondary">Review warning</Button>
        Page->>UI: Render <Notice tone="critical"|"warning"> Banner
        UI-->>Page: User clicks "Review warning"
        Page->>UI: Open <Dialog> with Focus Trap on "Back to plan"
        alt User acknowledges
            UI->>Page: Navigate to liveHref (Tracking Only)
        else User cancels / edits
            UI->>Page: Stay on page / Navigate to editPlanHref
        end
    end
```

### Exact Code Line References

1. **`frontend/src/app/trips/[id]/page.tsx`:**
   - Lines 67–68: Derives `isEv = intent?.mode === 'EV'`.
   - Lines 103: Computes `facts = tripFacts(plan, route)`.
   - Lines 200–203: Computes `chargingUiState = plan ? deriveChargingUiState(...) : null`.
   - Lines 204–209: Calls `deriveTripViability({ isEv, facts, chargingUiState, plan })`.
   - Lines 251–274: Toolbar CTA gating. If `viability.isDirectStartAllowed`, renders `<ButtonLink href={liveHref}>Start live trip</ButtonLink>`. Otherwise, renders `<Button variant={viability.level === 'critical' ? 'danger' : 'secondary'} onClick={() => setIsViabilityDialogOpen(true)}>`.
   - Lines 283–305: Renders top `<Notice tone={viability.level}>` warning banner.
   - Lines 493–583: Renders `<Dialog>` confirmation modal with `initialFocusRef={dialogBackRef}` and explicit safety disclosures.

2. **`frontend/src/lib/trip-viability.ts`:**
   - Lines 78–90: Non-EV branch $\rightarrow$ `VIABLE` (`level: 'none'`, `isDirectStartAllowed: true`).
   - Lines 93–105: Missing facts $\rightarrow$ `UNKNOWN_ENERGY` (`level: 'warning'`, `isDirectStartAllowed: false`).
   - Lines 109–131: Battery depletion (`RUNS_OUT` or SOC $\le 0\%$) $\rightarrow$ `INSUFFICIENT_RANGE` (`level: 'critical'`, `isDirectStartAllowed: false`).
   - Lines 134–308: Missing/unconfirmed charging stops $\rightarrow$ `CHARGING_UNRESOLVED` (`level: 'warning'`, `isDirectStartAllowed: false`).
   - Lines 311–334: Missing terrain / unconfirmed energy $\rightarrow$ `UNKNOWN_ENERGY` (`level: 'warning'`, `isDirectStartAllowed: false`).
   - Lines 337–347: Viable EV trip $\rightarrow$ `VIABLE` (`level: 'none'`, `isDirectStartAllowed: true`).

---

## 3. State-Precedence Truth Table

The following truth table evaluates all 12 combinations requested by the audit specification. In all cases, the evaluated state matches the safest possible classification.

| # | Scenario / Inputs | Precedence Line | Evaluated `TripViabilityKind` | Evaluated `level` | `isDirectStartAllowed` | Most Serious Wins? |
| :-: | :--- | :--- | :--- | :--- | :-: | :-: |
| **1** | `arrival.kind === 'RUNS_OUT'`, charging stops present in plan | Line 109 | `INSUFFICIENT_RANGE` | `critical` | **`false`** | **YES** (Depletion overrides stops) |
| **2** | `projectedArrivalSocPercent === 0` | Line 109 | `INSUFFICIENT_RANGE` | `critical` | **`false`** | **YES** ($0\%$ SOC detected) |
| **3** | Negative projected arrival SOC (e.g. $-8\%$) | Line 109 | `INSUFFICIENT_RANGE` | `critical` | **`false`** | **YES** (Sub-zero SOC detected) |
| **4** | Charging required, zero confirmed stops (`NO_COMPATIBLE_STATION`) | Line 142 | `CHARGING_UNRESOLVED` | `warning` | **`false`** | **YES** |
| **5** | Charging required, compatibility unknown (`COMPATIBILITY_UNKNOWN`) | Line 166 | `CHARGING_UNRESOLVED` | `warning` | **`false`** | **YES** |
| **6** | Charging required, confirmed compatible stops (`STOPS_PLANNED`), arrival SOC $>0\%$ | Line 337 | `VIABLE` | `none` | **`true`** | **YES** (Valid, viable itinerary) |
| **7** | Charging not required, terrain unmodelled (`terrain !== 'MODELLED'`) | Line 312 | `UNKNOWN_ENERGY` | `warning` | **`false`** | **YES** (Elevation risk enforced) |
| **8** | Charging requirement unknown (`chargingRequirement === 'UNKNOWN'`) | Line 312 | `UNKNOWN_ENERGY` | `warning` | **`false`** | **YES** |
| **9** | Vehicle inputs unconfirmed (`VEHICLE_INPUTS_UNCONFIRMED`) | Line 241 | `CHARGING_UNRESOLVED` | `warning` | **`false`** | **YES** |
| **10** | Charging feed unavailable (`CHARGER_DATA_UNAVAILABLE`) | Line 195 | `CHARGING_UNRESOLVED` | `warning` | **`false`** | **YES** |
| **11** | Non-EV trip (`isEv === false`) | Line 78 | `VIABLE` | `none` | **`true`** | **YES** (Non-EV isolated) |
| **12** | Missing or incomplete energy facts (`facts === null`) | Line 93 | `UNKNOWN_ENERGY` | `warning` | **`false`** | **YES** (Pending/missing route handled) |

### Investigation: Can a lower-priority condition override an unsafe condition?
**Finding:** **NO.**
- The evaluation hierarchy in `deriveTripViability()` is strictly ordered:
  1. `!isEv` (Non-EV short circuit)
  2. `!facts` (Unloaded short circuit)
  3. `facts.arrival?.kind === 'RUNS_OUT' || plan.projectedArrivalSocPercent <= 0` (Highest EV priority: Physical depletion)
  4. `!hasPlannedStops` (Missing charging stops)
  5. `facts.chargingRequirement === 'UNKNOWN' || terrain !== 'MODELLED'` (Uncertain energy / unmodelled terrain)
  6. Final fallthrough: `VIABLE` (Only reachable when arrival $>0\%$, stops confirmed or unneeded, and terrain modelled).
- It is physically and logically impossible for an EV itinerary with `RUNS_OUT` or unresolved charging to reach the `VIABLE` fallthrough.

---

## 4. CTA and Live Trip Behavior

### Question-by-Question Audit

#### Q1: What happens when the user starts a viable trip?
- **Action:** Clicking `"Start live trip"` (`frontend/src/app/trips/[id]/page.tsx` line 253).
- **Behavior:** Direct navigation to `liveHref` (`/trips/${tripId}/live?...`). No modal, no blocking.
- **Result:** Legitimate viable trips experience zero friction.

#### Q2: What happens when the user confirms a warning (`CHARGING_UNRESOLVED` / `UNKNOWN_ENERGY`)?
- **Action:** Toolbar displays `<Button variant="secondary">Review charging notice</Button>`. Clicking it opens `<Dialog>`.
- **Dialog Presentation:** Shows reason (e.g. `"No compatible charging stations found"`), sub-reasons, recommended actions, and amber safety notice.
- **Confirmation:** User must click `<ButtonLink variant="primary">Acknowledge charging notice & start tracking</ButtonLink>`.
- **Destination:** Navigates to `/trips/${tripId}/live?...`.

#### Q3: What happens when the user confirms a critical warning (`INSUFFICIENT_RANGE`)?
- **Action:** Toolbar displays `<Button variant="danger">Review range warning</Button>`. Clicking it opens `<Dialog>`.
- **Dialog Presentation:** Shows red `OctagonAlert` icon, title `"Insufficient range to reach destination"`, details that battery drops to $0\%$, and explicit recommendations to edit the plan.
- **Confirmation:** Default focus is set on `"Back to plan"`. Proceeding requires clicking `<ButtonLink variant="danger">Acknowledge range warning & start tracking only</ButtonLink>`.
- **Destination:** Navigates to `/trips/${tripId}/live?...`.

#### Q4: Does any path present an impossible itinerary as safe to follow?
- **Verdict:** **NO.**
- Every path leading to Live Trip from an impossible itinerary forces the traveler through the modal dialog. The button label explicitly includes `"start tracking only"`.

#### Q5: Does Live Trip merely record actual progress, or does it imply route guidance?
- **Inspection of `frontend/src/app/trips/[id]/live/page.tsx`:**
  - Lines 62–64: *"Every button calls the backend. Nothing is simulated: no telemetry, no live battery number, no route progress, no ETA, no map tiles (Ola Maps tiles are not integrated, so the map shows an honest unavailable state)."*
  - Line 544: Displays explicit notice: `STRAIGHT_LINE_NOTE + " Route progress and arrival time are not calculated."`
  - Live Trip only records device GPS fixes, computes straight-line distance, and provides emergency SOS. It does **not** provide turn-by-turn navigation or route guidance.

#### Q6: Can a user track an actual journey without accepting the itinerary as viable?
- **Verdict:** **YES.**
- The acknowledgement copy states:
  > *"Starting a live trip session initiates GPS location tracking and emergency SOS features. It does not guarantee this route is physically reachable on your current battery. Ensure adequate charging arrangements before driving."*
- This cleanly decouples telematics tracking / SOS safety from route feasibility.

---

## 5. Accessibility Review

Inspection of `frontend/src/components/ui/dialog.tsx` and `page.tsx`:

| Accessibility Feature | Mechanism in Code | Audit Status |
| :--- | :--- | :--- |
| **Focus Trap** | `ModalLayer` adds `keydown` listener (`event.key === 'Tab'`), calling `focusTrapTarget()`. If Tab attempts to leave the dialog, focus is cycled back within the dialog. Outside elements made `inert = true`. | **VERIFIED** |
| **Initial Focus** | `initialFocusRef={dialogBackRef}` passed to `<Dialog>`. Line 64 of `dialog.tsx` focuses `initialFocusRef.current` (`"Back to plan"` button) immediately upon opening. | **VERIFIED** |
| **Focus Restoration** | Line 49 captures `previouslyFocused = document.activeElement`. Line 90 calls `previouslyFocused?.focus?.()` on modal cleanup. | **VERIFIED** |
| **Escape Key** | Line 71 intercepts `event.key === 'Escape'`, stops propagation, and invokes `onClose()`. | **VERIFIED** |
| **Backdrop Dismissal** | Line 107 renders backdrop `<div onClick={closeOnBackdrop ? () => onCloseRef.current() : undefined} />`. | **VERIFIED** |
| **Screen-Reader Semantics** | Renders with `role="dialog"`, `aria-modal="true"`, `aria-labelledby="viability-dialog-title"`, `aria-describedby="viability-dialog-desc"`. | **VERIFIED** |
| **Mobile Viewport** | Panel styled with `w-full max-w-lg max-h-[90vh] overflow-y-auto`. Buttons use `flex flex-col-reverse gap-2 sm:flex-row sm:justify-end`. | **VERIFIED** |
| **Reduced Motion** | Modal animations (`animate-fadeIn`, `animate-slideLeft/Right`) are governed by `globals.css` with `@media (prefers-reduced-motion: reduce) { animation: none; }`. | **VERIFIED** |

---

## 6. Test Quality Review & Execution Evidence

### Test Execution Commands & Results

1. **Vitest Unit Tests:**
   - Command: `pnpm --filter @safarai/frontend exec vitest run src/lib/trip-viability.test.ts`
   - Exit Code: `0`
   - Output: `1 passed (1), 11 tests passed in 1.72s`.
2. **TypeScript Compilation:**
   - Command: `pnpm --filter @safarai/frontend exec tsc --noEmit`
   - Exit Code: `0`
   - Output: 0 type errors across frontend codebase.
3. **ESLint:**
   - Command: `pnpm --filter @safarai/frontend exec eslint src/lib/trip-viability.ts src/lib/trip-viability.test.ts src/app/trips/[id]/page.tsx`
   - Exit Code: `0`
   - Output: 0 lint errors/warnings.

### Test Quality Findings
- **Strengths:** Assertions verify both enum state (`kind`), UI severity (`level`), boolean gating (`isDirectStartAllowed`), button labels (`actionLabel`, `acknowledgeButtonLabel`), and sub-reason error codes (`subReason.code`).
- **Gaps:**
  1. No DOM component test mounting `TripResultsContent` with React Testing Library or Playwright.
  2. No explicit test case for simultaneous `RUNS_OUT` + `STOPS_PLANNED`.

---

## 7. Findings Classification

### Critical / High
- **None.** No safety vulnerabilities or contract-breaking defects were found.

### Medium
- **MED-01: Absence of DOM Component Integration Tests for Modal Gating:**
  - *Location:* `frontend/src/app/trips/[id]/page.tsx`
  - *Impact:* While the underlying logic in `trip-viability.ts` is fully tested, the React component integration (ensuring the dialog opens upon clicking the toolbar button and traps keyboard focus) relies solely on the shared `Dialog` primitive and manual code audit.

### Low
- **LOW-01: Untested Edge Case Combination in Unit Test Suite:**
  - *Location:* `frontend/src/lib/trip-viability.test.ts`
  - *Impact:* While code logic at line 109 guarantees `RUNS_OUT` takes precedence over `STOPS_PLANNED`, an explicit test case combining both in a single mock object was omitted.

---

## 8. Exact File and Line References

- `frontend/src/lib/trip-viability.ts`:
  - Lines 71–348: `deriveTripViability()` implementation.
  - Line 109: Primary range safety boundary (`facts.arrival?.kind === 'RUNS_OUT' || (plan && plan.projectedArrivalSocPercent <= 0)`).
  - Line 141: `hasPlannedStops` check preventing premature `VIABLE` assignment.
  - Line 311: Terrain modelling boundary (`plan?.energyAssessment?.terrain !== 'MODELLED'`).
- `frontend/src/app/trips/[id]/page.tsx`:
  - Lines 204–209: `deriveTripViability` invocation.
  - Lines 251–274: Gated toolbar action rendering.
  - Lines 283–305: Viability warning banner.
  - Lines 493–583: Accessible `<Dialog>` implementation.
- `frontend/src/lib/trip-viability.test.ts`:
  - Lines 1–289: 11 unit test scenarios covering all primary requirements.

---

## 9. Git Integrity Verification

| Check | Specification | Measured Baseline | Audit Result |
| :--- | :--- | :--- | :--- |
| **Branch** | `feat/ui-foundation` | `feat/ui-foundation` | **MATCH** |
| **HEAD Commit** | `e947307c59e005e2bc0566dd0a8f8da2e835eb43` | `e947307c59e005e2bc0566dd0a8f8da2e835eb43` | **MATCH** |
| **Staged Changes** | `0` files | `0` files (`git diff --cached` empty) | **MATCH** |
| **Tracked Changes** | Exactly 118 files modified | 118 files modified (`git diff --name-only` = 118) | **MATCH** |
| **Untracked Files** | 113 files | 113 files (`git ls-files --others` = 113) | **MATCH** |

No unexpected files were modified, committed, or deleted.

---

## 10. Conclusion & Handoff

### Is Slice 2.4.1 Safe to Close?
**YES.** DEF-TP-01 is definitively resolved. EV trips that cannot reach their destination or have unconfirmed charging stops can no longer start live navigation without active warning review and explicit driver acknowledgement.

### Remaining Work Before Slice 2.4.2
1. Add an explicit unit test in `trip-viability.test.ts` for simultaneous `RUNS_OUT` + `STOPS_PLANNED`.
2. Add a React Testing Library test mocking `TripResultsContent` to assert DOM modal mounting when resource/harness permits.
3. Proceed to Slice 2.4.2 when authorized.
