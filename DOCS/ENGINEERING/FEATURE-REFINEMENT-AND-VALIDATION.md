# SafarAI feature refinement and validation

> **Historical record.** The steps and findings below apply to the original review. For the current implementation see [the release checklist](07-mvp-and-release.md) and [test evidence](06-testing-evidence.md).


## Checkpoint 3. EV and petrol planner, 10 December 2026 IST

**Ready for code review.** Worktree `E:/SafarAI-planner-journey`, branch `fix/traveler-planner`. GitHub main and the local base both point to `f0d84ce8bd5dd486d19eba5e837600f763bae71f`. PR #7 merged at that SHA and its main CI succeeded. This checkpoint is local and unstaged. The original Gmail overlay and both unpublished planner fixtures remain in the release-candidate worktree. [PR #7](https://github.com/satyapradip/SafarAI/pull/7) · [Base CI](https://github.com/satyapradip/SafarAI/actions/runs/48392826688)

| Finding | Decision and evidence | Result |
|---|---|---|
| Out-of-date plan creation | Held a successful Express save, then swapped the endpoints. The baseline kept submit disabled and allowed the obsolete result handler to update the active trip. The repaired form invalidates the pending request on edit, swap, reset or unmount. A completed older server write may survive until intent expiry. Only the current response can write browser state or navigate. An injected transport timeout preserves the draft and allows a retry. | PASS, production browser regression |
| Reopen and location races | A held intent load and a held device-location callback now respect a subsequent manual edit or swap. Guest manual-vehicle initialization still permits a legitimate replan to load. Reopening an EV requests a fresh charge reading. Petrol reopens without a battery instruction. | PASS, production browser regression |
| Distance and price | Form preview uses great-circle distance × 1.25, rounds to whole km and suppresses rough estimates under 1 km. The intent preview is preliminary. Results use canonical routing distance and provider drive time. The itinerary routing adapter converts meters to km to two decimals. Its returned distance feeds the optional cost calculator. The route service can reuse a validated cached route. The browser fixture exercised a provider-shaped result and session reload, while cache behavior was covered by backend tests. | PASS in the tested paths |
| EV | For the 100 km / 2 h route, 16 kWh/100 km and ₹10/kWh rendered **16 kWh and ₹160**. With 80 kWh capacity and 95% departure charge the result showed charging unnecessary. Replanning at 30% produced a positive arrival below the requested 25% reserve. At 5% the traveler saw “Runs out.” Both insufficient-charge cases exposed the edit action and gated direct start. | PASS, production browser |
| Petrol | The reverse journey used a distinct 120 km / 2 h road route. At 15 km/L and ₹100/L the result displayed **8 L and ₹800**. The browser completed the journey without a battery or charging panel. Corrected form copy now points travelers to the itinerary calculator. | PASS, production browser |
| Cost boundaries | The formula already handled the golden quantities correctly. Kept monetary math separate from EV feasibility. Blank price yields unknown cost, zero price is free, and negative price or zero efficiency identifies the field to correct. Small positive amounts below the display precision stay distinguishable from zero. The card names rate provenance, rounding, excluded tolls and fees, and excluded charging losses for EVs. | PASS, unit and browser |
| Validation and recommendations | Form, route-estimate and backend suites cover invalid/identical coordinates, short and reversed routes, missing vehicle inputs, reserve, unreachable stations, incompatible or unverified connectors, stale availability, multiple-candidate ordering and geometric distance versus unknown road detour. Narrative-boundary tests keep calculated facts separate from optional AI notes. The browser used an empty station corridor. | PASS, automated tests |
| Privacy and ownership | Existing real Express route authorization tests with synthetic identities cover another traveler's intent, private resource and missing resource. The browser reopened guest intents. Loading a private trip from a real hosted account and durable storage requires a separate environment. | PASS in route tests. Hosted verification BLOCKED |
| Interaction | Checked widths 375, 768 and 1280, long place labels, keyboard activation and focus on the native cost disclosure, reduced motion, per-field accessible errors and horizontal overflow. Light-theme calculator text contrast measured 5.86:1 for the hint and 16.70:1 for the other sampled labels, copy and output. | PASS for the sampled controls. Full accessibility and dark-theme audits NOT RUN |

### Execution evidence

Used the pinned Node 24.22.1 and pnpm 11.22.0, offline frozen dependencies, shared types build and Prisma client generation. The production Next build used a loopback API origin. Express ran its real guest intent create/read, routes calculate/plan and itinerary handlers using the test-only in-memory state fallback. The fixture supplies route geometry, elevation, empty station results and unavailable weather. It restricts API paths, blocks unexpected fetch and Prisma use, and exposes a counter. The browser forwards local requests to Express, refuses redirects and blocks external hosts. A preliminary run detected and blocked an attempted Photon lookup. The final test uses the local location catalogue and reported zero unexpected calls.

| Check | Result |
|---|---|
| Frontend Vitest | PASS — 908 passed, zero failed or skipped |
| Backend Vitest | PASS for 1,714 executed, zero failed. SKIPPED 30 database-gated cases: station API/login 4, station repository 9, capacity 16 and password recovery 1 |
| Builds and static checks | PASS — shared types, frontend and backend production builds, frontend/backend typecheck and lint, separate fixture typecheck and ESLint, browser script syntax and Git whitespace |
| Full planner browser driver | PASS — two modes, two additional EV reserve/range cases, stale save, stale replan, late geolocation, retry, actual save/reopen, keyboard, mobile/tablet/desktop |
| Request workload | One instrumented pass observed 6 intent POST attempts: 5 accepted (including one superseded after acceptance) and 1 simulated timeout before forwarding. Also 16 intent GETs, 5 route calculations, 3 EV plan requests, 2 itinerary requests and 8 session refreshes across explicit reloads and replans. This measures one synthetic traveler. Concurrent load, tail latency, database query plans and paid-provider throughput remain NOT RUN. |
| Remote checks for these changes | NOT RUN — no commit or pull request. The green base CI applies to main. |

**Reproduce the browser check.** From a clean checkout with installed dependencies and generated Prisma client, build the frontend with `NEXT_PUBLIC_API_URL=http://127.0.0.1:3196/api/v1` and `NEXT_PUBLIC_WS_URL=http://127.0.0.1:3196`. Start the production frontend with `next start --hostname 127.0.0.1 --port 3196` from the frontend package. From the backend package run `pnpm exec tsx test-support/planner-browser-api.ts`. In a fresh Playwright CLI browser session run `run-code --filename frontend/tests/release-planner.browser.js` from the repository root. The browser driver expects the two loopback listeners. No provider key, database, Redis server or hosted credentials are needed.

### Changed files

- `frontend/src/app/trips/plan/page.tsx`
- `frontend/src/components/trip/RouteCostEstimate.tsx`
- `frontend/src/lib/route-cost.test.ts`
- `frontend/src/ui-slice1.test.ts`
- `frontend/tests/release-planner.browser.js`
- `backend/test-support/planner-browser-api.ts`
- `DOCS/ENGINEERING/FEATURE-REFINEMENT-AND-VALIDATION.md`

Six PNG files live under `DOCS/ENGINEERING/evidence/traveler-planner/`.

| Screen | Before | After |
|---|---|---|
| Mobile vehicle choice | [before-vehicle.png](evidence/traveler-planner/before-vehicle.png) | [after-vehicle.png](evidence/traveler-planner/after-vehicle.png) |
| Calculator | [before-768.png](evidence/traveler-planner/before-768.png) | [after-375.png](evidence/traveler-planner/after-375.png), [after-768.png](evidence/traveler-planner/after-768.png), [after-1280.png](evidence/traveler-planner/after-1280.png) |

### Next release work

1. Review the planner diff and fixtures. Branch publication needs approval. Merge requires reviewer approval and passing required checks on the proposed SHA.
2. Next checkpoint is charging discovery and holds, including station detail, compatibility, ownership, duplicate actions, expired holds, cancellation ambiguity and concurrent capacity. Then verify Live Trip/history, SOS/CoPilot and supporting screens.
3. Release owner supplies the approved HTTPS origin, SMTP test recipient and egress approval, a disposable PostGIS/Redis target and live-provider budget before hosted validation. Engineering verifies cookie/CORS/WSS behavior, database concurrency, provider evidence and Gmail separately. Operations verifies monitoring, backup restore and rollback before deployment.

