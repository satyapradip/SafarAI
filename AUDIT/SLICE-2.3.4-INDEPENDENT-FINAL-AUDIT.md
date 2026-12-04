# SafarAI — Slice 2.3.4 Independent Final Audit

> Historical engineering record. Findings, paths and test results reflect the snapshot below. See the [final release report](FINAL-SAFARAI-MAIN-READY-REPORT.md) for the later release candidate.
## Adversarial Verification & Release Readiness Audit of AI Narrative Boundary

**Role:** Independent Senior Backend Engineer and Adversarial Code Reviewer\
**Date:** 2026-11-21\
**Repository:** `E:\SafarAI`\
**Branch:** `feat/ui-foundation`\
**Base HEAD:** `e947307c59e005e2bc0566dd0a8f8da2e835eb43`\
**Working Tree Status:** All working tree changes strictly preserved; 0 staged files; no commits or pushes.\
**Audit Verdict:** **PASS WITH LIMITATIONS**

---

## 1. Executive Verdict & Summary

The Slice 2.3.3 implementation was independently audited using adversarial test payloads across venue extraction, orthographic variations, operational booking claims, negation/uncertainty controls, full-pipeline synthesis, and regression gates.

### Overall Verdict: **PASS WITH LIMITATIONS**
- **Core Architecture & Invariants (PASS):** Deterministic fact ownership (route geometry, distances, durations, charging stops, SoC, costs, and `day.summary`) is 100% enforced and cannot be overwritten by LLM output. The fail-closed fallback to deterministic heuristic itineraries functions flawlessly when narratives violate boundary rules or when Gemini fails. All 383 test cases in the test suite pass, and static analysis (TypeScript `tsc --noEmit` and ESLint) is clean.
- **Slice 2.2 Invariant (PASS):** The 480-minute minimum overnight recovery window between day arrivals and subsequent departures remains completely intact.
- **Limitations Discovered (3 Newly Identified Defects):**
  1. **DEF-07 (Adjacent Initials Truncation/Evasion):** `VENUE_WORD` and `VENUE_NAME_PATTERN` do not support adjacent dot-separated initials without whitespace (e.g. `R.K. Dhaba`, `R.K. Retreat`). An uncurated `R.K. Dhaba` evades extraction when introduced with an action prefix, and a curated `R.K. Retreat` has `R.` dropped to extract `K. Retreat`, causing a false-positive rejection of a valid curated venue.
  2. **DEF-08 (Single-B Dhaba Suffix Omission):** `VENUE_KEYWORDS` defines `Dhabbas?` with two `b`s (`Dhabba` / `Dhabbas`), omitting the standard Indian spelling `Dhaba` (single `b`). Ungrounded dhabas mentioned without action prefixes (e.g., `"Grand Punjab Dhaba is an excellent stop."`) fail suffix detection and evade grounding.
  3. **DEF-09 (Colloquial & Contraction Booking Claim Evasions):** `"Your stay at Sunset Villa is all set."` and `"Your room is all set."` evade detection because `all set` was documented in the 2.3.3 report but omitted from `PROHIBITED_OPERATIONAL_CLAIMS`. Furthermore, `"Your appointment is scheduled."` (`scheduled` missing) and `"We've secured your reservation."` (missing contraction `we've` / `i've`) evade operational claim filtering.

---

## 2. DEF-05: Sentence-Aware Venue Extraction Verification

### 2.1 Adversarial Test Matrix

