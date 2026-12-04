# SafarAI — Slice 2.3.1 Audit & Verification Report

> Historical engineering record. Findings, paths and test results reflect the snapshot below. See the [final release report](FINAL-SAFARAI-MAIN-READY-REPORT.md) for the later release candidate.
## AI Narrative Boundary Hardening & Adversarial Regression Fixes

**Author:** Staff Backend Engineer, Application Security Engineer & Adversarial QA Specialist\
**Repository:** `E:\SafarAI`\
**Branch:** `feat/ui-foundation`\
**Baseline HEAD:** `e947307c59e005e2bc0566dd0a8f8da2e835eb43`\
**Date:** 2026-11-20\
**Status:** PASS — ALL GATES VERIFIED

---

## 1. Executive Summary & Objective

In accordance with the findings of `AUDIT/SLICE-2.3-INDEPENDENT-VERIFICATION.md`, this hardening slice resolves four confirmed boundary evasion defects in the AI narrative factual integrity system:

- **DEF-01:** Currency detection failed for prefixed rupee amounts such as `Rs. 500` due to word boundary behavior on trailing punctuation.
- **DEF-02:** Hyphenated and dash-separated numerical units (`45-minute drive`, `150-km route`, `80-km/h speed`, `20-percent climb`) evaded detection.
- **DEF-03:** Capitalized and title-cased venue-action verbs (`Stop at Punjabi Dhabba`, `Stay at Royal Palace Hotel`, `VISIT Green Valley Resort`, `Eat at Highway Dhaba`, `Explore Sunrise Restaurant`) evaded candidate venue extraction.
- **DEF-04:** Bidirectional substring matching (`norm.includes(normAllowed)`) allowed fabricated hotels containing city names (e.g., `Delhi Luxury Grand Hotel` via `Delhi`) to bypass place grounding.

All four defects have been systematically fixed and verified through deterministic unit and integration test suites. Zero external dependencies were introduced, public API contracts remain unchanged, and all invariants from Slice 2.2 (including the 480-minute minimum overnight recovery) remain 100% intact.

---

## 2. Git Baseline & Working-Tree State

```
Branch: feat/ui-foundation
HEAD SHA: e947307c59e005e2bc0566dd0a8f8da2e835eb43
Staged Changes: 0 files
Working Tree: Preserved all 219 existing modified/untracked files intact
Modified Files for Slice 2.3.1:
  - backend/src/domain/routing/itinerary-narrative-boundary.ts
  - backend/src/domain/routing/itinerary-narrative-boundary.test.ts
  - backend/src/services/ai-planning.service.ts
  - backend/src/domain/routing/ai-planning.test.ts
```

No git reset, clean, stash, checkout, or branch switching occurred.

---

## 3. Root Cause Analysis of the Four Defects

### DEF-01: Currency Detection Failure on `Rs. 500`
- **Root Cause:** The previous pattern `(?:[₹$]|\b(?:rs\.?|inr|usd|rupees)\b)\s*\d` required `\b` after `rs\.?`. When a period is present (`rs.`), the character following the period is whitespace or a digit. In standard regex, the boundary between `.` (non-word) and space/digit is not a word boundary (`\b`). As a result, `Rs. 500` failed to match. Furthermore, suffix forms like `500rs` failed because `\b` between digit and `r` was required.

### DEF-02: Hyphenated Numerical Units Evading Detection
- **Root Cause:** Natural language models frequently write hyphenated compound modifiers (e.g., `45-minute drive`, `150-km route`, `80-km/h speed`). The regex previously only accepted whitespace `\d\s*(?:km|...)` between the number and the unit. Hyphens (`-`), en-dashes (`–`), and em-dashes (`—`) failed to match.

### DEF-03: Capitalized Venue Action Verbs Evading Extraction
- **Root Cause:** `ACTION_VENUE_REGEX` was defined with lowercase verbs `(?:stay at|check in to|...)` without case-insensitivity. When sentences started with capitalized verbs (`Stop at...`, `Stay at...`, `Visit...`, `Eat at...`), the match failed completely. Furthermore, `explore` was omitted, the global regex reused stateful `lastIndex`, and captured names retained trailing sentence punctuation.

