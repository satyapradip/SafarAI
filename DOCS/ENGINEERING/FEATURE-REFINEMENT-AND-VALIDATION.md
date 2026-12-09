# SafarAI feature refinement and validation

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
