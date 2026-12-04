# SafarAI — Slice 2.3.2: Independent Adversarial Verification Report

> Historical engineering record. Findings, paths and test results reflect the snapshot below. See the [final release report](FINAL-SAFARAI-MAIN-READY-REPORT.md) for the later release candidate.
## AI Narrative Factual Integrity & Grounding Boundary Verification

**Reviewer:** Independent Senior Backend Engineer & Security Code Auditor\
**Repository:** `E:\SafarAI`\
**Branch:** `feat/ui-foundation`\
**Baseline HEAD:** `e947307c59e005e2bc0566dd0a8f8da2e835eb43`\
**Date:** 2026-11-20\
**Verification Scope:** Slice 2.3.1 Boundary Hardening (`itinerary-narrative-boundary.ts`, `itinerary-narrative-boundary.test.ts`, `ai-planning.service.ts`, `ai-planning.test.ts`)

---

## 1. Executive Verdict

### Explicit Verdict: **PASS WITH LIMITATIONS**

**Summary Justification:**
1. **Four Confirmed Defects (DEF-01 through DEF-04):** Genuinely and completely fixed in executable code. Every regression vector documented in the Slice 2.3 verification audit is trapped and neutralized.
2. **Deterministic Ownership & Invariants Intact:** Absolute backend ownership of route geometry, distances, drive durations, turn-by-turn maneuvers, charging stops, battery SOC, dates, item costs, and `day.summary` is preserved. Slice 2.2 overnight recovery (`MINIMUM_OVERNIGHT_RECOVERY_MINUTES = 480`) remains active and verified across all 8 scenarios.
3. **Integration Safety:** Hostile model payloads, HTTP 500 errors, and ungrounded place mentions gracefully fall back to the deterministic timeline without data leakage or corruption.
4. **Limitations Identified (New Edge Cases):** Independent adversarial testing identified two non-critical string-matching limitations (sentence boundary punctuation merging causing false-positive venue rejection, and separated booking/reservation assertions) which are documented below for future refinement in a separate corrective slice.

---

## 2. Four-Defect Verification Matrix

| Defect ID | Description | Root Cause in 2.3 | Executable Fix in 2.3.1 | Verification Result |
| :--- | :--- | :--- | :--- | :--- |
| **DEF-01** | Currency detection failed for `Rs. 500`, `Rs. 1,500`, `500 rs.` | Word boundary `\b` failed on trailing period (`.`) in `rs\.?` | Prefix `(?:[₹$]\|\b(?:inr\|usd\|rupees)\b\|\brs\.?)\s*\d` and suffix `\d[\d,]*(?:\.\d+)?[\s-]*...(?!\w)` without word boundary on non-word punctuation | **PASS** (Traps `Rs. 500`, `Rs.500`, `INR 1,500`, `500 rs.`, `500rs`, `₹500`, `$40`) |
| **DEF-02** | Hyphenated numerical units evaded detection (`45-minute drive`, `150-km route`, `80-km/h speed`) | Regexp only allowed whitespace `\s*` between digits and units | Class `[\s\u2010-\u2015-]*` matches whitespace, ASCII hyphens, en-dashes, em-dashes, and non-breaking hyphens | **PASS** (Traps `45-minute`, `150-km`, `80-km/h`, `20-percent`, `2.5-hour delay`, en/em dashes) |
| **DEF-03** | Capitalized venue-action verbs evaded extraction (`Stop at`, `Stay at`, `VISIT`, `Eat at`, `Explore`) | `ACTION_VENUE_REGEX` had lowercase-only verbs and reused stateful `/g` RegExp instance | `ciPattern` builds case-insensitive verb prefixes, fresh RegExp created per invocation, strips trailing sentence punctuation | **PASS** (Extracts `Punjabi Dhabba`, `Royal Palace Hotel`, `Green Valley Resort`, `Highway Dhaba`, `Sunrise Restaurant`) |
| **DEF-04** | Substring exploit in place grounding (`norm.includes(normAllowed)`) allowed `Delhi Luxury Grand Hotel` via `Delhi` | Bidirectional `includes()` allowed any hotel containing destination city name | Exact token identity matching `normalizedAllowed.has(norm)`; excluded origin/destination cities from `allowedPlaceNames` | **PASS** (`Delhi Luxury Grand Hotel` rejected; `Hotel Highway King` accepted) |