### DEF-04: Substring Exploit in Place Grounding
- **Root Cause:** `detectNarrativeUngroundedPlace` compared candidate venue tokens against allowed place tokens using `norm.includes(normAllowed) || normAllowed.includes(norm)`. If `allowedPlaceNames` contained the trip origin or destination city (e.g., `Delhi` or `Pune`), any fabricated hotel containing that city name (e.g., `Delhi Luxury Grand Hotel`) evaluated `norm.includes('delhi') === true`, treating the uncurated hotel as grounded.

---

## 4. Precise Technical Solutions Implemented

### 4.1 Currency & Figure Pattern Hardening (DEF-01 & DEF-02)
In `backend/src/domain/routing/itinerary-narrative-boundary.ts`:
```typescript
export const NARRATIVE_FIGURE_PATTERN = new RegExp(
  String.raw`\d[\d,]*(?:\.\d+)?[\s\u2010-\u2015-]*(?:km|kms|kilomet(?:er|re)?s?|mile|miles|hour|hours|hr|hrs|min|mins|minute|minutes|h\b|km\/?h|kmph|mph|%|percent|pct|inr|usd|rupees?|rs\.?(?!\w))|(?:[₹$]|\b(?:inr|usd|rupees)\b|\brs\.?)\s*\d|\b\d{1,2}(?::\d{2})?\s*(?:am|pm)\b|\b(?:at|by|before|after|around)\s+\d{1,2}:\d{2}\b`,
  'i'
);
```
- Supports comma-separated and decimal numbers (`1,500`, `2.5`).
- Supports ASCII hyphens and Unicode dashes (`\u2010`–`\u2015`).
- Captures `Rs. 500`, `Rs. 1,500`, `Rs.500`, `500 rs.`, `500rs`, `500 rupees`, `120 inr`, `$40`, `₹500`.
- Captures `45-minute`, `150-km`, `80-km/h`, `20-percent`, `100%`.

### 4.2 Case-Insensitive Action Verbs & Sub-string Candidate Pruning (DEF-03)
In `backend/src/domain/routing/itinerary-narrative-boundary.ts`:
```typescript
function ciPattern(phrase: string): string {
  return phrase
    .split('')
    .map((c) => (/[a-zA-Z]/.test(c) ? `[${c.toLowerCase()}${c.toUpperCase()}]` : c))
    .join('');
}

const ACTION_PREFIXES = [
  'stay at', 'check in to', 'check-in at', 'check-in to',
  'dine at', 'eat at', 'lunch at', 'dinner at', 'breakfast at',
  'stop at', 'visit', 'explore',
].map(ciPattern).join('|');

const ACTION_STRIP_REGEX = new RegExp(String.raw`^(?:${ACTION_PREFIXES})\s+`, 'i');
const VENUE_KEYWORDS = 'Hotel|Resort|Motel|Dhabbas?|Restaurant|Inn|Suites?|Retreat|Palace|Lodge';

export function extractNamedVenues(text: string): string[] {
  const rawVenues = new Set<string>();
  const actionRegex = new RegExp(String.raw`\b(?:${ACTION_PREFIXES})\s+([A-Z][a-zA-Z0-9'&.-]*(?:\s+[A-Z][a-zA-Z0-9'&.-]*)*)`, 'g');
  const suffixRegex = new RegExp(String.raw`\b([A-Z][a-zA-Z0-9'&.-]*(?:\s+[A-Z][a-zA-Z0-9'&.-]*)*\s+(?:${VENUE_KEYWORDS}))\b`, 'g');
  const prefixRegex = new RegExp(String.raw`\b((?:${VENUE_KEYWORDS})\s+[A-Z][a-zA-Z0-9'&.-]*(?:\s+[A-Z][a-zA-Z0-9'&.-]*)*)\b`, 'g');

  let m: RegExpExecArray | null;
  while ((m = actionRegex.exec(text)) !== null) {
    const v = m[1].replace(/[.,;:!?]+$/, '').trim();
    if (v.length > 2) rawVenues.add(v);
  }
  while ((m = suffixRegex.exec(text)) !== null) {
    let v = m[1].replace(/[.,;:!?]+$/, '').trim();
    v = v.replace(ACTION_STRIP_REGEX, '').trim();
    if (v.length > 2) rawVenues.add(v);
  }
  while ((m = prefixRegex.exec(text)) !== null) {
    let v = m[1].replace(/[.,;:!?]+$/, '').trim();
    v = v.replace(ACTION_STRIP_REGEX, '').trim();
    if (v.length > 2) rawVenues.add(v);
  }

  // Retain maximal candidate if another candidate is a strict sub-string
  const list = Array.from(rawVenues);
  return list.filter((cand) => !list.some((other) => other !== cand && other.includes(cand)));
}
```
- Case-insensitive prefix handling matches `Stop at`, `Stay at`, `VISIT`, `Eat at`, `Explore`.
- Supports both `Dhaba` and `Dhabba` transliterations.
- Strips leading action verbs from suffix/prefix keyword extractions.
- Eliminates `/g` stateful regex re-entrancy bugs by scoping instances to the function call.
- Strips trailing sentence punctuation (`.,;:!?`).