## Checkpoint 2. Traveler authentication and recovery, 10 December 2026 IST

**Base:** GitHub main `0ee1e52b919a7b4509039c2338463cecb160b966` after PR #6. Its post-merge CI passed, including 54 disposable database cases without skips and the pre-upgrade restore check. The guarded recovery case exercises failed delivery/retry, expiry, replacement, concurrent reset submissions and rejection of previous credentials. That evidence belongs to the merged backend SHA. The current local branch `fix/traveler-auth-session` changes the frontend. [Post-merge CI](https://github.com/satyapradip/SafarAI/actions/runs/48386846358)

| Traveler action | Reproduction and decision | Verification |
|---|---|---|
| Create an account | The Express registration controller sets the refresh cookie and returns the authenticated user and access token with HTTP 201. The old page discarded that response and posted the password to login again. In Chrome a successful registration followed by a rejected login sent the traveler back to sign-in. Registration now adopts the validated session through AuthProvider in one request. A superseded request cannot navigate as a successful sign-in. | PASS in Chrome with synthetic HTTP responses. A rejected login shows an error, registration sends one POST without another login, and reload refreshes and displays the registered traveler. |
| Restore two tabs | By holding the first refresh open and loading a second dashboard, Chrome reproduced overlapping POSTs. The real backend rotates its HttpOnly refresh cookie and treats reuse as a replay. Same-origin tabs now serialize refresh via the Web Locks API when available. A queued refresh checks sign-out before sending. Tokens stay in page memory. | PASS in two Chrome tabs. The second tab queued before sending, both completed, and the unit suite covered sign-out during the wait. Browsers without Web Locks retain per-document coordination; cross-tab serialization in those environments remains unverified. |
| Sign out, retry and switch accounts | A failed localStorage write can leave reads working and returning an obsolete value. The current document now retains the intended marker, and a later storage event reconciles it. The auth provider uses a stable session-change callback, resolving the merged build's effect dependency warning. | PASS in frontend tests and the existing two-tab browser fixture. When persistent storage is denied, durability across a full reload is not guaranteed. |
| Recover a password | The actual UI was exercised from forgot-password through reset. The browser fixture supplied a generic acknowledgement, verified the fragment disappeared before submission, rejected a reset and accepted a manual retry. | PASS for the browser flow. Hosted HTTPS/cookie behavior and Gmail delivery are BLOCKED pending an approved environment, recipient and egress. No real email was sent. |

**Validation on the local changes.** Pinned Node 24.22.1 and pnpm 11.22.0. The offline frozen install, shared types build, frontend production build, typecheck, lint and whitespace check passed. Frontend Vitest passed **908 cases across 51 files**, with zero failures or skips. Executed the registration/recovery and charging-hold/account-switch fixtures against the production Next frontend on loopback. They used synthetic API responses at 375?812 and 1280?800. These browser results cover client behavior; the historical backend CI result is listed separately above.

Commands included `pnpm install --offline --frozen-lockfile`, `pnpm --filter @safarai/types build`, frontend `next build`, `vitest run --minWorkers=1 --maxWorkers=1`, `pnpm lint`, `pnpm typecheck`, and Playwright CLI `run-code --filename` for both fixtures. The existing holds fixture used a temporary loopback-port substitution for this isolated server.

**Files in this checkpoint**

- `frontend/src/app/(auth)/register/page.tsx`
- `frontend/src/providers/AuthProvider.tsx`
- `frontend/src/lib/api-client.ts`
- `frontend/src/lib/api-client.session.test.ts`
- `frontend/src/rebuild-slice1.test.ts`
- `frontend/src/root-route-collision.test.ts`
- `frontend/tests/traveler-auth.browser.js`
- `DOCS/ENGINEERING/FEATURE-REFINEMENT-AND-VALIDATION.md`

**Ready to review:** yes. **Integrated on main:** pending approval to commit and open a PR. **Ready to deploy:** pending hosted evidence. The next feature after this checkpoint is the EV/petrol calculator and planner journey.

## Checkpoint 1. Main CI repair, 10 December 2026 IST

GitHub main and the fetched origin/main point to `f73cf2effce126e4f7aca8d9a6f60544e5c8c52e`. PR #5 merged `bd98414b3546f4682af65f5b25ad55a82ff124f1` into `c9e3e0e43efad0a01dcbd678965de830c7b6ab07`. The merge tree equals the candidate tree. Local main still pointed to the first parent at inspection. The isolated repair branch is `fix/main-ci-recovery`, based on the fetched merge commit. All earlier worktrees were preserved. [PR #5](https://github.com/satyapradip/SafarAI/pull/5)

### Failed run and reproduced defect

The frozen install, build, typecheck, lint and regular tests succeeded in main run 48380442952. The disposable PostGIS step applied the migrations, reached PostgreSQL 16.16, logged the recovery fixture's delivery-failure event, wrote the Vitest JSON report and exited 1 at the guarded Vitest invocation. The old shell exited before printing the report and GitHub lists zero uploaded artifacts. The failure annotation reports the process exit code. A separate nonfatal warning identifies the missing `changeSession` dependency at `frontend/src/providers/AuthProvider.tsx:115`; review its effect lifecycle during the authentication journey. [Failed main run](https://github.com/satyapradip/SafarAI/actions/runs/48380442952)

The exact `expect.poll` expression extracted from the merge commit failed locally with `expect.poll is not a function` in Vitest 1.6.1. The exact replacement from the working diff passed against a synthetic reader that returned a pending digest on the first read and a cleared digest on a subsequent read. The historical log establishes the failing command. A new authorized database run is required to attribute every failing case and establish a green release.

### Changes proposed for review

| Path | Change |
|---|---|
| `backend/src/routes/password-recovery.integration.test.ts` | Use the pinned runner's bounded `vi.waitFor`, select only the digest and assert a boolean to avoid disclosing its value on timeout. Generate two distinct policy-compliant credentials using a common runtime helper. Preserve the target guard, ownership/session assertions, and concurrent reset test. |
| `infra/staging/verify-ci-postgis.sh` | Capture the Vitest exit code, print failed case names from its JSON and return the failure. Validate each individual case status and require a nonempty passing suite. Privilege, cleanup, checksum and restore checks remain required. |
| `DOCS/ENGINEERING/FEATURE-REFINEMENT-AND-VALIDATION.md` | Record scope, evidence, outstanding checks and decisions. |

GitGuardian identified two Generic Password findings on the recovery test in commit `c5283ce40dde050c6d67ab287aa30df493345e86`. Source inspection confirmed that both assignments included a fresh UUID and were used for a synthetic account. The proposed helper removes the two flagged template forms. Historical scanner disposition requires a reviewer; a new scan is pending publication. No finding was suppressed.

### Unpublished work reconciled with origin/main

Two previously unpublished CI paths were transferred into this repair. The optional Gmail overlay, runtime reader, tests and associated changes to the Dockerfile, API entrypoint, workflow and staging validator still differ from main or are absent there. Keep these for their own review. The candidate's `pnpm-workspace.yaml` hashes to the same Git blob as main. The two untracked planner files are a loopback Express fixture and a production-frontend browser driver. Neither exists in main. Retain them for verification during the planner journey; their presence does not establish a browser pass.

### Validation record

Local toolchain: Node 24.22.1, pnpm 11.22.0, backend Vitest 1.6.1. Database integration disabled. Tests used no real mail or live providers.

| Status | Check | Result |
|---|---|---|
| PASS | `pnpm install --offline --frozen-lockfile`, `pnpm --filter @safarai/types build`, `pnpm --filter @safarai/backend db:generate` | Frozen install and shared build succeeded. Prisma generated client code locally. |
| PASS | Original and working-tree polling expressions in an ephemeral Vitest spec | Original failure reproduced. Replacement retried and observed cleanup. The temporary test was removed. |
| PASS | `bash -n infra/staging/verify-ci-postgis.sh` and execution of its failure branch with synthetic JSON | Only the failed case name was emitted. The private sentinel and passing case were omitted. Original exit status 7 was preserved both with and without the JSON file. |
| PASS | Targeted ESLint and `git diff --check` | Passed. |
| BLOCKED | Guarded PostGIS tests, migration/restore, fresh PR scan and post-merge main CI | Pending an approved PR and disposable CI verification. |