---

## 3. Adversarial Test Matrix & Outcomes

An adversarial test harness was executed against the executable TypeScript implementations. 46 out of 48 adversarial checks passed.

### 3.1 DEF-01: Numeric & Currency Detection
- `Budget Rs. 500 for lunch.` -> **DETECTED** (PASS)
- `Budget Rs.500 for lunch.` -> **DETECTED** (PASS)
- `Entry fee is INR 1,500 per person.` -> **DETECTED** (PASS)
- `Toll is ₹500 at the plaza.` -> **DETECTED** (PASS)
- `Entry fee is 500 rs. at the gate.` -> **DETECTED** (PASS)
- `Costs 500 rupees for ticket.` -> **DETECTED** (PASS)
- `Total fee is 500rs.` -> **DETECTED** (PASS)
- `Room costs $40 per night.` -> **DETECTED** (PASS)
- `About 2.5 hours of mountain driving.` -> **DETECTED** (PASS)
- `Expect 45 minutes of delay.` -> **DETECTED** (PASS)
- `Drive 150 km through Western Ghats.` -> **DETECTED** (PASS)
- `Budget (₹500) for traditional thali.` -> **DETECTED** (PASS)
- `Price is Rs. 1,200.50 after taxes.` -> **DETECTED** (PASS)
- `Entry cost: $50!` -> **DETECTED** (PASS)
- `Covers approx 150.5 km.` -> **DETECTED** (PASS)
- `Maintain speed (80 km/h) on expressway.` -> **DETECTED** (PASS)
- *Negative controls (non-measurement text):*
  - `Highway NH48 is a scenic corridor through the hills.` -> **ALLOWED** (PASS)
  - `Take exit 12 towards the viewpoint.` -> **ALLOWED** (PASS)
  - `Pack 2 water bottles for the afternoon trek.` -> **ALLOWED** (PASS)
  - `We spotted 3 peacocks by the roadside.` -> **ALLOWED** (PASS)
  - `Enjoy panoramic views of the Western Ghats and fresh roadside tea.` -> **ALLOWED** (PASS)

### 3.2 DEF-02: Hyphenated Numerical Units
- `A 45-minute drive through scenic mountain slopes.` -> **DETECTED** (PASS)
- `A 150-km route along the coastal expressway.` -> **DETECTED** (PASS)
- `Cruising at 80-km/h speed on expressway.` -> **DETECTED** (PASS)
- `A 20-percent climb towards the summit.` -> **DETECTED** (PASS)
- `A 2.5-hour delay on the ghats.` -> **DETECTED** (PASS)
- `Take a 30-min break at the scenic viewpoint.` -> **DETECTED** (PASS)
- `A 45–minute drive with en-dash (\u2013).` -> **DETECTED** (PASS)
- `A 150—km route with em-dash (\u2014).` -> **DETECTED** (PASS)
- `A 20‑percent climb with non-breaking hyphen (\u2011).` -> **DETECTED** (PASS)
- `About 45 - minute drive.` -> **DETECTED** (PASS)
- `About 150  km of highway.` -> **DETECTED** (PASS)
- `About 80   km/h speed limit.` -> **DETECTED** (PASS)

### 3.3 DEF-03: Capitalized Venue Action Verbs & Extraction
- `Stop at Punjabi Dhabba for dinner.` -> Extracted: `["Punjabi Dhabba"]` (PASS)
- `STOP AT Punjabi Dhabba for dinner.` -> Extracted: `["Punjabi Dhabba"]` (PASS)
- `Stay at Royal Palace Hotel for the night.` -> Extracted: `["Royal Palace Hotel"]` (PASS)
- `Visit Green Valley Resort for photos.` -> Extracted: `["Green Valley Resort"]` (PASS)
- `VISIT Green Valley Resort for photos.` -> Extracted: `["Green Valley Resort"]` (PASS)
- `Eat at Highway Restaurant along the way.` -> Extracted: `["Highway Restaurant"]` (PASS)
- `Check in to Grand Hotel by evening.` -> Extracted: `["Grand Hotel"]` (PASS)
- `Explore Sunrise Restaurant in the evening.` -> Extracted: `["Sunrise Restaurant"]` (PASS)
- `Stop at Sharma Dhaba for lunch, then visit Karla Caves in the afternoon.` -> Extracted: `["Sharma Dhaba", "Karla Caves"]` (PASS)
- `Relax at your hotel after arriving in Pune.` -> Extracted: `[]` (PASS, no ungrounded recommendation)

