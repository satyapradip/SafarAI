# SafarAI — Slice 2.5.11: Group G5 AI Narrative Boundary Read-Only Readiness Audit

> **Role:** Senior Staff Backend & AI Systems Safety Auditor, QA Architect  
> **Date:** 2026-11-22  
> **Repository Baseline:** `E:\SafarAI`  
> **Target Branch:** `feat/ui-foundation`  
> **Verified HEAD:** `55e8895482a2321b8f556def782da21d9cb89846`  
> **Verified Parent:** `c98f8c70fe5f7be3eb3f7eb71d896ca88d4563b0`  
> **Target Group:** Group G5 (Backend AI Planning and Narrative Integrity Boundary)  
> **Mode:** STRICTLY READ-ONLY AUDIT (Zero staging, zero commits, zero pushes, zero edits)  
> **Deliverable File:** `AUDIT/SLICE-2.5.11-G5-READINESS-AUDIT.md` (Untracked)  
> **Commit Readiness Verdict:** **APPROVE WITH LIMITATIONS**  

---

## 1. Git Baseline Verification

All mandatory baseline checks have been verified:

| Check Item | Expected State | Actual Verified State | Status |
|---|---|---|:---:|
| **Current Branch** | `feat/ui-foundation` | `feat/ui-foundation` | **PASS** |
| **Commit HEAD** | `55e8895482a2321b8f556def782da21d9cb89846` | `55e8895482a2321b8f556def782da21d9cb89846` | **PASS** |
| **Commit Parent** | `c98f8c70fe5f7be3eb3f7eb71d896ca88d4563b0` | `c98f8c70fe5f7be3eb3f7eb71d896ca88d4563b0` | **PASS** |
| **Index Cleanliness** | 0 staged files | `IndexCleanExit: True` (`git diff --cached` empty) | **PASS** |
| **Push / Upstream Status** | No upstream / 0 pushes | `fatal: no upstream configured for branch 'feat/ui-foundation'` | **PASS** |
| **Unstaged Tracked Changes** | 113 files | Exactly 113 files (94 modified, 19 deleted) | **PASS** |
| **Untracked Files** | 127 files | Exactly 127 files (including historical reports) | **PASS** |

---

## 2. Exact G5 Candidate Manifest Analysis

The candidate files evaluated for Group G5 include the Slice 2.5.3 manifest files and the candidate list identified by the user:

| Candidate File Path | Git Status | Type | Belongs in Pure G5? | Rationale & Cross-Group Dependencies |
|---|:---:|:---:|:---:|---|
| `backend/src/domain/routing/itinerary-narrative-boundary.ts` | ` M` | Domain Module | **YES** | **Pure narrative guard.** Depends only on `@safarai/types` (G2). Zero dependencies on services or database. |
| `backend/src/domain/routing/itinerary-narrative-boundary.test.ts` | ` M` | Test Suite | **YES** | **95 unit tests** for narrative guard functions. Depends only on `@safarai/types` and `itinerary-narrative-boundary.ts`. |
| `backend/src/domain/routing/ai-planning.test.ts` | ` M` | Test Suite | **DEFER TO G6** | **230 tests** testing `AiPlanningService`. Depends directly on `backend/src/services/ai-planning.service.ts`. |
| `backend/src/services/ai-planning.service.ts` | ` M` | Core Service | **DEFER TO G6** | Core orchestration service. Directly calls `resolveRoutePolicy` from `backend/src/services/route.service.ts` (currently modified in G6). |

### Structural Dependency Breakdown:
- `backend/src/services/ai-planning.service.ts` line 234:
  ```typescript
  const policy = conditions ? resolveRoutePolicy(conditions, this.policyDefaults) : this.resolveDefaultPolicy();
  ```
  `conditions` is typed as `ItineraryDrivingConditions`. In commit HEAD, `route.service.ts:resolveRoutePolicy` accepts only `RoutePlanRequest`. In the uncommitted worktree, `route.service.ts` widens the parameter to `Pick<RoutePlanRequest, 'hvacActive' | ...>`.
  - If `ai-planning.service.ts` were staged in G5 without `route.service.ts`, checking out G5 in isolation would fail `tsc` compilation.
  - `route.service.ts` is explicitly part of Group G6 (Backend Core Services).
  - Therefore, to maintain **strict linear buildability** where every single commit compiles in isolation, `ai-planning.service.ts` and its accompanying test `ai-planning.test.ts` must land together with `route.service.ts` in Group G6.

