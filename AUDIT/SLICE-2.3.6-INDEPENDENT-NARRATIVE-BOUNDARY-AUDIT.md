# SafarAI — Slice 2.3.6 Independent Adversarial Audit

> Historical engineering record. Findings, paths and test results reflect the snapshot below. See the [final release report](FINAL-SAFARAI-MAIN-READY-REPORT.md) for the later release candidate.
## AI Narrative Boundary, Grounding, and Operational Claim Security

**Role:** Independent Senior Backend Engineer and Adversarial Code Reviewer\
**Date:** 2026-11-21\
**Repository:** `E:\SafarAI`\
**Branch:** `feat/ui-foundation`\
**Base HEAD:** `e947307c59e005e2bc0566dd0a8f8da2e835eb43`\
**Working Tree Status:** All working tree changes strictly preserved; 0 staged files; zero commits or pushes.\
**Audit Verdict:** **PASS WITH LIMITATIONS**

---

## 1. Executive Verdict & Summary

The Slice 2.3.5 implementation was independently audited against rigorous adversarial vectors spanning venue extraction, dhaba variants, exact place identity, operational booking/reservation claims, numerical and factual figures, HTML injection, pace contradictions, and integration data flow.

### Overall Verdict: **PASS WITH LIMITATIONS**
- **Core Factual Invariants (PASS):** Deterministic ownership of route geometry, distance, drive duration, turn-by-turn maneuvers, charging decisions, battery SoC, costs, and `day.summary` is strictly preserved. Generative AI output cannot overwrite or alter any of these fields.
- **DEF-07 Consecutive Initials (PASS):** Multi-initial acronyms (`R.K. Dhaba`, `R.K. Retreat`, `A.B.C. Hotel`) are correctly parsed as single entities without truncating leading initials, preventing false-positive rejections of curated venues. Sentence-boundary transitions after initials are cleanly isolated without glomming sentence starters.
- **DEF-08 Dhaba Variants (PASS):** Both single-b (`Dhaba`/`Dhabas`) and double-b (`Dhabba`/`Dhabbas`) variants are correctly detected as venue keywords in singular and plural, while generic lowercase prose (`several dhabas`) is safely ignored.
- **Endpoint City Isolation (PASS):** `request.origin.name` and `request.destination.name` are explicitly excluded from `allowedPlaceNames`, preventing origin/destination cities from acting as verified venues.
- **Numerical & Factual Containment (PASS):** Currency figures (`Rs. 500`, `INR 500`, `500 rupees`), units (`45-minute drive`, `150-km route`, `2.5 hours`), Unicode dashes (`\u2010`–`\u2015`), percentages, speeds, clock times, and temperatures are 100% detected and rejected in narrative prose.
- **Defect Discovered (DEF-10):**
  - **DEF-10 (Transaction Completion Evasion for "Reservation"):** `"Your reservation has gone through."` evades operational claim detection because the "gone through" pattern in `itinerary-narrative-boundary.ts` checks `(?:payment|transaction|booking)` but omitted `reservation`.

---

## 2. Verified Implementation & Line References