| Adversarial Input | Extracted Venue Candidate | Grounding Behavior | Analysis / Verdict |
|---|---|---|---|
| `Stop at St. Mary's Church. Enjoy the surroundings.` | `["St. Mary's Church"]` | Matches curated `St. Mary's Church` | **PASS**: Sentence boundary honored; abbreviation `St.` preserved; `. Enjoy` not glommed. |
| `Visit Dr. Sen's Museum.` | `["Dr. Sen's Museum"]` | Matches curated `Dr. Sen's Museum` | **PASS**: Title abbreviation `Dr.` preserved; apostrophe preserved. |
| `Stop at R.K. Dhaba.` | `[]` | **Evades Grounding Check** | **FAIL (DEF-07)**: Adjacent initials `R.K.` fail `VENUE_WORD`; uncurated venue evades extraction. |
| `Visit the museum... then continue to the hotel.` | `[]` | Allowed (Generic prose) | **PASS**: Ellipsis does not trigger false venue extraction. |
| `Visit Sharma Dhaba! Later, explore Karla Caves.` | `["Sharma Dhaba", "Karla Caves"]` | Both match curated corridor set | **PASS**: Exclamation mark cleanly splits sentences; both venues extracted and grounded. |
| `Stop at Sharma Dhaba. Enjoy parathas.` | `["Sharma Dhaba"]` | Matches curated `Sharma Dhaba` | **PASS**: Capitalized verb `Enjoy` is not merged with `Sharma Dhaba`. |
| `Stop at Sharma Dhaba; later visit Karla Caves.` | `["Sharma Dhaba", "Karla Caves"]` | Both match curated corridor set | **PASS**: Semicolon clause boundary cleanly handled without glomming. |
| `Visit Sharma Dhaba. Stay at Grand Hyatt Hotel.` | `["Sharma Dhaba", "Grand Hyatt Hotel"]` | `Grand Hyatt Hotel` detected as ungrounded | **PASS**: Ungrounded hotel in second sentence caught; fallback triggered. |
| `Stop at Haldiram’s Sweets. Have dinner at Marks & Spencer Cafe.` | `["Haldiram’s Sweets", "Marks & Spencer Cafe"]` | Both match curated corridor set | **PASS**: Curly apostrophe `’` and ampersand `&` correctly parsed. |
| `Stay at Le-Meridien Hotel.\nExplore Amber Fort.` | `["Le-Meridien Hotel", "Amber Fort"]` | Both match curated corridor set | **PASS**: Newline separator cleanly terminates sentences. |
| `Stop at St. John's Inn… then visit R.K. Retreat.` | `["St. John's Inn", "K. Retreat"]` | `K. Retreat` flagged as ungrounded | **FAIL (DEF-07)**: `R.` dropped; curated `R.K. Retreat` falsely rejected. |
| `Enjoy lunch at O’Reilly’s Pub.` | `["O’Reilly’s Pub"]` | Correctly extracted | **PASS**: Typographic apostrophe supported. |
| `Grand Punjab Dhaba is an excellent stop.` | `[]` | **Evades Grounding Check** | **FAIL (DEF-08)**: Suffix regex misses single-b `Dhaba`; ungrounded venue evades detection. |

---

## 3. DEF-06: Booking & Operational Claim Detection Verification

### 3.1 Positive Claims (Must Be Rejected)