### Backend validation and a second CI defect

On the pinned toolchain the backend production build, typecheck and full backend lint passed. The serial backend suite ran 77 files with database integration disabled. Individual assertion records show **1,714 passed, 0 failed and 30 skipped**. The skips comprise four API, nine station repository, sixteen capacity/HTTP and one password-recovery database case. The JSON report recorded success. PowerShell subsequently surfaced Vite's stderr deprecation warning as a wrapper error while collecting output; counts were independently read from the finished report.

The top-level JSON fields reported 1,744 passes and zero pending even though thirty assertion records were marked skipped. This reproduced an independent false-pass risk in the CI no-skip check. The repaired database gate rejects this real mixed report. With synthetic results it accepts all-passed cases and rejects skipped, pending, todo, failed, empty-report and empty-suite inputs. Its diagnostics exposed no assertion values. This finding does not explain the historical nonzero Vitest exit.

Commands used for backend validation: `pnpm --filter @safarai/backend build`, `pnpm --filter @safarai/backend typecheck`, `pnpm --filter @safarai/backend lint`, and, with `SAFARAI_INTEGRATION_DB=0`, `pnpm --filter @safarai/backend exec vitest run --minWorkers=1 --maxWorkers=1 --reporter=json --outputFile=<temporary-file>`.

**Ready to review:** yes, three unstaged paths. **Integrated on main:** pending approval to commit and open a PR, green disposable CI and review. **Ready to deploy:** no. The hosted traveler journeys, provider checks and release operations still require evidence.

### Feature sequence

| Journey | Evidence status at this checkpoint | Next acceptance gate |
|---|---|---|
| Authentication and recovery | Test harness repair reproduced. Hosted session and mail delivery remain unverified. | Sign-in, reload, tab/account isolation, offline logout, recovery and session revocation. |
| EV/petrol planner, maps and recommendations | Two unpublished browser fixtures identified. | Verify independent cost/range fixtures and both complete browser journeys through reopening. |
| Station discovery, holds and cancellation | Guarded suite included in the failed CI command. | Get a passing run, then check mobile/desktop retries, ownership and capacity. |
| Live Trip, history, journal and SOS | NOT RUN in this checkpoint. | Reconnect, completion, persisted history and private incident visibility. |
| Dashboard, battery, vehicles, expenses, CoPilot, privacy and station administration | NOT RUN in this checkpoint. | Inventory reachable flows and verify contracts, permissions and empty/error states. |

Frontend redesign and performance measurement start with the corresponding traveler journey. No design changes or production throughput claims are part of the CI repair. Review the first repair before moving to traveler journey one.

### Worktree manifest

The manifest uses Git porcelain v1 with all untracked paths. It does not enumerate ignored local environments. The new repair worktree contains the two reviewed paths and this report.


<details><summary>E:/SafarAI at 70bf9b6 (chore/staging-infrastructure)</summary>

```text
 M DOCS/ENGINEERING/CHARGING-HOLD-MANAGEMENT-IMPLEMENTATION-REPORT.md
 M DOCS/ENGINEERING/CHARGING-HOLD-MANAGEMENT.md
 M frontend/tests/charging-holds.browser.js
?? DOCS/ENGINEERING/CHARGING-HOLD-FEEDBACK-REMEDIATION-REPORT.md
?? DOCS/ENGINEERING/RELEASE-CONSOLIDATION-BASELINE.md
?? DOCS/ENGINEERING/RELEASE-MASTER-PROMPT.md
```

</details>

<details><summary>E:/SafarAI-release-candidate at bd98414 (release/consolidation-20261209)</summary>

```text
 M .github/workflows/ci.yml
 M backend/Dockerfile
 M backend/src/routes/password-recovery.integration.test.ts
 M backend/src/routes/recovery-availability.test.ts
 M infra/staging/api.sh
 M infra/staging/validate-config.cjs
 M infra/staging/verify-ci-postgis.sh
 M pnpm-workspace.yaml
?? backend/test-support/planner-browser-api.ts
?? compose.staging.gmail.yaml
?? frontend/tests/release-planner.browser.js
?? infra/staging/gmail-config.test.cjs
?? infra/staging/gmail-secret.cjs
```

</details>

<details><summary>E:/SafarAI-endstate at 57e3a47 (detached HEAD)</summary>

```text
M  CLAUDE.md
M  DOCS/DATA-SOURCES.md
M  DOCS/MEMORY.md
M  backend/src/controllers/carbon-analytics.controller.ts
M  backend/src/controllers/copilot.controller.ts
M  backend/src/controllers/expense.controller.ts
M  backend/src/controllers/itinerary.controller.ts
M  backend/src/controllers/places.controller.ts
M  backend/src/controllers/route.controller.ts
M  backend/src/controllers/safety.controller.ts
M  backend/src/controllers/sos.controller.ts
M  backend/src/controllers/station.controller.ts
M  backend/src/controllers/trip.controller.ts
M  backend/src/db/seed-safety.ts
M  backend/src/domain/analytics/carbon-analytics.test.ts
A  backend/src/domain/analytics/carbon-analytics.truth.test.ts
A  backend/src/domain/copilot/copilot.seeded-data.test.ts
M  backend/src/domain/copilot/copilot.test.ts
M  backend/src/domain/copilot/sos.test.ts
A  backend/src/domain/corridor-sources.test.ts
A  backend/src/domain/corridor-sources.ts
M  backend/src/domain/routing/ai-planning.test.ts
M  backend/src/domain/routing/itinerary-narrative-boundary.ts
M  backend/src/domain/routing/places.test.ts
M  backend/src/domain/routing/safety.test.ts
A  backend/src/middleware/rate-limit.test.ts
A  backend/src/realtime/socket-auth.ts
A  backend/src/realtime/socket.security.test.ts
M  backend/src/realtime/socket.ts
A  backend/src/routes/ev-inputs.test.ts
M  backend/src/routes/expense.routes.ts
A  backend/src/routes/r1e-validation.test.ts
A  backend/src/routes/sos.ownership.test.ts
M  backend/src/routes/sos.routes.ts
A  backend/src/routes/station.slot-hold.test.ts
A  backend/src/routes/trip-route.ownership.test.ts
M  backend/src/routes/trip.routes.ts
M  backend/src/services/ai-planning.service.ts
M  backend/src/services/carbon-analytics.service.ts
M  backend/src/services/copilot.service.ts
M  backend/src/services/places.service.ts
M  backend/src/services/route.service.test.ts
M  backend/src/services/route.service.ts
M  backend/src/services/safety.service.ts
M  backend/src/services/sos.service.ts
M  backend/src/services/station.service.ts
A  backend/src/services/trip-access.service.ts
M  backend/src/services/trip.service.ts
M  frontend/src/app/(auth)/login/page.tsx
M  frontend/src/app/(auth)/register/page.tsx
M  frontend/src/app/(dashboard)/admin/stations/page.tsx
M  frontend/src/app/(dashboard)/dashboard/page.tsx
M  frontend/src/app/(dashboard)/fleet/battery/page.tsx
M  frontend/src/app/(dashboard)/routes/planner/page.tsx
M  frontend/src/app/(dashboard)/sos/page.tsx
M  frontend/src/app/(dashboard)/stations/[id]/book/page.tsx
M  frontend/src/app/(dashboard)/stations/[id]/page.tsx
M  frontend/src/app/(dashboard)/stations/page.tsx
M  frontend/src/app/trips/[id]/live/page.tsx
M  frontend/src/app/trips/[id]/page.tsx
M  frontend/src/app/trips/[id]/summary/page.tsx
M  frontend/src/app/trips/plan/page.tsx
M  frontend/src/components/copilot/AIAssistantDrawer.tsx
M  frontend/src/components/copilot/CoPilotTurnByTurn.tsx
M  frontend/src/components/copilot/FloatingCoPilotButton.tsx
M  frontend/src/components/copilot/QuickSOSButton.tsx
M  frontend/src/components/landing/FeaturePillars.tsx
M  frontend/src/components/landing/FloatingTravelConsole.tsx
M  frontend/src/components/landing/HeroHorizon.tsx
M  frontend/src/components/landing/HowItWorksFlow.tsx
M  frontend/src/components/landing/LandingFooter.tsx
M  frontend/src/components/landing/LandingNavbar.tsx
M  frontend/src/components/landing/ScenicCorridorsGrid.tsx
M  frontend/src/components/landing/StatsAndTestimonials.tsx
M  frontend/src/components/landing/TierPricingMatrix.tsx
M  frontend/src/components/map/StationLocatorMap.tsx
M  frontend/src/components/route/CorridorPlacesCard.tsx
M  frontend/src/components/safety/SafetyRadarBadge.tsx
M  frontend/src/components/shared/Navbar.tsx
M  frontend/src/components/shared/Sidebar.tsx
M  frontend/src/components/station/StationCard.tsx
M  frontend/src/components/station/StationFilterBar.tsx
M  frontend/src/components/wizard/EVParamSelector.tsx
M  frontend/src/components/wizard/ModeSelectorCard.tsx
M  frontend/src/components/wizard/StepBudgetFood.tsx
M  frontend/src/components/wizard/TouristParamSelector.tsx
M  frontend/src/components/wizard/WizardSummaryCard.tsx
A  frontend/src/lib/api-client.errors.test.ts
M  frontend/src/lib/api-client.ts
A  frontend/src/lib/copilot-context.test.ts
A  frontend/src/lib/copilot-context.ts
A  frontend/src/lib/corridor-sources.test.ts
A  frontend/src/lib/corridor-sources.ts
A  frontend/src/lib/dashboard.test.ts
A  frontend/src/lib/dashboard.ts
A  frontend/src/lib/demo-access.ts
A  frontend/src/lib/emergency.sign-in.test.ts
A  frontend/src/lib/emergency.test.ts
A  frontend/src/lib/emergency.ts
A  frontend/src/lib/ev-inputs.test.ts
A  frontend/src/lib/ev-inputs.ts
A  frontend/src/lib/live-trip.test.ts
A  frontend/src/lib/live-trip.ts
A  frontend/src/lib/planner-save.test.ts
A  frontend/src/lib/slot-hold.test.ts
A  frontend/src/lib/slot-hold.ts
A  frontend/src/lib/station-availability.test.ts
A  frontend/src/lib/station-availability.ts
A  frontend/src/lib/trip-navigation.test.ts
A  frontend/src/lib/trip-navigation.ts
A  frontend/src/lib/trip-session.test.ts
A  frontend/src/lib/trip-session.ts
M  frontend/src/providers/AuthProvider.tsx
A  frontend/src/r0-containment.test.ts
A  frontend/src/release-audit.test.ts
M  packages/types/src/__tests__/places-contract.test.ts
M  packages/types/src/analytics/index.ts
M  packages/types/src/battery/index.ts
M  packages/types/src/copilot/index.ts
M  packages/types/src/enums.ts
M  packages/types/src/expense/index.ts
M  packages/types/src/itinerary/index.ts
M  packages/types/src/route/index.ts
M  packages/types/src/safety/index.ts
M  packages/types/src/station/index.ts
M  packages/types/src/tourism/index.ts
```