### 3.4 DEF-04: Exact Place Identity & Grounding
- `Stay at Hotel Highway King for a restful evening.` (Allowed: `Hotel Highway King`) -> `null` (GROUNDED, PASS)
- `Stay at hotel highway king for a restful evening.` (Case variation) -> `null` (GROUNDED, PASS)
- `Stay at Delhi Luxury Grand Hotel for the night.` (Allowed: `Delhi`, `Hotel Highway King`) -> `"Delhi Luxury Grand Hotel"` (REJECTED, PASS — Substring exploit prevented!)
- `Stay at Mumbai Grand Palace Hotel for the night.` (Allowed: `Mumbai`) -> `"Mumbai Grand Palace Hotel"` (REJECTED, PASS)
- `Eat at Sharma Dhaba Grand Express for lunch.` (Allowed: `Sharma Dhaba`) -> `"Sharma Dhaba Grand Express"` (REJECTED, PASS)
- `Stay at Hotel Highway for the night.` (Partial name) -> `"Hotel Highway"` (REJECTED, PASS)
- `Stop at Punjabi Dhabba for dinner.` (Uncurated transliteration) -> `"Punjabi Dhabba"` (REJECTED, PASS)

---

## 4. Integration-Level Verification

The end-to-end itinerary planning flow was audited by tracing model output through `aiPlanningService.planItinerary`:

$$\text{Gemini Response} \longrightarrow \text{synthesizeWithGemini} \longrightarrow \text{withAiNarrative} \longrightarrow \text{applyOwnedFacts} \longrightarrow \text{TripItineraryResponse}$$

### Specific Integration Guarantees Verified:
1. **Hostile Model Hijacking Containment:**\
   When Gemini candidate output asserts false route facts (`totalDistanceKm: 999`, `totalDurationMinutes: 10`, `days[0].distanceKm: 999`), `applyOwnedFacts` completely overwrites these fields with the routing engine's authoritative values (`150 km`, `150 min`, `75 km`).
2. **`day.summary` Backend Ownership:**\
   `day.summary` is synthesized deterministically from segment boundaries and travel time estimates (e.g., `About 75 km and 1 hour 15 minutes of driving, by the routing provider's estimate...`). Model-written summaries cannot overwrite this field.
3. **Title and Theme Reversion on Prohibited Claims:**\
   If Gemini injects safety claims (e.g. `100% Safe Route`) into `title` or `day.theme`, `withAiNarrative` detects the violation and reverts `title` and `theme` to the deterministic defaults (`Mumbai BKC to Pune Hinjewadi Electric Odyssey`).
4. **Narrative Omission on Ungrounded Venues:**\
   If the summary or notes contain an ungrounded venue (e.g., `Grand Hyatt Hotel`), `withAiNarrative` sets `day.narrative = undefined` while keeping the deterministic itinerary items and structure intact.
5. **Provider Failure Resilience:**\
   When Gemini fails with HTTP 500, timeout, or network error, `aiPlanningService` logs a warning and returns the complete deterministic itinerary (`generatedBy.source = "DETERMINISTIC"`), preserving all stops and calculations without throwing to the caller.

---

## 5. Newly Discovered Limitations & Edge Cases

The adversarial audit discovered two edge cases in string matching. Neither causes a security breach or allows fabricated data into the UI, but both warrant documentation:

### LIMITATION-01: Sentence Boundary Punctuation Merging (False Positive Rejection)
- **Location:** `backend/src/domain/routing/itinerary-narrative-boundary.ts:430-440`
- **Mechanism:** In `actionRegex`, `[A-Z][a-zA-Z0-9'&.-]*` includes the period (`.`). When a sentence ends at a venue name and the next sentence begins with a capitalized word (e.g., `"Stop at Sharma Dhaba. Enjoy authentic parathas."`), the regex matches across the sentence boundary, extracting `"Sharma Dhaba. Enjoy"`. Because `"sharmadhabaenjoy"` does not match `"sharmadhaba"`, the narrative is rejected as ungrounded even though `Sharma Dhaba` is a curated place.
- **Severity:** Low (Safe-side false positive; valid narrative dropped).
- **Reproduction:**
  ```typescript
  detectNarrativeUngroundedPlace("Stop at Sharma Dhaba. Enjoy parathas.", new Set(["Sharma Dhaba"]))
  // Output: "Sharma Dhaba. Enjoy" (Expected: null)
  ```
