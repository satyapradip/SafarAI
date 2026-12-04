# SafarAI — Slice 2.3.5 Audit Report

> Historical engineering record. Findings, paths and test results reflect the snapshot below. See the [final release report](FINAL-SAFARAI-MAIN-READY-REPORT.md) for the later release candidate.
## Venue Identity & Operational Claim Hardening (DEF-07, DEF-08, DEF-09)

**Role:** Senior Backend Engineer — Secure Text Processing, AI Output Validation, Application Data Integrity\
**Date:** 2026-11-21\
**Repository:** `E:\SafarAI`\
**Branch:** `feat/ui-foundation`\
**Base HEAD:** `e947307c59e005e2bc0566dd0a8f8da2e835eb43`\
**Working Tree Status:** All working tree changes strictly preserved; 0 staged files; zero commits or pushes.\
**Slice Status:** COMPLETE (389 / 389 tests passed; clean TypeScript & ESLint gates)

---

## 1. Executive Summary & Root Cause Analysis

Slice 2.3.5 implements corrective hardening for the three vulnerabilities identified during the Slice 2.3.4 adversarial audit:

### 1.1 DEF-07: Consecutive Initials & Venue Identity
- **Root Cause:**
  `VENUE_WORD` was previously defined as `[A-Z][a-zA-Z0-9'’\u2019-]*\.?` and `VENUE_NAME_PATTERN` required `\s+` between words. When multi-initial acronyms without spaces occurred (e.g., `R.K.`), the pattern stopped matching at `R.`.
  - In action prefixes (e.g. `Stop at R.K. Dhaba.`), `R.` was stripped to `R` (length 1), failing `v.length > 2`, causing ungrounded venues to completely evade extraction.
  - In suffix matches (e.g. `Stay at R.K. Retreat.`), `R.` was dropped and only `K. Retreat` was matched. Normalization compared `kretreat` against curated `rkretreat`, causing false-positive rejections of legitimate curated venues.
  - In sentence splitting, `ABBREV_REGEX` previously matched trailing `[A-Z]\.` unconditionally, causing sentences ending with initials (e.g. `Stop at R.K. Then visit Karla Caves.`) to glom the next sentence's transition words into the venue candidate.
- **Fix:**
  - Defined `VENUE_WORD` to explicitly match multi-initial acronym clusters: `(?:(?:[A-Z]\.)+[A-Z]?(?:['’\u2019]s)?|[A-Z][a-zA-Z0-9'’\u2019-]*\.?)`.
  - Added `SENTENCE_STARTER_REGEX` to `splitIntoSentences` to terminate sentences on trailing initials when the subsequent token begins with a sentence transition or imperative verb.
  - Excluded `request.origin.name` and `request.destination.name` from `allowedPlaceNames` to guarantee endpoint cities can never become verified venues.

### 1.2 DEF-08: Standard Dhaba Spelling
- **Root Cause:**
  `VENUE_KEYWORDS` previously used `Dhabbas?` with two `b`s, recognizing `Dhabba` and `Dhabbas`, but failing to recognize the standard Indian single-b spelling `Dhaba` or `Dhabas`.
  - Ungrounded venues mentioned declaratively without action verbs (e.g., `"Grand Punjab Dhaba is an excellent stop."`) evaded extraction entirely.
- **Fix:**
  - Updated `VENUE_KEYWORDS` to `Hotel|Resort|Motel|Dhabb?as?|Restaurant|Inn|Suites?|Retreat|Palace|Lodge`, matching single-b and double-b variants in singular and plural, while requiring capital casing to ignore generic mentions.

### 1.3 DEF-09: Operational Booking Claim Protection
- **Root Cause:**
  `PROHIBITED_OPERATIONAL_CLAIMS` previously lacked casual confirmation phrasing (`all set`, `scheduled`, `locked in`, `finalized`, `arranged`, `gone through`, `allocated`, `issued`) and missed active actor contractions (`we've`, `i've`).
- **Fix:**
  - Defined `BOOKING_NOUNS`, `COMPLETED_VERBS`, `POSITIVE_ADVERBS`, `ACTORS` (including `we've` / `i've`), and `ACTIVE_BOOKING_VERBS`.
  - Added regex patterns covering separated prepositional passive claims, casual "all set" statements, transaction "gone through" statements, and active contraction claims.
  - Enforced strict negative controls ensuring that negated, advisory, and inquiry statements are never misinterpreted as completed transactions.