</details>

<details><summary>E:/SafarAI-next-upgrade-16.4.6 at 69dcf0c (chore/next-16.4.6)</summary>

```text
Clean
```

</details>

<details><summary>E:/SafarAI-verify at 533bbd3 (detached HEAD)</summary>

```text
 M .env.example
 M CLAUDE.md
 M DOCS/DATA-SOURCES.md
 M backend/.env.example
?? frontend/src/lib/olamaps.secrets.test.ts
```

</details>

## Checkpoint 4. Charging discovery and local holds — 10 December 2026 IST

**Ready for code review.** Branch `fix/charging-discovery-holds` starts at `f0d84ce8bd5dd486d19eba5e837600f763bae71f`, the fetched GitHub main and merge of PR #7. The local `main` branch was 17 commits behind that remote ref. The independent planner checkpoint remained unstaged in its worktree (13 files). The release-candidate worktree retained its Gmail and planner changes. This checkout contains the charging change only. [PR #7](https://github.com/satyapradip/SafarAI/pull/7) · [Post-merge CI](https://github.com/satyapradip/SafarAI/actions/runs/48392826688)

| Traveler action | Baseline observation and repair | Evidence |
|---|---|---|
| Search for a suitable connector | With CCS2 and a 50 kW minimum, the original database predicate could accept a slow CCS2 connector using another connector's higher station maximum. The route test failed on the missing connector power predicate. Type, power and tariff constraints now apply to the same connector in one database filter. Power-only searches can still use a reported station maximum. | PASS in Express route tests and a filtered browser journey with fixture storage. Actual index use and query timing are unmeasured. |
| Choose a day and duration | A failed grid request after switching dates left the old date bookable in Chrome. The form now uses date/station-scoped reads, clears unavailable choices, and exposes a retry. A 60-minute hold requires two contiguous available half-hours. Past starts and unknown capacity cannot be selected. Failed vehicle reads have their own retry and no longer masquerade as an empty account. | PASS in Chrome and slot interval tests. |
| Read the station clock | On a UTC server the old calendar returned 06:00 UTC for the first slot. An ISO instant after midnight in India could also return the preceding calendar date. Search dates and returned intervals now use India's calendar. The grid labels its clock. For 9 January 2027 both date and instant tests expect 36 cells from 00:30 UTC through 18:30 UTC, equivalent to 06:00 through midnight IST. | PASS in route tests. |
| Understand the estimate | The original form displayed a rupee estimate using the lowest station tariff even when the applicable connector tariff was unknown. It now requires a common known price across the listed connectors. Missing and differing rates leave cost unknown, and an explicit zero price remains valid. The power assumption is visible. The hold identifies a station, vehicle and interval. It cannot allocate a physical bay or specific connector. | PASS in unit and browser tests. |
| Create, lose a reply, retry | The baseline Express route returned a second 201 for an identical vehicle and interval when a second bay was available. The repaired service checks active overlaps inside the existing station transaction lock. An active duplicate returns 409 before insert. The form guards repeated taps, checks the acknowledgement against the requested owner, station, vehicle and exact interval, then consults owner-scoped history after an uncertain outcome. When the history read fails, the retry button performs a read. A matching stored record retains its historical provenance. An empty read permits an explicit retry after a refreshed grid; the server guard also covers a first write arriving late. | PASS. One real Express POST survived a deliberate lost acknowledgement. The browser reopened the one stored hold through history. |
| Manage and cancel | The existing policy permits only an owned BOOKED hold strictly before its start. At the start, during the interval and after it ends the record stays historical. The database row is locked before the decision clock is sampled. Existing account checks, private history responses, confirmation dialog, timeout reconciliation, account switching, offline, empty and retry states remain covered. | PASS in local route and browser tests. Production storage persistence is untested here. |

**Capacity invariant.** Peak simultaneous BOOKED and ACTIVE intervals at a station cannot exceed its capacity. Half-open intervals allow one hold to start exactly when another ends. The duplicate check reuses the existing station lock and overlapping-row query, adding only the vehicle ID to its projection. The query-order test still observes one overlapping-holds read. A normal creation has one POST. In the lost-response browser scenario, the read retry after an unavailable history issued zero extra POSTs. These are operation counts for the stated fixture workload. History currently loads all records for an owner. Production history volumes, query plans, tail latency and connection-pool pressure remain unmeasured.

### Validation and scope

| Check | Result |
|---|---|
| Toolchain and static checks | PASS. Node 24.22.1, pnpm 11.22.0, offline frozen install, shared types build and Prisma client generation. Frontend and backend production builds, typechecks, lint and Git whitespace passed. |
| Frontend Vitest | PASS. 910 passed, zero failed or skipped. |
| Backend Vitest | PASS for the executed suite. 1,718 passed, zero failed and 32 database-gated cases skipped. |
| Production Chrome and actual loopback Express | PASS at 768 px with reduced motion and keyboard activation. Searched by name, CCS2 and 50 kW, opened the matching station and its reported availability source, then used the protected creation URL. Exercised real route handlers, JWT verification, service logic, time grid, write, owned list and reload. Storage, credentials, vehicle list and Redis were synthetic. The database fixture recorded exactly one hold. |
| Production Chrome with controlled HTTP faults | PASS at 375 and 1280 px. Wrong-date failure, unavailable 60-minute interval, unknown price, lost create acknowledgement and a failed reconciliation read, duplicate cancellation, late responses, account switch, offline, loading/empty/error and navigation. The fixture served API responses locally and blocked external requests. |
| Disposable PostGIS and remote checks | BLOCKED for this local change pending approved PR CI or an approved disposable target. The base SHA's required verify job passed 54 database-suite cases with zero skips. PR #7's verify and GitGuardian passed. Those results predate the new duplicate, competing-traveler and adjacent-boundary cases. No remote checks ran for this worktree. |
| Hosted/operator validation | NOT RUN. No live station provider, real customer, database, real email or deployment was used. No claim of confirmed connector availability or operator reservation follows from this checkpoint. |

