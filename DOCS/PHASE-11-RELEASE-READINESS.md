# Phase 11 — Stabilization and release readiness (2026-11-02)

> **Historical record.** Findings and proposed work refer to the revision reviewed below. For the current checkout use [the documentation index](README.md) and [current handoff](PHASES.md#current-handoff).


> Historical engineering record. Findings, paths and test results reflect the snapshot below. See the [final release report](../AUDIT/FINAL-SAFARAI-MAIN-READY-REPORT.md) for the later release candidate.

Scope: verify what Phases 1–10 delivered on `feat/ui-foundation`; no new features, no redesign, no backend, schema,
security-policy or emergency-behaviour change. Verdict: **not release-ready.** Static checks and the production build
pass, but the Live Trip database work has never run against PostgreSQL, Phases 7–10 have no real-backend browser
verification, and the emergency-number list has unverified entries (§6, §8).

Evidence levels used below: **executed** (command run here, output recorded), **real-backend QA** (earlier slices,
against the local QA PostgreSQL/Redis — see `AUDIT/FRONTEND-REBUILD-PROGRESS.md`), **simulated** (browser with the API
replaced by Playwright request interception — UI behaviour only, never integration proof), **source review**.

## 1. Git state

| | Start | End |
|---|---|---|
| Branch | `feat/ui-foundation` | `feat/ui-foundation` |
| HEAD | `7a7a85511563d92495701c9f124ea23387f8bc42` | same (no commit) |
| Staged | 0 | 0 |
| Unstaged (modified/deleted) | 102 | 102 (content edits this phase: `DOCS/DATA-SOURCES.md` helpline row; `DOCS/PHASE-8-VERIFICATION-HANDOFF.md` Addendum A; `AUDIT/FRONTEND-REBUILD-PROGRESS.md` Phase 11 entry — the last two are untracked files) |
| Untracked | 77 | 78 (+ this document) |

No reset, stash, clean, checkout, commit or push. `.env` files were not read or changed. No Docker, database or Redis
was started; no Neon command was run.

## 2. Commands executed and outcomes (all on 2026-11-02, this machine)

| Command | Exit | Result |
|---|---|---|
| `pnpm --filter @safarai/types test` | 0 | 18 files, **422 passed** |
| `pnpm --filter @safarai/backend test` | 0 | 60 files (59 passed, 1 skipped), **1279 passed, 13 skipped** — the 13 need `SAFARAI_INTEGRATION_DB=1` (not run). Logged `level 50` errors are deliberate redaction-test fixtures, not failures |
| `pnpm --filter @safarai/frontend test` | 0 | 46 files, **805 passed** |
| `pnpm typecheck` (turbo, 5 tasks) | 0 | 0 errors (types, backend, frontend, config) |
| `pnpm lint` (turbo, 4 tasks) | 0 | 0 errors; 1 warning (`no-img-element`, `frontend/src/components/route/CorridorPlacesCard.tsx`, pre-existing) |
| `pnpm --filter @safarai/types build` (`tsc`) | 0 | built (`dist/` is git-ignored) |
| `pnpm --filter @safarai/backend build` (`tsc`) | 0 | built (`dist/` is git-ignored) |
| `pnpm --filter @safarai/frontend build` (`next build`, Next 16.4.3 Turbopack) | 0 | compiled in 8.8 s; TypeScript 9.2 s; 19/19 static pages; 22 routes (16 static, 6 dynamic). Run with ~1.3 GB free under a memory watch (alert threshold 400 MB, never reached). It read `frontend/.env`; any `NEXT_PUBLIC_*` value is inlined into the git-ignored `.next/` output on this machine only |

Not run: DB integration suites, migration 0003, any Socket.IO session against a running backend, any real-backend
browser journey (no infrastructure; see §5).

No regression was found that needed a code fix in this phase.

## 3. Documentation contradictions (reported, not resolved)

1. `CLAUDE.md` lists `DOCS/PAGES.md` as "not yet written"; it exists and is in use (§3, §5, §6, §10).
2. `DOCS/PAGES.md` §5.1 still specifies the headline "Plan the road. Understand the journey." and sections (Scenic
   Explorer, weather, Live Trip preview) that the implemented landing deliberately omits (DEC-070). The "Current
   implementation" note records the difference; the spec text was not changed.
3. `DOCS/PAGES.md` §6.6 requires SOS to capture emergency contacts and show dispatch states created → acknowledged;
   the backend has neither (dispatch is always `NOT_CONNECTED`, incidents live in memory).
4. Map policy: trip results render OpenStreetMap tiles (Leaflet) and place search can fall back to Photon (DEC-066),
   while Live Trip shows "map unavailable" and `DOCS/DATA-SOURCES.md` §6 says Ola tiles are not integrated. Roadmap
   decisions D4/D5 (Ola-only renderer, remove OSRM/Photon) are still open (`AUDIT/LIVE-TRIP-AUDIT.md` §8).
5. `DOCS/DESIGN.md` §21 describes a dark driving HUD (next manoeuvre, SOC, ETA); the Live Trip page is a light status
   page because those values have no source.
6. `DOCS/PAGES.md` §2.2 calls SOS "not a primary navigation destination"; SOS is in the mobile bottom bar (recorded
   as superseded in §3.1).
7. `backend/src/services/sos.service.ts` and `DOCS/DATA-SOURCES.md` §1 both say the helpline source "is still to be
   recorded"; §6 below supplies sources and finds two entries that do not hold nationally.

## 4. Integration contract audit (source review)

Every frontend `apiClient` path maps to an existing Express route (`backend/src/routes/*.routes.ts`). Findings:

| Area | Contract | Finding |
|---|---|---|
| Auth / refresh | `POST /auth/refresh` returns `{ user, accessToken }`, rotates the `safarai_refresh` cookie (httpOnly, `SameSite=Strict`, `Secure` in production, path `/api/v1/auth`) | Client matches (single-flight `refreshSession`, `user` used for restore). **Deployment constraint:** `SameSite=Strict` needs the web app and the API on the same site (registrable domain), otherwise every refresh fails. Access tokens stay valid ≤ 15 min after logout (documented) |
| Guest vs signed-in | Backend: `authenticate` on all account routes; `optionalAuthenticate` on `/vehicles` (guest `[]`), `/trips/intent`, `/trips/:id` | Frontend gating (`lib/auth-routes.ts`) matches; guests are not shown sign-in-only navigation (DEC-070). Backend remains authoritative |
| Trip planning / results | `POST /trips/intent`, `GET /trips/intent/:id`, `POST /routes/plan`, `POST /routes/calculate`, `POST /itinerary/plan` | Verified against the real backend in slice 6 (before Phases 7–10). No contract change since |
| Live Trip | `POST /trips/live {intentSessionId, vehicleId?}`, `POST /trips/:id/transition {to, expectedVersion}`, `POST /trips/:id/location {latitude, longitude, accuracyM, recordedAt}` — all `.strict()` Zod | Bodies match. Every documented error code is mapped (`lib/live-trip.ts`). Minor: the transition mutation sends `expectedVersion: trip?.stateVersion`; if the trip were not loaded the key is omitted and the API answers 400 (UI only offers transitions for a loaded trip). Accuracy 0 or > 1000 m is filtered client-side, so `positive()` is not violated. **No real DB/socket run** |
| Stations | `GET /stations` (location pair or `search`, `limit` ≤ 100), `GET /stations/:id` | Slice 7 changed the backend query path (PostGIS radius, DB filters). Unit-tested (`station.search.test.ts`); **DB integration and browser QA never ran** |
| SOS | `POST /sos` (authenticate + `rateLimiters.sos` 10/10 min per user) → 201 `SosIncidentResponse`, dispatch `NOT_CONNECTED`; `GET /sos/helplines` public; `GET /sos/:id` owner only | Client sends `{latitude, longitude, vehicleMode, notes[, tripId, currentSocPercent]}` — matches `SosEmergencyRequestSchema`. 401 → sign-in path, 429 → "not saved". Ownership and auth tested in `sos.ownership.test.ts` (mocked HTTP + real tokens) |
| Battery | `GET /battery/vehicle/:id` → `ESTIMATED` or `UNKNOWN`; 404 for foreign; 503 `BATTERY_DATA_UNAVAILABLE` | UI handles both shapes. The model SOH is rule-based (60–100 % clamp) and is labelled Estimated; the lifetime projection and tips are withheld (DEC-069). **No frontend writer for battery logs exists**, so a real user's health is always Unknown |
| Vehicles | `GET /vehicles` | No create/update/delete endpoint. Defaulted fields not shown (DEC-050/069) |
| Trip history / profile | `GET /trips` (owner-filtered, **no pagination**), `GET /auth/me`, `POST /auth/logout` | Matches. Unbounded list will grow with use (performance item) |
| Rate limiting | `express-rate-limit` with the default **in-memory store** | Limits are per process and reset on restart; with more than one instance the effective limit multiplies (already a production blocker in `DOCS/DATA-SOURCES.md` §5) |
| Realtime config | `NEXT_PUBLIC_WS_URL` (optional; default API origin) | During simulated QA the browser tried `ws://localhost:5000`, i.e. the local `frontend/.env` sets a port nothing listens on (value not printed; file not edited). Fix the environment, not the code |

## 5. Phase 8 outstanding verification

`DOCS/PHASE-8-VERIFICATION-HANDOFF.md` remains the procedure; nothing in it is complete. Addendum A (added in this
phase) covers what the original lacked: Redis failure behaviour, recovery after interrupted operations, location
rate limits, and target-safety rules. Do not run any of it against an uncertain target or the Neon development
database. Mocked and in-memory tests (`live-trip.service.test.ts`, `socket.security.test.ts`, …) do **not** replace
real PostgreSQL/Redis verification.

## 6. SOS safety review

### Behaviour (source review + simulated browser QA in Phase 10)
| Requirement | Status | Evidence |
|---|---|---|
| Calling is a user-initiated phone action | **Verified (source)** | Only `<a href="tel:…">` links (`sos/page.tsx`, `QuickSOSButton.tsx`, `LandingFooter.tsx`, `SafetyRadarBadge.tsx`); no `location.href = 'tel:'`, no auto-dial |
| Saving a record never claims to notify anyone | **Verified (source + simulated UI)** | `SOS_RECORD_EXPLAINER`, confirm copy, `describeRecordedIncident` uses the backend's `NOT_CONNECTED` message; guards in `phase10-public.test.ts`, `r0-containment.test.ts`, `lib/emergency.test.ts` |
| Guests cannot create records | **Verified (backend route + mocked HTTP test)** | `router.post('/', authenticate, …)`; `sos.ownership.test.ts` "unauthenticated caller cannot record an incident" and forged/expired token cases |
| Rate limit and authorization | **Partly verified** | 10/10 min per user configured; 429 handled in UI. Store is per process (§4). Not exercised against a running backend |
| No fabricated coordinates or dispatch | **Verified (source + simulated UI)** | Coordinates only from `navigator.geolocation`; denied path shows no coordinates; dispatch state shown only from the response |

### Emergency numbers (hard-coded in `sos.service.ts` and `frontend/src/lib/emergency.ts` fallback)
Checked on 2026-11-02 against public sources. An official MHA page returned HTTP 403 to automated fetch, so 112 rests
on MHA's listing plus contemporaneous reporting.

| Number | Shown as | Finding | Status |
|---|---|---|---|
| 112 | National Emergency Number — Police, fire and ambulance | India's single emergency number under MHA's Emergency Response Support System (ERSS), integrating 100/101/108/181 (MHA ERSS page; press coverage of the 2019 rollout) | Supported |
| 1033 | National Highway Helpline (NHAI) — National highway assistance | NHAI's toll-free 24x7 helpline (IHMCL page, posted 2023-11-17): "24x7x365 assistance to road users on NHAI's tolled stretches" | Supported, but coverage is NHAI's network, not every highway; wording could overstate scope |
| 108 | Ambulance — Emergency medical services | State-operated under the National Health Mission; parliamentary answers cite 29 States/UTs with 108 **or 102**, and 104 in Rajasthan | **Not nationally uniform** — shown as if universal |
| 1091 | Women Helpline — Women in distress | Sources disagree: DoT (2013) assigns 1091 to police women helplines; the Ministry of Women and Child Development's national Women Helpline is **181** (functional from 2018-12-03) | **Unverified / likely wrong as the national women's line** |

**Release blocker:** an emergency surface lists a number that may not connect (1091) and presents a state-dependent
number (108) as national. Fixing it changes emergency-service behaviour and both the backend list and the frontend
fallback (kept identical by test), so it needs the owner's approval. Options: (a) keep 112 and 1033 only, with 112
first; (b) replace 1091 with 181 and label 108 "Ambulance (most states)"; record the chosen sources in
`DOCS/DATA-SOURCES.md` either way.

Sources: [MHA — Emergency Response Support System](https://www.mha.gov.in/en/commoncontent/emergency-response-support-system-erss),
[IHMCL — 1033 helpline](https://ihmcl.co.in/?p=6088),
[Haryana WCD — Women Helpline 181](https://wcdhry.gov.in/women-helpline-number-181/),
[DoT — short code allocation (1091)](https://dot.gov.in/sites/default/files/DOC070613-014.pdf?download=1),
[Rajya Sabha answer on 108/102 ambulances](https://rsdebate.nic.in/bitstream/123456789/745837/1/PQ_262_05122023_U258_p352_p353.pdf),
[Gulf News — 112 launch](https://gulfnews.com/world/asia/india/single-emergency-helpline-112-launched-in-16-states-and-uts-in-india-1.1550570212519).

## 7. Legacy planner (`/routes/planner`) — assessment

| Question | Finding |
|---|---|
| Reachable? | Only by URL. No navigation item, dashboard link, landing link or 404 link (removed in DEC-070). `ChargingPlanCard`'s default `plannerHref` points to it, but the only caller relying on the default is the planner itself (trip results pass `editPlanHref`). Its own presets link to itself |
| Conflicts with `/trips/plan`? | Yes. It writes `localStorage['safarai_last_active_trip']`, the key the dashboard journey card and the header "Live trip" item read, so a planner run replaces the plan made in `/trips/plan`. It duplicates route/energy planning with different inputs |
| Unsafe or misleading? | Yes. Opens on a hard-coded preset (Mumbai BKC → Pune Hinjewadi, unsourced coordinates and a "148 km" description); energy uses conditions nobody entered (28 °C, AC on at 22 °C, 150 kg) unless edited; unlabelled inputs and 10–11 px text (Phase 10 audit). Itinerary/AI energy in the backend assumes the same conditions (`DOCS/DATA-SOURCES.md` §5) |
| Safe to retire? | Yes, in a separate approved change: redirect `/routes/planner` (and `?preset=`) to `/trips/plan` (presets map to `?from=&to=` search text), drop `ChargingPlanCard`'s default `plannerHref`, delete the page and the guard tests that read it (`release-audit`, `phase1-truth`, `lib/ev-inputs`, `lib/planner-save`). No backend change needed |

**Recommendation:** retire it before release (redirect first, delete after one release).

## 8. Release audit

### Release blockers
1. **Migration `0003_live_trip` never applied** to any PostgreSQL; no DB integration, concurrency, rollback,
   Socket.IO-against-backend or browser verification of Live Trip (Phase 8 handoff V1–V16 + Addendum A).
2. **No real-backend verification of Phases 7–10 surfaces**: stations search/details (backend query rewrite), Live Trip,
   SOS `POST /sos` 201/401/429, My Trips, Battery, Profile, guest/signed-in shell. All UI evidence for these is simulated.
3. ~~**Emergency numbers**: 1091 unverified as the national women's line; 108 presented as national (§6).~~ **Resolved 2026-11-02 (DEC-071):** list reduced to 112 and NHAI 1033; 108 and 1091 removed; 181 deferred (not operational in West Bengal).
4. **Ola Maps credential exposure** (`CLAUDE.md` known blocker): revoke/rotate; separate domain-restricted browser key.
5. **Production blockers already recorded in `DOCS/DATA-SOURCES.md` §5** still open: SOS incidents, expenses and trip
   summaries in process memory; rate limits per process; Redis must be required in production; no verified places/
   safety provider; vehicle provenance defaults; itinerary energy assumes conditions.

### High-priority fixes
1. Retire `/routes/planner` (§7).
2. Decide the map-provider policy (OSM tiles + Photon fallback vs Ola-only, D4/D5) and make Trip Results and Live
   Trip consistent.
3. Deployment: same-site web/API hosting for the `SameSite=Strict` refresh cookie; correct `NEXT_PUBLIC_WS_URL` (or
   unset it) in each environment.
4. Battery health has no way to record logs in the app; either add a log flow (feature, needs approval) or stop
   promoting Battery in navigation for users without logs.
5. Pagination or a limit for `GET /trips`.

### Non-blocking
- Unused legacy components after Phase 9: `components/battery/{SohCircularGauge,SohDegradationChart,DegradationBreakdownCards,AiBatteryCoach,DcfcSimulator}.tsx` (some read by guard tests).
- `NavKey` still contains the unused `'planner'` key and icon.
- Pre-existing CRLF files (backend services, `DOCS/legacy/*`, `frontend/src/lib/olamaps.ts`, …) — leave until a dedicated normalisation.
- 1 lint warning (`CorridorPlacesCard` `<img>`).
- Dashboard (`['dashboard', …]`) and account pages (`['account', …]`) fetch `/vehicles` and `/trips` under separate query keys (duplicate requests across pages).

### Environment-dependent checks (need a machine with Docker, ≥ 4 GB free)
Everything in Phase 8 handoff V1–V16 and Addendum A; DB integration suites (13 tests); real-backend browser journeys
for every Phase 7–10 surface; `POST /sos` against the running backend; Redis failure behaviour.

### Verified items (this phase)
- All unit/source-guard suites, typecheck, lint, types/backend/frontend production builds (§2).
- Contract shapes for auth, live trip, SOS, battery, vehicles, trips, profile (source review, §4).
- SOS behaviour requirements (§6), with the evidence level stated per row.
- Responsive (375–1440), keyboard, focus and reduced-motion behaviour of Phases 9–10 pages — **simulated API only**
  (`AUDIT/FRONTEND-REBUILD-PROGRESS.md`, Phase 9 and 10 sections). Earlier slices (auth, dashboard, planner, results)
  were verified against the real QA backend before Phases 7–10 changed shared code.

## 9. Next actions (in order)
1. Owner decision on the emergency-number list (§6), then update `sos.service.ts`, the frontend fallback and
   `DOCS/DATA-SOURCES.md` together.
2. Run the Phase 8 handoff (V1–V16, Addendum A) on a machine with Docker and ≥ 4 GB free; record evidence.
3. On the same environment, run real-backend browser QA of stations, SOS, Live Trip, My Trips, Battery, Profile and the
   guest/signed-in shell.
4. Revoke/rotate the Ola Maps credential.
5. Approved change: retire `/routes/planner`.
6. Decide map-provider policy; then address the remaining `DOCS/DATA-SOURCES.md` §5 production blockers.