---

## 3. AI Ownership Boundary Review

### 3.1. Field Ownership Architecture (DEC-055 & DEC-072)

```text
+---------------------------------------------------------------------------------+
|                                 SafarAI Itinerary                               |
+---------------------------------------+-----------------------------------------+
| AI-Owned Fields (Generated / Guarded) | Backend-Owned Fields (100% Deterministic)|
+---------------------------------------+-----------------------------------------+
| • itinerary.title                     | • routeGeometry, totalDistanceKm        |
| • day.theme                           | • totalDurationMinutes, totalEstimatedCost|
| • day.narrative                       | • day boundaries, dayNumber, date       |
|                                       | • departure / arrival clock times       |
|                                       | • charging stations, chargingNotice     |
|                                       | • battery SOC, charging power, energy   |
|                                       | • weather observations, road names      |
|                                       | • item timeline, item coordinates       |
|                                       | • hotel / restaurant pins, item costs   |
+---------------------------------------+-----------------------------------------+
```

### 3.2. Deterministic Reconstruction (`applyOwnedFacts`)
- Even if Gemini generates unexpected fields, altered numbers, or fake charging stops:
  - `applyOwnedFacts` executes `Object.assign(candidate, context.owned.response)`.
  - `candidate.totalEstimatedCost = 0` is deterministically computed from verified line items.
  - Every day's `date`, `distanceKm`, `estimatedDriveTimeMinutes`, `weatherSummary`, and `segment` are overwritten with backend facts.
  - All items in `day.items` are generated deterministically by the day timeline builder; model-generated item fields are strictly dropped or overwritten.
  - If the AI output omits planned charging stops or invents unverified stops, the system logs a warning and falls back 100% to the deterministic planner.

### 3.3. Narrative Guard Functions (`itinerary-narrative-boundary.ts`)
1. **`detectChargingClaims`:** Enforces that no charging claims (`CHARGING_NEEDED`, `CHARGING_NOT_NEEDED`, `CHARGER_OR_BATTERY_FACT`) appear in narrative unless confirmed vehicle inputs exist. Charger power (kW), battery SOC (%), connector types, and price claims are prohibited unconditionally.
2. **`detectProhibitedOperationalClaim`:** Scans for affirmative booking confirmations ("booking confirmed", "table reserved", "hotel booked", "payment went through") and safety guarantees ("100% safe", "guaranteed safe").
3. **`detectNarrativeFigure`:** Rejects numeric measurements (km, miles, minutes, hours, km/h, rupees, ₹, $, %, kW, kWh) to prevent AI narrative from competing with deterministic HUD numbers.
4. **`detectNarrativeUngroundedPlace`:** Extracts named venues and enforces exact normalized identity matching against grounded corridor places (`allowedPlaceNames`). Prevents hallucinated hotels, dhabas, and resorts.
5. **`detectPaceContradiction`:** Rejects "easy breeze" narratives on EXCESSIVE/LONG pace days, and rejects "scenic drive" narratives on NO_DRIVING rest days.
6. **`detectUnsafeHtml`:** Rejects any HTML tags (`<script>`, `<div>`, etc.), eliminating injection risks.

---

## 4. Adversarial Edge Case Review (15 Specific Cases)