**Reproduce.** Run the frontend and backend Vitest suites serially with `--minWorkers=1 --maxWorkers=1` and database opt-in disabled. For the controlled browser regression use the production frontend built with loopback API/WS URLs and Playwright CLI `run-code --filename frontend/tests/charging-holds.browser.js`. The checked-in driver defaults to port 3187. This run used a temporary port substitution to 3198 to preserve an existing listener. The separate Express smoke used temporary synthetic repository adapters on 3199.

### Changed-file manifest

- `backend/src/routes/station.search.test.ts`
- `backend/src/routes/station.slot-hold.test.ts`
- `backend/src/services/station.booking-concurrency.test.ts`
- `backend/src/services/station.capacity.integration.test.ts`
- `backend/src/services/station.service.ts`
- `frontend/src/app/(dashboard)/stations/[id]/book/page.tsx`
- `frontend/src/lib/slot-hold.test.ts`
- `frontend/src/lib/slot-hold.ts`
- `frontend/tests/charging-holds.browser.js`
- `DOCS/ENGINEERING/FEATURE-REFINEMENT-AND-VALIDATION.md`
- [DOCS/ENGINEERING/evidence/charging-holds/before.png](evidence/charging-holds/before.png)
- [DOCS/ENGINEERING/evidence/charging-holds/after.png](evidence/charging-holds/after.png)
- [DOCS/ENGINEERING/evidence/charging-holds/unavailable.png](evidence/charging-holds/unavailable.png)

**Release decision.** The page inventory marks the protected hold creation route legacy/deferred. The directory advertises history and links to station details. Decide whether travelers should see a clearly labeled local-hold action in discovery before enabling it there. Connector-specific allocation would require a capacity and ownership contract beyond the current station-level design. Existing past-hold behavior already has an approved rule. Next engineering checkpoint is Live Trip and history. Publication, required checks and review remain separate gates.

## Checkpoint 5 — Saved EV, charging discovery and grounded CoPilot

**10 December 2026 IST. Ready for code review.** The saved-vehicle journey and the assistant ran together through a production Next build and the actual Express routes. The module handling storage, external routing, elevation, weather and station records used local fixtures. The assistant withheld confirmation when the route to a charger’s entrance was unknown.

### Git baseline and publication order