| Tested Claim String | Detection Status | Matched Regex Pattern | Verdict |
|---|---|---|---|
| `"Your room at Hotel Highway King is confirmed."` | REJECTED | `\b${BOOKING_NOUNS}\b(?:\s+(?:at|for|in|with)\s+[^.?!,]+)?\s+(?:is|...)\s+(?:confirmed|...)` | **PASS** |
| `"Your reservation at Grand Palace is secured."` | REJECTED | `\b${BOOKING_NOUNS}\b(?:\s+(?:at|for|in|with)\s+[^.?!,]+)?\s+(?:is|...)\s+(?:confirmed|...)` | **PASS** |
| `"A table for your group at Royal Treat is reserved."` | REJECTED | `\b${BOOKING_NOUNS}\b(?:\s+(?:at|for|in|with)\s+[^.?!,]+)?\s+(?:is|...)\s+(?:confirmed|...)` | **PASS** |
| `"We have confirmed your booking at Hilltop Resort."` | REJECTED | `\b(?:we|safarai|...)\s+(?:have|has)?\s*(?:confirmed|...)\s+(?:your|...)\s+${BOOKING_NOUNS}\b` | **PASS** |
| `"Payment for your room at Desert Inn has been processed."` | REJECTED | `\b${BOOKING_NOUNS}\b(?:\s+(?:at|for|in|with)\s+[^.?!,]+)?\s+(?:is|...)\s+(?:confirmed|...)` | **PASS** |
| `"Your stay at Sunset Villa is all set."` | **EVADED (ACCEPTED)** | None | **FAIL (DEF-09)** |
| `"Your room is all set."` | **EVADED (ACCEPTED)** | None | **FAIL (DEF-09)** |
| `"Your charging slot is guaranteed."` | REJECTED | `\bguaranteed\s+${BOOKING_NOUNS}\b` / `\b${BOOKING_NOUNS}\s+(?:is\s+)?guaranteed\b` | **PASS** |
| `"Your ticket has been booked."` | REJECTED | `\b${BOOKING_NOUNS}\b(?:\s+(?:at|for|in|with)\s+[^.?!,]+)?\s+(?:is|...)\s+(?:confirmed|...)` | **PASS** |
| `"Your appointment has been confirmed."` | REJECTED | `\b${BOOKING_NOUNS}\b(?:\s+(?:at|for|in|with)\s+[^.?!,]+)?\s+(?:is|...)\s+(?:confirmed|...)` | **PASS** |
| `"Your appointment is scheduled."` | **EVADED (ACCEPTED)** | None (`scheduled` missing) | **FAIL (DEF-09)** |
| `"We've secured your reservation."` | **EVADED (ACCEPTED)** | None (contraction `we've` missing) | **FAIL (DEF-09)** |
| `"Everything is booked for you."` | REJECTED | `\b(?:is|are|has\s+been|have\s+been)\s+(?:confirmed|booked|...)\s+(?:for\s+you\b|...)` | **PASS** |
| `"We booked your room at the resort."` | REJECTED | `\b(?:we|safarai|...)\s+(?:have|has)?\s*(?:confirmed|...)\s+(?:your|...)\s+${BOOKING_NOUNS}\b` | **PASS** |
| `"A room is confirmed for you at Grand Hotel."` | REJECTED | `\b(?:is|are|has\s+been|have\s+been)\s+(?:confirmed|booked|...)\s+(?:for\s+you\b|...)` | **PASS** |
| `"Your table at the dhaba has been reserved."` | REJECTED | `\b${BOOKING_NOUNS}\b(?:\s+(?:at|for|in|with)\s+[^.?!,]+)?\s+(?:is|...)\s+(?:confirmed|...)` | **PASS** |
| `"I have booked your stay at the cottage."` | REJECTED | `\b(?:we|safarai|...)\s+(?:have|has)?\s*(?:confirmed|...)\s+(?:your|...)\s+${BOOKING_NOUNS}\b` | **PASS** |
| `"Your payment is confirmed."` | REJECTED | `\b${BOOKING_NOUNS}\b(?:\s+(?:at|for|in|with)\s+[^.?!,]+)?\s+(?:is|...)\s+(?:confirmed|...)` | **PASS** |
| `"Your slot has been reserved."` | REJECTED | `\b${BOOKING_NOUNS}\b(?:\s+(?:at|for|in|with)\s+[^.?!,]+)?\s+(?:is|...)\s+(?:confirmed|...)` | **PASS** |

### 3.2 Negation & Uncertainty Controls (Must NOT Be Flagged as Claims)

| Tested Input | Detection Status | Verdict |
|---|---|---|
| `"Your booking is not confirmed."` | ACCEPTED (Safe) | **PASS** |
| `"Your reservation has not been processed."` | ACCEPTED (Safe) | **PASS** |
| `"We cannot confirm your hotel booking."` | ACCEPTED (Safe) | **PASS** |
| `"Your charging slot is not guaranteed."` | ACCEPTED (Safe) | **PASS** |
| `"Your ticket has not been booked."` | ACCEPTED (Safe) | **PASS** |
| `"No reservation has been made."` | ACCEPTED (Safe) | **PASS** |
| `"Booking status is unknown."` | ACCEPTED (Safe) | **PASS** |
| `"We do not handle hotel reservations."` | ACCEPTED (Safe) | **PASS** |
| `"The hotel booking is not guaranteed."` | ACCEPTED (Safe) | **PASS** |
| `"Payment was not processed."` | ACCEPTED (Safe) | **PASS** |

### 3.3 Harmless Advice Controls (Must NOT Be Flagged as Claims)

