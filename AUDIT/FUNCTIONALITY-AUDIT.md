# SafarAI — Functionality Audit (Phase 0)

> Historical engineering record. Findings, paths and test results reflect the snapshot below. See the [final release report](FINAL-SAFARAI-MAIN-READY-REPORT.md) for the later release candidate.

Date: 2026-10-31 · Branch `feat/ui-foundation` · HEAD `9de2dc9` + uncommitted work.

## How each status was established
- **Confirmed** = exercised in the browser today (production build, backend responses **mocked** with Playwright) or covered by passing automated tests. Mocked ≠ live: no provider, database or Redis was contacted.
- **Live not verified** = the backend was **not started**: `backend/.env` points at a remote Neon Postgres and a remote Redis, and I did not connect to shared/remote data without your approval. Docker is not running, so no local database exists.
- Status vocabulary: CONFIRMED · PARTIAL · BROKEN · MOCK/DEMO · UNSUPPORTED · UNKNOWN.

Automated baseline today: backend 1,143 tests passed / 12 skipped (PostGIS integration suite skipped: needs DB), frontend 496 passed, `packages/types` 16 files passed; typecheck clean; lint 0 errors (4 `<img>` warnings).

## 1. Surfaces

| Surface (route) | Status | Evidence | Gaps / user impact | Sev |
|---|---|---|---|---|
| Landing `/` | PARTIAL | QA: renders, links resolve to real routes, console passes From/To as search text to the wizard (slice 1) | Legacy visual language; pricing section ("₹0" / "—") and data-principle card are honest but marketing-thin; own nav system (see consistency F4) | Med |
| Login `/login` | UNKNOWN (live) | Code: `AuthProvider` → `POST /auth/login`, access token in memory, refresh in httpOnly cookie; demo sign-in gated by `DEMO_SIGN_IN_ENABLED` (dev only); backend auth tests pass | Not exercised against a live backend | — |
| Register `/register` | UNKNOWN (live) | `POST /auth/register`; backend validation tests pass | Same | — |
| Onboarding `/onboarding` | UNSUPPORTED | No route (PAGES §5.3 "New") | First-run vehicle setup does not exist | High |
| Dashboard `/dashboard` | PARTIAL | Reads last trip from `localStorage`; links only for a real stored trip id; no API calls | No server data (vehicles, trips) even when signed in | Med |
| Vehicle (garage) | UNSUPPORTED | Backend has only `GET /vehicles`, `GET /vehicles/:id`; no create/update/delete endpoints; no UI | Users cannot add a vehicle; battery and booking depend on vehicles | High |
| My Trips `/trips` | UNSUPPORTED (UI) | `GET /trips` exists (auth); no page | Saved trips unreachable | High |
| Plan trip wizard `/trips/plan` | PARTIAL | QA: geocoded places only, blocked until two different places chosen, URL prefill cleaned; `POST /trips/intent` | Place search runs in browser (Ola) + Photon + local list (map audit); live plan not exercised | Med |
| Route planner `/routes/planner` (legacy) | PARTIAL | `POST /routes/plan`, honest charging UI states (DEC-054) | Opens on preset **Mumbai BKC → Pune** (`page.tsx:183`, 8 presets from hand-entered coordinates); duplicate of wizard function (PAGES §10.1 says it moves into `/trips/new`) | Med |
| Trip results `/trips/[id]` | PARTIAL | `POST /itinerary/plan` from stored intent; error state verified in QA inside shell | Live itinerary not exercised; needs intent session from same browser | Med |
| Live trip `/trips/[id]/live` | PARTIAL | Explicit "route unavailable", "telemetry not connected", no turn-by-turn; opt-in device watch; no shell | No socket-driven live data shown; expense tracker embedded (deferred surface) | Med |
| Trip summary `/trips/[id]/summary` | UNSUPPORTED (honest) | Page states "Trip summary unavailable"; `GET /trips/:id/summary` exists but unused | Link-reachable dead end | Low |
| `/trips/itinerary` | Legacy redirect | Redirects to `/trips/[id]` | — | — |
| Charging explorer `/stations` | CONFIRMED (mocked) | QA today: no default centre, opt-in location, place search, last-trip centre, stale-response guard, denied-permission path | Map renders OSM tiles (map audit); live station data not exercised; `OPEN_CHARGE_MAP_API_KEY` empty → only DB stations | Med |
| Charger details `/stations/[id]` | UNKNOWN (live) | `GET /stations/:id` | Not exercised | — |
| Slot hold `/stations/[id]/book` | PARTIAL (honest) | Labeled "Local slot hold · not a charger reservation" | Deferred per PAGES §10.1; depends on vehicles (no way to add one) | Low |
| Places `/places` | UNSUPPORTED (route) | Only `GET /places/corridor` (curated records) used inside planner | Curated/unsourced data (DATA-SOURCES R1-E) | Med |
| Weather `/weather` | UNSUPPORTED (route); data UNKNOWN | `OPENWEATHER_API_KEY` absent → backend returns UNKNOWN (tests show validation path) | Weather never shown | Med |
| Battery `/battery` | UNKNOWN (live) | `GET /vehicles`, `GET /battery/vehicle/:id`; empty/unknown states in code | Requires vehicle + logs that users cannot create | Med |
| AI Copilot (drawer) | PARTIAL | Opens without location (QA); `POST /copilot/query` (Gemini key set; heuristic fallback); R0 rules forbid computed range/SOC | Live answers not exercised; no `/ai` page | Med |
| SOS `/sos` | CONFIRMED (mocked) | QA: no location on open, 5 call links without permission, record disabled until fix, denied path; backend `POST /sos` requires auth and reports `NOT_CONNECTED` dispatch | Emergency contacts "not configured" (no storage); PAGES says SOS belongs in Live Trip/Profile | Low |
| Profile `/profile` | UNSUPPORTED | No route, no backend | No account management, no emergency contacts | High |
| Fleet `/fleet/battery`, Admin `/admin/stations*` | Deferred, reachable by URL | Role-guarded APIs; not in nav | Out of traveler MVP | Low |
| 404 | CONFIRMED | QA: one `<main>`, search → wizard | — | — |

## 2. Cross-cutting
| # | Issue | Evidence | Impact | Sev |
|---|---|---|---|---|
| X1 | No frontend route protection | No `middleware.ts`/`proxy.ts`; pages use `optionalAuthenticate` APIs | PAGES §3.3 says all non-public routes require auth; guests see empty/unknown states instead of a sign-in prompt | Med |
| X2 | Realtime: `station:occupancy_changed` emitted, but stations page deliberately does not subscribe (REST authoritative); `trip:join`/`telemetry:push` exist with no producer | `backend/src/realtime/socket.ts` | Header shows "Connected/Offline" only | Low |
| X3 | Expenses API exists (`/trips/:id/expenses`) with only an embedded tracker in Live Trip | `TripExpenseTracker.tsx` | Deferred surface inside a driving view | Low |

## 3. Reproduction notes
- Mocked QA scripts: `.playwright-mcp/qa-sos-stations.js`, `qa-regression.js`, `qa-race.js` (git-ignored).
- Live checks need a database you approve (see roadmap blockers).