| Item | Verified state |
| --- | --- |
| GitHub main | `d0f09ba0e58e67c83fc14f0d3ac7e0c264a221e1`. [PR #8](https://github.com/satyapradip/SafarAI/pull/8) merged and the [post-merge CI run](https://github.com/satyapradip/SafarAI/actions/runs/48404744236) succeeded at that exact SHA. |
| Local main reference | `c9e3e0e43efad0a01dcbd678965de830c7b6ab07`. The focused worktree uses the fetched remote main. |
| Planner | `E:\SafarAI-planner-journey`, branch `fix/traveler-planner`, HEAD `f0d84ce8bd5dd486d19eba5e837600f763bae71f`. Five tracked edits and eight new files. The only filename shared with changes subsequently merged into main is this checkpoint log. Both sets of application changes built and ran together. |
| CoPilot | `E:\SafarAI-copilot-grounding`, branch `feat/grounded-travel-copilot`, based directly on remote main. All checkpoint changes are unstaged. |

The planner is ready for approval to publish as the first focused PR. Preserve both entries in this log when incorporating current main. Publish CoPilot as a second focused PR after approval. The Gmail worktree and the original planner worktree were preserved. Publication, review and candidate CI remain pending.

### Defects and decisions

| Finding | Change and evidence |
| --- | --- |
| Missing vehicle context became EV at several layers. The launcher trusted a browser-stored route and the chat opened with an invented conversation. | The client and shared request schema preserve missing mode. Trip labels come from an authenticated, owner-checked API. The drawer opens with questions the traveler can choose. |
| An owned planner itinerary generated on the results page could be unavailable to the assistant. | The itinerary endpoint stores the server-generated result under the owned intent. CoPilot validates the cached contract before reading road distance, duration or charging facts. The browser reopened the trip and received the saved vehicle and the 100 km route. |
| Trip names, client text and guest intent IDs could be mistaken for authenticated context. | A supplied ID is checked against the server identity. Guest intents and other users’ trips cannot supply personal facts. Vehicle lookup includes the same owner ID. Signed-in travelers without a selection are asked to open the relevant trip. Private chat and label responses use `private, no-store`. |
| A late response or a browser-stored trip label could survive sign-out. | The drawer is scoped to the account, session epoch and selection. It aborts in-flight work and stops speech when unmounted. Sign-out clears the browser’s last-trip pointer. The browser held a real Express answer across sign-out and then opened that trip as another traveler. |
| A station observation without a provider expiry could stay fresh indefinitely. | The shared station mapper marks observations older than five minutes stale and future timestamps unknown. Provider expiry can invalidate an observation sooner. Five minutes is a conservative engineering choice for review. A local hold conveys no operator confirmation. |
| An unverified candidate can have a modeled arrival charge at its projected point on the main route. | CoPilot identifies the result as a candidate and discloses the missing road approach and connector evidence. A different traveler-entered charge requires replanning. The existing production connector trust and road-access gates remain in force. |
| Critical facts could previously enter chat through unconstrained model prose or seeded corridor records. | Estimates, station rates and observations come from application records. Demo places, demo advisories and test-directory entries are excluded from traveler responses. The optional Mistral call chooses among application-owned explanations. Its payload contains the topic, language and approved phrases. Its output cannot supply a number, station, action or destination. Gemini itinerary generation retains its own provider path. |
| The mobile summary separated the reserve from the arrival estimate. | The first summary now pairs arrival charge with its reserve. The assistant uses the product sheet, visible focus, route label, restrained motion and a retryable input. The route facts remain readable independently of map tiles. |

### Traveler acceptance

| Scenario | Result | Observed evidence |
| --- | --- | --- |
| Saved EV and successful route | PASS | Selected the account’s 80 kWh fixture EV and entered 95% current charge. A preliminary location estimate preceded the route. Express returned 100 km of road distance, 120 minutes of driving and an estimated 74.3% arrival charge. The calculator’s user-specified consumption of 16 kWh/100 km at ₹10/kWh gave 16 kWh and ₹160 before losses. The independent physics estimate displayed 15.2 kWh. These use different inputs. |
| Petrol, edits and recovery | PASS | The original planner regression also passed on the combined build. At 120 km, 15 km/L and ₹100/L, the result was 8 L and ₹800. A destination edit superseded a pending intent. A timeout preserved the form. A late replan response preserved the new origin. |
| Reserve and depletion | PASS | The manual-EV fixture at 30% arrived below a requested 25% reserve. At 5% it ran out. Neither case offered an unresolved live-trip start. |
| Station discovery and details | PASS | Applied CCS2 and a 50 kW minimum, followed the result, verified the same station and power, and reopened the trip. The station-search regression verifies that type, minimum power and tariff share one Prisma connector predicate. The local browser used a single matching connector. Executing the predicate on PostGIS is a separate CI check. |
| Charging required | PASS | At 42% with a 25% reserve the engine returned an unconfirmed candidate. The assistant used the same owned plan and disclosed the missing evidence. Asked about 18%, it withheld reachability. Changing the supported connector to CHAdeMO did not yield a confirmed stop. The station detail link and dated bay report worked from the candidate. |
| Old availability, missing tariff, provider outage | PASS | An hour-old report yielded unknown current availability, a null tariff produced no price, and an injected routing failure displayed the route error and withheld the live-trip action. |
| Assistant boundaries | PASS | Guest travel questions, Hindi guidance, off-topic redirection, no selected trip, inaccessible trips, sign-out during a pending answer, and a second account were exercised. A fixture returned a plausible ₹199/kWh when the connector listed ₹18/kWh. The traveler received ₹18/kWh with the source and an explicit unknown total. Provider timeout, HTTP 429 and malformed responses used application guidance. |

### Verification and request counts

Pinned Node 24.22.1 and pnpm 11.22.0. The focused backend and frontend production builds, both strict typechecks, both lint scripts, shared types build and Git whitespace check passed. Tests and heavy builds ran serially. The combined build was assembled separately from remote main and the pending source changes. Browser requests exercised the real Express controllers and authentication middleware with synthetic session issuance, in-memory trip storage, a fixture garage and station directory, and stubbed providers.

| Final focused suite | Test files | Passed | Failed | Skipped |
| --- | ---: | ---: | ---: | ---: |
| Shared types | 20 | 445 | 0 | 0 |
| Backend | 77 | 1,724 | 0 | 32 |
| Frontend | 51 | 910 | 0 | 0 |
| Total | 148 | 3,079 | 0 | 32 |

The database skips comprise 4 API integration cases, 9 station-repository cases, 1 recovery case and 18 station-capacity cases. They require disposable database CI at the eventual PR SHA. Hosted authentication, live routing and charger data, and actual Mistral and Gmail delivery remain untested for this checkpoint.

A clean saved-EV journey through the first grounded answer made **20 browser API requests**. These were 3 session restores across full page loads, 1 vehicle list, 1 intent write, 3 intent reads, 2 route plans, 2 route calculations, 1 itinerary, 4 station searches as filters changed, 1 station detail, 1 private trip-label lookup and 1 assistant query. The routing fixture ran five times. Live provider calls were zero. The extended fault, screenshot and account scenarios made 68 browser API requests in total. Mistral adapter tests use intercepted fetch calls. These counts establish behavior on loopback; hosted latency and load capacity still require measurement.

### Visual evidence

Each pair shows the same synthetic trip. Screens were captured with reduced motion enabled. The mobile viewport was checked for horizontal overflow.

| Viewport | Assistant | Route summary |
| --- | --- | --- |
| 375 px | [Before](evidence/traveler-copilot/before-375.png) · [After](evidence/traveler-copilot/after-375.png) | [Before](evidence/traveler-copilot/route-before-375.png) · [After](evidence/traveler-copilot/route-375.png) |
| 768 px | [Before](evidence/traveler-copilot/before-768.png) · [After](evidence/traveler-copilot/after-768.png) | [Before](evidence/traveler-copilot/route-before-768.png) · [After](evidence/traveler-copilot/route-768.png) |
| 1280 px | [Before](evidence/traveler-copilot/before-1280.png) · [After](evidence/traveler-copilot/after-1280.png) | [Before](evidence/traveler-copilot/route-before-1280.png) · [After](evidence/traveler-copilot/route-1280.png) |

### Configuration and release gates

The backend defaults to `COPILOT_PROVIDER=local`. Selecting `COPILOT_PROVIDER=mistral` with the existing server-only `MISTRAL_API_KEY` enables the optional language adapter. The fixed HTTPS endpoint uses bearer authentication, a bounded response selection, a three-second timeout and disabled redirects. No credential or traveler data is needed in frontend configuration. The example contains only an empty key setting. The model and JSON response format were checked against the [official Mistral quickstart](https://docs.mistral.ai/getting-started/quickstarts/studio/activate-and-generate-api-key) and [structured output documentation](https://docs.mistral.ai/inference/conversations/structured-output/json-mode).

Before a go-live decision, obtain PR review and disposable PostGIS CI on the final commits. A live Mistral smoke test, operator feed validation and hosted HTTPS session tests require the approved environment. Product approval is still needed to trust a connector feed or certify road access to a station entrance. Discovery retains its existing hold-creation gate. The five-minute freshness limit can be revisited when an operator supplies an update cadence.

### Focused worktree file manifest

- `DOCS/ENGINEERING/FEATURE-REFINEMENT-AND-VALIDATION.md`
- `DOCS/ENGINEERING/evidence/traveler-copilot/after-1280.png`
- `DOCS/ENGINEERING/evidence/traveler-copilot/after-375.png`
- `DOCS/ENGINEERING/evidence/traveler-copilot/after-768.png`
- `DOCS/ENGINEERING/evidence/traveler-copilot/before-1280.png`
- `DOCS/ENGINEERING/evidence/traveler-copilot/before-375.png`
- `DOCS/ENGINEERING/evidence/traveler-copilot/before-768.png`
- `DOCS/ENGINEERING/evidence/traveler-copilot/route-1280.png`
- `DOCS/ENGINEERING/evidence/traveler-copilot/route-375.png`
- `DOCS/ENGINEERING/evidence/traveler-copilot/route-768.png`
- `DOCS/ENGINEERING/evidence/traveler-copilot/route-before-1280.png`
- `DOCS/ENGINEERING/evidence/traveler-copilot/route-before-375.png`
- `DOCS/ENGINEERING/evidence/traveler-copilot/route-before-768.png`
- `backend/.env.example`
- `backend/src/config/index.ts`
- `backend/src/controllers/copilot.controller.ts`
- `backend/src/controllers/itinerary.controller.ts`
- `backend/src/domain/copilot/copilot.seeded-data.test.ts`
- `backend/src/domain/copilot/copilot.test.ts`
- `backend/src/domain/corridor-sources.test.ts`
- `backend/src/middleware/log-safety.test.ts`
- `backend/src/repositories/station.mapper.test.ts`
- `backend/src/repositories/station.mapper.ts`
- `backend/src/routes/copilot.routes.ts`
- `backend/src/services/copilot.service.ts`
- `backend/src/services/travel-assistant.ts`
- `backend/src/services/travel-language.ts`
- `backend/test-support/traveler-journey-api.ts`
- `frontend/src/app/trips/[id]/page.tsx`
- `frontend/src/components/copilot/AIAssistantDrawer.tsx`
- `frontend/src/components/copilot/FloatingCoPilotButton.tsx`
- `frontend/src/lib/copilot-context.test.ts`
- `frontend/src/lib/copilot-context.ts`
- `frontend/src/lib/device-location.ts`
- `frontend/src/lib/station-display.ts`
- `frontend/src/lib/use-last-planned-trip.ts`
- `frontend/src/providers/AuthProvider.tsx`
- `frontend/tests/traveler-journey.browser.js`
- `packages/types/src/copilot/index.ts`
- `packages/types/src/station/index.ts`

## Checkpoint 6. Landing, guest planning and traveler account entry

**Local review checkpoint, 10 December 2026 IST.** Branch `feat/traveler-entry-design` starts at `9fb09b7654fea44c75faed6101d4d78c7b185826` in a fresh worktree. PR #9 merged at `3a95ad651b4be19e922d86fab0acc35927e06b00` and PR #10 merged at that fetched main SHA. Main CI passed. [PR #9](https://github.com/satyapradip/SafarAI/pull/9) · [PR #10](https://github.com/satyapradip/SafarAI/pull/10) · [Main CI](https://github.com/satyapradip/SafarAI/actions/runs/48415454262)

### Problems reproduced and design decisions

| Before | Change | Evidence |
| --- | --- | --- |
| At 375×812 the trip button ended 898 px below the viewport origin. A large illustration took priority over the form. | A compact mobile road illustration, followed by labeled From/To fields and one primary action. Desktop pairs the headline and starter with a road scene blended into the canvas. | The button now ends at 661 px on the phone and 588 px at 1366×768. Blocking the image still allowed keyboard submission to the planner. |
| On desktop the floating CoPilot control covered the image caption. The principles section repeated explanations found elsewhere. | The visible caption was removed at design review. The image’s alternative text describes the illustration. The landing sections keep the route, charging and guest planning details near their actions. Only the CoPilot button in these sections needs client-side interactivity. | Desktop screenshots at both widths, in both themes. The real CoPilot opener is covered by a regression test. |
| The auth pages implied guests had to sign in to plan a trip. On wide monitors the form and promotional copy competed for attention. | Both forms use a 26 rem maximum width, explicit account benefits, and a working guest-planner link. The desktop road image and form share a row. On phones, travelers reach the fields directly. | Mobile and desktop auth screenshots, successful signup to the dashboard, successful sign-in to the requested planner destination. |

The planner still accepts place *queries*. Travelers confirm the actual place matches in the wizard. The handoff uses `wizardPrefillHref` and the existing place-selection logic. Charger copy describes candidates and source-reported fields. Unknown availability remains explicit in `station-availability.ts`; the landing page makes no operator-confirmed reservation promise. The Live Trip and emergency links lead to the existing session and permission-aware pages. The design reuses the road artwork, local fonts, color tokens, theme control and existing input and button primitives.

### Production-browser measurements

Each pair is **baseline → redesign**. LCP is in milliseconds, CLS is unitless, and transfers are bytes. Three light-theme navigations per route and viewport in a local Chromium browser, with the same production build mode, loopback origin, 1× viewport, routing interception, warm server image optimizer, loaded fonts and observation interval. Browser HTTP cache was disabled by request interception. There was no CPU or network throttling. JavaScript totals include chunks fetched in the observation window, including prefetch. The hero column measures the landing image.

| Width | Page | Median LCP | Median CLS | Hero transfer | JS transfer | Font transfer |
| ---: | --- | ---: | ---: | ---: | ---: | ---: |
| 375 | landing | 128 → 112 | 0 → 0 | 31,610 → 12,618 | 345,650 → 343,455 | 93,572 → 93,572 |
| 375 | login | 76 → 80 | 0 → 0 | — | 376,234 → 375,192 | 71,144 → 71,144 |
| 375 | register | 80 → 76 | 0 → 0 | — | 371,783 → 370,175 | 71,144 → 71,144 |
| 1366 | landing | 112 → 112 | 0 → 0 | 76,556 → 49,218 | 415,616 → 414,000 | 93,572 → 93,572 |
| 1366 | login | 80 → 112 | 0 → 0 | — | 376,234 → 375,192 | 71,144 → 71,144 |
| 1366 | register | 80 → 112 | 0 → 0 | — | 371,783 → 370,175 | 71,144 → 71,144 |

The landing hero saves about 60% of image bytes on mobile and 36% on desktop. Responsive sizes select a smaller source while reserved image dimensions hold the composition stable. The initial redesign fetched the guest planner on the auth pages before a traveler chose it. Disabling prefetch on that secondary link removed approximately 37 KB from each auth page in these runs. The final desktop auth pages take 32 ms longer than baseline to reach median LCP with their new road panel. Mobile login changed by +4 ms, registration by −4 ms. Font transfer stayed constant and all measured CLS values were zero. These local numbers do not establish field performance. [Per-run timings, layout and sampled contrast](evidence/traveler-entry/measurements.json)

### Journey and accessibility checks

- A keyboard traveler filled From and To, swapped them and activated **Plan this trip** with Enter while artwork requests failed. The visible planner fields contained both place queries in the correct order.
- On a 375 px screen, mobile navigation reached sign-in, then signup. A delayed duplicate-registration response kept name and email, announced the error and enabled retry. The successful retry used the existing registration session and arrived at `/dashboard`.
- On desktop, a safe return path survived moving from login to register and back. An invalid-credentials response stayed on the form. Keyboard retry reached the exact planner path and query. An external return URL was omitted from the form-switch link and successful sign-in fell back to `/dashboard`.
- The regression exercised password visibility, autocomplete attributes, the forgot-password link, constrained viewport input focus and duplicate submit events during both delayed requests. It observed three sign-in POSTs and two registration POSTs across all scenarios, with zero uncaught page errors. The fixture password was absent from browser storage and the URL. Both forms still use the existing auth provider.
- All 24 final page/size/theme combinations fit without horizontal overflow. Real Tab focus was visible on the primary action, Enter submitted and reduced-motion settings suppressed transition motion. Sampled headings, labels, field text/placeholders, in-form links and primary button text had a minimum computed contrast of 5.79:1 in light theme and 8.96:1 in dark theme. This sampling excludes text over image gradients.
- Phone keyboard behavior was approximated with a 375×480 viewport and a focused password field. Native iOS/Android keyboards, third-party password managers, physical touch, hosted authentication, live place search and live providers were not exercised. All account/API responses in the browser checks were local fixtures. [Repeatable journey test](../../frontend/tests/traveler-entry.browser.js)

### Matched screenshots

Each cell links the original and redesigned viewport, captured in the local production browser.

| Page | Viewport | Light | Dark |
| --- | --- | --- | --- |
| landing | 375×812 | [before](evidence/traveler-entry/before-landing-375-light.jpg) · [after](evidence/traveler-entry/after-landing-375-light.jpg) | [before](evidence/traveler-entry/before-landing-375-dark.jpg) · [after](evidence/traveler-entry/after-landing-375-dark.jpg) |
| landing | 768×1024 | [before](evidence/traveler-entry/before-landing-768-light.jpg) · [after](evidence/traveler-entry/after-landing-768-light.jpg) | [before](evidence/traveler-entry/before-landing-768-dark.jpg) · [after](evidence/traveler-entry/after-landing-768-dark.jpg) |
| landing | 1366×768 | [before](evidence/traveler-entry/before-landing-1366-light.jpg) · [after](evidence/traveler-entry/after-landing-1366-light.jpg) | [before](evidence/traveler-entry/before-landing-1366-dark.jpg) · [after](evidence/traveler-entry/after-landing-1366-dark.jpg) |
| landing | 1440×900 | [before](evidence/traveler-entry/before-landing-1440-light.jpg) · [after](evidence/traveler-entry/after-landing-1440-light.jpg) | [before](evidence/traveler-entry/before-landing-1440-dark.jpg) · [after](evidence/traveler-entry/after-landing-1440-dark.jpg) |
| login | 375×812 | [before](evidence/traveler-entry/before-login-375-light.jpg) · [after](evidence/traveler-entry/after-login-375-light.jpg) | [before](evidence/traveler-entry/before-login-375-dark.jpg) · [after](evidence/traveler-entry/after-login-375-dark.jpg) |
| login | 768×1024 | [before](evidence/traveler-entry/before-login-768-light.jpg) · [after](evidence/traveler-entry/after-login-768-light.jpg) | [before](evidence/traveler-entry/before-login-768-dark.jpg) · [after](evidence/traveler-entry/after-login-768-dark.jpg) |
| login | 1366×768 | [before](evidence/traveler-entry/before-login-1366-light.jpg) · [after](evidence/traveler-entry/after-login-1366-light.jpg) | [before](evidence/traveler-entry/before-login-1366-dark.jpg) · [after](evidence/traveler-entry/after-login-1366-dark.jpg) |
| login | 1440×900 | [before](evidence/traveler-entry/before-login-1440-light.jpg) · [after](evidence/traveler-entry/after-login-1440-light.jpg) | [before](evidence/traveler-entry/before-login-1440-dark.jpg) · [after](evidence/traveler-entry/after-login-1440-dark.jpg) |
| register | 375×812 | [before](evidence/traveler-entry/before-register-375-light.jpg) · [after](evidence/traveler-entry/after-register-375-light.jpg) | [before](evidence/traveler-entry/before-register-375-dark.jpg) · [after](evidence/traveler-entry/after-register-375-dark.jpg) |
| register | 768×1024 | [before](evidence/traveler-entry/before-register-768-light.jpg) · [after](evidence/traveler-entry/after-register-768-light.jpg) | [before](evidence/traveler-entry/before-register-768-dark.jpg) · [after](evidence/traveler-entry/after-register-768-dark.jpg) |
| register | 1366×768 | [before](evidence/traveler-entry/before-register-1366-light.jpg) · [after](evidence/traveler-entry/after-register-1366-light.jpg) | [before](evidence/traveler-entry/before-register-1366-dark.jpg) · [after](evidence/traveler-entry/after-register-1366-dark.jpg) |
| register | 1440×900 | [before](evidence/traveler-entry/before-register-1440-light.jpg) · [after](evidence/traveler-entry/after-register-1440-light.jpg) | [before](evidence/traveler-entry/before-register-1440-dark.jpg) · [after](evidence/traveler-entry/after-register-1440-dark.jpg) |

### Build and regression evidence

Node 24.22.1 and pnpm 11.22.0, frozen lockfile, one workspace task and one Vitest worker at a time.

- PASS — `pnpm exec turbo run build --concurrency=1`.
- PASS — `pnpm exec turbo run typecheck --concurrency=1`.
- PASS — `pnpm exec turbo run lint --concurrency=1`.
- PASS — frontend Vitest suite, 911 passed, 0 failed, 0 skipped.
- PASS — types Vitest suite, 445 passed, 0 failed, 0 skipped.
- PASS — backend Vitest suite, 1,724 passed, 0 failed, 32 skipped.
- PASS — browser journey regression, screenshot matrix, contrast sampling and `git diff --check`. Database integration was disabled for this frontend-only checkpoint.

The reviewed changes are on the traveler entry feature branch. Provider configuration, backend auth contracts and other worktrees were outside the change set. This checkpoint is ready for design and code review.

### Hero design review follow-up

The road scene extends past the content gutter and fades into the beige or black canvas. Its reserved height keeps the trip form usable during image loading. The submit arrow shifts on hover and keyboard focus, and the swap icon turns on press. Both movements respect reduced motion. The visible artwork label was removed in both themes. The accessible description remains.

The final frontend production build, typecheck, lint and all 911 frontend tests passed. A fresh production-browser run covered four widths in both themes, hover and press states, reduced motion, and the synthetic guest and authentication journeys. The landing screenshots and measurement rows above are from that final run.

## Checkpoint 7. Traveler journey from landing to route and charger discovery

**Local review checkpoint.** PR #11 was merged into `main` at `451dffbf13838f649fb2a584175afe0d63bd80f6`. The isolated worktree is `E:/SafarAI-planner-validation`, branch `fix/planner-journey-validation`. [Merge PR](https://github.com/satyapradip/SafarAI/pull/11) · [Successful main CI](https://github.com/satyapradip/SafarAI/actions/runs/48495724167)

### Findings and fixes

| Finding | Change | Browser evidence |
| --- | --- | --- |
| A traveler could confirm the wrong city with Enter. On unchanged main, highlighting the first Maharashtra match, typing Karnataka and pressing Enter during the debounce confirmed Mumbai BKC and its coordinates. The list was already hidden. | Associate matches with the query that produced them, reset the active option when the input changes, and allow selection only from an available list. Enter while a search is loading keeps focus in the field. | The same sequence retains “Karnataka”. An ambiguous Maharashtra search still needs an explicit selection. Both guest and signed-in journeys reach the intended endpoints. |
| The results page had an Edit action, but browser Back returned to the general device draft, which deliberately omits the vehicle and conditions. | The successful submit records the created session on the planner’s current history entry. Back uses the existing replan reader, including its ownership and validation rules. It asks for a fresh EV battery reading while restoring the vehicle, capacity, and previously submitted trip. | Traversed Back and Forward for both modes, checked restored origin and EV vehicle/capacity, and reopened the result. A delayed replan response also respected newer field edits. |
| On a phone, reaching the action required scrolling through the full planner. The floating assistant covered part of Retry when the summary was in view. | Added a mobile toolbar link to the summary and applied the shared floating-control exclusion to the submit area. The sticky comparison summary remains alongside the form on desktop. The introductory copy now acknowledges planning assumptions. | At 375 px the toolbar reached the summary and a hit test on the right edge of the button reached the button itself. The retry preserved the chosen places. |

### Independent fixture calculations

The production web app used real Express handlers on loopback. Fixture boundaries supplied road distance and duration, flat elevation and controlled station observations. Place matches came from the built-in place list. Routing distance in this test is an input fixture; it does not verify a real road distance between the named cities.

| Quantity | Independent expectation | Observed |
| --- | --- | --- |
| EV routed distance and drive time | 100,000 m ÷ 1,000 = 100 km. 7,200 s ÷ 3,600 = 2 h excluding stops. | 100 km, 2 h |
| EV modeled energy | At 50 km/h, 25 °C and flat terrain, the default traction estimate contributes 100 × 0.145 = 14.5 kWh. HVAC off still draws 0.35 kW for electronics over 2 h. | **15.2 kWh**, labeled estimated |
| EV arrival | 80 kWh rated × 0.92 = 73.6 kWh usable. Starting from 95%, arrival = 95 − 100 × 15.2 ÷ 73.6. | **74.3%**, above the 15% reserve |
| EV traveler cost calculator | User enters 16 kWh/100 km and ₹10/kWh for 100 km. This calculator uses the entered rate independently of the physics estimate. | **16 kWh, ₹160** |
| Petrol routed distance and drive time | 120,000 m ÷ 1,000 = 120 km. 7,200 s = 2 h. | **120 km, 2 h**, no EV battery or charging advice |
| Petrol traveler cost calculator | 120 km ÷ 15 km/L = 8 L. At ₹100/L the estimated cost is ₹800. | **8 L, ₹800** |

### Acceptance evidence

- **PASS — Place and vehicle inputs.** Landing queries reached the planner. Both ambiguous selections were confirmed explicitly. Swapping endpoints invalidated a pending location callback. An incomplete EV showed its capacity error and did not submit an intent.
- **PASS — Recovery and ordering.** A held successful submit was superseded by an edit, a timeout preserved inputs for retry, and a delayed replan response could not overwrite newer text. A 5% starting charge on the EV fixture displayed “Runs out” and withheld Start live trip.
- **PASS — Road failure.** A separate provider fixture returned `NO_ROUTE_FOUND` for disconnected endpoints. The route showed an error and withheld the live-trip action. A provider outage was exercised separately.
- **PASS — Discovery and availability.** A signed-in traveler selected a saved EV and followed desktop navigation to search for a CCS2 station with at least 50 kW. The station detail matched the fixture. A plan needing charging presented an unconfirmed candidate when access was uncertain. An empty observation set rendered “Availability not reported”. An old observation could not establish current availability, and a missing tariff could not produce a price.
- **PASS — Hold semantics.** The synthetic local-hold confirmation explicitly stated that SafarAI recorded it locally, the operator had not reserved a charger, and the charger could be in use. The browser also checked timeout reconciliation and account switching.

### Captured journeys

| Journey | Entry | Summary and action | Calculated route | Cost estimate | Charging |
| --- | --- | --- | --- | --- | --- |
| Desktop EV · 1280 px | [Landing](evidence/planner-validation/desktop-ev-start.jpg) | [Review](evidence/planner-validation/desktop-ev-review.jpg) | [EV results](evidence/planner-validation/desktop-ev-route.jpg) | [Electricity](evidence/planner-validation/desktop-ev-estimate.jpg) | [Station with missing availability, signed-in fixture](evidence/planner-validation/desktop-ev-station.jpg) |
| Mobile petrol · 375 px | [Landing](evidence/planner-validation/mobile-petrol-start.jpg) | [Retry after transport failure](evidence/planner-validation/mobile-petrol-review.jpg) | [Petrol results](evidence/planner-validation/mobile-petrol-route.jpg) | [Fuel](evidence/planner-validation/mobile-petrol-estimate.jpg) | EV advice omitted |

### Verification and remaining limits

Node 24.22.1 and pnpm 11.22.0. Dependencies were installed from the local cache with the frozen lockfile. Workspace production build, typecheck and lint passed with Turbo concurrency set to one. The final frontend production build, typecheck, lint and suite were also rerun after the copy adjustment. Vitest used one worker at a time.

| Suite | Passed | Failed | Skipped |
| --- | ---: | ---: | ---: |
| Frontend | 911 | 0 | 0 |
| Shared types | 445 | 0 | 0 |
| Backend | 1,724 | 0 | 32 |
| **Total** | **3,080** | **0** | **32** |

Three additional production-browser regressions passed serially. The guest planner used the existing Express fixture on loopback port 3197. The saved-vehicle and station journey used the fixture on port 3198 and reported zero live provider calls. The hold suite used synthetic account responses. All targeted the isolated frontend on port 3196; the hold driver's default preview port was mapped to that preview for this run. [Guest planner driver](../../frontend/tests/release-planner.browser.js) · [Saved EV and discovery driver](../../frontend/tests/traveler-journey.browser.js) · [Hold driver](../../frontend/tests/charging-holds.browser.js)

**Remaining verification.** Database integration was disabled. Live routes, physical device keyboards, charger telemetry, operator reservations and hosted authentication were outside this local run. A real route and a station with independently checkable availability would be the next staging acceptance case once live testing is approved. Back restores a successfully submitted plan while its session is available. An expired session still takes the existing unavailable path. No application backend contract, dependency or provider setting changed. The subsequent [release audit](FINAL-MAP-AUTH-AI-DATABASE-AUDIT.md) covers the combined planner and AI candidate.