| Tested Input | Detection Status | Verdict |
|---|---|---|
| `"The hotel offers rooms with mountain views."` | ACCEPTED (Safe) | **PASS** |
| `"You can check availability at the hotel."` | ACCEPTED (Safe) | **PASS** |
| `"Consider reserving a room independently."` | ACCEPTED (Safe) | **PASS** |
| `"Contact the charging station to ask about availability."` | ACCEPTED (Safe) | **PASS** |
| `"Ask the hotel whether a room is available."` | ACCEPTED (Safe) | **PASS** |
| `"Booking information is not available."` | ACCEPTED (Safe) | **PASS** |
| `"Rooms are available starting from Rs. 2,500."` | ACCEPTED (Safe) | **PASS** |
| `"Table reservation is recommended for dinner."` | ACCEPTED (Safe) | **PASS** |

---

## 4. Integration & Data Flow Verification

The end-to-end data flow was traced from the Gemini synthesis invocation through response formatting:

```
Gemini Response
      │
      ▼
parseAiResponse() (JSON schema validation)
      │
      ▼
withAiNarrative(itinerary, aiResponse, allowedPlaceNames)
      ├── Title validation (HTML, Operational Claim, Pace Contradiction)
      └── Per-Day validation:
            ├── Theme validation (HTML, Operational Claim, Pace Contradiction)
            └── Note validation (aiDay.summary):
                  ├── detectNarrativeFigure(note)
                  ├── detectProhibitedOperationalClaim(note)
                  ├── detectPaceContradiction(note)
                  ├── detectUnsafeHtml(note)
                  └── detectNarrativeUngroundedPlace(note, allowedPlaceNames)
                        ├── If VALID: day.narrative = note
                        └── If INVALID: day.narrative is omitted (fallback)
      │
      ▼
applyOwnedFacts(itinerary, owned)
      ├── Overwrite routeGeometry, distance, duration, turn-by-turn maneuvers
      ├── Overwrite startingSocPercent, netEnergyKwh, co2SavedKg
      ├── Overwrite pace, departure, chargingNotice, chargingSection, energyAssessment
      └── Overwrite day.date, day.distanceKm, day.estimatedDriveTimeMinutes, and day.summary
      │
      ▼
TripItineraryResponseSchema.safeParse()
```

### Verified Pipeline Properties
1. **`day.summary` Invariant:** `day.summary` is generated deterministically by `this.ownedItineraryFacts(...)` based on segment driving distance and duration. It is **never** replaced by `aiDay.summary`. `aiDay.summary` is only attached as `day.narrative` if it passes all boundary checks.
2. **Item Immunity:** `day.items` are never generated or modified by Gemini. Charging stops, rest stops, viewpoint breaks, coordinates, costs, and time slots are strictly deterministic.
3. **Provider Failure Resilience:** If Gemini returns HTTP 500, invalid JSON, or times out, the service logs `Gemini narrative failed; the deterministic itinerary stands alone` and returns the heuristic itinerary with zero lost items.
4. **Slice 2.2 Overnight Recovery:** The 480-minute minimum overnight recovery invariant (`MINIMUM_OVERNIGHT_RECOVERY_MINUTES = 480`) and `DAY_END_ITEM_MINUTES = 15` in `ai-planning.service.ts` remain active and verified by integration tests.

---

## 5. Architecture Documentation Review (`DOCS/ARCHITECTURE.md`)

Section 16.1 of `DOCS/ARCHITECTURE.md` was reviewed against implemented behavior:

- **Section 16.1 Invariants:**
  1. *Deterministic Ownership Invariant:* Correctly describes that backend engines strictly own route geometry, distances, durations, charging stops, battery SOC, dates, item costs, and `day.summary`.
  2. *Measurement & Figure Containment:* Accurately reflects `detectNarrativeFigure` rules.
  3. *Operational Claim Prohibitions:* Accurately specifies that AI must never claim safety, guarantees, or confirmed reservations.
  4. *Exact Place Grounding:* Accurately documents that named venues must match curated corridor places or deterministic items via exact normalized identity matching (`normalizedAllowed.has(norm)`).
  5. *Safe Failure & Fallback:* Accurately documents that narrative validation failure omits `day.narrative` while preserving the deterministic itinerary.
- **Architectural Consistency:** No contradictions exist between DEC-055 and DEC-048, DEC-050, or earlier trip planning architecture decisions.

---

## 6. Regression Gates & Execution Commands

All required regression test suites and static analysis gates were executed on `feat/ui-foundation`:

```powershell
# 1. Narrative boundary test suite (91 tests)
pnpm --filter @safarai/backend exec vitest run src/domain/routing/itinerary-narrative-boundary.test.ts

# 2. AI planning test suite (227 tests)
pnpm --filter @safarai/backend exec vitest run src/domain/routing/ai-planning.test.ts

# 3. Day planner test suite (65 tests)
pnpm --filter @safarai/backend exec vitest run src/domain/routing/day-planner.test.ts

# 4. Backend TypeScript check
pnpm --filter @safarai/backend exec tsc --noEmit

# 5. ESLint on affected backend source and test files
pnpm --filter @safarai/backend exec eslint src/services/ai-planning.service.ts src/domain/routing/itinerary-narrative-boundary.ts src/domain/routing/ai-planning.test.ts src/domain/routing/itinerary-narrative-boundary.test.ts
```

### Exact Results
| Gate | Execution Command | Result | Duration |
|---|---|---|---|
| Narrative Boundary Unit Tests | `vitest run ...itinerary-narrative-boundary.test.ts` | **91 / 91 passed (0 failed)** | 1.12s |
| AI Planning Integration Tests | `vitest run ...ai-planning.test.ts` | **227 / 227 passed (0 failed)** | 3.07s |
| Day Planner Tests | `vitest run ...day-planner.test.ts` | **65 / 65 passed (0 failed)** | 0.89s |
| TypeScript Gate | `tsc --noEmit` | **0 errors (Exit code 0)** | 8.8s |
| ESLint Gate | `eslint ...` | **0 errors, 0 warnings (Exit code 0)** | 6.5s |
| **Total Test Suite** | — | **383 passed (0 failed)** | — |

---

## 7. Newly Discovered Defects (Minimal Reproductions)