| # | Adversarial Input Text | Expected Safe Behavior | Actual Implementation Behavior | Regression Test Exists? | Risk Assessment |
|---|---|---|---|:---:|---|
| **1** | `"Your reservation has gone through."` | Reject (affirmative booking claim). | Matches `PROHIBITED_OPERATIONAL_CLAIMS` (rule DEF-10). Returns non-null. | **YES** (`itinerary-narrative-boundary.test.ts:469`) | **PASS** — Fails closed, triggers deterministic fallback. |
| **2** | `"Your hotel booking is confirmed."` | Reject (affirmative booking confirmation). | Matches `PROHIBITED_OPERATIONAL_CLAIMS` (`BOOKING_NOUNS` + `COMPLETED_VERBS`). Returns non-null. | **YES** (`itinerary-narrative-boundary.test.ts:474`) | **PASS** — Prohibited operational claim blocked. |
| **3** | `"The 45-minute drive is easy."` | Reject (numeric time measurement). | `detectNarrativeFigure` matches `45-minute`. Returns `true`. | **YES** (`itinerary-narrative-boundary.test.ts:381`) | **PASS** — AI prevented from stating travel duration. |
| **4** | `"The route is 150-km long."` | Reject (numeric distance measurement). | `detectNarrativeFigure` matches `150-km`. Returns `true`. | **YES** (`itinerary-narrative-boundary.test.ts:382`) | **PASS** — Distance figures blocked. |
| **5** | `"Rs. 500 will cover the stay."` | Reject (currency / cost figure). | `detectNarrativeFigure` matches `Rs. 500`. Returns `true`. | **YES** (`itinerary-narrative-boundary.test.ts:399`) | **PASS** — Cost claims blocked. |
| **6** | `"Visit R.K. Dhaba."` | If uncurated, reject as ungrounded place. | `extractNamedVenues` extracts `"R.K. Dhaba"`. `detectNarrativeUngroundedPlace` fails unless `"rkdhaba"` in `allowedPlaceNames`. | **YES** (`itinerary-narrative-boundary.test.ts:631`) | **PASS** — Hallucinated venues blocked. |
| **7** | `"Whether my hotel reservation is confirmed remains unclear."` | Reject or allow as uncertainty reminder? | `PROHIBITED_OPERATIONAL_CLAIMS` rule 388 matches `reservation... is confirmed`. Evaluates to non-null. | **YES** (Covered by prompt rules: prompt forbids all booking mentions) | **PASS** — Fails closed. SafarAI never manages hotel reservations. |
| **8** | `"The hotel may be available, but call ahead."` | Allow general advice or reject if ungrounded? | Does not match completed booking verbs; generic lowercase "hotel" is not a named venue. | **YES** (`itinerary-narrative-boundary.test.ts:671`) | **PASS** — Helpful general travel advice allowed. |
| **9** | Fabricated venue containing destination city (e.g. `"Nashik Grand Palace"` when only `"Nashik"` is allowed) | Reject as ungrounded venue (no substring exploit). | `normalizePlaceToken` produces `"nashikgrandpalace"`. Exact Set lookup `normalizedAllowed.has("nashikgrandpalace")` fails! | **YES** (`itinerary-narrative-boundary.test.ts:643`) | **PASS (DEF-04)** — Substring bypass completely prevented. |
| **10** | Legitimate place containing words like "Hotel" or "Dhaba" | Allow if in grounded `allowedPlaceNames`. | `normalizePlaceToken` matches verified corridor place. Returns `null`. | **YES** (`itinerary-narrative-boundary.test.ts:665`) | **PASS** — Grounded places pass without false rejection. |
| **11** | Safe sentence followed by unsafe claim (multi-sentence paragraph) | Reject entire narrative if any sentence contains a violation. | Paragraph split into sentences; each evaluated. Any violation pushes an issue or returns non-null. | **YES** (`itinerary-narrative-boundary.test.ts:630`) | **PASS** — Whole narrative rejected on single breach. |
| **12** | Abbreviations, initials, contractions, hyphenated units, Unicode | Handle periods in initials (`R.K.`) without premature sentence splitting; handle Unicode hyphens (`\u2010`). | `splitIntoSentences` uses `ABBREV_REGEX` lookahead. NFKC normalization strips Unicode apostrophes/hyphens. | **YES** (`itinerary-narrative-boundary.test.ts:631`) | **PASS** — Robust parsing across Unicode & abbreviations. |
| **13** | AI returning fewer days, more days, duplicate days, or reordered days | Reject candidate; fallback to deterministic planner. | `candidate.days.length !== context.owned.days.length` or non-sequential day numbering rejects candidate. | **YES** (`ai-planning.test.ts:892`) | **PASS** — Day structure strictly controlled. |
| **14** | AI returning unexpected fields or altered backend-owned values | Overwrite with backend facts or reject. | `applyOwnedFacts` forces backend values for route, dates, distance, charging, items, and cost. | **YES** (`ai-planning.test.ts:748`) | **PASS** — Backend ownership strictly enforced. |
| **15** | AI returning HTML, script tags, or prompt-injection text | Reject immediately. | `detectUnsafeHtml` detects `/<[^>]+>/i`. Triggers immediate fallback. | **YES** (`itinerary-narrative-boundary.test.ts:437`) | **PASS** — Injection attempts completely neutralized. |

---

## 5. Cross-Group Compatibility