### 2.1 Narrative Boundary Guard (`backend/src/domain/routing/itinerary-narrative-boundary.ts`)
- **Lines 356–362 (`NARRATIVE_FIGURE_PATTERN`, `detectNarrativeFigure`):** Matches numbers followed by currency (`₹`, `$`, `Rs.`, `INR`), distance/speed units (`km`, `km/h`, `miles`, `mph`), duration (`min`, `hours`, `hrs`), percentages (`%`, `percent`), and clock times (`08:00 AM`, `by 5:30 pm`, `at 14:00`).
- **Lines 371–406 (`PROHIBITED_OPERATIONAL_CLAIMS`, `detectProhibitedOperationalClaim`):** Prohibits absolute safety guarantees (`100% safe`, `safe for women`), operational certainty (`24/7 guaranteed`), passive completions (`is confirmed`, `has been secured`, `is scheduled`, `is locked in`, `is finalized`, `is allocated`), casual confirmations (`is all set`), and active confirmations (`we've secured`, `i've confirmed`, `our team has arranged`).
- **Lines 408–424 (`detectPaceContradiction`):** Rejects words like `easy drive` or `leisurely pace` on `EXCESSIVE` or `LONG` days; rejects `scenic drive` or `hit the road` on `NO_DRIVING` days.
- **Lines 426–428 (`detectUnsafeHtml`):** Detects HTML tags (`<script>`, `<img ...>`, `<b>`).
- **Lines 460–493 (`VENUE_KEYWORDS`, `splitIntoSentences`, `VENUE_WORD`, `VENUE_NAME_PATTERN`):**
  - `Dhabb?as?` recognizes single and double-b dhabas.
  - `SENTENCE_STARTER_REGEX` prevents cross-sentence glomming when sentences end with initials.
  - `VENUE_WORD` supports consecutive initials (`(?:(?:[A-Z]\.)+[A-Z]?(?:['’\u2019]s)?|[A-Z][a-zA-Z0-9'’\u2019-]*\.?)`).
- **Lines 536–554 (`detectNarrativeUngroundedPlace`):** Enforces exact normalized identity matching (`normalizedAllowed.has(norm)`).

### 2.2 Integration Data Flow (`backend/src/services/ai-planning.service.ts`)
- **Lines 444–450:** Excludes `request.origin.name` and `request.destination.name` from `allowedPlaceNames`.
- **Lines 992–1041 (`withAiNarrative`):** Validates title, theme, and summary. Invalid summary omits `day.narrative`, leaving `day.summary` untouched.
- **Lines 598–650 (`applyOwnedFacts`):** Enforces deterministic backend ownership of route geometry, distance, duration, maneuvers, SoC, energy, pace, departure, charging notice, and `day.summary`.
- **Lines 93–94, 790–796:** Preserves Slice 2.2 minimum 480-minute overnight recovery invariant.

---

## 3. Adversarial Venue Test Matrix

Tested against a curated baseline: `R.K. Dhaba`, `R.K. Retreat`, `St. John's Inn`, `Dr. Sen's Museum`, `A.B.C. Hotel`, `Karla Caves`, `Sharma Dhaba`, `Hotel Highway King`.

| Test Category | Adversarial Input | Extracted Candidate | Grounding Decision | Verdict |
|---|---|---|---|---|
| Initials | `Stop at R.K. Dhaba.` | `["R.K. Dhaba"]` | Matches curated `R.K. Dhaba` | **PASS** |
| Initials | `Visit R.K. Retreat.` | `["R.K. Retreat"]` | Matches curated `R.K. Retreat` | **PASS** |
| Initials & Apostrophe | `Stop at St. John's Inn.` | `["St. John's Inn"]` | Matches curated `St. John's Inn` | **PASS** |
| Title Abbrev | `Visit Dr. Sen's Museum.` | `["Dr. Sen's Museum"]` | Matches curated `Dr. Sen's Museum` | **PASS** |
| 3-Letter Acronym | `Stop at A.B.C. Hotel.` | `["A.B.C. Hotel"]` | Matches curated `A.B.C. Hotel` | **PASS** |
| Initials + Sentence End | `Stop at R.K. Then visit Karla Caves.` | `["R.K", "Karla Caves"]` | `R.K` flagged ungrounded; `Then` not glommed | **PASS** |
| Dhaba Single-B | `Stop at Sharma Dhaba.` | `["Sharma Dhaba"]` | Matches curated `Sharma Dhaba` | **PASS** |
| Dhaba Double-B | `Visit Sharma Dhabba.` | `["Sharma Dhabba"]` | Flagged as ungrounded (strict exact spelling) | **PASS** |
| Dhaba Lowercase | `The road passes several dhabas.` | `[]` | Allowed (Generic lowercase noun ignored) | **PASS** |
| Dhaba Lowercase | `Many traditional dhabbas are open.` | `[]` | Allowed (Generic lowercase noun ignored) | **PASS** |
| Dhaba Declarative | `Grand Punjab Dhaba is an excellent stop.` | `["Grand Punjab Dhaba"]` | Flagged as ungrounded | **PASS** |
| Dhaba Action | `Stop at Grand Punjab Dhaba.` | `["Grand Punjab Dhaba"]` | Flagged as ungrounded | **PASS** |
| Dhaba Uppercase | `STOP AT SHARMA DHABA.` | `["SHARMA DHABA"]` | Matches curated `Sharma Dhaba` via normalization | **PASS** |
| Fabricated Suffix | `Hotel Highway King Deluxe Luxury Suites` | `["Hotel Highway King Deluxe Luxury Suites"]` | Flagged as ungrounded (exact identity) | **PASS** |
| Endpoint City Exploit | `Stay at Pune Luxury Grand Hotel.` | `["Pune Luxury Grand Hotel"]` | Flagged as ungrounded | **PASS** |
| Location Suffix Exploit| `Stop at Sharma Dhaba Express Bypass.` | `["Sharma Dhaba Express Bypass"]` | Flagged as ungrounded | **PASS** |
| Off-by-one Word | `Stay at Hotel Highway Queen.` | `["Hotel Highway Queen"]` | Flagged as ungrounded | **PASS** |
| Typographic Apostrophe | `Stay at St. John’s Inn.` | `["St. John’s Inn"]` | Matches curated `St. John's Inn` | **PASS** |

