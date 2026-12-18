# SafarAI final map, authentication, AI and database audit

> **Historical record.** The steps and findings below apply to the original review. For the current implementation see [the release checklist](07-mvp-and-release.md) and [test evidence](06-testing-evidence.md).


See the [garage privacy and basemap remediation checkpoint](RELEASE-BLOCKER-REMEDIATION.md) for follow-up evidence on PR #12.

10 December 2026. Pre-publication audit snapshot of branch `fix/planner-journey-validation` in `E:\SafarAI-planner-validation`.

| Decision | Verdict | Evidence needed to advance |
| --- | --- | --- |
| Local functional readiness | **PASS for the tested traveler flows.** Both AI features select Mistral first and Gemini second. Six browser drivers and 3,087 unit/service tests passed. | Review the findings below. |
| Readiness to enter staging | **Conditional.** Suitable for review and preparation of an isolated staging candidate. | Approve the local diff, then obtain CI evidence for the exact candidate, including disposable PostGIS. Confirm how the staging API receives both provider secrets. |
| Production go-live | **BLOCKED.** The changes are local. Hosted session behavior, recovery delivery, live model behavior and operational data freshness are unverified. | Close the candidate-specific database and hosted acceptance gates before release. |

**Publication and release evidence.** This report records the working-tree audit before publication. For subsequent candidate and merge results, consult the GitHub checks for the exact commit. Hosted acceptance and the two product findings below remain separate release work. [SafarAI CI runs](https://github.com/satyapradip/SafarAI/actions/workflows/ci.yml)

## Release findings, in priority order

| Status / priority | Reproduction or observation | Impact and smallest follow-up |
| --- | --- | --- |
| BLOCKED · release | Fetched main and local HEAD are both `451dffbf13838f649fb2a584175afe0d63bd80f6`. At audit time the planner and provider changes were unstaged. Main CI passed on the committed parent. | Main’s result does not establish candidate database compatibility. Run the same workflow on the reviewed PR head. |
| FAIL · privacy hardening | A signed-in synthetic traveler’s garage returned HTTP 200 without an explicit `Cache-Control: no-store` header. Auth and CoPilot routes set explicit private response policies. | Set `private, no-store` on account-scoped vehicle reads and test guest, owner and denied responses. This audit did not observe one user receiving another’s cached record. |
| BLOCKED · hosted auth | The refresh cookie is HTTP-only, Secure in production, SameSite=Strict and path-scoped to the auth API. CORS allows the configured frontend origin with credentials. | Test same-site HTTPS frontend and API domains. A cross-site frontend/API pairing can prevent refresh even when login and CORS succeed. Decide hosting topology before changing cookie policy. |
| FAIL · map feedback | When all basemap tiles were blocked, the route line, both pins and route facts remained visible. The map had no explicit tile-failure status. Routing failure separately showed a route error and drew no road line. | Add a compact basemap-unavailable notice on tile errors, clear it on recovery and keep the computed route available. Add an offline→online regression. [Successful route with missing tiles](evidence/final-release-audit/map-without-basemap.jpg) · [No-road state](evidence/final-release-audit/no-road.jpg) |
| BLOCKED · AI operations | Presence-only inspection found both backend key names configured in the primary checkout and no explicit local-only override. The audit worktree has no backend runtime env file. The inspected staging Compose configuration does not wire either secret. | Configure approved server-side secret injection for the intended environment. Verify both model IDs and quotas with a synthetic traveler only after a live budget is approved. Key presence cannot verify model access. The itinerary prompt includes endpoint names and coordinates, so review location disclosure and provider retention before enabling live narratives for real travelers. |
| NOT TESTED · scale | Garage listing applies an ownership/fleet predicate but has no maximum result size; the Prisma vehicle read has no `take`. Local tests exercised small fixtures. | Add a paginated contract and bounded UI reads before a large-fleet rollout. Measure query latency and plans on representative staging data. |

## Baseline and scope

PR #11 is in the fetched main commit. The original worktree, planner, CoPilot, auth, CI-repair and release-candidate worktrees were preserved. Existing local changes included planner re-entry, keyboard place selection, mobile summary access, browser fixtures and their evidence. The explicit provider-order request is the application change made during this audit. The audit added validation coverage and evidence. No real env file was changed. The updated backend settings example contains names and defaults only.

## Model selection and correctness

| Entry point | Successful path | Failure behavior and privacy |
| --- | --- | --- |
| CoPilot guidance in `backend/src/services/travel-language.ts` | The travel service determines the facts and topic. Mistral can select one of two approved language strings by returning an allowed integer. Gemini receives the same bounded task if Mistral is missing, times out, returns an unacceptable envelope or fails validation. | Only topic, language and approved alternatives enter this call. Arbitrary generated text cannot set a price, distance or availability. With both providers unavailable, the first approved string is used. An explicit `COPILOT_PROVIDER=local` disables external CoPilot calls. |
| Optional itinerary notes in `backend/src/services/ai-planning.service.ts` | The deterministic itinerary owns route, times, energy, venues and charger facts. Mistral output passes the existing schema and narrative checks. A usable result records the actual provider, model and prompt version. | A missing, failed or rejected primary attempt permits Gemini to try. The deterministic itinerary remains usable if neither returns valid notes. Existing narrative sanitization applies to both. |
| Server transport in `backend/src/providers/text-model.ts` | Configuration names are `MISTRAL_API_KEY`, `MISTRAL_MODEL`, `GEMINI_API_KEY`, `GEMINI_MODEL` and `COPILOT_PROVIDER`. A single configured provider gets the existing time budget. Two providers share it. | Fixed HTTPS endpoints, header-based credentials, redirects rejected. The feature’s HTTP timeout budget is 3 seconds for guidance and 6 seconds for itinerary generation. No frontend provider key or new dependency. |

**PASS — provider stubs.** Verified valid primary outputs, actual itinerary provenance, fallback after invalid primary JSON/shape, CoPilot timeout, missing primary, both models unavailable and explicit local opt-out. Existing tests cover rate limits, unapproved facts, travel-only answers and narrative validation. The browser checked the UI against real loopback Express contracts with model transport disabled. The mock-model tests checked the provider boundary separately. **NOT TESTED — live model quality, multilingual accuracy, provider availability or billing.**

## Feature matrix

| Area | Expected and observed | Result and evidence |
| --- | --- | --- |
| Place search and route presentation | Typed text required an explicit match. A stale selection could not replace a new query. Swapping endpoints and editing during a pending response retained the correct route. The asymmetric Pune→Mumbai fixture pointed northwest on screen, both ends fell inside the fitted bounds and at least two markers rendered. Geometry conversion from GeoJSON longitude/latitude to Leaflet latitude/longitude was inspected. Successful local tile responses were enabled independently of a subsequent no-road failure. | PASS for geometry, bounds and failure isolation. FAIL for the missing tile notice above. `LeafletRouteMap.tsx`, planner and traveler browser drivers. |
| EV and petrol | For 100 km in 2 h at flat elevation and 25 °C, 100 × 0.145 + 2 × 0.35 = 15.2 kWh. Usable capacity was 80 × 0.92 = 73.6 kWh. Arrival from 95% was 74.3%. The separate user-rate calculator produced 16 kWh and ₹160. For 120 km in 2 h, 15 km/L at ₹100/L produced 8 L and ₹800. Incomplete EV, invalid efficiency, low charge, timeout retry and Back/Forward were exercised. Missing-elevation rules were covered in the backend suite. | PASS. Canonical route lengths were fixture inputs, not observations of real roads. [Planner calculations and screenshots](FEATURE-REFINEMENT-AND-VALIDATION.md) · [Mobile retry](evidence/final-release-audit/mobile-retry.jpg) |
| Auth forms and session | Valid login preserved a safe return path; invalid paths returned to dashboard. Duplicate signup, rejected credentials, slow requests and retry kept form behavior consistent. Registration used its issued session. Two tabs serialized refresh. Sign-out, Back and a subsequent private-route reload did not restore the synthetic account’s private history. | PASS locally. `traveler-entry.browser.js`, `traveler-auth.browser.js`, `account-sos.browser.js`, backend auth and frontend session suites. Browser fixtures simulate cookie issuance; the backend tests independently exercise rotation, replay and origin checks. |
| Password recovery | Forgot/reset forms, rejected reset and retry passed in Chromium. Backend routes use generic recovery responses and consume hashed reset state. Main’s disposable database suite covers expiry, replacement, concurrent consumption and identity revocation using a fake delivery service. | PASS for local UI and committed-main DB evidence. BLOCKED for candidate DB proof and actual mail delivery. No Gmail was sent. |
| Ownership and privacy | Synthetic identities and service/route tests exercised foreign trip/vehicle, charging hold and owned CoPilot context. The account-switch and delayed-reply cases did not render the prior traveler’s answer. Access tokens are in memory, refresh uses a cookie, and protected routes require server verification. Existing access tokens can remain valid until expiry after normal logout; refresh is revoked. | PASS for exercised ownership and session rules. Vehicle cache policy caveat above. See `trip-route.ownership.test.ts`, `vehicle-battery.ownership.test.ts`, `station.slot-hold.test.ts`, `copilot.test.ts`, `auth.security.test.ts`. |
| Chargers and holds | Connector/power filters opened the intended fixture station. Missing observations, stale observations, missing tariffs and uncertain compatibility retained their unknown states. Confirmed local-hold wording identified an app-only record. Lost acknowledgement, duplicate operations, past records, owner changes and reconciliation were checked. | PASS as local fixture/service behavior. Operator availability, reservations and real-time charger telemetry remain unverified. |
| Dashboard, garage, history | Signed-in dashboard rendered a synthetic account, an unavailable history offered retry, an empty result recovered, and guest access returned to sign-in. The signed-in planner selected a saved EV. Backend tests covered vehicle failure/ownership and the frontend suite covered history transforms. | PASS for these paths. Large fleet performance and physical-device interaction NOT TESTED. |
| Live Trip and SOS | Thirty live route tests and thirty live service tests passed, covering transition rules and failures. SOS remained reachable after sign-out. Denied geolocation left the 112 link available; the browser made no incident write or call. Backend SOS ownership tests passed. | PASS at the stated layers. A full physical live drive, cellular reconnect, emergency dispatch and physical GPS were NOT TESTED. |
| Other reachable pages | Inventory also found profile/privacy, battery, fleet battery, station administration, trip summary/itinerary, legal and error pages. | Source inventory only for the ancillary screens. The test count is not a claim of complete manual coverage. |

## Database and verification evidence

Prisma migrations run from `0001_phase1_foundation` through `0007_password_recovery`. Inspected authenticated predicates, station row locks (`FOR UPDATE` in the transaction), overlap/cancellation behavior and bounded radius reads using PostGIS `ST_DWithin`. Trip history accepts pagination. The garage read is the unbounded exception noted above. No local DB, Docker, migrations, live Redis, production credentials or mail delivery were used.

For exact committed SHA `451dffbf13838f649fb2a584175afe0d63bd80f6`, GitHub job `verify` passed the step **Verify hold concurrency and upgrades on disposable PostGIS**. Its log reported **56 database-suite tests passed without skips** and verified the pre-upgrade restore, migration ledger, fixture and spatial operation. The script checks migration upgrade from a seeded earlier schema, least-privilege runtime access, capacity concurrency, spatial repository behavior and password recovery. It does not benchmark p95 latency or certify this dirty worktree. [Verified main CI](https://github.com/satyapradip/SafarAI/actions/runs/48495724167)

Local Node 24.22.1 and pnpm 11.22.0. Final workspace build, typecheck and lint passed with Turbo concurrency one. Vitest ran with one worker. Backend **1,731 passed, 32 skipped**, frontend **911 passed**, shared types **445 passed**, total **3,087 passed, 0 failed**. The 32 skips are explicitly excluded. Final local browser checks passed for planner, signed-in discovery/CoPilot/map, account entry, refresh/recovery, charging holds and the additional dashboard/history/SOS probe. Early build and static-test failures during extraction of the shared transport were corrected and rerun. Screenshots use synthetic fixtures. [Browser SOS and account probe](evidence/final-release-audit/account-sos.browser.js)

## What I can test on my PC without Docker

Use the isolated worktree without a backend runtime env file. Start each command block in a fresh PowerShell window. Close the local processes with Ctrl+C in their own windows. All browser fixtures block remote providers. No real account is required.

**Local preparation.** Verify Node `v24.22.1` and pnpm `11.22.0` in each terminal. On this PC the pinned Node installation used for the check is available with the PATH line below. The existing worktree already has its dependencies. Set the public loopback URLs **before** building.

```powershell
Set-Location E:\SafarAI-planner-validation
$env:Path="$env:LOCALAPPDATA\npm-cache\_npx\ef8b185be06dfeb4\node_modules\node\bin;$env:Path"
node -v
pnpm.cmd -v
$env:NEXT_PUBLIC_API_URL='http://127.0.0.1:3196/api/v1'
$env:NEXT_PUBLIC_WS_URL='http://127.0.0.1:3196'
pnpm.cmd --filter @safarai/frontend build
pnpm.cmd --dir frontend exec next start -H 127.0.0.1 -p 3196
```

For planner or chatbot checks, start the two fixture APIs in separate windows from the same worktree using the pinned Node environment. Start them after the build to avoid Windows locking the Prisma generator DLL.

```powershell
# Window 2
pnpm.cmd --dir backend exec tsx test-support/planner-browser-api.ts
# Window 3
pnpm.cmd --dir backend exec tsx test-support/traveler-journey-api.ts
```

**Browser helper, window 4.** This runs a local copy of the driver on the preview port, writes screenshots into a new temporary directory and closes its browser. The interactive pages rely on those request fixtures; a bare preview URL is sufficient for visual inspection only.

```powershell
Set-Location E:\SafarAI-planner-validation
$repo=(Get-Location).Path
$cli=Get-ChildItem "$env:LOCALAPPDATA\npm-cache\_npx\*\node_modules\.bin\playwright-cli.cmd" | Select-Object -First 1 -ExpandProperty FullName
function Test-Traveler([string]$driver) {
  $dir=Join-Path $env:TEMP ('safarai-review-'+[guid]::NewGuid())
  foreach($name in 'final-release-audit','planner-validation','traveler-copilot','release-remediation') {
    New-Item -ItemType Directory -Force (Join-Path $dir "DOCS/ENGINEERING/evidence/$name") | Out-Null
  }
  $source=[IO.File]::ReadAllText((Join-Path $repo $driver))
  $source=$source -replace '127\.0\.0\.1:(3187|3194|3216)','127.0.0.1:3196'
  $file=Join-Path $dir 'check.js'
  [IO.File]::WriteAllText($file,$source)
  Push-Location $dir
  try {
    & $cli -s=safarai-review open about:blank --headed | Out-Null
    & $cli -s=safarai-review run-code --filename $file *> check.out
    if ((Get-Content check.out -Raw) -notmatch '### Result') { throw 'Browser check failed. Inspect the local check.out.' }
    Write-Output "Passed. Local evidence in $dir"
  } finally { & $cli -s=safarai-review close | Out-Null; Pop-Location }
}
```

| On my PC now | Command in window 4 | Expected screen / result |
| --- | --- | --- |
| Map and planning | `Test-Traveler 'frontend/tests/release-planner.browser.js'` | Landing → planner → EV and petrol results, including retry and safe place selection. |
| Account entry and recovery | `Test-Traveler 'frontend/tests/traveler-entry.browser.js'` then `Test-Traveler 'frontend/tests/traveler-auth.browser.js'` | Form errors and safe redirects, two-tab refresh, recovery retry. No email. |
| Chatbot, station and tile failures | `Test-Traveler 'frontend/tests/traveler-journey.browser.js'` | Owned trip facts, unknown availability, off-topic response, route overlay with blocked tiles, no-road state. |
| Local charging hold | `Test-Traveler 'frontend/tests/charging-holds.browser.js'` | Record/cancel/reconcile a synthetic hold, see the operator disclaimer. |
| Dashboard, history and SOS | `Test-Traveler 'DOCS/ENGINEERING/evidence/final-release-audit/account-sos.browser.js'` | Retry history, sign out and verify emergency link access after permission denial. |
| Primary/fallback model behavior | From the repo root, `pnpm.cmd --dir backend exec vitest run --maxWorkers=1 --minWorkers=1 src/domain/copilot/copilot.test.ts src/domain/routing/ai-planning.test.ts src/middleware/log-safety.test.ts` | Stubbed success, failure and fallback paths without model spend. |

| In disposable GitHub CI | Where to check | Acceptance |
| --- | --- | --- |
| Candidate database upgrade, concurrency and recovery | Actions → CI → verify → **Verify hold concurrency and upgrades on disposable PostGIS** | Compare the head SHA from `gh pr view NUMBER --json headRefOid` with the PR checks and workflow event. Inspect the non-skipped suite count and restore marker. A green parent run remains historical evidence. |

| On approved staging only | Required references | Smallest acceptance check |
| --- | --- | --- |
| HTTPS session | Approved web/API origins, `CORS_ORIGIN`, server JWT secret references | Sign in, reload, refresh in two tabs, sign out, then reload a protected page. Inspect cookie attributes without copying its value. |
| Recovery email | Approved HTTPS recovery origin, recipient, recovery sender and SMTP secret references | Send one approved test reset, consume once and reject reuse. |
| Routing and stations | Approved routing/provider credentials and a known reference route/station | Compare direction, road distance and timestamps; confirm unknown availability remains unknown. |
| Live model order | Server-side Mistral and Gemini key/model references and an approved request budget | Use synthetic public locations, verify Mistral attribution for itinerary notes, then exercise controlled Gemini fallback. Keep personal travel and account data out of the smoke test. |