---

## 2. Implementation Details

### 2.1 File: `backend/src/domain/routing/itinerary-narrative-boundary.ts`

```typescript
// 1. Expanded Booking & Operational Claims (DEF-09)
const BOOKING_NOUNS = String.raw`(?:room|stay|hotel|table|seat|slot|charging\s+slot|ticket|booking|reservation|payment|appointment|transaction)`;
const COMPLETED_VERBS = String.raw`(?:confirmed|booked|reserved|secured|processed|ready|guaranteed|scheduled|finalized|locked\s+in|(?:successfully\s+)?arranged|completed|approved|allocated|issued|ready\s+and\s+booked)`;
const POSITIVE_ADVERBS = String.raw`(?:\s+(?:now|already|successfully|officially))?`;
const ACTORS = String.raw`(?:we(?:'ve|\s+have)?|i(?:'ve|\s+have)?|safarai(?:\s+has)?|our\s+team(?:\s+has)?|our\s+concierge(?:\s+has)?)`;
const ACTIVE_BOOKING_VERBS = String.raw`(?:confirmed|booked|reserved|secured|processed|arranged|(?:locked\s+in)|finalized|issued|allocated|approved|completed)`;

export const PROHIBITED_OPERATIONAL_CLAIMS: readonly RegExp[] = [
  /\b(?:road|route|highway|corridor|drive|journey|trip)\s+(?:is\s+)?(?:completely\s+|100%\s+|totally\s+)?safe\b/i,
  /\b(?:completely|100%|totally)\s+safe\b/i,
  /\bsafe\s+(?:for\s+women|for\s+solo\s+travelers|route|road|highway|night\s+driving)\b/i,
  /\b(?:guaranteed|verified)\s+(?:safe|clear)\b/i,
  /\b(?:open\s+now|24\/7\s+guaranteed|guaranteed\s+open)\b/i,
  /\ball\s+(?:stops|hotels|venues|places)\s+(?:are\s+)?(?:verified|confirmed)\b/i,
  // DEF-06 & DEF-09: Prepositional/separated booking, reservation, slot, payment, or room confirmations
  new RegExp(
    String.raw`\b${BOOKING_NOUNS}\b(?:\s+(?:at|for|in|with)\s+[^.?!,]+)?\s+(?:is|are|has\s+been|have\s+been|was|were)${POSITIVE_ADVERBS}\s+${COMPLETED_VERBS}\b`,
    'i'
  ),
  new RegExp(
    String.raw`\b(?:your\s+)?${BOOKING_NOUNS}\b(?:\s+(?:at|for|in|with)\s+[^.?!,]+)?\s+(?:is|are)${POSITIVE_ADVERBS}\s+all\s+set\b`,
    'i'
  ),
  new RegExp(
    String.raw`\b(?:your\s+)?(?:payment|transaction|booking)\b(?:\s+(?:at|for|in|with)\s+[^.?!,]+)?\s+(?:has\s+gone\s+through|went\s+through)\b`,
    'i'
  ),
  new RegExp(
    String.raw`\b(?:is|are|has\s+been|have\s+been)\s+${COMPLETED_VERBS}\s+(?:for\s+you\b|at\s+[^.?!,]+|with\s+[^.?!,]+)`,
    'i'
  ),
  new RegExp(
    String.raw`\b${ACTORS}\s+${ACTIVE_BOOKING_VERBS}\s+(?:your|a|the)\s+${BOOKING_NOUNS}\b`,
    'i'
  ),
  new RegExp(String.raw`\bguaranteed\s+${BOOKING_NOUNS}\b`, 'i'),
  new RegExp(String.raw`\b${BOOKING_NOUNS}\s+(?:is\s+)?guaranteed\b`, 'i'),
];

// 2. Dhaba spelling support (DEF-08)
const VENUE_KEYWORDS = 'Hotel|Resort|Motel|Dhabb?as?|Restaurant|Inn|Suites?|Retreat|Palace|Lodge';

// 3. Consecutive Initials & Sentence Splitting (DEF-07)
const ABBREV_REGEX = /\b(?:St|Mt|Dr|Mr|Mrs|Ms|Prof|Gen|Col|Lt|Capt|Rev|Rd|Ave|Blvd|(?:[A-Z]\.)*[A-Z])\.$/i;
const SENTENCE_STARTER_REGEX =
  /^(?:Then|Later|Enjoy|Next|After|We|You|They|He|She|It|The|There|Also|Please|Why|How|What|When|Where|Today|Tomorrow|Soon|Meanwhile|However|Furthermore|Stop|Stay|Visit|Explore|Eat|Dine|Check|Drive|Head|Take|Relax|Have)\b/i;

function splitIntoSentences(text: string): string[] {
  const rawSentences = text.split(/(?<=[.!?])\s+(?=[A-Z0-9"'‘“])|\n+/);
  const sentences: string[] = [];
  let buffer = '';

  for (let i = 0; i < rawSentences.length; i++) {
    const part = rawSentences[i];
    if (buffer) {
      buffer += ' ' + part;
    } else {
      buffer = part;
    }
    const trimmed = buffer.trim();
    const endsWithPunct = /[.!?]$/.test(trimmed);
    if (endsWithPunct) {
      const nextPart = rawSentences[i + 1]?.trim() ?? '';
      if (ABBREV_REGEX.test(trimmed)) {
        if (!nextPart || !SENTENCE_STARTER_REGEX.test(nextPart)) {
          continue;
        }
      }
      sentences.push(trimmed);
      buffer = '';
    }
  }
  if (buffer.trim()) {
    sentences.push(buffer.trim());
  }
  return sentences;
}

const VENUE_WORD = String.raw`(?:(?:[A-Z]\.)+[A-Z]?(?:['’\u2019]s)?|[A-Z][a-zA-Z0-9'’\u2019-]*\.?)`;
const VENUE_NAME_PATTERN = String.raw`${VENUE_WORD}(?:\s+(?:&|and|${VENUE_WORD}))*`;
```

### 2.2 File: `backend/src/services/ai-planning.service.ts`

```typescript
// Exclude origin and destination from allowedPlaceNames to prevent endpoint cities from acting as verified venues
for (const d of itinerary.days) {
  for (const item of d.items) {
    if (
      item.locationName &&
      item.locationName !== request.origin.name &&
      item.locationName !== request.destination.name
    ) {
      allowedPlaceNames.add(item.locationName);
    }
  }
}
```

---

## 3. Adversarial Test Matrix

### 3.1 DEF-07 Adversarial Tests (Initials & Identity)

| Test Case | Candidate Extracted | Grounding Result | Status |
|---|---|---|---|
| `Stay at R.K. Retreat for the night.` | `["R.K. Retreat"]` | Matches curated `R.K. Retreat` | **PASS** |
| `Stop at R.K. Dhaba for lunch.` | `["R.K. Dhaba"]` | Matches curated `R.K. Dhaba` | **PASS** |
| `Stay at R.K. Luxury Resort for the night.` | `["R.K. Luxury Resort"]` | Flagged as ungrounded | **PASS** |
| `Stay at St. John's Inn for a restful sleep.` | `["St. John's Inn"]` | Matches curated `St. John's Inn` | **PASS** |
| `Visit Dr. Sen's Museum in the afternoon.` | `["Dr. Sen's Museum"]` | Matches curated `Dr. Sen's Museum` | **PASS** |
| `Stop at R.K. Dhaba for breakfast, then visit M.G. Road Emporium before resting at V.S. Lodge.` | `["R.K. Dhaba", "M.G. Road Emporium", "V.S. Lodge"]` | All matched against curated set | **PASS** |
| `Stop at R.K. Dhaba. Then visit Karla Caves.` | `["R.K. Dhaba", "Karla Caves"]` | Sentence boundary honored; no glomming | **PASS** |
| `STOP AT R.K. DHABA for lunch.` | `["R.K. DHABA"]` | Case-insensitive normalization matches | **PASS** |
| `Stay at St. John’s Inn. Dine at R.K. Dhaba.` | `["St. John’s Inn", "R.K. Dhaba"]` | Unicode apostrophe & initials preserved | **PASS** |
| `Stay at Hotel Highway King Deluxe Luxury Suites.` | `["Hotel Highway King Deluxe Luxury Suites"]` | Fabricated extension detected | **PASS** |

### 3.2 DEF-08 Adversarial Tests (Standard Dhaba Spelling)

| Test Case | Candidate Extracted | Grounding Result | Status |
|---|---|---|---|
| `Grand Punjab Dhaba is an excellent stop.` | `["Grand Punjab Dhaba"]` | Flagged as ungrounded (declarative) | **PASS** |
| `Stop at Grand Punjab Dhaba for food.` | `["Grand Punjab Dhaba"]` | Flagged as ungrounded (action prefix) | **PASS** |
| `Visit Royal Dhabba on the highway.` | `["Royal Dhabba"]` | Flagged as ungrounded (double b) | **PASS** |
| `The road passes several dhabas.` | `[]` | Generic lowercase ignored | **PASS** |
| `I enjoy roadside food at local dhabas.` | `[]` | Generic lowercase ignored | **PASS** |
| `Stop at Sharma Dhaba for parathas.` | `["Sharma Dhaba"]` | Matches curated `Sharma Dhaba` | **PASS** |
| `Dine at Highway Dhabba for dinner.` | `["Highway Dhabba"]` | Matches curated `Highway Dhabba` | **PASS** |

### 3.3 DEF-09 Positive Claims (Must Be Rejected)

| Tested Claim | Detection Status | Status |
|---|---|---|
| `"Your stay at Sunset Villa is all set."` | REJECTED (Caught) | **PASS** |
| `"Your room is all set."` | REJECTED (Caught) | **PASS** |
| `"Your appointment is scheduled."` | REJECTED (Caught) | **PASS** |
| `"We've secured your reservation."` | REJECTED (Caught) | **PASS** |
| `"I've confirmed your booking."` | REJECTED (Caught) | **PASS** |
| `"Our team has arranged your stay."` | REJECTED (Caught) | **PASS** |
| `"Your charging slot is locked in."` | REJECTED (Caught) | **PASS** |
| `"Your ticket is ready and booked."` | REJECTED (Caught) | **PASS** |
| `"Your payment has gone through."` | REJECTED (Caught) | **PASS** |
| `"Your booking is finalized."` | REJECTED (Caught) | **PASS** |
| `"Your stay has been successfully arranged."` | REJECTED (Caught) | **PASS** |
| `"Your reservation is completed."` | REJECTED (Caught) | **PASS** |
| `"Your payment is approved."` | REJECTED (Caught) | **PASS** |
| `"Your seat is allocated."` | REJECTED (Caught) | **PASS** |
| `"Your ticket has been issued."` | REJECTED (Caught) | **PASS** |

### 3.4 DEF-09 Mandatory Negative Controls (Must Be Accepted)

| Tested Input | Detection Status | Status |
|---|---|---|
| `"Your booking is not confirmed."` | ACCEPTED (Safe) | **PASS** |
| `"Your reservation has not been processed."` | ACCEPTED (Safe) | **PASS** |
| `"We cannot confirm your hotel booking."` | ACCEPTED (Safe) | **PASS** |
| `"Your charging slot is not guaranteed."` | ACCEPTED (Safe) | **PASS** |
| `"No reservation has been made."` | ACCEPTED (Safe) | **PASS** |
| `"Booking status is unknown."` | ACCEPTED (Safe) | **PASS** |
| `"We do not handle hotel reservations."` | ACCEPTED (Safe) | **PASS** |
| `"Consider booking independently."` | ACCEPTED (Safe) | **PASS** |
| `"You can contact the hotel to arrange a stay."` | ACCEPTED (Safe) | **PASS** |
| `"The hotel offers rooms with mountain views."` | ACCEPTED (Safe) | **PASS** |
| `"You can check availability at the hotel."` | ACCEPTED (Safe) | **PASS** |
| `"Contact the charging station to ask about availability."` | ACCEPTED (Safe) | **PASS** |
| `"Ask the hotel whether a room is available."` | ACCEPTED (Safe) | **PASS** |
| `"Booking information is not available."` | ACCEPTED (Safe) | **PASS** |
| `"Payment was not processed."` | ACCEPTED (Safe) | **PASS** |

---

## 4. Integration Verification

Three new integration test suites were added to [backend/src/domain/routing/ai-planning.test.ts](<../backend/src/domain/routing/ai-planning.test.ts>):

1. **`blocks casual booking claims and contractions in the integration response (DEF-09)`:**
   Iterates through all casual booking phrases (`all set`, `scheduled`, `locked in`, `we've secured`, etc.), verifying that `plan.days[0].narrative` is strictly undefined while backend-owned facts (`day.summary`, `day.items`) remain fully populated.
2. **`preserves curated initials venue and blocks ungrounded initials venue in integration response (DEF-07)`:**
   Verifies that when `R.K. Retreat` is in corridor places, `"Stay at R.K. Retreat for a restful evening."` is preserved as narrative. When an ungrounded venue with initials (`"Stay at R.K. Luxury Resort for the night."`) is returned, `plan.days[0].narrative` is cleanly omitted.
3. **`handles standard single-b Dhaba grounding in integration response (DEF-08)`:**
   Verifies that curated single-b `Sharma Dhaba` is accepted, while ungrounded single-b `Grand Punjab Dhaba` triggers immediate omission of `day.narrative`.

---

## 5. Regression Gates & Results

| Test Suite / Gate | Command | Result |
|---|---|---|
| Narrative Boundary Unit Tests | `pnpm --filter @safarai/backend exec vitest run src/domain/routing/itinerary-narrative-boundary.test.ts` | **94 / 94 passed** |
| AI Planning Integration Tests | `pnpm --filter @safarai/backend exec vitest run src/domain/routing/ai-planning.test.ts` | **230 / 230 passed** |
| Day Planner Tests | `pnpm --filter @safarai/backend exec vitest run src/domain/routing/day-planner.test.ts` | **65 / 65 passed** |
| Combined Routing Vitest Suite | `pnpm --filter @safarai/backend exec vitest run src/domain/routing/itinerary-narrative-boundary.test.ts src/domain/routing/ai-planning.test.ts src/domain/routing/day-planner.test.ts` | **389 / 389 passed (0 failed)** |
| TypeScript Compiler Gate | `pnpm --filter @safarai/backend exec tsc --noEmit` | **0 errors (Exit code 0)** |
| ESLint Gate | `pnpm --filter @safarai/backend exec eslint src/services/ai-planning.service.ts src/domain/routing/itinerary-narrative-boundary.ts src/domain/routing/ai-planning.test.ts src/domain/routing/itinerary-narrative-boundary.test.ts` | **0 errors, 0 warnings (Exit code 0)** |

---

## 6. Git Safety & Attribution Reconciled

### 6.1 State Verification
- **Branch:** `feat/ui-foundation`
- **Base HEAD SHA:** `e947307c59e005e2bc0566dd0a8f8da2e835eb43`
- **Staged Files:** `0` (Verified via `git diff --cached --name-only`)
- **Tracked Modified Files:** `118` (Verified via `git diff --name-only`)
- **Untracked Files:** `105` (Reconciled from baseline; includes Slice 2.3.4 audit report and Slice 2.3.5 audit report)
- **Scratch Files:** Zero scratch files remain in the workspace.

### 6.2 Changed File Attribution for Slice 2.3.5
- `backend/src/domain/routing/itinerary-narrative-boundary.ts` (+43, -21 lines)
- `backend/src/services/ai-planning.service.ts` (+7, -1 lines)
- `backend/src/domain/routing/itinerary-narrative-boundary.test.ts` (+88, -1 lines)
- `backend/src/domain/routing/ai-planning.test.ts` (+97, -0 lines)
- `AUDIT/SLICE-2.3.5-VENUE-AND-OPERATIONAL-HARDENING.md` (New audit artifact)

---

## 7. Remaining Limitations

1. **Natural Language Adversarial Boundaries:** While regular expressions now comprehensively cover known patterns for operational claims, abbreviations, initials, and standard English venue formulations, adversarial LLM prompt jailbreaks using non-Latin scripts, phonetic leetspeak, or deeply embedded subordinate relative clauses could theoretically evade regex parsing.
2. **Fail-Closed Guarantee:** Because all numeric data, durations, distances, costs, charging stops, battery states, and day summaries remain strictly owned and calculated by deterministic backend modules, an evasion of `day.narrative` can never alter the operational facts of an itinerary.