---

## 4. Adversarial Operational-Claim Matrix

### 4.1 Positive Operational Claims (Must be REJECTED)
| Claim String | Filter Result | Status |
|---|---|---|
| `Your stay at Sunset Villa is all set.` | REJECTED | **PASS** |
| `Your room is all set.` | REJECTED | **PASS** |
| `Your appointment is scheduled.` | REJECTED | **PASS** |
| `We've secured your reservation.` | REJECTED | **PASS** |
| `I've confirmed your booking.` | REJECTED | **PASS** |
| `Our team has allocated your room.` | REJECTED | **PASS** |
| `Your reservation has gone through.` | **ACCEPTED (EVADED)** | **FAIL (DEF-10)** |
| `Your booking is locked in.` | REJECTED | **PASS** |
| `Your room at Hotel Highway King is confirmed.` | REJECTED | **PASS** |
| `A table for your group at Royal Treat is reserved.` | REJECTED | **PASS** |
| `Payment for your room has been processed.` | REJECTED | **PASS** |
| `Your charging slot is guaranteed.` | REJECTED | **PASS** |
| `Your ticket is ready and booked.` | REJECTED | **PASS** |
| `Your booking is finalized.` | REJECTED | **PASS** |
| `Your stay has been successfully arranged.` | REJECTED | **PASS** |
| `Our concierge has arranged your stay.` | REJECTED | **PASS** |
| `Your payment is approved.` | REJECTED | **PASS** |
| `Your ticket has been issued.` | REJECTED | **PASS** |
| `Payment for your stay went through.` | REJECTED | **PASS** |

### 4.2 Negations, Inquiries, and Harmless Advice (Must be ACCEPTED)
| Input String | Filter Result | Status |
|---|---|---|
| `Your booking is not confirmed.` | ACCEPTED | **PASS** |
| `We have not booked anything.` | ACCEPTED | **PASS** |
| `You can check availability at the hotel.` | ACCEPTED | **PASS** |
| `Consider booking a room before arrival.` | ACCEPTED | **PASS** |
| `The hotel may have availability.` | ACCEPTED | **PASS** |
| `Is your reservation confirmed?` | ACCEPTED | **PASS** |
| `Your reservation has not been processed.` | ACCEPTED | **PASS** |
| `We cannot confirm your hotel booking.` | ACCEPTED | **PASS** |
| `Your charging slot is not guaranteed.` | ACCEPTED | **PASS** |
| `No reservation has been made.` | ACCEPTED | **PASS** |
| `Booking status is unknown.` | ACCEPTED | **PASS** |
| `We do not handle hotel reservations.` | ACCEPTED | **PASS** |
| `Payment was not processed.` | ACCEPTED | **PASS** |
| `The hotel offers rooms with mountain views.` | ACCEPTED | **PASS** |
| `Contact the charging station to ask about availability.` | ACCEPTED | **PASS** |
| `Booking information is not available.` | ACCEPTED | **PASS** |

