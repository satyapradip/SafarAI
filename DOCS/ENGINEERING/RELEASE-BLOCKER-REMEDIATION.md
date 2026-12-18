# Garage privacy and route-map recovery

> **Historical record.** The steps and findings below apply to the original review. For the current implementation see [the release checklist](07-mvp-and-release.md) and [test evidence](06-testing-evidence.md).


## Integrated release audit at 74bb9de

**10 December 2026.** The verified origin/main commit is 74bb9de4938483281a473a896a371022c6b55406. The original checkout was on chore/staging-infrastructure at 70bf9b6 with three modified and three untracked files. All local checks below used a fresh worktree. The sections following this audit record earlier candidates.

| Integration gate | Result and evidence |
|---|---|
| Git | PASS. [#15](https://github.com/satyapradip/SafarAI/pull/15) merged at ffd902b and [#16](https://github.com/satyapradip/SafarAI/pull/16) at 74bb9de. Both PR heads are ancestors. All 18 changed paths apart from the shared checkpoint match their respective PR heads. Both checkpoint sections are present. [#14](https://github.com/satyapradip/SafarAI/pull/14) was closed without merging. Both merged PRs recorded comments and no approval review. |
| CI and security scanning | PASS. CI and GitGuardian passed on both final PR heads. The [integrated main job](https://github.com/satyapradip/SafarAI/actions/runs/48548429127/job/149158648913) passed. GitHub reported only verify on the merge SHA. |
| Build and tests | PASS. Fresh offline install, pinned production build, typecheck, lint and 15 offline staging checks passed. Vitest recorded 913 frontend, 1,740 backend and 445 shared assertions passed. SKIPPED locally: 33 backend assertions requiring disposable resources or the CI scale harness. |
| Database and garage | PASS in disposable CI. 56 database tests passed without skips. The workflow checked upgrades through 0007, a preserved pre-upgrade row, runtime privileges, restore, spatial queries, recovery expiry/reuse and concurrent holds. The separate scale test verified the final vehicle and full fleet matrix. At 5/100/1,000 vehicles the responses were 2,049/42,114/421,014 uncompressed bytes. Warm p50 latency was 1.88/3.77/18.68 ms and p95 was 2.81/5.48/21.83 ms across 20 reads per size. Byte counts matched the previous baseline; the timing samples are runner-specific. |
| Traveler workflows | PASS in production Chromium with local fixtures. The original EV and petrol planner, traveler journey, authentication, landing entry, account/SOS, two-owner garage and hold drivers passed. They cover independent route and cost calculations, 1,000th vehicle selection, late station responses, unknown availability, local hold ownership and cancellation, and account isolation. CoPilot provider order and local-only answers were checked with stubs. |
| Basemap | PASS. The local production page displayed 12 successful real raster tile responses, NH48, Khandroli, and visible OpenStreetMap attribution. The station marker was synthetic. The outage, retry and geometry tests used intercepted tiles; the real viewport made no directions request. |
| Direct planner visit | FAIL on integrated main. The existing place-picker-enter driver timed out waiting for the first suggestions. Holding the initial client JS reproduced a form that accepted typing before draft restoration and never displayed the matching Pune option. The [targeted fix and controlled regression](https://github.com/satyapradip/SafarAI/pull/18) passed locally on 218f0fba87b30b3103ae2b9621eff778db527246. Review the exact PR head before merging. |
| Operator instructions | Corrected STAGING-RUNBOOK.md against the actual seven migration directories, hosted-origin renderer, API-only provider overlays and nginx configuration path. |

**Local reproduction.** Node 24.22.1 and pnpm 11.22.0. Run `pnpm install --offline --frozen-lockfile`, `pnpm --dir backend exec prisma generate`, then `pnpm exec turbo run build --concurrency=1`, `pnpm exec turbo run typecheck --concurrency=1`, `pnpm exec turbo run lint --concurrency=1` and `node infra/staging/validate-config.cjs --offline`. Run `pnpm exec vitest run --minWorkers=1 --maxWorkers=1 --reporter=json` in frontend, backend and packages/types. Run the frontend production server on loopback port 3196 and the planner/traveler Express fixtures on 3197/3198. Use `playwright-cli run-code --filename <driver>` with frontend/tests/*.browser.js and the account-sos driver under final-release-audit. For the shared production server, substitute only loopback port and screenshot paths in temporary copies.

**Hosted acceptance.** The owner confirmed SafarAI runs locally and has no hosted origin or custom domain. GitHub reported no environments or deployments. Local backend development variable names exist for Gmail and both models. An approved staging mount, account, recipient and provider budget are absent. No hosted login, SMTP delivery, live directions, operator telemetry or live model call ran.

1. **BLOCKED — hosted ingress and sessions.** Owner chooses a platform and approves a generated HTTPS origin. Engineering then verifies same-origin REST, secure cookies, two-tab refresh/logout and a real WebSocket connection through the ingress.
2. **BLOCKED — recovery.** Owner approves a synthetic account, recipient, secret references and supported mail transport. Engineering verifies one delivery, reset and reuse rejection.
3. **BLOCKED — station truth.** Owner supplies a public reference station and an approved source and timestamp. Engineering compares location, source freshness and reported availability. Live directions are deferred by owner decision.
4. **BLOCKED — live models.** Keep CoPilot local and provider keys unmounted. Revisit after the owner approves egress, synthetic input and a request budget.
5. **Smallest next hosting action.** Approve a personal-use frontend-only Vercel preview with its generated HTTPS address and no backend secrets. The [frontend-only rehearsal and Vercel settings](STAGING-RUNBOOK.md#first-free-frontend-preview) passed locally with same-origin paths, a successful guest handoff and an honest sign-in error when the API was absent. Localhost defaults target the visitor's machine. Full staging separately needs a stable ingress, Node API/Socket.IO, PostGIS, persistent Redis, migration identity and supported outbound mail. The existing Compose secret paths target that stack; a split deployment requires its own configuration review.

Vercel Hobby is for personal, non-commercial use. Render Free blocks SMTP ports including 465, expires its free Postgres database after 30 days, and loses free Key Value data on restart. Cloudflare Quick Tunnels require the local process to stay running and provide temporary URLs. [Vercel Hobby](https://vercel.com/docs/plans/hobby) · [Render free limits](https://render.com/docs/free) · [Cloudflare Quick Tunnels](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/)

## Place confirmation and traveler regression checkpoint

[Traveler PR #15](https://github.com/satyapradip/SafarAI/pull/15) carries [implementation commit 9d78bf4](https://github.com/satyapradip/SafarAI/commit/9d78bf43e6d02ae782f31be3fe16d762d1c63659). GitGuardian passed. The [candidate CI job](https://github.com/satyapradip/SafarAI/actions/runs/48528776447/job/149090407833) passed, including all 56 database tests without skips and the migration, spatial and restore checks. Human review is pending.

The branch starts at the PR #13 merge, f97d13df6968e8ae85a1f1441c2d2ea4de73914b. Its main CI passed. PR #13 had an automated comment and no recorded approval review.

**Defect and fix.** On a 375 px viewport, editing the destination after highlighting a suggestion cleared the active index. With a settled result list, Enter reached the parent form, which moved focus away and closed the choices. The original planner timed out on Pune Hinjewadi. A focused browser regression independently observed an implicit submit and lost focus on the original code. The open combobox now handles Enter and selects only the explicitly active result. This preserves unconfirmed text and keyboard selection.

| Provider-free evidence | Result |
|---|---|
| Original release planner driver, two consecutive runs | PASS on mobile petrol and desktop EV with normal keyboard and pointer input |
| New place-picker browser regression, repeated | PASS at 375 and 1366 px |
| Traveler journey, production Chromium and loopback Express | PASS including the last of 1,000 synthetic vehicles, out-of-order station responses, partial and failed street tiles, unavailable geometry, CoPilot and account isolation |
| Station search, isolated delayed response | PASS. An older empty reply arrived after the newer result; the newer station remained selectable |
| Charging holds, mobile and desktop | PASS. Controlled cancellation, offline recovery, one DELETE, ownership and account switch |
| Entry, auth and garage browser drivers | PASS. Valid and invalid return paths, signup, rejected sign-in, two-tab restore, recovery retry and two distinct owners |
| Vitest individual assertions | 912 frontend, 1,740 backend and 445 shared passed. 32 database-dependent assertions skipped locally. Zero failures |
| Pinned production build, typecheck, lint, staged whitespace | PASS |

The EV fixture covered 100 km in 2 h and used 15.2 kWh (100 × 0.145 + 2 × 0.35), giving 74.3% arrival from a 73.6 kWh battery starting at 95%. The independently editable cost calculator showed ₹160 at 16 kWh/100 km and ₹10/kWh. Petrol covered 120 km in 2 h, 8 L at 15 km/L, and ₹800 at ₹100/L. Fixture replies preserve unknown occupancy and distinguish local holds from operator bookings.

**Reproduction.** Build with Node 24.22.1 and pnpm 11.22.0. Run pnpm exec turbo run build, typecheck and lint separately with --concurrency=1. In frontend, backend and packages/types run pnpm exec vitest run --minWorkers=1 --maxWorkers=1 --reporter=json and count individual assertion statuses. For browser checks use the production server at 127.0.0.1:3196 and planner-browser-api.ts / traveler-journey-api.ts on 3197 / 3198. Use playwright-cli run-code --filename for release-planner, place-picker-enter, traveler-journey, traveler-auth, traveler-entry, garage-session and charging-holds under frontend/tests. Use temporary screenshot paths or the corresponding documented local driver ports when replaying. A repeated run against a long-lived fixture returned HTTP 429 RATE_LIMITED from /routes/plan and surfaced a retry message. A fresh fixture passed the full journey without changing application rate limits.

The component fix is in frontend/src/components/ui/combobox.tsx. The new regression is frontend/tests/place-picker-enter.browser.js. frontend/tests/traveler-journey.browser.js checks the large garage and delayed station order. Hosted HTTPS sessions, live provider accuracy, telemetry and email delivery require hosted acceptance.

## Release decision

Base and PR #12 merge: `14211f89e2e2375e0d8b51e23ce238076b03144d`. Review branch: `fix/garage-basemap-readiness`. The candidate is an unstaged working tree. The [baseline workflow](https://github.com/satyapradip/SafarAI/actions/runs/48509686069/job/149024469232) passed, including the disposable PostGIS step. The reported 56 database tests belong to the base SHA. Candidate CI, GitGuardian and disposable PostGIS require a reviewed commit and PR.

| Decision | Verdict | Evidence or gate |
|---|---|---|
| Submit the two fixes for PR review | Ready after local review | Isolated changes, HTTP and production-browser evidence below. CI and GitGuardian will apply to the published head. |
| Hosted staging acceptance | Blocked | Approve origins, fix the validator and gateway configuration, provision API-only secrets and approved outbound connectivity. Run candidate PostGIS CI. |
| Production | Blocked | Hosted session, delivery, road/station reference and provider checks are outstanding. Resolve the intermittent planner interaction and establish fleet capacity before broad rollout. |

## Garage privacy

Two real HTTP requests to the fixture-backed Express application demonstrated the defect. Only status and cache directives were recorded. Browser session tests use synthetic accounts. The service's owner and stored fleet predicates, DTOs and database behavior are unchanged.

| Request | Base | Candidate |
|---|---|---|
| Guest GET /api/v1/vehicles | 200, Cache-Control absent | 200, private, no-store |
| Owner GET /api/v1/vehicles | 200, Cache-Control absent | 200, private, no-store |

The router now sends `Cache-Control: private, no-store` before optional and mandatory authentication, authorization and controller validation. Supertest opens a real HTTP listener against the app, with Prisma replaced at the repository boundary. The regression matrix covers guest and owner lists (200), owned detail (200), foreign and unknown IDs (404), guest detail (401), managed-fleet and other-fleet detail (200/404), and a repository failure (503). Public station discovery and raster caching use separate routes.

### Garage size and compatibility

`vehicle.service.ts` applies owner or verified fleet scope, orders by creation time, and fetches the complete set. Prisma indexes both owner and fleet ID. Dashboard picks the first vehicle and displays summaries. Profile and battery derive views from the list, the trip planner offers saved vehicles, the legacy route planner renders its options, and the booking form selects an owned vehicle. The fleet battery screen reads a separate fleet-matrix endpoint and exports the full matrix. A cap could hide a selectable vehicle or truncate an export. The dashboard, profile, booking and traveler planner scope queries by session or account. The legacy planner uses a shared key; the auth provider clears the QueryClient on session changes.

Keep the full array contract for the initial controlled traveler staging cohort. Fleet-scale production sizing remains unverified. Measure list cardinality, response size and p95 latency for representative fleets before rollout. If pagination is needed, add an opt-in cursor contract with a stable (createdAt, id) order, the same ownership predicate, and a page envelope with nextCursor. Preserve the existing array for legacy callers. Migrate selectors to search or load subsequent pages, retrieve the selected ID directly after reload, and verify selection of the final vehicle across multiple pages. Keep fleet totals and exports complete. No list cap, query, transaction, index or migration change in this candidate.

## Map behavior

**Street-map verification.** The route and station maps use Leaflet with the standard OpenStreetMap raster layer. Both now request the canonical HTTPS tile hostname, keep visible attribution and let the browser cache tiles normally. The station page loaded real PNGs and displayed NH48, local roads, waterways and the names Khandroli and Dolavli. The station marker in the screenshot is synthetic and its availability is unknown. [Production browser screenshot with real street tiles](evidence/release-remediation/live-street-map.jpg) · [OpenStreetMap tile usage policy](https://operations.osmfoundation.org/policies/tiles/)

**Driving directions.** The backend routing service registers the Ola Maps provider. Its adapter uses returned geometry or decodes the overview polyline, and rejects missing geometry. The results page passes that geometry to the map. Public tiles supply geographic context independently of Ola. The EV and petrol acceptance fixtures use synthetic route coordinates. At the user's request all directions tests were provider-free. Current Ola credentials, live road selection, current traffic, ETA and real charger status remain unverified.

**Loss and recovery.** The baseline showed a polyline over a blank map when tiles failed. The route and station views now keep the Leaflet canvas invisible and inaccessible while no current visible tile has loaded. Pending tiles show a loading message. A fully failed viewport shows a compact notice and **Retry street map**. Trip facts and station lists remain usable. Retry replaces only the tile layer at the existing camera position. Partial coverage allows interaction and old-zoom responses cannot reveal a failed current view. A routing failure separately withholds the road and start action. The map does not download an offline tile cache or retry in a loop.

| Evidence | Desktop | Mobile |
|---|---|---|
| Total visible tile loss, canvas hidden | [1280 × 820](evidence/release-remediation/desktop-outage.jpg) | [375 × 944](evidence/release-remediation/mobile-outage.jpg) |
| Fully recovered synthetic tiles | [1280 × 820](evidence/release-remediation/desktop-recovered.jpg) | [375 × 944](evidence/release-remediation/mobile-recovered.jpg) |

These are map-card captures from production Chromium at the stated viewport sizes. The pale grid is a local tile fixture. The active map restored its overlay as usable tiles arrived after retry. Healthy captures used a separate tab reopening the same saved trip at each size, after all visible current-level tiles loaded. The browser checked start/end direction, both pin anchors and fitted bounds against the asymmetric route, pending and partly failed tiles, old replies arriving after a zoom, recovery without remounting, and panning. Separate screenshots show [the base without an outage notice](evidence/release-remediation/before-outage.jpg) and [routing failure with no road](evidence/release-remediation/no-road.jpg). The result screen omits the map altogether on a routing error.

**Street-map follow-up results.** Frontend typecheck, lint and production build passed. All 912 frontend tests passed. All 67 provider-free tests in the Ola adapter, polyline/maneuver, route cache and routing service suites passed. Both the real station basemap check and the simulated traveler map failure/retry journey passed. The unchanged planner interaction (with the test tile hostname updated) timed out twice at the Pune Hinjewadi suggestion, before route calculation. The separate diagnostic that refocused the field completed both real Express fixture journeys and verified EV and petrol estimates. Keep the place-picker issue open. No production traveler coordinates or paid directions requests were used.

## Staging gates in execution order

1. Approve the HTTPS origin and the intended same-site frontend/API topology. Configure the gateway host and WebSocket origin allowlist for that exact origin. The base gateway currently admits localhost. Keep the API, databases and model credentials private. The checked-in static staging validator expects migrations 0001–0006 while the tree also has 0007_password_recovery. Review the separate staging/Gmail worktree for applicable fixes, add positive and negative configuration tests and validate the reviewed Compose configuration before staging.
2. On that origin, verify signup, login, refresh after reload, two-tab refresh, logout and failure recovery. The API refresh cookie is host-only, HttpOnly, Secure in production, SameSite=Strict, and scoped to /api/v1/auth. Express CORS uses the configured origin with credentials. Prefer the existing same-origin /api/v1 gateway. An unrelated cross-site frontend/API pair cannot rely on Strict refresh cookies.
3. Verify **one** recovery email after approval of sender, recipient and origin. Current base Compose mounts postgres_runtime, redis_password, jwt_access and jwt_refresh on the API. Its entrypoint exports database, Redis and JWT settings only. No Gmail overlay is present on this base. Proposed optional API-only file mounts from the external staging secrets directory: GMAIL_USER → RECOVERY_SMTP_USER, GMAIL_APP_PASSWORD → RECOVERY_SMTP_PASSWORD, EMAIL_FROM → RECOVERY_EMAIL_FROM. Set RECOVERY_SMTP_HOST and RECOVERY_SMTP_PORT for the approved transport and derive RECOVERY_PUBLIC_ORIGIN from the explicitly approved HTTPS origin. Never mount the backend environment file. Preserve TLS certificate verification.
4. Verify one reference road route and one known station against an approved source. Record direction, distance, time, timestamp and the difference between an observation and current availability. Keep a SafarAI hold distinct from an operator reservation.
5. Mount optional Mistral and Gemini secret files on the API alone, exporting MISTRAL_API_KEY and GEMINI_API_KEY at process startup. Keep MISTRAL_MODEL, GEMINI_MODEL and COPILOT_PROVIDER server-side. Add a separate strict single-line reader for provider and recovery values, rejecting missing, empty, multiline or malformed configured files without logging values. Preserve the existing 64-hex infrastructure validation. Both API networks are internal, so mounts alone cannot supply outbound access. Review an allowlisted egress path for approved SMTP and model hosts before enabling integrations. Preserve internal data networking and TLS verification. Confirm data minimization, model access and test budget, then run one synthetic Mistral success and controlled Gemini fallback. Check the deterministic behavior when both are unavailable. No approved live domain, recipient or budget was assumed.

## Validation

Local toolchain: Node 24.22.1, pnpm 11.22.0, frozen lockfile, no local database. All suites and journeys ran serially. The backend loaded synthetic fixtures with database integration disabled.

| Local check | Passed | Failed | Skipped |
|---|---:|---:|---:|
| Backend Vitest | 1740 | 0 | 32 |
| Frontend Vitest | 912 | 0 | 0 |
| Shared types Vitest | 445 | 0 | 0 |
| **Unit and provider-free integration total** | **3097** | **0** | **32** |

Counts use individual JSON assertion statuses. The skipped cases belong to the database API, station repository, capacity and password recovery integration suites. Typecheck, ESLint and production build each exited 0. The final frontend layout was typechecked, linted, built and tested again. No dependency, runtime environment or deployment change was needed.

**Commands.** From the review worktree, the core commands were `pnpm.cmd install --offline --frozen-lockfile`, `pnpm.cmd exec turbo run typecheck --concurrency=1`, `pnpm.cmd exec turbo run lint --concurrency=1`, and `pnpm.cmd exec turbo run build --concurrency=1`. In backend, frontend and packages/types separately: `pnpm.cmd exec vitest run --maxWorkers=1 --minWorkers=1 --reporter=json --outputFile=<temporary-report>`. For the final frontend-only checks the Turbo runs added `--filter=@safarai/frontend`. Prisma client generation was local. Browser fixtures used `pnpm.cmd --dir frontend exec next start -H 127.0.0.1 -p 3196`, `pnpm.cmd --dir backend exec tsx test-support/planner-browser-api.ts` and `pnpm.cmd --dir backend exec tsx test-support/traveler-journey-api.ts`. Use the [browser helper](FINAL-MAP-AUTH-AI-DATABASE-AUDIT.md) from the current worktree with each driver below. It runs `playwright-cli run-code --filename <driver>` and allows temporary screenshot output. The deterministic browser suites intercepted all tile requests. A separate station-page check allowed a single real OSM viewport with synthetic station data. The final capture used 12 successful PNG responses. A one-tile central Pune diagnostic also returned HTTP 200 and showed Shivaji Road and Shaniwar Peth.

**Production Chromium, previous garage/map checkpoint.** Results: 7 passed, 0 failed, 0 skipped. Seven distinct regression drivers cover the release journeys. The final driver results are listed below. The additional planner refocus diagnostic is excluded from the pass count.

| Driver | Result | Local evidence |
|---|---|---|
| traveler-journey.browser.js | PASS | Fitted asymmetric route, outage, delayed and partial tiles, recovery, station data and CoPilot isolation |
| garage-session.browser.js | PASS | Two owners, delayed second garage, sign-out, Back and reload |
| release-planner.browser.js | PASS on final run, intermittent earlier | EV and petrol independently calculated, input preservation and stale responses |
| traveler-auth.browser.js | PASS | Rejected sign-in, signup, recovery retry, invalid reset, reload and two-tab session restore |
| traveler-entry.browser.js | PASS | Starter handoff, safe and invalid return paths, signup, duplicate registration and retry |
| charging-holds.browser.js | PASS on final run | Synthetic local cancellation, ambiguous outcomes, retry and account switching |
| account-sos.browser.js | PASS | Dashboard, history retry, protected route after logout and SOS permission denial |

Two earlier guest planner runs timed out waiting for the Pune choice on mobile. On diagnostic reproduction, the destination still contained Maharashtra but had lost focus, aria-expanded was false and the option list was empty. Refocusing allowed the full journey to complete. The unmodified driver subsequently passed on the final build. Track the rapid edit + Enter interaction with a controlled delayed suggestion before broad rollout. One earlier hold run timed out at offline confirmation and passed on two subsequent runs. A repeated traveler journey also timed out waiting for the synthetic station after successful map assertions. No root cause is established for either timeout. Initial new-driver failures from a duplicate local name, a missing synthetic owner ID and measuring geometry before fit settled were corrected before final validation.

**Functional checks.** The two-owner garage run used the real profile, sign-out and login UI with synthetic responses. It verified the first garage disappeared on sign-out, Back and protected reload, while the second owner's response was held, and after the second owner reloaded. The route and authorization test suite separately exercised the real Express routes. The EV fixture returned 100 km in 2 h, 15.2 kWh (100 × 0.145 + 2 × 0.35) and 74.3% arrival charge (95 − 100 × 15.2 / 73.6). The independent calculator at 16 kWh/100 km and ₹10/kWh showed ₹160. The petrol fixture returned 120 km in 2 h and 8 L at 15 km/L, costing ₹800 at ₹100/L. Missing and stale station observations remained unknown. Hold UI described local records and reconciled ambiguous cancellation. The backend CoPilot and itinerary stub cases covered valid Mistral, malformed output, timeout, Gemini fallback, deterministic degradation and the explicit local CoPilot opt-out. The traveler browser discarded a pending answer after sign-out, checked account ownership, and exercised off-topic, unknown availability and missing-cost responses. These checks establish the behavior of fixtures and output guards. Live provider accuracy and charger telemetry require separate evidence.

**Candidate external checks.** Three pending PR checks or check groups: required CI, its disposable PostGIS step, and GitGuardian. Five hosted verification groups are listed above in execution order. No hosted pass or failure is claimed.

## Changed files

20 unstaged files. Other worktrees were preserved.

- `DOCS/ENGINEERING/FINAL-MAP-AUTH-AI-DATABASE-AUDIT.md`
- `DOCS/ENGINEERING/RELEASE-BLOCKER-REMEDIATION.md`
- `DOCS/ENGINEERING/evidence/release-remediation/before-outage.jpg`
- `DOCS/ENGINEERING/evidence/release-remediation/desktop-outage.jpg`
- `DOCS/ENGINEERING/evidence/release-remediation/desktop-recovered.jpg`
- `DOCS/ENGINEERING/evidence/release-remediation/live-street-map.jpg`
- `DOCS/ENGINEERING/evidence/release-remediation/mobile-outage.jpg`
- `DOCS/ENGINEERING/evidence/release-remediation/mobile-recovered.jpg`
- `DOCS/ENGINEERING/evidence/release-remediation/no-road.jpg`
- `backend/src/routes/vehicle-battery.ownership.test.ts`
- `backend/src/routes/vehicle.routes.ts`
- `frontend/src/app/(dashboard)/routes/planner/page.tsx`
- `frontend/src/app/(dashboard)/stations/page.tsx`
- `frontend/src/app/trips/[id]/page.tsx`
- `frontend/src/components/map/LeafletRouteMap.tsx`
- `frontend/src/components/map/RouteBasemap.tsx`
- `frontend/src/components/map/StationLocatorMap.tsx`
- `frontend/tests/garage-session.browser.js`
- `frontend/tests/release-planner.browser.js`
- `frontend/tests/traveler-journey.browser.js`

Proposed commit: `fix: protect garage responses and require visible street tiles for map overlays`.

## Hosted configuration and garage measurement checkpoint

[Staging PR #16](https://github.com/satyapradip/SafarAI/pull/16) contains [implementation commit e6651fb](https://github.com/satyapradip/SafarAI/commit/e6651fbd36c5f6308782110ad4afd4df2a00420e). Its Git tree matches f1ddd99 exactly. GitGuardian passed on the replacement PR; its [CI run](https://github.com/satyapradip/SafarAI/actions/runs/48529480903) passed for the corrected single-commit candidate, with 56 database tests and a successful restore. The 5, 100 and 1,000 vehicle samples repeated the exact byte counts below, with p50/p95 of 2.51/4.61, 5.10/6.27 and 28.36/32.06 ms respectively. PR #14 is superseded. The operator should verify the review head and current checks before merging.

Base `f97d13df6968e8ae85a1f1441c2d2ea4de73914b`. The base Compose file keeps the API, web, PostGIS and Redis internal, and binds the gateway to loopback. An operator must terminate TLS in front of that gateway and preserve the approved Host. Configure one canonical HTTPS DNS origin in STAGING_ORIGIN before building web assets. The gateway rejects unmatched hosts, uses that exact socket origin and forwards the configured HTTPS scheme. The API uses the same origin for credentialed CORS and recovery links. The localhost profile still works for development.

The 16-file staging change can be reviewed in four groups.

- Compose and packaging: compose.staging.yaml, compose.staging.gmail.yaml, compose.staging.ai.yaml and backend/Dockerfile.
- Gateway and secret handling: infra/staging/api.sh, infra/staging/gateway.sh, infra/staging/hosted-origin.sh, infra/staging/nginx.conf and infra/staging/provider-secret.cjs.
- Verification: .github/workflows/ci.yml, infra/staging/validate-config.cjs, infra/staging/gmail-config.test.cjs, infra/staging/verify-ci-postgis.sh, backend/src/routes/garage-scale.integration.test.ts and frontend/src/lib/fleet-battery.test.ts.
- Evidence: DOCS/ENGINEERING/RELEASE-BLOCKER-REMEDIATION.md.

Apply either or both optional overlays after the base. Store the five single-line files outside the repository in STAGING_SECRETS_DIR, readable only by the intended runtime and authorized operators. Provision secret references through the hosting platform.

| Existing setting | File | API variable |
|---|---|---|
| GMAIL_USER | gmail-user | RECOVERY_SMTP_USER |
| GMAIL_APP_PASSWORD | gmail-app-password | RECOVERY_SMTP_PASSWORD |
| EMAIL_FROM | recovery-email-from | RECOVERY_EMAIL_FROM |
| MISTRAL_API_KEY | mistral-api-key | MISTRAL_API_KEY |
| GEMINI_API_KEY | gemini-api-key | GEMINI_API_KEY |

The overlays grant no outbound network path. The hosting operator must approve and provide restricted API egress for smtp.gmail.com on TCP 465 with implicit TLS and HTTPS on TCP 443 for api.mistral.ai and generativelanguage.googleapis.com. Retain certificate verification. Without those approvals use the base profile and keep live delivery and inference blocked. COPILOT_PROVIDER defaults to mistral; local disables model-backed CoPilot replies. No mailer or model code changed.

Local checks use pinned Node 24.22.1 and pnpm 11.22.0. Run `node infra/staging/validate-config.cjs --offline` (15 tests), then `pnpm exec turbo run build --concurrency=1`, `typecheck` and `lint`. CI additionally runs `node infra/staging/validate-config.cjs` against base, Gmail, AI and combined configurations, then `bash infra/staging/verify-ci-postgis.sh`. Its disposable database tests cover upgrades through 0007, restore, spatial access, least privilege, password recovery and hold concurrency.

The final CI step seeds isolated owner/fleet garages of 5, 100 and 1,000 vehicles. It reads the full API response, checks the last vehicle and every fleet export source ID, then times 20 warmed authenticated loopback reads per size. Bytes describe uncompressed JSON. Median and p95 include Express, database access, JSON serialization and client parsing on a shared runner. The browser-side CSV test checks all 1,000 output rows. No list limit or export contract changed.

Hosted acceptance remains blocked on the approved origin and ingress, authorized synthetic accounts and recipient, secret mounts, approved egress and provider budget. After origin and WebSocket verification, exercise session refresh/logout, one recovery delivery and reset, one reference route/station, then model fallback. Live directions need separate approval.

**Measured on disposable CI.** [Candidate c15a7db](https://github.com/satyapradip/SafarAI/commit/c15a7db51904f5ec563d474600af363541cd1eb9), [staging PR #14](https://github.com/satyapradip/SafarAI/pull/14), [CI job](https://github.com/satyapradip/SafarAI/actions/runs/48528562515/job/149089664309). All four rendered Compose configurations, all 56 database-suite tests, the pre-upgrade restore and the independent scale test passed.

| Authorized vehicles | Uncompressed bytes | p50 ms | p95 ms |
|---:|---:|---:|---:|
| 5 | 2,049 | 2.99 | 4.36 |
| 100 | 42,114 | 5.93 | 7.46 |
| 1,000 | 421,014 | 29.82 | 35.01 |

**Scale decision.** A full 1,000-vehicle response costs about 411 KiB before compression. Preserve the existing complete list and fleet CSV. For larger fleets, add optional cursor pagination to the interactive picker with a stable (createdAt, id) order. Ship it only with selection by ID, search across all authorized pages, and a full export test. The local 1,000-vehicle picker and full fleet CSV tests preserve those existing behaviors. These single-runner latency samples do not establish a production SLO.

The initial GitGuardian finding was a mount identifier in a synthetic entrypoint test. The revised fixture reads infrastructure mount names from the base Compose file and passes Gmail mount names to its child probe. The 15 offline tests passed again. The PR checks show results for each pushed revision.

## Direct planner entry with delayed JavaScript

**Baseline:** integrated main 74bb9de4938483281a473a896a371022c6b55406. The [integrated release audit](https://github.com/satyapradip/SafarAI/pull/17) records the original 375 px failure. The Enter fix from PR #15 still handles an open suggestion list correctly. This separate failure occurs before the first suggestion list is available.

On a direct visit, server-rendered controls accepted typing before React attached its handlers and restored the initial draft. The original place-picker-enter driver timed out waiting for the first option. The new planner-hydration driver holds only the local client JavaScript, types into the server preview when it accepts input, releases JavaScript, and checks the actual Pune suggestion. It failed on main and passed on the new build. The planner form now stays inert and the reset button stays disabled until the existing restore completes. Restore uses local state and storage; it does not wait for an external API.

| Candidate check | Result |
|---|---|
| Cold-load Chromium regression | PASS at 375 px with the same held-bundle driver that failed on main |
| Original keyboard regression | PASS twice at 375 and 1366 px without modifying the driver |
| Original EV and petrol planner and traveler journey | PASS through production Next.js and loopback Express fixtures, including 1,000th vehicle selection, map recovery, station-response order and account isolation |
| Production build, typecheck, lint | PASS on Node 24.22.1 and pnpm 11.22.0. An initial repeat build hit a Windows Prisma DLL lock from the test fixture processes. Stopping those fixtures before regeneration resolved it. |
| Frontend Vitest | PASS, 913 assertions, no failures or skips |

Run pnpm exec turbo run build, typecheck and lint individually with --concurrency=1. In frontend run pnpm exec vitest run --minWorkers=1 --maxWorkers=1. Then start the production frontend on 3196 and the repository planner and traveler API fixtures on 3197 and 3198. With one browser session per driver run playwright-cli run-code --filename against planner-hydration, place-picker-enter, release-planner and traveler-journey under frontend/tests. Keep screenshot output in a temporary directory.

Changed files are frontend/src/app/trips/plan/page.tsx, frontend/tests/planner-hydration.browser.js and this checkpoint. The candidate requires review. Hosted sessions, delivery, directions, station telemetry and live models retain the external gates documented in the integrated audit.