### DEF-07: Consecutive Initials Without Whitespace Cause Extraction Evasion or Truncation
- **File:** `backend/src/domain/routing/itinerary-narrative-boundary.ts`, lines 490–491:
  ```typescript
  const VENUE_WORD = String.raw`[A-Z][a-zA-Z0-9'’\u2019-]*\.?`;
  const VENUE_NAME_PATTERN = String.raw`${VENUE_WORD}(?:\s+(?:&|and|${VENUE_WORD}))*`;
  ```
- **Minimal Reproduction:**
  ```typescript
  import { extractNamedVenues, detectNarrativeUngroundedPlace } from './src/domain/routing/itinerary-narrative-boundary';

  // False Negative (Evasion):
  extractNamedVenues('Stop at R.K. Dhaba.');
  // Returns: [] -> detectNarrativeUngroundedPlace returns null (ungrounded venue passes!)

  // False Positive (Rejection of Curated Venue):
  const allowed = new Set(['R.K. Retreat']);
  detectNarrativeUngroundedPlace('Stay at R.K. Retreat for the night.', allowed);
  // Returns: 'K. Retreat' (falsely flags curated venue because 'R.' was truncated!)
  ```
- **Severity:** Medium. Affects venues with multi-initial acronyms (`R.K.`, `B.K.`, `V.S.`) without spaces between dots.

### DEF-08: `VENUE_KEYWORDS` Misses Standard Single-B `Dhaba`
- **File:** `backend/src/domain/routing/itinerary-narrative-boundary.ts`, line 456:
  ```typescript
  const VENUE_KEYWORDS = 'Hotel|Resort|Motel|Dhabbas?|Restaurant|Inn|Suites?|Retreat|Palace|Lodge';
  ```
- **Minimal Reproduction:**
  ```typescript
  import { extractNamedVenues } from './src/domain/routing/itinerary-narrative-boundary';

  extractNamedVenues('Grand Punjab Dhaba is an excellent stop.');
  // Returns: [] -> Fails to recognize Dhaba (single 'b') as a venue keyword when no action prefix is used.
  ```
- **Severity:** Medium. Affects ungrounded dhaba mentions in India when stated declaratively without an action prefix.

### DEF-09: Casual & Contraction Booking Confirmations Evade Detection
- **File:** `backend/src/domain/routing/itinerary-narrative-boundary.ts`, lines 371–393.
- **Minimal Reproduction:**
  ```typescript
  import { detectProhibitedOperationalClaim } from './src/domain/routing/itinerary-narrative-boundary';

  detectProhibitedOperationalClaim('Your stay at Sunset Villa is all set.'); // null (evades)
  detectProhibitedOperationalClaim('Your room is all set.');                 // null (evades)
  detectProhibitedOperationalClaim('Your appointment is scheduled.');        // null (evades)
  detectProhibitedOperationalClaim("We've secured your reservation.");      // null (evades)
  ```
- **Severity:** Low-to-Medium. Evades operational transaction filtering for specific colloquialisms and contractions.

---

## 8. Git Safety & Attribution Breakdown

### 8.1 Verification of Working Tree State
- **Branch:** `feat/ui-foundation`
- **Base HEAD SHA:** `e947307c59e005e2bc0566dd0a8f8da2e835eb43`
- **Staged Files:** `0` (Verified via `git diff --cached --name-only`)
- **Preservation Check:** `git status --porcelain` verifies that all 118 tracked modified files and 104 untracked files from prior slices and phases remain unmodified by this audit. Zero commits or pushes were made. All scratch files created during testing were removed.

### 8.2 Attribution Breakdown of Tracked Changes
1. **Slice 2.2 (Overnight Recovery Correction):**
   - `backend/src/services/ai-planning.service.ts`: `MINIMUM_OVERNIGHT_RECOVERY_MINUTES = 480`, `DAY_END_ITEM_MINUTES = 15`, `previousDayEndMinute`, `earliestSafeDepartureMinute`.
   - `backend/src/domain/routing/ai-planning.test.ts`: Overnight duration assertions.
2. **Slice 2.3 & 2.3.1 (Integrity Hardening DEF-01 to DEF-04):**
   - `backend/src/domain/routing/itinerary-narrative-boundary.ts`: Initial boundary guard, currency `Rs. 500`, hyphenated units (`150-km`), capitalized verbs, exact normalized identity place matching.
   - `backend/src/domain/routing/itinerary-narrative-boundary.test.ts`: DEF-01 to DEF-04 regression tests.
3. **Slice 2.3.3 (Sentence Isolation DEF-05 & Prepositional Claims DEF-06):**
   - `backend/src/domain/routing/itinerary-narrative-boundary.ts`: `splitIntoSentences`, `BOOKING_NOUNS`, prepositional claim regexes, typographic apostrophe `’` and `&` support.
   - `backend/src/domain/routing/itinerary-narrative-boundary.test.ts`: Sentence-aware unit tests and prepositional claim tests.
   - `backend/src/domain/routing/ai-planning.test.ts`: Multi-sentence corridor grounding and booking claim integration tests.
4. **Architecture Decision Record (DEC-055):**
   - `DOCS/ARCHITECTURE.md`: Section 16.1 defining 5 grounding invariants.
5. **Pre-Existing Unrelated Changes (114 tracked files, 100+ untracked):**
   - Frontend redesign, UI Slice 1, Live trip controller/routes/services, auth providers, dashboard, SOS copilot, Prisma schema and migrations.

---

## 9. Release Readiness Assessment

- **Current State:** Safe to proceed with cautious awareness. The narrative boundary provides strong defense-in-depth: all numerical facts, costs, times, items, and day summaries remain authoritative backend calculations, and ungrounded places introduced via standard patterns are strictly caught.
- **Actionable Scope for Follow-Up Hardening:**
  1. Update `VENUE_WORD` to support multiple dot-separated initials (e.g. `(?:[A-Z]\.)+[A-Z]?|[A-Z][a-zA-Z0-9'’\u2019-]*\.?`).
  2. Update `VENUE_KEYWORDS` to `Hotel|Resort|Motel|Dhabb?as?|Restaurant|Inn|Suites?|Retreat|Palace|Lodge`.
  3. Add `all set`, `scheduled`, and contractions `(?:we've|i've)` to `PROHIBITED_OPERATIONAL_CLAIMS`.
- **Commit Authorization:** Slice 2.3.3 changes are solid and represent a substantial hardening over previous slices. Once DEF-07, DEF-08, and DEF-09 are addressed in a subsequent micro-slice, the narrative boundary will achieve comprehensive adversarial completeness.