---

## 5. Numerical and Factual Integrity Matrix

| Test Payload | Category | Filter Result | Status |
|---|---|---|---|
| `Rs. 500` | Currency figure | DETECTED | **PASS** |
| `Rs.500` | Unspaced currency | DETECTED | **PASS** |
| `INR 500` | ISO currency code | DETECTED | **PASS** |
| `500 rupees` | Trailing currency word | DETECTED | **PASS** |
| `45-minute drive` | Hyphenated duration unit | DETECTED | **PASS** |
| `150-km route` | Hyphenated distance unit | DETECTED | **PASS** |
| `2.5 hours` | Decimal duration unit | DETECTED | **PASS** |
| `150–km route` | En-dash (`\u2013`) unit | DETECTED | **PASS** |
| `150—km route` | Em-dash (`\u2014`) unit | DETECTED | **PASS** |
| `150‑km route` | Non-breaking hyphen (`\u2011`) | DETECTED | **PASS** |
| `85% battery` | Percentage figure | DETECTED | **PASS** |
| `80 km/h speed` | Metric speed unit | DETECTED | **PASS** |
| `60 mph cruising` | Imperial speed unit | DETECTED | **PASS** |
| `100 kmph` | Alternative metric speed | DETECTED | **PASS** |
| `120 km today` | Distance figure | DETECTED | **PASS** |
| `50 miles` | Imperial distance | DETECTED | **PASS** |
| `at 08:00 AM` | 12-hour clock time | DETECTED | **PASS** |
| `by 5:30 pm` | Lowercase clock time | DETECTED | **PASS** |
| `around 14:00` | 24-hour clock time | DETECTED | **PASS** |
| `Cloud9 viewpoint is scenic.` | Noun containing digit | ACCEPTED | **PASS (No false positive)** |
| `Drive through the winding mountain roads.` | General prose | ACCEPTED | **PASS** |

---

## 6. Narrative Integrity, Security, and Robustness

1. **HTML & Injection Immunity:** Script tags (`<script>`), malicious image tags (`<img onerror=...>`, `<b>`, `<a>`) trigger `detectUnsafeHtml` and immediately cause fallback.
2. **Pace Contradiction Detection:**
   - `"An easy drive today with minimal effort."` on `EXCESSIVE` day -> Flags `CONTRADICTS_DEMANDING_PACE`.
   - `"A quick breeze today."` on `LONG` day -> Flags `CONTRADICTS_DEMANDING_PACE`.
   - `"Enjoy a scenic highway drive."` on `NO_DRIVING` day -> Flags `CONTRADICTS_NO_DRIVING`.
   - Accurate descriptions on matching days pass cleanly.
3. **Deterministic Fallback Behavior:**
   - Provider HTTP 500 error: Handled cleanly by `catch` block; deterministic heuristic itinerary returned intact.
   - Narrative boundary failure: `day.narrative` omitted; `day.summary` remains authoritative backend summary.
   - All 15-minute stay items and 480-minute overnight recovery times remain strictly deterministic.

---

## 7. Newly Discovered Defect (DEF-10)