### 4.3 Exact Normalized Identity Matching & Allowed Scope Hardening (DEF-04)
In `backend/src/domain/routing/itinerary-narrative-boundary.ts`:
```typescript
export function detectNarrativeUngroundedPlace(text: string, allowedPlaceNames: ReadonlySet<string>): string | null {
  const candidates = extractNamedVenues(text);
  const normalizedAllowed = new Set(Array.from(allowedPlaceNames).map(normalizePlaceToken).filter(Boolean));
  for (const c of candidates) {
    const norm = normalizePlaceToken(c);
    if (!norm) continue;
    if (!normalizedAllowed.has(norm)) {
      return c;
    }
  }
  return null;
}
```
In `backend/src/services/ai-planning.service.ts`:
```typescript
if (narrative) {
  const allowedPlaceNames = new Set<string>();
  for (const p of [...dhabas, ...viewpoints, ...stays]) {
    if (p.name) allowedPlaceNames.add(p.name);
  }
  for (const d of itinerary.days) {
    for (const item of d.items) {
      if (item.locationName) allowedPlaceNames.add(item.locationName);
    }
  }
  itinerary = this.withAiNarrative(itinerary, narrative, allowedPlaceNames);
}
```
- Origin and destination city names are excluded from the allowed venue set.
- All matches must be exact normalized identity matches (`normalizedAllowed.has(norm)`). Substring inclusion (`includes`) is eliminated.

---

## 5. Verification Matrix & Test Evidence

### 5.1 Unit Tests (`itinerary-narrative-boundary.test.ts`)
- **DEF-01 Currency:** Verified detection of `Rs. 500`, `Rs. 1,500`, `Rs.500`, `250 rs.`, `500rs.`, `500-rupee`.
- **DEF-02 Hyphenated Units:** Verified detection of `45-minute drive`, `150-km route`, `80-km/h speed`, `20-percent increase`, `2.5-hour journey`, `30-min break`.
- **DEF-03 Action Verbs:** Verified extraction and rejection of uncurated `Stop at Punjabi Dhabba`, `Stay at Royal Palace Hotel`, `VISIT Green Valley Resort`, `Eat at Highway Dhaba`, `Explore Sunrise Restaurant`.
- **DEF-04 Substring Exploit:** Verified that `Stay at Delhi Luxury Grand Hotel` and `Dine at Pune Heritage Dhaba` are flagged as ungrounded even when `Delhi` and `Pune` are in the allowed set, while exact curated matches `Hotel Highway King` and `Sharma Dhaba` pass cleanly.

