# SafarAI release decisions and validation baseline

> **Historical record.** The steps and findings below apply to the original review. For the current implementation see [the release checklist](07-mvp-and-release.md) and [test evidence](06-testing-evidence.md).


**9 December 2026 (IST) · Release decision: HOLD.** GitHub main is `c9e3e0e43efad0a01dcbd678965de830c7b6ab07`. The source verified here is the published staging branch at `70bf9b6d1b52ec56ac44db35d368b0d9ffed74ab`. The master prompt is ready for execution. This report records what the branch audit and provider-free tests establish today. [Implementation brief](RELEASE-MASTER-PROMPT.md)

## Branch and PR decisions

Read all eight live GitHub branch tips and compared all ten local branches. GitHub lists four PRs, all merged into main. Both local main and its remote-tracking ref matched the advertised main SHA. Local staging matches published staging.

| Ref | Tip | Decision and evidence |
| --- | --- | --- |
| main | c9e3e0e | Release base. |
| feat/ui-foundation | fb04d93 | PR #4 merged. Tip tree is identical to main at c9e3e0e. |
| fix/phase-2-backend-corrections | c367a21 | PR #3 merged. Tip tree is identical to squash commit cdd4ea1 on main. |
| fix/phase-1-frontend-truth | 4faff42 | PR #2 merged. Tip is an ancestor of main. |
| refactor/trip-plan-contract | 37dab12 | PR #1 merged. Tip is an ancestor of main. |
| refactor/phase-1-foundation | c39fda2 | Tip is an ancestor of main. |
| chore/staging-infrastructure | 70bf9b6 | Three candidate commits beyond main, zero main-only commits. Review c800fc0 for isolated staging, 9b1ff3c for charging holds and atomic cancellation, and 70bf9b6 for two audits. Four pending hold verification files also need review. |
| backup/pre-rearchitecture-application-work | d797982 | Preserve as an archive. Its eleven changed paths overlap subsequently reworked services, planner and map UI. Reconsider individual behavior only against a current requirement. |
| backup/final-master-baseline-2026-12-04 | 21d9424 | Local archival tip is already in main. |
| chore/next-16.4.6 | 69dcf0c | Local upgrade branch. Main already declares Next.js 16.4.6. The additional experimental setting has no demonstrated release requirement. |

No new dependency upgrade was necessary for the audit. The only new files created for this request are this baseline and the master prompt. The existing two modified charging-hold documents, modified browser fixture and untracked feedback remediation report belong to the preceding task. Release branches have not been merged during this audit. [Prior patch-by-patch comparison](MAIN-BRANCH-FEATURE-COMPLETENESS-AUDIT.md)

## Feature and quality evidence

| Area | Status | Evidence and remaining work |
| --- | --- | --- |
| Sign-in / refresh | Partially verified | Existing client and Express routes. 45 backend auth security tests, 38 frontend auth-route tests and 13 API-client session tests passed. No failing live sign-in has been reproduced. Verify the reported origin, refresh-cookie delivery, actual reload and two accounts on staging. |
| Sign-out | Open finding | AuthProvider clears page state first and catches logout errors silently. Server revocation and cookie clearing require a successful backend request. A failed request can leave a refresh cookie available to restore on reload. Add a deterministic failure/reload regression and verify the user-visible outcome before accepting a fix. [Auth provider](../../frontend/src/providers/AuthProvider.tsx) |
| Forgot / reset password | Missing | Neither flow is mounted by the auth router. There are no corresponding auth pages or transactional mail adapter in the inspected application. Current passing auth tests do not cover account recovery. Approve a sender and test mailbox, implement the workflow, and verify delivery, single use and session invalidation. [Auth router](../../backend/src/routes/auth.routes.ts) |
| EV / petrol calculator | Partially verified | Carbon analytics and truth suites passed (16 tests total). Trip intent currently approximates distance from coordinates with a road multiplier and a 10 km floor, derives time from a nominal speed and recommends at least one stop. Review short trips and every place those estimates appear. Test the separate routed journey and compare outputs with independent fixtures for both modes. [Trip intent](../../backend/src/controllers/trip.controller.ts) |
| Planner / recommendations | Partially verified | Planner form (18), planner save (2), day planner (65) and AI planning (230) passed. Those are offline results. Reproduce the reported journey and verify origin/destination selection, selected mode, actual road route, reserve and connector eligibility, provider failures and save/reopen. |
| Charging holds | Browser regression previously passed, database gate open | The saved feedback report records mobile and desktop checks on this staging SHA. The coordinator's eight tests passed again. This run skipped all 16 guarded capacity/HTTP cases. [Hold evidence](CHARGING-HOLD-FEEDBACK-REMEDIATION-REPORT.md) |
| Quality | PASS within tested scope | Frontend/backend typecheck and ESLint passed. Full provider-free Vitest results below. Earlier local frontend production build and Chrome checks have separate evidence in the hold report. No new hosted build was exercised in this verification. |
| Security / scalability | Open release gates | Verify historic Ola credential revocation, exact HTTPS/WSS origins, cookie behavior, data ownership and operational logs on the target. Measure capacity, database contention, rate limits and Socket.IO behavior at the chosen instance count. A unit test suite cannot determine sustainable production throughput. |

## Fresh verification

Compared all 251 frontend source files, 186 backend source files, ten Prisma files and 59 shared-type source files to their respective test snapshots, normalizing line endings. No differences were found in those comparisons. Used installed dependencies and existing test configs. Database opt-in was disabled. No production account or live provider was used.

| Suite | Files | Passed | Skipped | Failed |
| --- | ---: | ---: | ---: | ---: |
| Frontend | 50 passing | 892 | 0 | 0 |
| Backend | 73 passing, 2 entirely skipped | 1,709 | 29 | 0 |
| Shared types and contracts | 20 passing | 445 | 0 | 0 |
| **Total** | **143 passing, 2 entirely skipped** | **3,046** | **29** | **0** |

The backend skipped four API integration cases, nine station repository integration cases and 16 capacity/HTTP integration cases. Frontend and backend each passed TypeScript and ESLint with exit 0. Ran Vitest with `run --minWorkers=1 --maxWorkers=1 --reporter=dot`; frontend also used the verified snapshot alias configuration `--config ./hold-timeout-vitest.mjs`. TypeScript used `--noEmit --incremental false`, ESLint used `src --ext .ts` for backend and `src --ext .ts,.tsx` for frontend.

## Required decisions and next evidence

1. **Product/QA:** supply the failing auth and planner journeys, selected mode, page, environment and redacted error text. Use them as acceptance tests.
2. **Email owner:** select the transactional sender, verified sending domain and staging mailbox. Provide secret-manager references only. Recovery remains unavailable until delivered and tested.
3. **Database owner:** designate a disposable staging-compatible PostGIS target. Verify the guarded suites, migration of existing rows, cleanup, restore and rollback.
4. **Hosting owner:** approve same-site HTTPS origins or a verified same-origin proxy, DNS/TLS and allowed origins. Verify cookies, WSS and both planner journeys on the actual hosted release candidate. [Hosting audit](VERCEL-FRONTEND-READINESS.md)
5. **Release owner:** document key rotation and provider scopes/quotas, backup and alert ownership, privacy/accessibility sign-off and included public features. Assemble a reviewed candidate, require CI on the actual merge result and verify remote main after integration. [Staging acceptance](STAGING-ACCEPTANCE-REPORT.md)