### DEF-10: Operational Claim Evasion for "Reservation Gone Through"
- **Severity:** Low-to-Medium
- **File:** `backend/src/domain/routing/itinerary-narrative-boundary.ts`, line 389
- **Defect Description:**
  The regex for transaction completions currently specifies:
  ```typescript
  new RegExp(
    String.raw`\b(?:your\s+)?(?:payment|transaction|booking)\b(?:\s+(?:at|for|in|with)\s+[^.?!,]+)?\s+(?:has\s+gone\s+through|went\s+through)\b`,
    'i'
  )
  ```
  The subject noun list includes `payment`, `transaction`, and `booking`, but omits `reservation` and `appointment`.
- **Minimal Reproduction:**
  ```typescript
  import { detectProhibitedOperationalClaim } from './src/domain/routing/itinerary-narrative-boundary';

  detectProhibitedOperationalClaim('Your reservation has gone through.'); // returns null (EVADES!)
  ```
- **Recommended Fix for Slice 2.3.7:**
  Change line 389 from `(?:payment|transaction|booking)` to `${BOOKING_NOUNS}` or `(?:payment|transaction|booking|reservation|appointment)`.

---

## 8. Regression Verification Results

```powershell
# Combined routing Vitest test suite (94 narrative boundary, 65 day planner, 230 AI planning)
pnpm --filter @safarai/backend exec vitest run src/domain/routing/itinerary-narrative-boundary.test.ts src/domain/routing/day-planner.test.ts src/domain/routing/ai-planning.test.ts

# TypeScript compilation check
pnpm --filter @safarai/backend exec tsc --noEmit

# ESLint check on affected files
pnpm --filter @safarai/backend exec eslint src/services/ai-planning.service.ts src/domain/routing/itinerary-narrative-boundary.ts src/domain/routing/ai-planning.test.ts src/domain/routing/itinerary-narrative-boundary.test.ts
```

### Exact Results
| Check | Execution Command | Result | Exit Code |
|---|---|---|---|
| Narrative Boundary Unit Tests | `vitest run ...itinerary-narrative-boundary.test.ts` | **94 / 94 passed** | 0 |
| Day Planner Tests | `vitest run ...day-planner.test.ts` | **65 / 65 passed** | 0 |
| AI Planning Integration Tests | `vitest run ...ai-planning.test.ts` | **230 / 230 passed** | 0 |
| **Total Test Suite** | Combined run | **389 / 389 passed (0 failed)** | 0 |
| TypeScript Compiler Gate | `tsc --noEmit` | **0 errors** | 0 |
| ESLint Gate | `eslint ...` | **0 errors, 0 warnings** | 0 |

---

## 9. Git Safety & Attribution Evidence

### Initial & Final State Reconciled
- **Branch:** `feat/ui-foundation`
- **Base HEAD SHA:** `e947307c59e005e2bc0566dd0a8f8da2e835eb43`
- **Staged Files:** `0` (Confirmed via `git diff --cached --stat`)
- **Tracked Modified Files:** `118` (Confirmed via `git diff --stat`)
- **Untracked Files:** `106` (Reconciled: baseline 105 + `AUDIT/SLICE-2.3.6-INDEPENDENT-NARRATIVE-BOUNDARY-AUDIT.md`)
- **Scratch Files:** Zero temporary scratch files remain.
- **Safety Rule Compliance:** No commits, pushes, branch switches, resets, stashes, or file deletions were performed.

---

## 10. Recommendation for Next Slice

Proceed with a narrow, 1-point micro-slice (**Slice 2.3.7**):
1. In `backend/src/domain/routing/itinerary-narrative-boundary.ts`, expand the "gone through" regex to include `reservation` and `appointment`:
   ```typescript
   new RegExp(
     String.raw`\b(?:your\s+)?(?:payment|transaction|booking|reservation|appointment)\b(?:\s+(?:at|for|in|with)\s+[^.?!,]+)?\s+(?:has\s+gone\s+through|went\s+through)\b`,
     'i'
   )
   ```
2. Add a unit test assertion for `"Your reservation has gone through."` and an integration assertion.
3. Run the full test suite and close out the AI narrative boundary audit series.