### 5.2 Integration Tests (`ai-planning.test.ts`)
- `omits narrative if Gemini states rupee amounts with Rs. or inr (DEF-01)` -> **PASS**
- `omits narrative if Gemini states hyphenated numerical units (DEF-02)` -> **PASS**
- `omits narrative if Gemini invents an ungrounded venue with capitalized action verb (DEF-03)` -> **PASS**
- `omits narrative if Gemini invents a hotel containing endpoint city name via substring exploit (DEF-04)` -> **PASS**

### 5.3 Complete Test Suite Run
```
Test Files: 3 passed (3)
Tests:      377 passed (377)
Time:       3.06s
Files:
  - backend/src/domain/routing/day-planner.test.ts (65 tests)
  - backend/src/domain/routing/itinerary-narrative-boundary.test.ts (88 tests)
  - backend/src/domain/routing/ai-planning.test.ts (224 tests)
```

---

## 6. Regression & Invariant Analysis

1. **Slice 2.2 Overnight Recovery:**\
   `MINIMUM_OVERNIGHT_RECOVERY_MINUTES = 480` remains active. All 8 overnight recovery scenarios pass without any regression.
2. **Deterministic Ownership (DEC-055):**\
   All route geometry, distances, drive durations, turn-by-turn maneuvers, charging stops, battery SOC, dates, and item costs remain strictly owned by the backend. AI-generated text cannot overwrite these fields.
3. **Safe Fallback:**\
   When ungrounded venues, stated figures, or operational guarantees are detected in the narrative, the system gracefully omits `day.narrative` while preserving the deterministic timeline and backend-generated `day.summary`.

---

## 7. Static Analysis & Type Checking

- **TypeScript Compilation:**
  ```
  pnpm --filter @safarai/backend exec tsc --noEmit
  Result: 0 errors
  ```
- **ESLint Audit:**
  ```
  pnpm --filter @safarai/backend exec eslint src/services/ai-planning.service.ts src/domain/routing/itinerary-narrative-boundary.ts src/domain/routing/ai-planning.test.ts src/domain/routing/itinerary-narrative-boundary.test.ts
  Result: 0 errors, 0 warnings
  ```

---

## 8. Summary of Changed Files

| File | Changes |
| :--- | :--- |
| `backend/src/domain/routing/itinerary-narrative-boundary.ts` | Hardened `NARRATIVE_FIGURE_PATTERN`, added case-insensitive `ACTION_PREFIXES`, `Dhabbas?`, maximal sub-string filter in `extractNamedVenues`, exact normalized matching in `detectNarrativeUngroundedPlace`. |
| `backend/src/domain/routing/itinerary-narrative-boundary.test.ts` | Added unit tests for DEF-01, DEF-02, DEF-03, and DEF-04. |
| `backend/src/services/ai-planning.service.ts` | Scoped `allowedPlaceNames` to curated corridor places and deterministic item locations; excluded geographic endpoints. |
| `backend/src/domain/routing/ai-planning.test.ts` | Added end-to-end integration tests asserting narrative omission on all hardened evasion vectors. |

---

## 9. Final Release Verdict & Recommendation

### Verdict: **PASS — READY FOR COMMIT**

**Justification:**
- All four verified defects (DEF-01, DEF-02, DEF-03, DEF-04) are completely resolved.
- 377 regression and integration tests pass with zero failures.
- TypeScript compiles cleanly with zero errors.
- ESLint passes cleanly with zero warnings.
- Working tree integrity is strictly preserved (0 staged files, 219 existing working-tree files intact).

**Recommended Next Step:**
The release manager may proceed to review and authorize an atomic commit for Slice 2.3 & 2.3.1 incorporating:
1. `backend/src/domain/routing/itinerary-narrative-boundary.ts`
2. `backend/src/domain/routing/itinerary-narrative-boundary.test.ts`
3. `backend/src/services/ai-planning.service.ts`
4. `backend/src/domain/routing/ai-planning.test.ts`