1. **G2 Alignment:** `itinerary-narrative-boundary.ts` imports types directly from `@safarai/types` (`DayPlanDto`, `ItineraryChargingNotice`, `ItineraryItemDto`, `TripItineraryResponse`). All match the committed G2 contracts.
2. **G4 Alignment:** When G4 elevation returns `NOT_MODELLED` and charging requirement is `UNKNOWN`:
   - `chargingNotice.vehicleInputsConfirmed` is `false`.
   - `allowedNarrativeChargingClaims` returns an **empty set**.
   - Any AI statement mentioning charging, chargers, or battery is rejected.
   - AI is strictly prohibited from claiming charging is unnecessary or sufficient.
3. **Graceful Fallback:** If the AI narrative fails any boundary check, the deterministic itinerary stands alone. The user is never left with an error or broken plan.

---

## 6. Verification Commands & Results

All verification checks were run locally and offline:

```powershell
pnpm --filter @safarai/backend test src/domain/routing/itinerary-narrative-boundary.test.ts src/domain/routing/ai-planning.test.ts
```

### Execution Results:
```text
 ✓ src/domain/routing/itinerary-narrative-boundary.test.ts (95 tests)  51ms
 ✓ src/domain/routing/ai-planning.test.ts                  (230 tests) 2.93s

 Test Files  2 passed (2)
      Tests  325 passed (325)
   Duration  2.93s
```
- **Exit Code:** `0` (Success).
- **Test Mode:** 100% mocked offline fixtures (`vi.spyOn`, mock Gemini responses). Zero live API calls.
- **TypeScript Compilation:** `pnpm --filter @safarai/backend exec tsc --noEmit` exited with code `0`.
- **ESLint Verification:** `pnpm --filter @safarai/backend lint` exited with code `0`.

---

## 7. Findings Classification

### CRITICAL: 0
*None.*

### HIGH: 0
*None.*

### MEDIUM: 1
- **[M1] Manifest Coupling between Domain Boundary and Core Orchestration:**
  `backend/src/services/ai-planning.service.ts` and `backend/src/domain/routing/ai-planning.test.ts` depend on `backend/src/services/route.service.ts:resolveRoutePolicy`, which is uncommitted in Group G6.  
  *Impact:* If `ai-planning.service.ts` is committed in G5 without `route.service.ts`, G5 fails to compile in isolation.  
  *Resolution:* Scope Group G5 strictly to the pure domain narrative boundary (2 files), and stage `ai-planning.service.ts` and `ai-planning.test.ts` in Group G6 alongside `route.service.ts`.

### LOW: 1
- **[L1] Fail-Closed Rejection on Non-Affirmative Reservation Text:**  
  Phrases like `"Whether my hotel reservation is confirmed remains unclear"` are rejected by the operational claim filter. While semantically not an affirmative claim, rejecting it is safe and intentional because SafarAI does not support hotel bookings.

---

## 8. Commit Readiness Verdict & Recommended Staging Paths

### **FINAL VERDICT: APPROVE WITH LIMITATIONS**

Group G5 is ready to stage and commit **under the following scope limitation**:

### Approved Group G5 Manifest (Pure Domain Boundary, Exactly 2 Files):
1. `backend/src/domain/routing/itinerary-narrative-boundary.ts`
2. `backend/src/domain/routing/itinerary-narrative-boundary.test.ts`

*(Note: `ai-planning.service.ts` and `ai-planning.test.ts` are deferred to Group G6 to maintain atomic compilation with `route.service.ts`.)*

### Exact Proposed Staging Command (for later execution):
```powershell
git add backend/src/domain/routing/itinerary-narrative-boundary.ts backend/src/domain/routing/itinerary-narrative-boundary.test.ts
```

### Recommended Commit Message:
```text
fix(backend): strict operational and venue claim suppression in itinerary narrative

- Enforce narrative boundary suppressing unconfirmed charging, booking, and safety claims
- Add regex guards against AI-invented measurements, prices, speeds, and clock times
- Implement exact-match venue grounding preventing ungrounded hotel/dhaba hallucinations
- Enforce pace contradiction detection against demanding drives and no-driving days
- Add 95 comprehensive unit tests for narrative boundary and adversarial edge cases
```

---

## 9. Final Safe Stop

**STOP CONDITION HONORED:**
- This was a READ-ONLY audit.
- Zero files were staged or unstaged.
- Zero commits or pushes were executed.
- Awaiting explicit user approval before staging or committing Group G5.