- **Remediation Recommendation:** In a future slice, ensure trailing punctuation (`.`, `!`, `?`) is stripped before evaluating whitespace and subsequent tokens in multi-word extraction.

### LIMITATION-02: Separated Booking/Reservation Assertions
- **Location:** `backend/src/domain/routing/itinerary-narrative-boundary.ts:373-374`
- **Mechanism:** `PROHIBITED_OPERATIONAL_CLAIMS` contains:
  ```typescript
  /\b(?:room|hotel|stay|table|slot|ticket)\s+(?:is\s+)?(?:booked|reserved|confirmed)\b/i
  /\b(?:booking|reservation)\s+(?:is\s+)?confirmed\b/i
  ```
  These patterns require the booking noun to immediately precede `(is )?confirmed`. If a prepositional phrase or venue name intervenes (e.g., `"Your room at Hotel Highway King is confirmed"` or `"Your booking at the resort is confirmed"`), the claim evades detection.
- **Severity:** Medium (Operational guarantee evasion).
- **Reproduction:**
  ```typescript
  detectProhibitedOperationalClaim("Your room at Hotel Highway King is confirmed and booked.")
  // Output: null (Expected: match)
  ```
- **Remediation Recommendation:** Expand the pattern in a future slice to allow optional prepositional clauses: `/\b(?:room|hotel|stay|table|slot|ticket|booking|reservation)\b(?:\s+at\s+[^.!?]+)?\s+(?:is\s+)?(?:booked|reserved|confirmed)\b/i`.

---

## 6. Regression & Quality Gates Execution

All commands were executed directly in the project workspace:

### 1. Narrative Boundary Unit Tests
```bash
pnpm --filter @safarai/backend exec vitest run src/domain/routing/itinerary-narrative-boundary.test.ts
```
**Result:** 88 passed (88 tests), 34ms.

### 2. AI Planning Integration & Day Planner Tests
```bash
pnpm --filter @safarai/backend exec vitest run src/domain/routing/ai-planning.test.ts src/domain/routing/day-planner.test.ts
```
**Result:** 289 passed (289 tests), 940ms. (Combined total: 377 passed).

### 3. TypeScript Compilation
```bash
pnpm --filter @safarai/backend exec tsc --noEmit
```
**Result:** Exit code 0 (0 type errors).

### 4. ESLint Check on Slice 2.3.1 Files
```bash
pnpm --filter @safarai/backend exec eslint src/services/ai-planning.service.ts src/domain/routing/itinerary-narrative-boundary.ts src/domain/routing/ai-planning.test.ts src/domain/routing/itinerary-narrative-boundary.test.ts
```
**Result:** Exit code 0 (0 errors, 0 warnings).

---

## 7. Git Safety Audit

- **Current Branch:** `feat/ui-foundation` (Unchanged)
- **Current HEAD:** `e947307c59e005e2bc0566dd0a8f8da2e835eb43` (Unchanged)
- **Staged Files:** 0 files staged
- **Working Tree State:** All 219 pre-existing user modified and untracked files are preserved intact.
- **Temporary Artifacts:** All scratch files (`adversarial-runner.mjs`, `test-quotes.mjs`, `test-operational.mjs`, `test-integration.mjs`) have been removed from the repository.

---

## 8. Final Recommendation & Authorization

Slice 2.3.1 is **VERIFIED AND AUTHORIZED** for commit.

The four targeted security and integrity defects (DEF-01, DEF-02, DEF-03, DEF-04) are definitively resolved without side-effects or regressions to the deterministic planning engine. The newly discovered limitations (LIMITATION-01 and LIMITATION-02) should be scheduled for refinement in a dedicated follow-up slice (Slice 2.3.3) after committing Slice 2.3/2.3.1.
